"""When the app loses its own server it says so and recovers; it never just ignores a click."""
import os, re, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import main
from tests.test_player import node, pytestmark  # noqa: F401

WEB = Path(main.ROOT) / "web"


def test_every_request_goes_through_the_watched_one():
    raw = [f.name for f in WEB.glob("*.js") if f.name != "net.js" and re.search(r"(?<![\w.])fetch\(", f.read_text(encoding="utf-8"))]
    assert raw == []


def test_a_lost_server_is_reported_once_and_its_return_too():
    got = node("""
      const seen = []; let up = false, calls = 0;
      globalThis.fetch = async () => { calls++; if (!up) throw new TypeError('Failed to fetch'); return { ok: true }; };
      const net = await import(web + '/net.js');
      net.onConnection(ok => seen.push(ok), 20);
      const errors = [];
      for (let i = 0; i < 3; i++) await net.request('/x').catch(e => errors.push(e.name));
      const whileDown = net.connected();
      up = true; await new Promise(r => setTimeout(r, 120));
      const after = calls; await new Promise(r => setTimeout(r, 80));
      console.log(JSON.stringify({ seen, errors, whileDown, now: net.connected(), stopped: calls === after }));""", None)
    assert got == {"seen": [False, True], "errors": ["TypeError"] * 3, "whileDown": False, "now": True, "stopped": True}


def test_a_cancelled_or_refused_request_is_not_a_lost_server():
    got = node("""
      const seen = [], net = await import(web + '/net.js'); net.onConnection(ok => seen.push(ok), 20);
      globalThis.fetch = async () => { throw new DOMException('stop', 'AbortError'); }; await net.request('/x').catch(() => 0);
      globalThis.fetch = async () => ({ ok: false, status: 404 }); await net.request('/x');
      console.log(JSON.stringify(seen));""", None)
    assert got == []


def test_the_browser_always_checks_for_newer_files():
    c = TestClient(main.app)
    for path in ("/", "/app.js", "/style.css"):
        assert c.get(path).headers.get("cache-control") == "no-cache", path
