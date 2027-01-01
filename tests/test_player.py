"""The cube on screen turns exactly like the simulator that checks the algs."""
import json, os, random, shutil, subprocess, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest

from app import main
from pipeline.cube import Cube

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def node(code, data):
    script = f"import {{ readFileSync }} from 'node:fs'; const web = process.argv[1]; const data = JSON.parse(readFileSync(0, 'utf8')); {code}"
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web").as_uri()], input=json.dumps(data),
                       capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_every_kind_of_turn_moves_the_same_stickers():
    rng = random.Random(4)
    kinds = [f + m for f in "RLUDFBrludfbMESxyz" for m in ("", "2", "'")]
    algs = kinds + [" ".join(rng.choices(kinds, k=25)) for _ in range(60)] + ["Rw U2' (R U R')3"]
    got = node("const m = await import(web + '/cube3d.js'); console.log(JSON.stringify(data.map(a => m.apply(m.solved(), a).map(String).sort())))", algs)
    for alg, stickers in zip(algs, got):
        want = sorted(",".join(map(str, (*p, *n, c))) for p, n, c in Cube.solved().apply(alg).stickers)
        assert stickers == want, alg


def test_every_oll_and_pll_alg_plays_to_the_end():
    jobs = [[stage, c["id"], c["fixed_setup"], a["pre_auf"], a["alg"], a.get("post_auf") or ""]
            for stage in ("oll", "pll") for c in main.DATA["stages"][stage] for a in c["algs"]]
    ends = node("""const m = await import(web + '/cube3d.js');
        console.log(JSON.stringify(data.map(([s, , setup, pre, alg, post]) => { const p = m.playback(setup, { pre_auf: pre, alg, post_auf: post });
          return m.apply(m.solved(), `${p.setup} ${p.alg}`).map(String).sort(); })))""", jobs)
    for job, stickers in zip(jobs, ends):
        cube = Cube([(tuple(map(int, s.split(",")[:3])), tuple(map(int, s.split(",")[3:6])), s.split(",")[6]) for s in stickers])
        assert cube.is_solved() if job[0] == "pll" else cube.u_layer_solved_below(), job


def test_the_player_starts_from_the_picture_and_shows_the_first_turn():
    """Seen from the picture, the same alg needs its first turn: the player shows it and ends where it ended without."""
    jobs = [[c["fixed_setup"], a] for stage in ("oll", "pll") for c in main.DATA["stages"][stage] for a in c["algs"] if a["pre_auf"]]
    assert len(jobs) > 100
    got = node("""const m = await import(web + '/cube3d.js'), { wholeAlg } = await import(web + '/event-data.js');
        const end = p => m.apply(m.solved(), `${p.setup} ${p.alg}`).map(String).sort().join();
        console.log(JSON.stringify([data.every(([s, a]) => { const p = m.playback(s, a, a.pre_auf); return p.setup === s && p.alg.startsWith(`${a.pre_auf} ${a.alg}`) && end(p) === end(m.playback(s, a)); }),
          wholeAlg({ turn: 'U', alg: 'R2 F', last: 'U2' }), wholeAlg({ turn: '', alg: 'R', last: '' }), wholeAlg({ alg: 'R' })]))""", jobs)
    assert got == [True, "U R2 F U2", "R", "R"]


def test_every_f2l_alg_plays_to_a_solved_slot():
    jobs = [[c["id"], slot, info["setup"], info["turn"][str(i)], c["algs"][i]["alg"]]
            for c in main.DATA["stages"]["f2l"] for slot, info in c["slots"].items() for i in info["algs"]]
    ends = node("""const m = await import(web + '/cube3d.js');
        console.log(JSON.stringify(data.map(([, , setup, pre, alg]) => { const p = m.playback(setup, { pre_auf: pre, alg });
          return m.apply(m.solved(), `${p.setup} ${p.alg}`).map(String).sort(); })))""", jobs)
    for job, stickers in zip(jobs, ends):
        cube = Cube([(tuple(map(int, s.split(",")[:3])), tuple(map(int, s.split(",")[3:6])), s.split(",")[6]) for s in stickers]).held()
        faces = {}
        for p, n, c in cube.stickers:
            if p[1] < 1:                                          # everything below the top layer
                faces.setdefault(n, set()).add(c)
        assert all(len(v) == 1 for v in faces.values()), job
