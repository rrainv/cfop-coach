# Roadmap: ideas from csTimer, and BLD

csTimer (cs0x7f/cstimer) is GPLv3. We borrow ideas only and write our own code, so this project's licence stays ours.
Its source layout shows the feature set: `tools/` (cross, eoline, bldhelper, metronome, image, stackmat/bluetooth),
`scramble/` (many events), `stats/`, `worker.js` (scrambles off the main thread), `export.js`, `syncseed.js`.

## Taken so far
- Hold-to-arm timer with 15 s inspection, +2 and DNF (inspection overrun applied automatically).
- WCA-style statistics: best, mean, ao5/12/50/100 with trimmed averages and DNF rules, mo3, rolling best.
- Cross trainer with exact optimal solutions (full 190,080-state BFS), easy-cross by exact move count.
- Two-phase timing (memo / execution) for 3BLD.
- Scrambles generated server-side; cross table warmed at startup so the first scramble is instant.

## Next, by value
1. **Random-state scrambles** (3x3, OLL, PLL, ZBLL) in a Web Worker. Needed for fair BLD. Options: vendor `cubing.js`
   (offline) or write a two-phase solver. Until then the app labels scrambles "random-move".
2. **Session management**: named sessions per event, trend graph, histogram, PB history, best-average alerts, export/import
   (JSON + csTimer's export format so existing history can come in).
3. **Scramble prefetch queue** and a "scramble image" (we already have the simulator, so drawing a state is cheap).
4. **EOLine / Cross+1 / XCross trainers** (csTimer has `eoline.js`; our table approach extends to EOLine).
5. **Metronome** for F2L lookahead pacing (csTimer ships one) via a cancellable audio context.
6. **Smart cube / Stackmat input** (Bluetooth cubes give per-move telemetry: recognition vs execution without pressing keys).
7. **Typing / manual time entry** input mode; keyboard-only operation everywhere.
8. **Shared seeds** (csTimer `syncseed`) for comparing scrambles between devices.
9. Per-case time capture in drills feeds `E[T]`: already stored, graph it.

## BLD (3BLD first, then MBLD / 4BLD / 5BLD)
Architecture so BLD is a peer of CFOP, not a bolt-on:
- `stage` becomes an *event module*: `cfop` (cross/f2l/oll/pll) and `bld` (corners, edges, parity, memo, execution).
  Case tables, solves and FSRS cards are already keyed by `(stage, case_id)`, so new modules slot in without migration.
- **Pipeline additions** (same verification rule: nothing hand-typed, all checked by the simulator):
  edge/corner commutator and 3-cycle tables (buffer UF/UFR), Y-perm / T-perm / J-perm parity, twists (corner), flips (edge),
  Old Pochmann + M2/OP, and a verified letter-scheme (Speffz default, user-editable) mapping stickers to letters.
- **Trainer modes**: letter-pair image/word bank (spaced repetition on pairs, like cases), commutator drill (given 2 targets,
  produce the alg; check with the simulator), memo practice (scramble to letters via our simulator, user types, we diff),
  corner-only / edge-only / flips-and-twists / parity-only scrambles, and full 3BLD with memo + exec split (already in the timer).
- **BLD telemetry**: memo time, exec time, accuracy (success rate), DNF cause tags (memo error / exec error / parity),
  and a "memo-only" mode that checks the sequence without executing.
- **Cross Lab already doubles as blind-trust practice** (solve the cross in inspection, then without looking).

## Done since the first roadmap
- Case-targeted scrambles from the verified catalogue: every OLL/PLL/F2L case plus OLL→PLL full last layer, all simulator-checked
  (tests cover every one of the 57 + 21 + 41 cases).
- Recognition quiz (4-choice, same-group distractors, A/S/D/F keys) feeding the confusion matrix; Stats can isolate a confused pair.
- Drills show a physical-cube scramble. Full backup export/import. `start.ps1` launcher.
- Random-state 3x3/3BLD scrambles through Kociemba's two-phase package (GPL-3, used as a library). First run builds its tables
  (~30+ min, one time, in `data/twophase/`); until `data/twophase/.ready` exists the app falls back to random-move and says so.

## Still big
1. Session management + graphs (trend, histogram, PB history), csTimer-format import.
2. BLD module (letter scheme, commutator tables, memo trainer) per the architecture above.
3. EOLine / XCross trainers (extend the cross table approach).
4. F2L lookahead metronome; smart-cube / Stackmat input.
5. Desktop shell (Electron/Tauri) and an offline PWA wrapper.
6. Per-alg fingertrick/ergonomics data from pro sources, F2L diagrams at each alg's own angle.

## Done: sessions, graphs, csTimer import, BLD v1
- Sessions per event, trend chart (ao5/12/100, PB markers), histogram, PB history, csTimer JSON/text import (one session per csTimer session).
- BLD: Speffz memo engine for corners and edges (buffers UFR / UF), cycle breaks, parity, twisted/flipped pieces. Every memo is machine-checked
  by replaying it as buffer swaps on a sticker model (150 random scrambles incl. orientations in the test suite).
- BLD trainers: memo timer + typed recall check (per-part first-error), letter-pair FSRS drill with your own image/word bank, 3BLD timer with memo/exec split.

## BLD next
1. Commutator generator/verifier for 3-cycles (needs a meet-in-the-middle search over setup+commutator forms).
2. Editable letter scheme and buffer choice (UBL/UR Old Pochmann, M2/OP, 3-style variants); the memo engine is already buffer-parametric.
3. Twist/flip/parity algorithm library with the same verification gate; corner-only / edge-only / flips-only scramble modes.
4. Memo-only mode with accuracy stats per letter pair; MBLD later.

## Done: learning polish + BLD method presets
- Learn tab: 1-look OLL coverage, "learn next" (ROI + trigger readiness), tier progress (never a gate), machine-found inverse loops (24)
  and self-resetting loops (every alg whose power returns to solved, with the cases it walks through), recognition guides, live audit.
- Study mode for brand-new cases, physical-cube mode (scramble shown, recognition/execution timed on a real cube), hide-known filter,
  header strip (today's reviews, streak, queued, coverage), settings (targets, fallbacks, new/day, goal, hold-to-start), keyboard help.
- BLD: buffer-parametric memo for Old Pochmann (UBL/UR), M2 edges (DF) with OP corners, and 3-style; all replay-verified.

## BLD: the honest gap
The memo tells you the letters. It does not yet teach the *moves*: verified setup tables for Old Pochmann (T/Y-perm conjugations),
M2 setups (including the UF/DB side effect), and a commutator generator. Plan: search setups with the simulator and accept only
those whose replay matches the memo semantics, exactly like the memo engine; commutators via a meet-in-the-middle search over
[A, B] with short A/B, restricted to the buffer pieces (UFR / UF).
