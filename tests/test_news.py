"""The page "What is new" (web/news.js): which update is told of, and that the newest version has a list."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

from version import VERSION

ROOT = Path(__file__).resolve().parent.parent
TEXT = (ROOT / "web" / "news.js").read_text("utf-8")
VERSIONS = re.findall(r"\['(\d+\.\d+\.\d+)', \[", TEXT)
number = lambda v: tuple(map(int, v.split(".")))


def test_the_newest_version_has_a_list_and_they_are_in_order():
    """A release whose version is not in the list would update people without a word."""
    assert VERSIONS and VERSIONS == sorted(VERSIONS, key=number, reverse=True) and number(VERSIONS[0]) >= number(VERSION)


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_who_is_told_of_an_update():
    code = ("const m = await import(process.argv[1]); const v = ['0.15.0', '0.10.0']; console.log(JSON.stringify(["
            "m.unseen(v, '0.15.0', null, false), m.unseen(v, '0.15.0', '0.9.9', false), m.unseen(v, '0.10.0', '0.9.0', false),"
            "m.unseen(v, '0.15.0', '0.15.0', false), m.unseen(v, '0.10.0', '0.15.0', false), m.unseen(v, '0.15.0', null, true), m.unseen(v, '0.14.0', null, false)]))")
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", code, (ROOT / "web" / "news-rules.js").as_uri()], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == ["0.15.0", "0.15.0", "0.10.0", "", "", "", ""]


def test_every_page_it_opens_exists():
    pages = (ROOT / "web" / "app.js").read_text("utf-8").split("const PAGES = {")[1].split("};")[0]
    for name in set(re.findall(r"(?:to|part)\('(\w+)'", TEXT)):
        assert re.search(rf"\b{name}: ", pages), name
    modes = (ROOT / "web" / "openings.js").read_text("utf-8").split("MODES = [")[1].split("];")[0]
    assert all(f"['{m}'," in modes for m in re.findall(r"cross\('(\w*)'\)", TEXT))
    for event, of in re.findall(r"to\('(\w+)', 'library:(\w+)'\)", TEXT):           # the set it names is in the data
        files = [(ROOT / "data" / f"{event}_{kind}.json").read_text("utf-8") for kind in ("cases", "packs")]
        assert any(re.search(rf'"set": ?"{of}"', f) for f in files), (event, of)
