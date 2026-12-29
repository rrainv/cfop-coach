"""Speed: what keeps the event libraries and the start of the window quick."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIB = (ROOT / "web/event-lib.js").read_text(encoding="utf-8")


def test_a_redraw_of_a_library_keeps_the_cards_that_did_not_change():
    assert "kept.get(id)?.html !== html" in LIB and "cs.map(card).join" not in LIB
    assert "kept.delete(id); await D.save(" in LIB            # a choice that could not be saved must not stay on the card


def test_the_pictures_of_a_library_are_drawn_once_for_each_view():
    assert "thumbs.clear()" in LIB and "`${c.id} ${view()}`" in LIB


def test_the_window_waits_for_the_server_without_asking_over_http():
    desktop = (ROOT / "desktop.py").read_text(encoding="utf-8")
    assert "server.started" in desktop and "urlopen" not in desktop
