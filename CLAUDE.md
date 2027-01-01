# Cubing Atlas (before: CFOP Coach)

An offline desktop trainer for speedcubing on Windows. It covers 3x3 (cross, F2L, OLL, PLL), blindfolded, fewest moves,
multi-blind, 4x4 and 5x5 blindfolded, one-handed, 2x2, 4x4 to 7x7, Pyraminx, Skewb, Megaminx, Square-1 and FTO, each with a library, a study plan, lessons and practice, plus a timer and statistics.

## Folders
- `app/`: FastAPI backend. Most endpoints are in `app/main.py`; newer parts have a router each (`*_api.py`), included in `main.py`
  before the static files are mounted. The SQLite schema is in `app/db.py`. Write inside `with con:`, which holds the lock.
- `web/`: the UI. Plain JavaScript modules, one `style.css`, no framework and no build step.
- `pipeline/`: cube simulators, solvers, scramblers and the scripts that build the data files.
  `cube.py` is the 3x3, `two.py` the 2x2, `nxn.py` every bigger cube, `pyra.py` the Pyraminx, `skewb.py` the Skewb, `mega.py` the Megaminx, `sq1.py` the Square-1, `fto.py` the FTO, `bigbld.py` the pieces and letters of 4x4 and 5x5 blindfolded.
  `oh_cases.py` picks the one-handed algs from the 3x3 data, so rebuild it after `python -m pipeline`. The same goes for `parity_join.py` (4x4 parity with OLL and PLL).
- `data/`: the built data files (committed) and `data/seed/` (the OLL source). `data/raw/` and `data/user.db` are ignored by git.
- `tests/`: pytest. Some tests run the JavaScript modules too and need Node.
- `web/icons.css`: the line icons, given to buttons by selector, so pages write only the words. `web/logo.js`, `web/icon.svg` and
  `web/icon.ico` are built by `python -m pipeline.logo --ico`; do not edit them. `web/atlas.js` (Atlas, the teacher) comes from `python -m pipeline.atlas`.
- `web/atlas-guide.js`: the guides Atlas gives. The steps of a guide are in a file of its own, such as `web/first-case.js`; `web/turner.js` is the cube you turn yourself. `web/page-steps.js` holds the words of "Show me this page" for each page (a changed page may need its steps changed), `web/page-guides.js` shows them, `web/atlas-prefs.js` what you chose about Atlas.
- `web/read-pll.js`, `read-oll.js`, `read-pyra.js`, `read-two.js`, `read-skewb.js`, `read-mega.js`, `read-fto.js`: guides that teach how to tell cases apart.
- `web/event-guides.js` and `event-guide-text.js`: a first guide for every event. `web/first-pair.js`, `web/plan-cross.js`: guides; `web/guide-ask.js` asks a question in one.
- `web/depth-text.js`: the picture of every 3x3 lesson in the lists, the pictures beside its paragraphs, and its texts "In short" and "Why it works" (a new lesson needs an entry; a guide is `guide:id`, an F2L group `group:id`). `web/lesson-depth.js` picks the depth from your level, `web/lesson-figs.js` draws the cubes and diagrams. `web/depth-bld-text.js` is the same for blindfolded (`bld:id`) and multi-blind (`mbld:id`). The other events have a file each, `web/depth-<event>-text.js` (`two:id`, `mega:id`, …), written with `web/depth-kit.js`. `web/fig-puzzles.js` draws the small pictures of the other puzzles.
- `web/lesson-parts.js`, `lesson-cases.js`, `words-page.js`: how lessons and the glossary are laid out. `web/alg-story.js`: what an alg does on the way. `web/thread.js`: "Pick up the thread".
- `web/themes.css`, `theme.js`: the themes. `web/lang.js` translates the finished page from `web/lang/<code>.json`; code goes on using English, `english(el)` gives the original of a text on the page.
- `web/stackmat.js`: reads a Stackmat timer from sound (tested with made-up signals only); `web/mat-input.js` listens to every microphone input until it hears the timer on one.
- `web/app.js` fetches the code of most pages when they open (`FILES`, `load`); `web/subs.js` says which menu entry a page belongs to. A new page needs a line in `PAGES` and its file in `FILES`.
- `web/case-tabs.js`: the parts of a case panel. `web/typed-time.js`: reads a time you type. `web/skill-rules.js`, `skills.js`, `skill-rounds.js`, `lesson-steps.js`, `checkup.js`, `stuck.js`: lessons you practise in, for any event.
- `web/course.js`, `course-rules.js`, `course-rounds.js`, `judged.js`: the learning loop of every event: rounds in a lesson, check-up, Stuck page. The words and rounds of an event are in `web/<event>-course.js`; a new lesson needs a key and a round there. `web/stuck-more.js` has the Stuck topics for every event and level, `web/bld-pace.js` memo and pace rounds, `pipeline/oh_cross.py` the checked cross for one hand. `pipeline/start_tasks.py`, `app/start_api.py` and `web/start-tasks.js` are the exercises of the 3x3 lessons.
- `web/timer-events.js`: what the timer can time and where its scrambles come from; `case-choice.js` which case comes next. `web/solver3.js`, `solver4.js` and `random-state.js` write random positions of the 3x3 and 4x4 in a worker (`scrambler.js`, `scramble-worker.js`); `big-turns.js` turns big cubes. `timer-panels.js`: where the panels beside the clock stand. `scramble-sheet.js`: scrambles on paper. `all-sessions.js`: statistics over every session. `pipeline/cross_colours.py`: a cross on any colour.
- `app/met_api.py`, `web/met-cases.js`: the OLL and PLL of a real solve, which also count as reviews. `app/exam_api.py`, `web/exam.js`, `exam-rules.js`: the set exam of every event (`exam-page.js` for the 3x3).
- `app/cards_api.py`, `web/bld-cards.js`, `card-rules.js`: letter pair flashcards (stages `bld` and `bldword`). `app/calendar_api.py`, `web/practice-calendar.js`; `web/forecast-rules.js`: goal forecast and comparing two sessions. `web/comp-week-rules.js`: the week before a competition. `web/relay.js`: relays. Solves in the session `warm-up` count nowhere else.
- `app/notes_api.py`, `web/case-notes.js`: your notes on cases and on single algs. `web/calls.js`: the beep or voice at 8 and 12 seconds. `web/example-text.js`, `example-page.js`: two example solves for each 3x3 level, each with a habit to avoid. `web/event-examples.js` shows those of other events (`example-two.js`, `example-pyra.js`, `example-oh.js`) and mirrors the one-handed ones for the right hand.
- `web/due-sort.js` (`/api/due/sort`): looking through many waiting cases after a break; it changes dates and status, never the record of reviews.
- `web/features.js`: "What can it do?", every feature on one page with a button; a new feature needs a line there. `web/openers.js`: how such buttons open things.
- `web/news.js`, `news-rules.js`: "What is new". Every release needs its list at the top of `NEWS`, under the number in `version.py`.
- `web/neutral-*.js`, `app/neutral_api.py`, `pipeline/neutral.py`: the colour neutrality course.
- `web/keys.js`, `keys-page.js`: your own keys. `web/own-sets.js`, `app/own_sets_api.py`: your own sets of cases. `pipeline/own_cases.py`, `app/own_cases_api.py`, `web/own-cases.js`: cases you make yourself; they are the pack `own` of More sets (`sets.own` gives them), and every alg is checked before it is stored. `pipeline/own_puzzles.py` does the same for the other puzzles: theirs are the set `own` of the library of their event, drawn and checked like the library set named in `like`; `web/own-goals.js` has the goals of the form, which must match `GOALS` there. `web/alg-trial.js`, `trial-rules.js`: which of two algs is faster for you. `web/last-turn.js`, `last-turn-rules.js`: the turn after a PLL.
- `pipeline/left_hand.py`, `app/left_api.py`, `web/left-hand.js`: left-hand algs for OLL and PLL, mirrored from the library and checked while the app runs; nothing is stored in a data file.
- `app/summary_api.py`, `web/summary.js`: a summary of some weeks of practice in sentences, to copy.
- `web/lesson-sheet.js`: a lesson on paper; the Print button comes with `doneBox` of `lesson-parts.js`.
- `web/learn-page.js`: "Learn next" and algs to practise without scrambling. `web/mark-known.js`: many OLL and PLL cases marked as known in one go.
- `web/first-steps.js`, `app/first_steps_api.py`, `pipeline/first_steps.py`: the solver for cross, pairs, EOCross and Roux blocks. `web/inspect-own.js`, `pipeline/inspect_own.py`: the inspection trainer. `pipeline/mega_insert.py`: a Megaminx set.
- `web/film.js`, `film-record.js`: filming a solve. `web/screen-timer.js`, `screen-rules.js`: timed solves on the screen. `web/sittings.js`, `sitting-rules.js`: how a sitting goes.
- `web/expect-rules.js`: what average and cutoff to expect at a competition, on the page of `round.js`.
- `web/judging.js`, `judge-rules.js`: judging at a competition. Every sentence about the WCA rules names their date; when new regulations come, compare each and change the date (grep "January 2027").
- `app/cstimer.py`, `other_timers.py`, `web/bring-solves.js`: solves from other timers. `app/known_solves.py` says which of them are here already, the trash included. `web/search-things.js`: everyday words the search should know.
- `web/support.js`: the donation link, hidden while `SUPPORT` is empty.
- `app/front.py`: the outermost layer. It refuses strangers and serves `web/` from memory. `app/fast.py` with `con.version()` keeps an answer until the data changes. `app/joining.py` adds the data of another computer.
- `desktop.py`: the native window. It runs the backend on a free local port inside pywebview.
- `version.py`: the version number. `docs/ROADMAP.md`: what is done and what is left.

## Commands (PowerShell, from the project folder)
```powershell
python -m venv .venv; .venv\Scripts\pip install -r requirements.txt   # once
.venv\Scripts\python run_dev.py             # http://localhost:8765, uses data/user.db
.venv\Scripts\python -m pytest              # all tests
.venv\Scripts\python -m pytest tests/test_cube.py   # one file
.venv\Scripts\python -m pipeline            # rebuild data/cfop_dataset.json (OLL, PLL, F2L)
powershell -File build_desktop.ps1          # dist\CFOPCoach\CFOPCoach.exe (folder)
powershell -File build_desktop.ps1 -OneFile # dist\CFOPCoach.exe (the file a release needs)
```
- `run_dev.py` does not reload Python. Restart it after a change in `app/` or `pipeline/`.
- The rebuild needs the source pages in `data/raw/`. `python -m pipeline.fetch_raw` downloads them from other people's
  sites, so run it only when they are missing.
- The other data files have a builder each: `python -m pipeline.<name>` with `f2l_finder`, `f2l_pairs`, `two_cases`, `big_cases`,
  `pyra_cases`, `skewb_cases`, `mega_cases`, `sq1_cases`, `sq1_packs` (orientation and one layer in one alg, and second algs; after `sq1_cases`), `oh_cases`, `oh_sets` (COLL and ZBLL for one hand; after `coll_cases` and `zbll_cases`), `bld_moves`, `bld_library` (`python -m pipeline.bld_library last` rebuilds only parity and LTCT), `fmc_library`,
  `coll_cases`, `slot_cases` (Winter and Summer Variation), `zbll_cases` (needs `coll_cases` first), `more_sets` (VLS, ELL, Roux), `hls_cases` (6 minutes), `leg1_cases` (after `two_cases`), `three_style`, `ollcp_cases`, `cls_cases`, `zbls_cases`, `sbls_cases`, `lll_cases` (1LLL), `sq1_parity`, `parity_join`, `fto_cases`, `bigbld_library` (5 minutes), `two_packs`, `small_packs`, `top_packs` (one alg for the last top of the Megaminx and the FTO; `top_packs fto` builds only the FTO, from `data/seed/fto_whole.txt`, which `fto_whole` writes with a search in Rust; also calls `mega_last`, edges and corners home in one) or `counts` (the numbers under Statistics; run it after any other builder).
- A new data file must also be added to `build_desktop.ps1` and `CFOPCoach.spec`, or the exe will not have it.

## Core rule
No algorithm enters the data unless the simulator verifies it.
- Never type an alg into a data file by hand. Change the source or the builder, then rebuild.
- `python -m pipeline` stops at the first alg that fails. Do not weaken a check to get an alg through.
- Moves shown in lessons are checked by tests as well. Add such a test for new ones.

## User data
- Never read from, write to or delete anything in `%APPDATA%\CFOPCoach`. It is the user's real data.
- `desktop.py` and the exe use that folder, even from a source checkout. To try them, set another folder first:
  `$env:CFOP_HOME = "$env:TEMP\cfop-test"`
- `run_dev.py` and `start.ps1` use `data/user.db`. Set `CFOP_DB` to another file for experiments.
- `tests/conftest.py` sends every test to a temporary database. Keep it that way.
- `pipeline/two_phase.py` solves the 3x3 for scrambles. Its tables are in `data/scramble_tables.xz`; `python -m pipeline.two_phase` writes them again (90 seconds).

## Releases
- The exe (`CFOPCoach.exe`), the data folder, the repository and the backup format keep the old name. Installed copies and
  old backups depend on them, so do not rename them.
- Do not push, tag or publish a release without a clear yes from the user for that release.
- Installed copies update themselves from the newest GitHub release, so a release reaches users at once.

## Licence and sources
- The project is GPL-3.0. New dependencies and code must be compatible with it.
- csTimer is a source of ideas only. Do not copy its code.
- Raw SpeedCubeDB pages, and all other downloaded pages, stay in `data/raw/` and out of git.
- Write all lesson and clue text in our own words, and keep the credits in the README and in the app.
