"""web/stackmat.js reads a Stackmat timer from sound. No timer is at hand here, so the tests make its signal themselves."""
import pytest

from tests.test_player import node

# the sound of one line after the other. o: rate, flip, noise, drift (what a sound card does to a steady level), six digits or five, loud, speed
MAKE = """
const g = await import(web + '/stackmat.js');
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
const line = (state, ms, six) => { const d = `${Math.floor(ms / 60000)}${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}${six ? String(ms % 1000).padStart(3, '0') : String(Math.floor(ms % 1000 / 10)).padStart(2, '0')}`;
  return `${state}${d}${String.fromCharCode(64 + [...d].reduce((a, b) => a + +b, 0))}\\n\\r`; };
function sound(lines, o) {
  const bit = o.rate / 1200 * (o.speed || 1), bits = []; const idle = n => { for (let i = 0; i < n; i++) bits.push(1); };
  idle(40);
  for (const l of lines) { for (const c of l) { bits.push(0); for (let i = 0; i < 8; i++) bits.push(c.charCodeAt(0) >> i & 1); bits.push(1); } idle(24); }
  const out = new Float32Array(Math.floor(bits.length * bit)); let held = 0, was = 0;
  for (let i = 0; i < out.length; i++) {
    const v = (bits[Math.floor(i / bit)] ? 1 : -1) * (o.flip ? -1 : 1) * (o.loud || .5);
    held = o.drift ? (held + v - was) * (1 - o.drift) : v; was = v; out[i] = held + rnd() * (o.noise || 0);
  }
  return out;
}
const hear = (samples, rate) => { const got = []; const d = new g.Decoder(rate, x => got.push([x.state, x.ms])); for (let i = 0; i < samples.length; i += 2048) d.push(samples.slice(i, i + 2048)); return got; };
"""
LINES = [["I", 0], ["A", 0], [" ", 130], [" ", 260], [" ", 12340], ["S", 65430], ["I", 65430]]


def hear(o, lines=LINES):
    return node(MAKE + "console.log(JSON.stringify(hear(sound(data.lines.map(([s, ms]) => line(s, ms, data.o.six)), data.o), data.o.rate)))", {"o": o, "lines": lines})


@pytest.mark.parametrize("rate", [8000, 44100, 48000, 96000])
@pytest.mark.parametrize("flip", [False, True])
@pytest.mark.parametrize("six", [False, True])
def test_every_line_is_read(rate, flip, six):
    got = hear({"rate": rate, "flip": flip, "six": six})
    assert got[-len(LINES) + 1:] == LINES[1:] and len(got) >= len(LINES) - 1            # the first line may pass before the level is known


@pytest.mark.parametrize("o", [{"noise": .15}, {"drift": .003}, {"drift": .003, "noise": .1, "flip": True}, {"loud": .03}, {"speed": 1.015}, {"speed": .985}, {"drift": .01, "noise": .1, "speed": 1.01}])
def test_a_poor_cable_is_still_read(o):
    got = hear({"rate": 48000, "six": True, **o})
    assert got[-len(LINES) + 1:] == LINES[1:], o


def test_noise_and_silence_say_nothing():
    got = node(MAKE + "console.log(JSON.stringify([hear(Float32Array.from({ length: 480000 }, rnd), 48000), hear(new Float32Array(48000), 48000)]))", None)
    assert got == [[], []]


def test_a_line_with_a_wrong_check_or_an_impossible_time_is_dropped():
    got = node(MAKE + "console.log(JSON.stringify(data.map(t => g.readLine(t))))", ["S01234J", "S01234K", "S012345O", "S06100G", "X01234J", "S1234J", ""])
    assert got == [{"state": "S", "ms": 12340}, None, {"state": "S", "ms": 12345}, None, None, None, None]


WATCH = "const out = []; const w = new g.Watch((what, ms) => out.push([what, ms])); for (const [state, ms] of data) w.see({ state, ms }); console.log(JSON.stringify(out))"


def test_a_solve_is_told_once():
    solve = [["I", 0], ["L", 0], ["C", 0], ["A", 0], [" ", 100], [" ", 200], ["L", 300], ["S", 9870], ["S", 9870], ["I", 9870], ["I", 9870], ["I", 0]]
    got = node(MAKE + WATCH, solve)
    assert got == [["reset", 0], ["hands", 0], ["run", 100], ["tick", 200], ["tick", 300], ["stop", 9870], ["reset", 0]] or got[2:] == [["run", 200], ["tick", 300], ["stop", 9870], ["reset", 0]]


def test_a_timer_that_never_sends_s_stops_too():
    got = node(MAKE + WATCH, [["I", 0], [" ", 100], [" ", 200], [" ", 340], [" ", 340], [" ", 340]])
    assert [g for g in got if g[0] == "stop"] == [["stop", 340]]


def test_a_time_that_stood_there_already_is_no_solve():
    """The timer is switched on, or the cable plugged in, with the last time still on the display."""
    assert node(MAKE + WATCH, [["S", 9870], ["S", 9870], ["I", 9870]]) == []


@pytest.mark.parametrize("on", [[0], [1], [0, 1]])
def test_the_timer_may_be_on_either_channel_and_is_heard_once(on):
    got = node(MAKE + """const s = sound(data.lines.map(([a, ms]) => line(a, ms, true)), { rate: 48000 }), still = new Float32Array(s.length), got = [];
      const c = new g.Channels(48000, x => got.push([x.state, x.ms]));
      for (let i = 0; i < s.length; i += 2048) c.push([0, 1].map(k => (data.on.includes(k) ? s : still).slice(i, i + 2048)));
      console.log(JSON.stringify(got))""", {"lines": LINES, "on": on})
    assert got[-len(LINES) + 1:] == LINES[1:] and len(got) <= len(LINES)


def test_soft_edges_are_still_read():
    """A sound card rounds the corners of the signal."""
    got = node(MAKE + """const s = sound(data.map(([a, ms]) => line(a, ms, true)), { rate: 48000, drift: .003, noise: .05 }); let y = 0;
      for (let i = 0; i < s.length; i++) s[i] = y += .35 * (s[i] - y); console.log(JSON.stringify(hear(s, 48000)))""", LINES)
    assert got[-len(LINES) + 1:] == LINES[1:]


# ---- which input: web/mat-input.js with a made-up computer
COMPUTER = """
const wait = ms => new Promise(r => setTimeout(r, ms)), keep = new Map(), says = [], told = [];
await import('./tests/page_stub.mjs');
const { store } = await import(web + '/store.js');
let list = data.inputs.map(x => ({ ...x })), open = 0, most = 0; const heard = new Set();
const fail = name => Object.assign(new Error(name), { name });
const md = { list: null, addEventListener(_, f) { md.list = f; }, removeEventListener() { md.list = null; },
  enumerateDevices: async () => list.map(x => ({ kind: 'audioinput', deviceId: x.id, label: x.name })),
  async getUserMedia({ audio }) {
    const id = audio.deviceId?.exact, x = id ? list.find(d => d.id === id) : list[0];
    if (!list.length) throw fail('NotFoundError'); if (!x) throw fail('OverconstrainedError'); await wait(x.slow || 0); if (x.busy) throw fail('NotReadableError');
    open++; most = Math.max(most, open); let on = true; const track = { get readyState() { return on ? 'live' : 'ended'; }, stop() { if (on) { on = false; open--; } } };
    return { x, getTracks: () => [track] }; } };
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: md }, configurable: true });
const s = await import(web + '/stackmat.js');
globalThis.AudioContext = class { constructor() { this.sampleRate = 48000; this.state = 'running'; this.audioWorklet = { addModule: async () => {} }; this.destination = {}; }
  createGain() { return { gain: {}, connect: x => x }; } createMediaStreamSource(st) { return { connect: n => { n.x = st.x; heard.add(n); return n; } }; } async close() {} async resume() {} };
globalThis.AudioWorkletNode = class { constructor() { this.port = { onmessage: null }; } connect(x) { return x; } };
/** The timer on this input says a line. */
const send = async (id, a, ms) => { const wave = sound([line(a, ms, true)], { rate: 48000 });
  for (const n of heard) if (n.x.id === id) for (let i = 0; i < wave.length; i += 2048) n.port.onmessage?.({ data: [wave.slice(i, i + 2048)] }); };
const { matFor } = await import(web + '/mat-input.js');
store.setItem('timeBy', 'mat'); store.setItem('stackmat', JSON.stringify(data.saved));
const on = Object.fromEntries(['run', 'stop', 'hands', 'reset'].map(k => [k, ms => told.push([k, ms])]));
const start = () => matFor(on, t => says.push(t)), now = () => JSON.parse(store.getItem('stackmat'));
const end = x => { console.log(JSON.stringify(x)); process.exit(0); };
"""
AUTO = {"id": "auto", "name": ""}
MICS = [{"id": "a", "name": "Laptop"}, {"id": "b", "name": "Adapter"}]


def test_the_search_goes_on_when_the_usual_input_is_taken():
    got = node(MAKE + COMPUTER + "start(); await wait(50); await send('b', 'S', 4120); await wait(1100); end([now(), open])", {"saved": AUTO, "inputs": [{**MICS[0], "busy": True}, MICS[1]]})
    assert got == [{"id": "b", "name": "Adapter", "by": "search"}, 1]


def test_an_input_from_an_older_version_is_searched_for_and_one_you_chose_is_not():
    js = MAKE + COMPUTER + "start(); await wait(50); const n = open; await send('b', 'S', 4120); await wait(1100); end([now().id, n])"
    assert node(js, {"saved": MICS[0], "inputs": MICS}) == ["b", 2]
    assert node(js, {"saved": {**MICS[0], "by": "you"}, "inputs": MICS}) == ["a", 1]


def test_an_adapter_put_in_during_the_search_is_heard():
    got = node(MAKE + COMPUTER + """start(); await wait(50); const before = open; md.list(); await wait(500); const same = [...heard].length;
      list.push({ id: 'b', name: 'Adapter' }); md.list(); md.list(); await wait(500); await send('b', 'S', 4120); await wait(1100); end([before, same, now().id, open])""", {"saved": AUTO, "inputs": MICS[:1]})
    assert got == [1, 1, "b", 1]


def test_the_input_it_was_found_on_is_gone():
    got = node(MAKE + COMPUTER + "start(); await wait(80); await send('b', 'S', 4120); await wait(1100); end([now().id, open])", {"saved": {"id": "x", "name": "Old adapter", "by": "search"}, "inputs": MICS})
    assert got == ["b", 1]


def test_opening_again_while_an_input_is_slow_gives_one_clock():
    """Two at once would hear every line twice, and the same time twice is the end of a solve."""
    got = node(MAKE + COMPUTER + """const m = start(); await wait(10); m.open(); await wait(700);
      await send('b', 'I', 0); await send('b', ' ', 1230); await send('b', ' ', 2340); const n = open; m.destroy(); await send('b', 'S', 9990); await wait(20); end([told, n, open])""",
               {"saved": {**MICS[1], "by": "you"}, "inputs": [MICS[0], {**MICS[1], "slow": 200}]})
    assert [t for t in got[0] if t[0] == "stop"] == [] and got[1:] == [1, 0]
