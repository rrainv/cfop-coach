# Adaptive Full-CFOP Trainer: Design (approved 2026-12-21)

## Intent
An offline, desktop-style adaptive coach for Cross, F2L, OLL and PLL. It decides what to review, fix and learn next from user state and telemetry. It is not a static alg sheet.

## Goals
- Every alg, setup, scramble and probability weight comes from ingestion plus exact 3D simulator verification. No hand-typed or unverified move strings.
- Rotation-free algs (no leading y), with explicit pre-AUF.
- Adaptive queue: demoting or flagging a case re-injects it immediately. Priority = ROI + shaky boost + prerequisite readiness + confusion pressure.
- FSRS scheduling, SQLite persistence, v4 backup import.
- Dense, flat, keyboard-first UI based on the v4 look (dark/light, monospace algs, cached SVGs).

## Non-goals (for now)
Electron/Tauri packaging, live Kociemba two-phase solver, cubing.js 3D player, Cross+1 and metronome F2L drills. They come in later sprints.

## Anti-goals
Shipping any alg the simulator has not verified. Fake "bad alg" penalties. Cases trapped in a static batch.

## Constraints
- Machine has Python 3.12 and Node, but no fastapi or fsrs, so they get installed in a venv.
- Source data for PLL and F2L must be provided by the user, or fetched only from sources that allow it. The OLL seed is `oll_dataset_57_v4.json`.
- Scratch workspace, not a git repo.

## Approaches considered
1. **Pipeline-first (chosen):** a Python simulator and pytest gate produce a verified `cfop_dataset.json`. A FastAPI and vanilla JS app consumes it. This puts correctness first and matches the spec.
2. UI-first: extend the v4 HTML in place. Quick, but it keeps localStorage and no FSRS, and it doesn't verify PLL or F2L.
3. Pure-JS everything: one simulator, no Python. Rejected because the spec asks for FastAPI, SQLite and fsrs.

## Decided by the user
Go ahead with the design as proposed. Make plan changes freely while keeping the core idea. Borrow design direction from v4 and similar projects. They will fix what they dislike afterwards.

## Left to the builder (my calls)
- Sprint 1 = simulator + OLL verification (57 masks, 215/216, no y, F2L intact) + dataset compile. PLL (21 fingerprints, 71/72) and F2L (41) are built into the same pipeline as soon as source data exists.
- App shell as a localhost web app; Electron/Tauri later.
- Spec's 3-part recognition cues are authored as data fields, filled from verified masks where possible.

## Sprint order
1. Simulator + tests. 2. OLL dataset compile. 3. PLL/F2L ingestion. 4. FastAPI + SQLite + FSRS. 5. Frontend (OLL lab, adaptive session). 6. PLL/F2L/Cross labs.
