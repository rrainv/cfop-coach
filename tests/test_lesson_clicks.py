"""An exercise button has an empty data-go ("I have it", "Done"). Its click also reaches the page around it, which must not
take that for a link and leave the page. The real pages, run in Node with the stub page against a temporary database."""
import os, shutil, socket, subprocess, tempfile, threading, time
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
import uvicorn

from app import main

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = """
const { wait, web } = await import(process.env.STUB);
document.documentElement.style.removeProperty = () => {};
const { S } = await import(web + 'core.js'), app = await import(web + 'app.js');
const view = document.querySelector('#view');
for (let i = 0; i < 800 && !(S.data && /id="grid"|Due in your events|class="welcome"/.test(view.innerHTML)); i++) await wait(25);
await wait(300); await app.loadPages();
const click = async (host, go) => {
  const t = { dataset: { go }, closest: s => s === '[data-go]' || s === 'button' ? t : null, blur() {} };
  await host().onclick?.({ target: t }); await wait(500);
};
const out = [];
// the lesson list and a lesson of 4x4 and 5x5 blindfolded, and a multi-blind lesson
for (const [event, page, sel] of [['fourbld', 'lessons', '#bbody'], ['fourbld', 'lesson:wing-trace', '#view'], ['fivebld', 'lesson:memo', '#view'], ['mbld', 'lesson:worked', '#mbody']]) {
  await app.switchTab(event, page); await wait(500);
  const host = () => document.querySelector(sel), before = view.innerHTML, drawn = view.sets, inner = host().innerHTML;
  await click(host, '');
  const stayed = view.sets === drawn && view.innerHTML === before && host().innerHTML === inner;
  await click(host, page === 'lessons' ? 'lesson:start' : event === 'mbld' ? 'practice:memo' : 'lessons');
  out.push([event, page, stayed, view.sets !== drawn]);       // the second click is a real link, so the page is drawn again
}
console.log('RESULT' + JSON.stringify(out));
process.exit(0);
"""


def test_an_exercise_button_does_not_leave_the_lesson():
    if not shutil.which("node"):
        pytest.skip("needs node")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    until = time.monotonic() + 60
    while not server.started and time.monotonic() < until:
        time.sleep(.05)
    env = {**os.environ, "BASE": f"http://127.0.0.1:{port}", "WEB": (ROOT / "web").as_uri(), "STUB": (ROOT / "tests" / "page_stub.mjs").as_uri()}
    try:
        r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", SCRIPT], env=env, capture_output=True, text=True, encoding="utf-8", timeout=100)
    finally:
        server.should_exit = True
        thread.join(20)
    line = next((x for x in r.stdout.splitlines() if x.startswith("RESULT")), None)
    assert line, r.stdout[-2000:] + r.stderr[-2000:]
    import json
    for event, page, stayed, moved in json.loads(line[6:]):
        assert stayed and moved, (event, page)
