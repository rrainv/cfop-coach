"""How lessons and the glossary are laid out, what the timer asks of you, and the picture under the timer."""
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
PAGE = """globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.addEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.window = globalThis;
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {}, style: {} }, body: {} }; """


def test_every_word_has_a_topic_and_a_picture_and_can_be_found():
    words, topics, pics, found = node(PAGE + """
        const g = await import(web + '/glossary.js'), p = await import(web + '/words-page.js'), v = await import(web + '/word-pictures.js');
        console.log(JSON.stringify([g.WORDS, p.TOPICS, Object.fromEntries(Object.entries(v.PICTURES).map(([k, f]) => [k, f()])),
          [p.fits('auf', 'last TURN'), p.fits('auf', 'zebra'), p.fits('oll', '')]])); process.exit(0)""", None)
    placed = [w for _, ids in topics for w in ids]
    assert sorted(placed) == sorted(words) and len(placed) == len(set(placed))
    assert set(pics) == set(words) and not any("undefined" in p or "NaN" in p for p in pics.values())
    assert found == [True, False, True]
    text = " ".join(x for w in words.values() for x in w)
    assert not re.search("[\u2013\u2014!]", text) and all(len(w) == 4 and w[1].endswith(".") for w in words.values())


def test_the_list_on_top_of_a_lesson_names_the_parts_below_it():
    top, alone, parts = node(PAGE + """
        const m = await import(web + '/lesson-parts.js'), l = { text: ['A <b>', ['one', 'two']], cases: [{ t: 'First & last' }], slips: ['Undo it.'], doit: [['x', 'Open', 'Why']] };
        console.log(JSON.stringify([m.introHtml(l), m.introHtml({ text: ['Only text'] }), m.partsHtml(l)])); process.exit(0)""", None)
    names = re.findall(r'data-jump="([^"]*)"', top)
    assert names == ["First &amp; last"] + re.findall(r"<h2>([^<]*)</h2>", parts)
    assert "A &lt;b&gt;" in top and "<nav" not in alone
    assert re.search(r'<button class="doit" data-go="x"><b>Open</b><span>Why</span></button>', parts)


def test_a_blindfolded_solve_is_timed_like_any_other_until_you_ask_for_steps():
    off, on, other = node(PAGE + """
        const m = await import(web + '/steps.js'), with_ = o => ({ getItem: k => o[k] ?? null });
        const ev = ['3bld', '4bld', '5bld'];
        console.log(JSON.stringify([ev.map(e => m.timerSteps(with_({}), e)), ev.map(e => m.timerSteps(with_({ [`steps:${e}`]: 'memo' }), e)),
          ['3x3', '2x2', '4x4', 'pyra'].map(e => m.timerSteps(with_({}), e, 'main'))])); process.exit(0)""", None)
    assert off == [None] * 3 and other == [None] * 4
    assert all(len(x["names"]) == 2 and "kind" not in x for x in on)                       # saved as it always was


@pytest.mark.parametrize("event, path, scramble", [("2x2", "two", "R U2 F'"), ("pyra", "pyra", "R L' U b"), ("skewb", "skewb", "R L' U B")])
def test_the_picture_comes_without_solving_and_shows_what_the_solver_was_given(event, path, scramble):
    with TestClient(main.app) as c:
        quick = c.get("/api/tools/net", params={"event": event, "scramble": scramble})
        assert quick.status_code == 200
        slow = c.post(f"/api/{path}/solve", json={"scramble": scramble, "notation": "wca"})
        assert slow.status_code == 200 and slow.json()["net"] == quick.json()
        assert c.get("/api/tools/net", params={"event": event, "scramble": "nonsense"}).status_code in (400, 422)
        assert c.get("/api/tools/net", params={"event": "3x3", "scramble": "R"}).status_code == 404
        start = c.get("/api/tools/net", params={"event": event, "scramble": " "})             # before the first move: one colour a side
        assert start.status_code == 200 and all(len(set(v)) == 1 for v in start.json().values())


def test_only_what_is_under_the_title_moves_when_a_page_comes_in():
    got = node(PAGE + """
        const el = (cls, kids = []) => ({ cls, children: kids, firstElementChild: kids[0], matches: s => s.split(',').some(x => cls === x.slice(1)) });
        const { moving } = await import(web + '/motion.js');
        console.log(JSON.stringify([moving(el('', [el('page', [el('head'), el('panel'), el('gstep')])])), moving(el('', [el('bar'), el('grid')])), moving(el('', [el('page', [el('head')])]))].map(l => l.map(x => x.cls)))); process.exit(0)""", None)
    assert got == [["panel", "gstep"], ["grid"], []]


def test_a_late_picture_of_an_older_scramble_is_thrown_away():
    """Next scramble pressed quickly used to leave the picture of whichever answer came last."""
    got = node(PAGE + """
        const box = () => ({ children: [], innerHTML: '', replaceChildren(...k) { this.children = k; }, get firstChild() { return this.children[0]; }, querySelectorAll: () => [], animate() {}, addEventListener() {}, classList: { toggle() {}, add() {}, remove() {} }, dataset: {}, style: {} });
        document.createElement = box; const body = box(), host = { ...box(), querySelector: () => body };
        const m = await import(web + '/tools.js'); const waits = [];
        m.TOOLS.picture.render = (el, cur) => new Promise(ok => waits.push(() => { el.innerHTML = cur.scramble; ok(); }));
        const t = m.mountTools(host, '2x2', ['picture']); t.update('old'); t.update('new');
        await 0; waits[1]?.(); await new Promise(r => setTimeout(r, 5)); waits[0]?.(); await new Promise(r => setTimeout(r, 5));
        console.log(JSON.stringify([Object.keys(t), waits.length, body.children[0]?.innerHTML ?? null])); process.exit(0)""", None)
    assert got[1:] == [2, "new"], got


def test_the_marker_and_the_cards_have_no_rule_of_their_own_twice():
    css = (WEB / "style.css").read_text("utf-8")
    assert len(re.findall(r"\n\.gstep\{", css)) == 1 and ".wslip{border-top" not in css
