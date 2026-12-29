"""The name, the logo and the icons."""
import re
import struct
from pathlib import Path

from app import updater
from pipeline import logo

ROOT = Path(__file__).parent.parent
read = lambda p: (ROOT / p).read_text(encoding="utf-8")


def test_the_logo_files_are_what_the_script_draws():
    for name, text in logo.build().items():
        assert read(f"web/{name}") == text, f"run python -m pipeline.logo for {name}"
    assert logo.css(".logo") in read("web/style.css")


def test_the_windows_icon_has_every_size():
    data = (ROOT / "web/icon.ico").read_bytes()
    count = struct.unpack("<HHH", data[:6])[2]
    assert [data[6 + 16 * i] or 256 for i in range(count)] == [16, 20, 24, 32, 48, 64, 128, 256]
    for f in ("build_desktop.ps1", "CFOPCoach.spec"):
        assert "icon.ico" in read(f)


def test_every_menu_entry_has_an_icon():
    icons, page = read("web/icons.css"), read("web/index.html")
    drawn, used = set(re.findall(r"--i-(\w+):url", icons)), set(re.findall(r"--i:var\(--i-(\w+)\)", icons))
    assert used <= drawn
    for tab, sub in re.findall(r'data-tab="(\w+)"(?: data-sub="(\w+)")?', page):
        assert (f"#tabs [data-sub={sub}]" if sub else f"#tabs [data-tab={tab}]") in icons, (tab, sub)
    for event in re.findall(r'data-toggle="(\w+)"', page):
        assert f'[data-toggle="{event}"]' in icons


def test_the_new_name_keeps_what_installed_copies_and_old_backups_need():
    assert "<title>Cubing Atlas</title>" in read("web/index.html")
    assert (updater.ASSET, updater.REPO) == ("CFOPCoach.exe", "rrainv/cfop-coach")          # older copies look for exactly these
    assert "--name CFOPCoach" in read("build_desktop.ps1") and "name='CFOPCoach'" in read("CFOPCoach.spec")
    assert '"CFOPCoach"' in read("pipeline/paths.py")                                       # the folder with everyone's data
    assert "'cfop-coach-backup'" in read("web/settings.js") and "cfop-coach-plan" in read("web/plan.js")
