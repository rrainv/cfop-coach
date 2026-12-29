"""One part of the page run: a server on its own database, and Node with tests/page_run_<part>.mjs against it.
test_pages_run.py starts all parts at once and sets CFOP_DB for each: python -m tests.page_part drills"""
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

if not os.environ.get("CFOP_DB"):
    sys.exit("set CFOP_DB to a temporary file: this empties the solves")

import uvicorn
from fastapi.testclient import TestClient

from app import main

ROOT = Path(__file__).resolve().parent.parent
EVENTS = ("oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto", "sets")


def first_case(client, event):
    url = "/api/sets/cases?pack=coll" if event == "sets" else f"/api/{event}/cases"
    return client.get(url).json()["cases"][0]["id"]


def run(part: str) -> int:
    with main.con:
        main.con.execute("DELETE FROM solves")
        for event, session, n in (("3x3", "main", 6), ("3x3", "other", 4), ("fto", "main", 3)):
            for i in range(n):
                main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,note,ts) VALUES(?,?,'R U',?,'','','2026-01-01T00:00:00+00:00')", (event, session, 9000 + i))
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    until = time.monotonic() + 60
    while not server.started and time.monotonic() < until:
        time.sleep(.05)
    client = TestClient(main.app)
    drills = {e: first_case(client, e) for e in EVENTS} if part == "drills" else {}
    main.app.state.profiles.unopened = {"name": "<b>Gone</b>", "main": "Main"}           # as after a start that could not open it
    env = {**os.environ, "BASE": f"http://127.0.0.1:{port}", "WEB": (ROOT / "web").as_uri(), "DRILLS": json.dumps(drills)}
    try:
        code = subprocess.run([shutil.which("node"), str(ROOT / "tests" / f"page_run_{part}.mjs")], env=env,
                              timeout=int(os.environ.get("PAGE_RUN_SECONDS", 240))).returncode
    except subprocess.TimeoutExpired:
        print("hangs after the last AT line", flush=True)
        code = 1
    server.should_exit = True
    thread.join(20)
    return code


if __name__ == "__main__":
    sys.exit(run(sys.argv[1]))
