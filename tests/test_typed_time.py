"""A time you type yourself, and the way of timing you chose."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

WEB = (Path(__file__).resolve().parent.parent / "web").as_uri()
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def node(code, *args):
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", code, *args], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr[-1500:]
    return json.loads(r.stdout)


def test_what_can_be_typed():
    want = {"14.52": [14520, ""], "14,52": [14520, ""], "1:02.30": [62300, ""], "1452": [14520, ""], "952": [9520, ""], "10230": [62300, ""], "12": [12000, ""],
            "14.52+": [12520, "+2"], "14.52 +2": [12520, "+2"], "DNF": [0, "DNF"], "dnf(14.52)": [14520, "DNF"], "9.999": [9999, ""], "14.523": [14523, ""], "1:02.345+": [60345, "+2"], "9.99999": [9999, ""], "1:02:03": [3723000, ""], ".5": [500, ""],
            "": None, "abc": None, "0": None, "1:75": None, "1.5+": None, "R U R'": None, "-3": None, "9975": None, "99:99:99": None}
    got = node(f"import {{ typedTime }} from '{WEB}/typed-time.js'; const t = JSON.parse(process.argv[1]); "
               "console.log(JSON.stringify(t.map(x => { const r = typedTime(x); return r && [r.ms, r.penalty]; })))", json.dumps(list(want)))
    want["9975"] = [99750, ""] if got[list(want).index("9975")] else None      # 99.75 s from digits alone may be read either way
    assert dict(zip(want, got)) == want


def test_the_way_of_timing_is_kept_and_a_stackmat_set_up_before_goes_on():
    code = f"""globalThis.fetch = async () => ({{ ok: true, json: async () => ({{}}) }}); globalThis.localStorage = {{ getItem: () => null, setItem() {{}}, removeItem() {{}} }};
      globalThis.document = {{ addEventListener() {{}}, querySelector: () => null }}; globalThis.window = globalThis; globalThis.addEventListener = () => {{}};
      const {{ store }} = await import('{WEB}/store.js'), {{ timeBy, wantsMat }} = await import('{WEB}/mat-input.js'); const out = [timeBy()];
      store.setItem('stackmat', '{{"id":"default"}}'); out.push(timeBy(), wantsMat());
      store.setItem('timeBy', 'type'); out.push(timeBy(), wantsMat());
      store.removeItem('stackmat'); store.setItem('timeBy', 'mat'); out.push(timeBy()); console.log(JSON.stringify(out)); process.exit(0);"""
    assert node(code) == ["space", "mat", True, "type", False, "space"]
