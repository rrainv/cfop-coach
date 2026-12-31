"""Flow and keyboard checks for the shared front end."""
import pathlib
import shutil
import subprocess

import pytest

WEB = pathlib.Path(__file__).resolve().parent.parent / "web"


def read(name):
    return (WEB / name).read_text(encoding="utf-8")


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_times_never_round_to_sixty_seconds():
    line = read("clock-text.js").split("export const fmt = ", 1)[1].split("\n};", 1)[0]
    script = f"const digitsNow = () => 2, fmt = {line}\n}}; console.log([null, 0, 9994, 59994, 59996, 60000, 62300, 119996].map(x => fmt(x)).join(' '))"
    out = subprocess.run(["node", "-e", script], capture_output=True, text=True, encoding="utf-8", check=True).stdout
    assert out.split() == ["\u2014", "0.00", "9.99", "59.99", "1:00.00", "1:00.00", "1:02.30", "2:00.00"]


def test_space_still_presses_buttons_on_the_timer():
    text = read("timer.js")
    assert "if (!blocked() && !ownSpace(e)) e.preventDefault()" in text


def test_the_first_start_ignores_the_menu_shortcuts():
    text = read("welcome.js")
    assert "capture: true, signal: S.scope.signal" in text


def test_panels_are_named_and_names_work_by_keyboard():
    assert "setAttribute('aria-label'" in read("modal.js")
    assert "matches?.('.ref')" in read("cases.js")
