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
