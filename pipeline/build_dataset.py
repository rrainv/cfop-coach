"""Compile data/cfop_dataset.json. Every alg must pass the simulator or the build aborts."""
from __future__ import annotations

import argparse
import json
from fractions import Fraction
from pathlib import Path

from .algs import etm, move_group, qtm, slice_equivalents, stm
from .cube import Cube
from .ingest import parse_page
from .oll import canonical_mask, case_weight, verify_alg
from .recognition import f2l_text, oll_corner, oll_text, pll_corner, pll_text
from .slots import build_slots
from .pll import _conj, pll_fingerprint, pll_orbit_weight, verify_f2l_alg, verify_pll_alg
from .triggers import chunk_alg

TIER = {"Baseline": 0, "Batch 1": 1, "Batch 2": 2, "Batch 3": 3, "Batch 4": 4}


def _metrics(alg: str) -> dict:
    return {"stm": stm(alg), "qtm": qtm(alg), "etm": etm(alg), "move_group": move_group(alg),
            "slice_equivalents": slice_equivalents(alg)}


def _dedupe(algs: list[str]) -> list[str]:
    seen, out = set(), []
    for a in algs:
        if a not in seen:
            seen.add(a)
            out.append(a)
    return out


def build_oll(seed: dict) -> list[dict]:
    tier_of = {cid: TIER[b] for b, ids in seed["batches"].items() for cid in ids}
    cases = []
    for c in seed["cases"]:
        algs = []
        for a in c["algs"]:
            r = verify_alg(c["fixed_setup"], a["alg"])
            if not r.ok or r.pre_auf != a["pre_auf"] or r.exec_mask != a["exec_mask"]:
                raise SystemExit(f"OLL {c['id']} alg failed verification: {a['alg']} ({r.reason})")
            chunks, trig = chunk_alg(a["alg"])
            algs.append({**a, "verified": True, "has_mid_rotation": any(t in "xyz" for t in a["alg"].split()),
                         **_metrics(a["alg"]), "chunks": a["chunks"] or chunks,
                         "triggers": a["triggers"] or trig})
        w = case_weight(c["canonical_mask"])
        cases.append({**{k: c[k] for k in ("id", "name", "group", "cue", "scdb_url", "fixed_setup",
                                           "canonical_mask", "scrambles")},
                      "stage": "oll", "suggested_tier": tier_of[c["id"]], "weight": c["weight"],
                      "prob": str(w), "prob_label": c["prob_label"], "algs": algs})
    return cases


def add_recognition(oll: list[dict], pll: list[dict], f2l: list[dict]) -> None:
    masks = {c["id"]: c["algs"][0]["exec_mask"] for c in oll}
    for c in oll:
        parts = c["cue"].split(". ", 1)
        c["note"] = parts[1] if len(parts) > 1 else ""        # the memory hook typed into the seed
        for a in c["algs"]:
            a["recog"] = oll_text(c["id"], a["exec_mask"], masks)
            a["best"] = oll_corner(a["exec_mask"])
    for c in pll:
        c["recog"] = pll_text(c["view"], c["bl"])
        c["best"] = pll_corner(c["view"], c["bl"])
    for c in f2l:
        c["recog"] = f2l_text(c["view"], c["bl"])
        c["slots"] = build_slots(c["setup"], c["algs"])


def build_pll(text: str) -> list[dict]:
    out = []
    for rc in parse_page(text):
        algs = []
        for i, a in enumerate(_dedupe(sum(rc.algs.values(), []))):
            r = verify_pll_alg(rc.setup, a)
            if not r.ok:
                raise SystemExit(f"PLL {rc.name} alg failed verification: {a} ({r.reason})")
            chunks, trig = chunk_alg(r.alg)
            algs.append({"alg": r.alg, "source_alg": a, "angle": r.angle, "pre_auf": r.pre_auf,
                         "post_auf": r.post_auf, "verified": True, "is_default": i == 0,
                         "has_mid_rotation": any(t[0] in "xyz" for t in r.alg.split()),
                         "chunks": chunks, "triggers": trig, **_metrics(r.alg)})
        w = pll_orbit_weight(rc.setup)
        d = algs[0]
        state = _conj(rc.setup, d["angle"]).apply(d["pre_auf"] or [])
        out.append({"id": rc.name, "view": state.view27(), "bl": state.back_left(), "name": rc.name, "stage": "pll", "group": rc.subgroup, "setup": rc.setup,
                    "fingerprint": pll_fingerprint(Cube.solved().apply(rc.setup)), "prob": str(w),
                    "weight": int(w * 288 / 4), "scdb_url": f"https://speedcubedb.com/a/3x3/PLL/{rc.name}",
                    "algs": algs})
    return out


def build_f2l(text: str) -> list[dict]:
    out = []
    for n, rc in enumerate(parse_page(text), 1):
        algs = []
        for i, a in enumerate(_dedupe(sum(rc.algs.values(), []))):
            r = verify_f2l_alg(rc.setup, a)
            if not r.ok:
                raise SystemExit(f"F2L {rc.name} alg failed verification: {a} ({r.reason})")
            chunks, trig = chunk_alg(r.alg)
            algs.append({"alg": r.alg, "source_alg": a, "slot_rot": r.angle, "pre_auf": r.pre_auf,
                         "verified": True, "is_default": i == 0, "disturbs_other_slots": [],
                         "has_mid_rotation": any(t[0] in "xyz" for t in r.alg.split()),
                         "chunks": chunks, "triggers": trig, **_metrics(r.alg)})
        d = algs[0]
        base = _conj(rc.setup, d["slot_rot"])
        state = (base.apply(d["pre_auf"]) if d["pre_auf"] else base).without_last_layer()
        out.append({"id": n, "view": state.view27(), "bl": state.back_left(), "name": rc.name, "stage": "f2l", "group": rc.subgroup, "setup": rc.setup,
                    "scdb_url": "https://speedcubedb.com/a/3x3/F2L/" + rc.name.replace(" ", "_"),
                    "algs": algs})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    root = Path(__file__).resolve().parent.parent
    ap.add_argument("--seed", default=str(root / "data/seed/oll_dataset_57_v4.json"))
    ap.add_argument("--pll", default=str(root / "data/raw/pll.html"))
    ap.add_argument("--f2l", default=str(root / "data/raw/f2l.html"))
    ap.add_argument("--out", default=str(root / "data/cfop_dataset.json"))
    a = ap.parse_args()
    seed = json.loads(Path(a.seed).read_text("utf-8"))
    oll = build_oll(seed)
    pll = build_pll(Path(a.pll).read_text("utf-8"))
    f2l = build_f2l(Path(a.f2l).read_text("utf-8"))
    add_recognition(oll, pll, f2l)
    assert len({canonical_mask(c["canonical_mask"]) for c in oll}) == 57
    assert sum(Fraction(c["prob"]) for c in oll) == Fraction(215, 216)
    assert len({c["fingerprint"] for c in pll}) == 21
    assert sum(Fraction(c["prob"]) for c in pll) == Fraction(71, 72)
    assert len(f2l) == 41
    data = {"schema_version": "5.0", "verified_by": "pipeline.cube exact 3D simulator",
            "sources": {"oll": "oll_dataset_57_v4.json", "pll": "speedcubedb.com/a/3x3/PLL (personal local use)",
                        "f2l": "speedcubedb.com/a/3x3/F2L (personal local use)"},
            "batches": seed["batches"], "group_guides": seed["group_guides"],
            "stages": {"oll": oll, "pll": pll, "f2l": f2l}}
    Path(a.out).write_text(json.dumps(data, indent=1), "utf-8")
    n = sum(len(c["algs"]) for s in (oll, pll, f2l) for c in s)
    print(f"wrote {a.out}: OLL {len(oll)} PLL {len(pll)} F2L {len(f2l)} cases, {n} verified algs")


if __name__ == "__main__":
    main()
