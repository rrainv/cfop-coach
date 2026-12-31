"""Desktop shell: runs the FastAPI app on a private localhost port inside a native WebView2 window."""
import os
import socket
import sys
import threading
import time

os.environ.setdefault("CFOP_DESKTOP", "1")


def _unblock_downloaded_files() -> None:
    """A zip downloaded from the internet marks every file 'from the internet' (Zone.Identifier); .NET then refuses to load
    pythonnet's DLL and the window never opens. Clear the mark on our own files before importing the window library."""
    base = getattr(sys, "_MEIPASS", None)          # the app's own bundled files only (never the folder the exe sits in)
    if os.name != "nt" or not getattr(sys, "frozen", False) or not base:
        return
    for root, _dirs, files in os.walk(base):
        for f in files:
            try:
                os.remove(os.path.join(root, f) + ":Zone.Identifier")
            except OSError:
                pass


_unblock_downloaded_files()

if "--build-tables" in sys.argv:           # a version up to 0.14.0 asked for this; nothing has to be built any more
    sys.exit(0)

import uvicorn
import webview

from app import updater
from app.main import app
from pipeline import randstate
from pipeline.paths import user_dir
from winchrome import Chrome
from winmemory import load_window, save_window


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> None:
    port = free_port()
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
    serving = threading.Thread(target=server.run, daemon=True)
    serving.start()
    url = f"http://127.0.0.1:{port}/"
    # wait until it listens. Asking over HTTP instead costs half a second here: Windows is slow to refuse a connection
    until = time.monotonic() + 60
    while not server.started and serving.is_alive() and time.monotonic() < until:
        time.sleep(0.01)
    smoke = "--smoke" in sys.argv
    webview.settings["ALLOW_DOWNLOADS"] = True     # otherwise "Download backup" silently does nothing
    chrome = Chrome()
    last = load_window()
    win = webview.create_window("Cubing Atlas", url, width=last["width"], height=last["height"], maximized=last["maximized"], min_size=(900, 600),
                                js_api=chrome, background_color="#222224")
    chrome.attach(win)
    win.events.shown += chrome.install
    if not smoke:
        win.events.closing += lambda: save_window(chrome)

    def restart():                              # start the freshly installed exe, then close this one
        updater.relaunch()
        win.destroy()

    app.state.restart = restart
    updater.cleanup_old()
    threading.Thread(target=randstate.tidy, args=(user_dir(),), daemon=True).start()   # 70 MB of tables that older versions kept

    def smoke_test():
        win.events.loaded.wait(90)                  # evaluate_js gives up after 20 seconds, too soon on a busy machine
        for _ in range(60):                         # a first launch after an update can be slow
            time.sleep(0.5)
            if win.evaluate_js("document.querySelectorAll('.case-card, #view h1, dialog[open]').length"):       # a new user starts with the welcome
                break
        out = f"title={win.evaluate_js('document.title')} cards={win.evaluate_js(chr(100)+'ocument.querySelectorAll(\'.case-card\').length')}"
        out += f" shows={win.evaluate_js(chr(40)+'document.querySelector("dialog[open]") || document.getElementById("view")).innerText.slice(0, 60)')!r}"
        titlebar = win.evaluate_js("!document.getElementById('titlebar').hidden")
        out += f" titlebar={titlebar} chrome={bool(chrome._old)} version={updater.VERSION}"
        if os.environ.get("CFOP_SMOKE_UPDATE"):          # exercises a real check + install, without restarting
            try:
                info = updater.check()
                out += f" latest={info['latest']} newer={info['newer']}"
                if info["newer"]:
                    out += f" installed={updater.install()['ready']}"
            except updater.UpdateError as e:
                out += f" update_error={e}"
        if os.environ.get("CFOP_SMOKE_RESTART") and updater.state["ready"]:
            open(os.environ["CFOP_SMOKE_OUT"], "w").write(out + " restarting")
            app.state.restart()
            return
        print("SMOKE", out)
        if os.environ.get("CFOP_SMOKE_OUT"):          # windowed exe has no console
            open(os.environ["CFOP_SMOKE_OUT"], "w").write(out)
        win.destroy()

    webview.start(smoke_test if smoke else None)   # blocks until the window closes
    server.should_exit = True
    time.sleep(0.3)


if __name__ == "__main__":
    main()
