# Adaptive CFOP Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A verified-data, adaptive CFOP trainer. This plan delivers the verification pipeline, the OLL dataset, the adaptive backend and an OLL-first UI. PLL/F2L/Cross ingestion plugs into the same pipeline.

**Architecture:** `pipeline/` holds a pure-Python sticker-level cube simulator, an alg normalizer, and per-stage verifiers that compile `data/cfop_dataset.json`. `app/` is FastAPI + SQLite (WAL) + `fsrs` serving a vanilla-JS ES-module frontend in `web/`.

**Tech Stack:** Python 3.12 (venv), pytest, FastAPI, uvicorn, fsrs (v6+), SQLite; vanilla JS/HTML/CSS.

**Spec:** `docs/superpowers/specs/2026-12-21-cfop-trainer-design.md` (and the user's MASTER HANDOFF).

## Global Constraints
- No algorithm, setup, scramble or weight enters the dataset without simulator verification.
- No leading `y`, `y'` or `y2` in stored OLL/PLL algs; pre-AUF is stored separately as `U`, `U'` or `U2`.
- OLL: exactly 57 unique canonical 21-bit U-masks; weights sum to 215/216 (+1/216 skip).
- PLL: 21 unique fingerprints; weights sum to 71/72 (+1/72 skip). F2L: 41 cases.
- Zero fake "bad alg" penalties; metrics are STM, QTM, ETM only.
- Input OLL seed: `oll_dataset_57_v4.json`; copy it to `data/seed/` before use. It is untrusted input; read it with `python -I` style loading, never execute from its folder.
- Static batches (`Baseline`, `Batch 1..4`) are only `suggested_tier` metadata.

## Review Focus
- Alg with empty string or only whitespace: normalizer returns an empty move list, not a crash.
- Moves with `2'` or `''` spellings: parsed as the same as `2` and `'`.
- Seed alg whose verified pre-AUF differs from the recorded one: the build fails loudly and names the case id.
- Demoting a case that has no FSRS card yet: a new card is created and the case is queued.
- Importing a v4 backup with unknown case ids: they are skipped and reported, not fatal.

---

### Task 1: Cube simulator
**Files:** Create `pipeline/cube.py`, `tests/test_cube.py`
**Interfaces:** Produces `parse_moves(s: str) -> list[str]` (tokens for `UDLRFB`, wide `rludfb`, slices `MES`, rotations `xyz`, suffix `'`, `2`), `Cube.solved() -> Cube`, `Cube.apply(moves: list[str]) -> Cube`, `Cube.is_solved() -> bool`, `Cube.u_layer_mask() -> str` (21 chars, 1 = yellow facing up/side in the OLL ordering used by the seed's `canonical_mask`).
- [ ] Write failing tests: `R U R' U'` six times returns solved; `M == R L' x'` effect; `r == R M'`; `parse_moves("R2'")` equals `["R2"]`; applying `x` then `x'` is identity.
- [ ] Run `pytest tests/test_cube.py -v`, expect FAIL.
- [ ] Implement a 54-sticker permutation model with face turns, wide moves, slices and rotations.
- [ ] Run tests, expect PASS.

### Task 2: Alg normalizer and metrics
**Files:** Create `pipeline/algs.py`, `tests/test_algs.py`
**Interfaces:** Consumes Task 1. Produces `strip_leading_rotations(alg: str) -> tuple[str, str]` (alg, removed rotations), `stm/qtm/etm(alg: str) -> int`, `slice_equivalents(alg: str) -> list[str]` (`r R'`→`M'`, `r' R`→`M`, `f F'`→`S`, `l' L`→`M'`).
- [ ] Failing tests: `strip_leading_rotations("y2 R U R'")` returns `("R U R'", "y2")`; `stm("R U2 R'") == 4`; `qtm("R U2 R'") == 4`; `slice_equivalents("r' U' r R' U' R U r' U r")` includes the `M'` rewrite from OLL 15; empty string gives `[]`.
- [ ] Run, expect FAIL; implement; run, expect PASS.

### Task 3: OLL verifier
**Files:** Create `pipeline/oll.py`, `tests/test_oll.py`
**Interfaces:** Consumes Tasks 1–2. Produces `canonical_mask(mask: str) -> str` (min over 4 U-rotations), `verify_alg(fixed_setup: str, alg: str, pre_auf: str) -> VerifyResult(ok: bool, exec_mask: str, reason: str)`, `case_weight(case_id: int) -> Fraction` (1/216 per orientation count).
- [ ] Failing tests over the seed: all 57 `canonical_mask` values unique after canonicalising; weights sum to `Fraction(215, 216)`; for every seed alg, `verify_alg` returns ok and its `exec_mask` equals the seed's `exec_mask` (use a parametrized test; report case id on failure).
- [ ] Run, expect FAIL; implement; run, expect PASS. If the seed mask ordering is unclear, derive it from OLL 21 and OLL 27 and document it in the module docstring.

### Task 4: Dataset compiler CLI
**Files:** Create `pipeline/build_dataset.py`, `pipeline/__main__.py`, `data/cfop_dataset.json` (generated), `tests/test_dataset.py`
**Interfaces:** Consumes Task 3. Produces `python -m pipeline.build_dataset --seed data/seed/oll_dataset_57_v4.json --out data/cfop_dataset.json`. Output keeps seed fields and adds `stage: "oll"`, `suggested_tier` (from batch), `qtm`, `etm`, `slice_equivalents`.
- [ ] Failing tests on the generated file: 57 cases, 233 algs, none starting with `y`, every alg `verified: true`, `suggested_tier` present and never used to filter.
- [ ] Run, expect FAIL; implement; run the CLI, then pytest, expect PASS. A failing alg aborts the build with the case id.

### Task 5: Backend (FastAPI + SQLite + FSRS)
**Files:** Create `app/db.py`, `app/queue.py`, `app/main.py`, `tests/test_queue.py`
**Interfaces:** Consumes the dataset. Produces tables `case_state(stage, case_id, status, comfort, active_alg_id, fsrs_json)` and `review_log`; `priority(case, state, now) -> float`; `daily_session(now) -> list[Item]` in the order: overdue reviews, shaky repair, new recommended, warm-up; routes `GET /api/cases`, `PUT /api/cases/{stage}/{id}/status`, `POST /api/review`, `GET /api/session`, `POST /api/import/v4`.
- [ ] Failing tests: demoting a `Baseline` mastered case to `shaky` puts it in `daily_session` without any filter change; shaky outranks unseen at equal probability; unseen cases whose triggers are all comfortable outrank those with none; a confused pair yields an isolation block.
- [ ] Run, expect FAIL; implement with `fsrs.Scheduler`; run, expect PASS.

### Task 6: Frontend (OLL lab)
**Files:** Create `web/index.html`, `web/app.js`, `web/svg.js`, `web/tokens.js`, `web/style.css`
**Interfaces:** Consumes the Task 5 API. Produces a case grid whose whole `<article class="case-card">` opens the modal (`role="button"`, Enter works), child controls call `stopPropagation`, `{{OLL:45}}` and `{{TRIG:sexy}}` token chips with hover popovers showing the user's active alg, and a collapsible trigger legend that dims non-matching chunks.
- [ ] Port the v4 SVG renderer into `web/svg.js` with a memoized cache.
- [ ] Check in the browser: clicking card deadspace opens the modal, clicking Copy does not, hovering a chip shows the popover, legend toggle dims chunks, and tab switch cancels timers.

### Task 7: PLL / F2L ingestion hooks
**Files:** Create `pipeline/ingest.py`, `tests/test_ingest.py`
**Interfaces:** Produces `ingest_file(path: str, stage: str) -> list[RawCase]` for user-supplied exports; PLL verification (12-sticker fingerprint, 71/72) and F2L verification (slot solved, `disturbs_other_slots`).
- [ ] Blocked on the user supplying PLL/F2L exports or approving a fetch. Write the verifier tests against a tiny fixture of known T-perm and F2L case 1 only.

## Self-review
Spec coverage: pipeline, OLL gate, adaptive queue, tokens/popovers, legend and card hitbox are covered. Cross/F2L labs, metronome, cubing.js, Electron and telemetry E[T] come after this plan.
