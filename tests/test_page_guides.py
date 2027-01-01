"""The guides of the pages: what they point at is on the page they belong to, and what you choose about Atlas is kept."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parent.parent / "web"
SOURCE = (WEB / "page-steps.js").read_text(encoding="utf-8")
ALL = {p.name: p.read_text(encoding="utf-8") for p in WEB.glob("*.js") if p.name not in ("page-guides.js", "page-steps.js")}
ALL["index.html"] = (WEB / "index.html").read_text(encoding="utf-8")
PAGES = "\n".join(ALL.values())
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def targets():
    return {t for group in re.findall(r"step\('\w+', '\w+', \[(.*?)\], '", SOURCE) for t in re.findall(r"'([^']+)'", group)}


def test_everything_a_guide_points_at_is_somewhere_in_the_app():
    found = targets()
    assert len(found) >= 70, found
    for t in found:
        for part in re.findall(r"#([\w-]+)|\.([\w-]+)|\[([\w-]+)", t):
            i, c, a = part
            if i:
                assert re.search(rf"id=\"{i}\"|id: '{i}'|'{i}'", PAGES), t
            elif c:
                assert re.search(rf"class=\"[^\"]*(?<![\w-]){c}(?![\w-])|' {c}'", PAGES), t
            else:
                assert a in PAGES, t


def test_each_guide_belongs_to_a_page_with_that_heading():
    menu = set(re.findall(r"(?:^|[{,]) *(\w+): (?:\(\) =>|plain|event|big|from|bigBlind)", ALL["app.js"].split("const PAGES = {")[1].split("};")[0], re.M)) | {"pll", "f2l"}
    blocks = re.findall(r"^  (\w+): \{ tab: '(\w+)'(?:, tabs: \[([^\]]*)\])?, titles: \[([^\]]*)\],(?: when: crossOn\('\w*'\),)?(?: open: .*?,)? name: '([^']+)', about: '([^']+)'", SOURCE, re.M)
    ids = [b[0] for b in blocks]
    assert len(ids) == len(re.findall(r"^  \w+: \{ tab: ", SOURCE, re.M)) >= 31
    grouped = re.findall(r"'(\w+)'", "".join(re.findall(r"^  \['[^']+', \[(.*?)\]\],$", SOURCE.split("PAGE_GROUPS = [")[1], re.M)))
    assert sorted(grouped) == sorted(ids), "every guide stands in the list once"
    for _, tab, tabs, titles, _, _ in blocks:
        assert {tab, *re.findall(r"\w+", tabs)} <= menu | {"oll"}, tab
        for title in re.findall(r"'([^']+)'", titles):
            assert title in ("OLL", "PLL", "F2L", "OLL lookalikes", "PLL lookalikes", "Blindfolded: letter pairs", "3x3 levels") or re.search(rf"head\('{title}'", PAGES), title


def test_the_words_are_plain():
    for name in ("page-guides.js", "page-steps.js", "features.js", "guide-list.js", "atlas-prefs.js"):
        assert not re.search(r"[\u2013\u2014]", (WEB / name).read_text(encoding="utf-8")), name
    said = re.findall(r"'([A-Z][^']+[.?])'", SOURCE)
    assert len(said) > 90 and not any("!" in s for s in said)


@needs_node
def test_he_stops_offering_after_being_passed_over_twice_and_starts_again_when_asked():
    code = """const { store } = await import(process.argv[1] + '/store.js'), p = await import(process.argv[1] + '/atlas-prefs.js');
        const out = [[p.offers(), p.shown(), p.slowly()]]; p.answered(false); out.push(p.offers()); p.answered(true); p.answered(false); out.push(p.offers());
        p.answered(false); out.push(p.offers()); p.setOffers(true); out.push(p.offers()); p.answered(false); out.push(p.offers());
        store.setItem('atlasShow', 'words'); store.setItem('atlasPace', 'words'); out.push([p.shown(), p.slowly()]); console.log(JSON.stringify(out)); process.exit(0);"""
    code = "globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });" + code
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", code, WEB.as_uri()], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [[True, True, False], True, True, False, True, True, [False, True]]
