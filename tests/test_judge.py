"""The judge trainer (web/judge-rules.js): the answers follow from the angles, and no question is unfair or broken."""
import json
import subprocess
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"


def node(body: str):
    code = f"import * as J from {json.dumps((WEB / 'judge-rules.js').as_uri())}; import * as C from {json.dumps((WEB / 'cube3d.js').as_uri())};\n{body}"
    r = subprocess.run(["node", "--input-type=module"], input=code, capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_moves_left_by_the_angles():
    got = node("""const m = (...a) => J.movesLeft(a); console.log(JSON.stringify([m(0, 0, 0), m(0, 0, 45), m(0, 0, 46), m(0, 0, -90), m(0, 0, 180), m(0, 0, 350), m(60, 0, 60), m(0, 60, 0), m(60, 60, 60), m(0, 60, 60), m(20, 0, -70), m(-30, 0, 30)]))""")
    assert got == [0, 0, 1, 1, 1, 0, 2, 2, 0, 1, 1, 0]


def test_every_kind_has_its_answer_and_keeps_away_from_the_limit():
    got = node("""const want = { little: 'ok', straight: 'ok', both: 'ok', far: '+2', quarter: '+2', half: '+2', mixed: '+2', two: 'DNF', slice: 'DNF', turns: 'DNF' }, bad = [], seen = new Set();
      for (let i = 0; i < 300; i++) for (const q of J.deal('cubes')) { const c = q.cube; seen.add(c.kind); const d = [Math.abs(c.angles[0] - c.angles[1]), Math.abs(c.angles[2] - c.angles[1])];
        if (c.right !== want[c.kind] || q.right !== J.SAY[c.right] || q.options.length !== 3 || d.some(x => x > 38 && x < 52)) bad.push(c);
        if (c.turns && C.isSolved(C.apply(C.solved(), c.turns))) bad.push(c); }
      console.log(JSON.stringify([bad.length, seen.size, Object.keys(want).length]));""")
    assert got == [0, 10, 10]


def test_every_question_has_one_right_answer_among_three():
    got = node("""const bad = J.CASES.filter(([t, o, w, r]) => !t || o.length !== 3 || new Set(o).size !== 3 || !w || !r).length, rounds = Array.from({ length: 200 }, () => J.deal('rules'));
      const all = rounds.flat(), places = [0, 0, 0]; all.forEach(q => places[q.options.indexOf(q.right)]++);
      console.log(JSON.stringify([bad, rounds.every(r => r.length === J.ROUND && new Set(r.map(q => q.text)).size === J.ROUND), new Set(all.map(q => q.text)).size === J.CASES.length, Math.min(...places) / all.length]));""")
    assert got[:3] == [0, True, True] and got[3] > 0.28
