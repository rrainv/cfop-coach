"""The algs of the first solve name their case in the library; the names and the algs have to agree."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from pipeline.cube import Cube

ROOT = Path(__file__).resolve().parent.parent
CASES = {(s, str(c["id"])): c for s, rows in json.loads((ROOT / "data" / "cfop_dataset.json").read_text(encoding="utf-8"))["stages"].items() for c in rows}


def test_every_alg_solves_the_case_it_names():
    if not shutil.which("node"):
        pytest.skip("needs node")
    code = f"const t = await import('{(ROOT / 'web' / 'route-text.js').as_uri()}'); console.log(JSON.stringify(t.FIRST.flatMap(l => l.cases || []).filter(c => c.lib).map(c => [c.lib, c.alg])))"
    got = json.loads(subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, encoding="utf-8", timeout=60).stdout)
    assert [k for k, _ in got] == ["oll:45", "oll:26", "pll:Ab", "pll:Ua", "pll:Ub", "pll:H", "pll:Z"]
    turns = ["", "U", "U2", "U'"]
    for key, alg in got:
        stage, cid = key.split(":")
        seen = lambda c: {(p, n): x for p, n, x in c.held().stickers}
        library = CASES[stage, cid]["algs"][0]["alg"]
        done = [Cube.solved().apply(f"{_undo(library)} {turn} {alg} {after}") for turn in turns for after in turns]
        goal = seen(Cube.solved())
        assert any(all(seen(c)[loc] == x for loc, x in goal.items() if stage == "pll" or loc[1] == (0, 1, 0) or loc[0][1] < 1) for c in done), key


def _undo(alg):
    return " ".join(m[:-1] if m.endswith("'") else m if m.endswith("2") else m + "'" for m in reversed(alg.split()))
