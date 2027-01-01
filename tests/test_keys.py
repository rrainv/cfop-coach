"""Your own keys: what a key means after a change, which keys are refused, and that the pages hear the usual one."""
import json, re
from pathlib import Path

from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

WEB = Path(__file__).resolve().parent.parent / "web"
STUB = """globalThis.sent = []; globalThis.fetch = async (u, o) => { sent.push(o?.body || u); return { ok: true, status: 200, json: async () => ({}) }; };
  const heard = [], listeners = {}, view = { now: {}, querySelector: s => view.now[s] || null };
  globalThis.document = { body: { dispatchEvent: e => heard.push([e.type, e.key, e.code]) }, querySelector: s => s === '#view' ? view : s === '#view [data-ownkeys="page"]' ? view.now['[data-ownkeys]'] || null : null,
    querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {} } };
  globalThis.addEventListener = (t, f) => { listeners[t] = f; }; globalThis.MutationObserver = class { observe() {} };
  globalThis.KeyboardEvent = class { constructor(type, o) { Object.assign(this, { type }, o); } };
  const k = await import(web + '/keys.js'); k.startKeys();
  const press = (key, more = {}) => { let went = true; const e = { type: 'keydown', key, code: '', target: { matches: () => false, dispatchEvent: x => heard.push([x.type, x.key]) }, preventDefault() {}, stopImmediatePropagation() { went = false; }, ...more }; listeners[e.type](e); return went; };
"""


def test_usual_keys_are_left_alone_and_a_chosen_one_takes_the_place_of_the_usual_one():
    got = node(STUB + """view.now = { '#tNew': {} }; const out = [];
      out.push(['2', 'd', 'n', ' ', 'Escape', 'q'].map(x => press(x)), heard.length);
      k.setKey('dnf', 'q'); out.push(press('q'), heard.splice(0), press('d'), heard.splice(0));
      k.setKey('space', 'j'); out.push(press('j'), press('j', { type: 'keyup' }), heard.splice(0), press(' '));
      k.setKey('dnf', null); out.push(press('d'), press('q'));
      console.log(JSON.stringify(out))""", None)
    assert got == [[True] * 6, 0, False, [["keydown", "d"]], False, [], False, False, [["keydown", " ", "Space"], ["keyup", " ", "Space"]], True, True, True]


def test_keys_follow_their_place_on_a_russian_keyboard():
    got = node(STUB + """view.now = { '#tNew': {} }; const out = [press('в', { code: 'KeyD' }), heard.splice(0), press('й', { code: 'KeyQ' })];
      view.now = {}; out.push(press('р', { code: 'KeyH' }), heard.splice(0)); console.log(JSON.stringify(out))""", None)
    assert got == [False, [["keydown", "d"]], True, False, [["keydown", "h"]]]


def test_no_key_is_changed_while_you_type_or_the_clock_runs_or_a_cube_takes_the_keys():
    got = node(STUB + """k.setKey('dnf', 'q'); k.setKey('space', 'j'); const out = [], timer = { '#tNew': {} };
      view.now = timer; out.push(press('q', { target: { matches: () => true } }), press('q', { ctrlKey: true }));
      view.now = { ...timer, '.clock.run': {} }; out.push(press('q'), press('d'), press('j'), heard.splice(0));
      view.now = { ...timer, '[data-ownkeys]': {} }; out.push(press('q'), press('d'));
      console.log(JSON.stringify(out))""", None)
    assert got == [True, True, True, True, False, [["keydown", " ", "Space"]], True, True]


def test_a_key_may_press_a_button_that_has_no_usual_key():
    got = node(STUB + """let clicks = 0; view.now = { '#tNew': {}, '#tPrev': { click() { clicks++; } } }; k.setKey('before', 'b');
      const went = press('b'); press('b', { repeat: true }); press('b', { type: 'keyup' }); console.log(JSON.stringify([went, clicks, heard.length]))""", None)
    assert got == [False, 1, 0]


def test_taken_and_needed_keys_are_refused():
    got = node(STUB + """const r = (id, key) => k.refused(id, key); const out = [r('dnf', 'n'), r('dnf', 'escape'), r('dnf', 'f5'), r('dnf', ' '), r('dnf', '/'), r('dnf', 'h'), r('space', 'h'), r('dnf', 'q'), r('dnf', 'insert')];
      k.setKey('next', 'm'); out.push(r('dnf', 'n'), r('dnf', 'm'), r('help', 'a'), r('dnf', 'a')); console.log(JSON.stringify(out.map(Boolean)))""", None)
    assert got == [True, True, True, True, True, False, True, False, False, False, True, True, False]


def test_every_change_is_saved_and_only_changes_are():
    got = node(STUB + """k.setKey('dnf', 'q'); k.setKey('plus', '2'); k.setKey('peek', ''); k.usualKeys(); console.log(JSON.stringify(sent.map(x => JSON.parse(x))))""", None)
    assert [g["keys"] and json.loads(g["keys"]) for g in got] == [{"dnf": "q"}, {"dnf": "q"}, {"dnf": "q", "peek": ""}, None]


def test_the_usual_keys_are_what_the_timer_listens_to():
    """A usual key in the list which the timer does not know would promise something that never happens."""
    actions = (WEB / "timer-keys.js").read_text("utf-8").split("const actions = {")[1].split("};")[0]
    named = set(re.findall(r"(\w+): ", actions))
    got = node("globalThis.document = { querySelector: () => null }; const k = await import(web + '/keys.js'); console.log(JSON.stringify(Object.values(k.ACTIONS).filter(a => a[0] === 'timer').flatMap(a => a[1])))", None)
    assert set(got) == named
    timer = (WEB / "timer.js").read_text("utf-8") + (WEB / "timer-more.js").read_text("utf-8")
    assert all(x in timer for x in ('id="tPrev"', 'id="tLock"', 'id="tNew"'))
