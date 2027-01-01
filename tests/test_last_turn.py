"""The last turn after a PLL (web/last-turn-rules.js): what the page says to look at is right for every PLL alg of the library."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def node(body: str):
    code = f"""import * as L from {json.dumps((ROOT / 'web/last-turn-rules.js').as_uri())}; import * as C from {json.dumps((ROOT / 'web/cube3d.js').as_uri())}; import fs from 'node:fs';
      const pll = JSON.parse(fs.readFileSync({json.dumps(str(ROOT / 'data/cfop_dataset.json'))}, 'utf8')).stages.pll; {body}"""
    r = subprocess.run(["node", "--input-type=module"], input=code, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_one_sticker_gives_the_last_turn_of_every_alg():
    got = node("""const out = { n: 0, bad: [], stay: 0 };
      for (const c of pll) for (const a of c.algs) {
        const setup = `${c.fixed_setup} ${a.pre_auf || ''}`, look = L.anchor(setup, a.alg); out.n++; out.stay += look.to === look.side;
        for (let last = 0; last < 4; last++) for (let colour = 0; colour < 4; colour++) {
          const state = L.position(setup, { last, colour }), right = L.answers(state, a.alg).filter(x => x[0] === 0).map(x => x[1]), why = L.because(state, look);
          const end = C.isSolved(C.apply(state, L.whole(state, a.alg, 0, why.turns)));
          if (right.length !== 1 || right[0] !== why.turns || !end) out.bad.push([c.id, a.alg, last, colour]);
        } }
      console.log(JSON.stringify(out));""")
    assert got["n"] > 80 and got["bad"] == [] and got["stay"] > got["n"] * 0.9


def test_from_any_angle_every_way_that_finishes_is_an_answer():
    got = node("""const out = {}; let k = 0; const rnd = () => (k++ * 7 % 11) / 11;
      for (const c of pll) { const a = c.algs[0], setup = `${c.fixed_setup} ${a.pre_auf || ''}`; let n = new Set(), ok = true;
        for (let i = 0; i < 12; i++) { const q = L.question(setup, a.alg, true, rnd); n.add(q.answers.length); ok &&= q.view.length === 27 && q.answers.every(([f, l]) => C.isSolved(C.apply(q.state, L.whole(q.state, a.alg, f, l)))); }
        out[c.id] = [[...n], ok]; }
      console.log(JSON.stringify(out));""")
    assert all(ok and len(n) == 1 for n, ok in got.values())
    assert {k: n[0] for k, (n, _) in got.items() if n[0] > 1} == {"H": 4, "E": 2, "Z": 2, "Na": 4, "Nb": 4}       # the cases that look the same from more than one side


def test_the_words():
    got = node("""console.log(JSON.stringify([L.fact({ side: 0, at: 1, to: 0 }), L.fact({ side: 3, at: 0, to: 2 }), L.because(L.position(''), { side: 0, at: 1, to: 0 }), L.because(L.position('U'), { side: 0, at: 1, to: 0 })]))""")
    assert got[0] == ["Look at the middle sticker of the top layer in front.", "Your alg leaves it on that side."]
    assert got[1] == ["Look at the left sticker of the top layer on the right side.", "Your alg takes it to the back."]
    assert got[2]["turns"] == 0 and "no turn at the end" in got[2]["says"]
    assert got[3]["turns"] == 3 and got[3]["says"] == "Its own colour is on the right side, and from the front that is U'."


def test_an_own_alg_has_its_last_turn_on_the_yellow_side():
    """A U at the end of an alg that leaves the cube tilted turns another side: that is no PLL alg."""
    from pipeline.pll import verify_pll_alg
    aa = next(c for c in json.loads((ROOT / "data/cfop_dataset.json").read_text("utf-8"))["stages"]["pll"] if c["id"] == "Aa")
    tilted = "x L2 D2 L' U' L D2 L' U L'"
    assert verify_pll_alg(aa["setup"], tilted).ok and verify_pll_alg(aa["setup"], tilted + " x'").ok
    assert not verify_pll_alg(aa["setup"], tilted + " U").ok and verify_pll_alg(aa["setup"], tilted + " x' U").ok
    assert node(f"""const c = pll.find(c => c.id === 'Aa'); console.log(JSON.stringify([L.solves(c.fixed_setup, "{tilted} U"), c.algs.every(a => L.solves(`${{c.fixed_setup}} ${{a.pre_auf || ''}}`, a.alg))]))""") == [False, True]
