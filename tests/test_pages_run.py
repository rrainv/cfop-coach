"""The real pages, run in Node with a stub page (page_stub.mjs) against this server on a temporary database.
These are the things that only go wrong when a page is used: the end of a drill, a lost request, an answer that comes too late."""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest
from fastapi.testclient import TestClient

from app import cstimer, main

ROOT = Path(__file__).resolve().parent.parent
c = TestClient(main.app)
PARTS = ("drills", "lessons", "start", "practice")
FIRST = ("oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto")


@pytest.fixture(scope="module")
def ran():
    """Four parts at the same time, each with its own server and database (page_part.py), so none waits for another."""
    if not shutil.which("node"):
        pytest.skip("needs node")
    seconds, runs = int(os.environ.get("PAGE_RUN_SECONDS", 240)), {}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        for part in PARTS:
            env = {**os.environ, "CFOP_DB": os.path.join(folder, part + ".db"), "PAGE_RUN_SECONDS": str(seconds), "PYTHONIOENCODING": "utf-8"}
            log = open(os.path.join(folder, part + ".txt"), "w+", encoding="utf-8")
            runs[part] = subprocess.Popen([sys.executable, "-m", "tests.page_part", part], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT), log
        out, wrong = {}, []
        for part, (run, log) in runs.items():
            try:
                run.wait(seconds + 60)
            except subprocess.TimeoutExpired:
                run.kill()
                run.wait()
            log.seek(0)
            text = log.read()
            log.close()
            line = next((x for x in text.splitlines() if x.startswith("RESULT")), None)
            if not line:
                wrong.append(f"{part}: {text[-1500:]}")
                continue
            got = json.loads(line[6:])
            assert not set(got) & set(out), f"two parts use the same name: {set(got) & set(out)}"
            out |= got
    assert not wrong, "\n".join(wrong)
    return out


def test_every_alg_drill_ends_with_the_done_page(ran):
    assert ran["drills"] == {**{e: [True, True] for e in FIRST}, "sets": [True, False]}           # the extra sets have no plan


def test_1lll_opens_shape_by_shape(ran):
    """Catches the pack drawing thousands of cases at once, or a shape that does not open."""
    assert ran["shapes"] == [50, True, False]
    assert 0 < len(ran["lll"]) <= 72 and set(ran["lll"]) == {"1lll"}


def test_all_solves_never_opens_another_event_than_the_one_asked_for(ran):
    for event, request in ran["asked"].items():
        assert f"event={event}&" in request


def test_an_undo_that_failed_can_be_tried_again(ran):
    assert (ran["deleted"], ran["undone"]) == (3, 4)


def test_mark_all_does_not_reach_into_another_session(ran):
    assert ran["marked"] is False


def test_a_solve_started_before_the_next_scramble_came_is_saved_with_the_one_it_began_with(ran):
    assert ran["raced"] == ["first"]


def test_the_4x4_corner_parity_is_repeated_on_the_4x4(ran):
    assert ran["parity"] == ["fourbld", False] and ran["mixed"] == "fivebld"


def test_pages_do_not_draw_over_each_other(ran):
    assert ran["redraw"] is None and ran["pack"] == "coll"
    assert ran["levelsRedraw"] is None                      # a late answer of the plan must not draw over Levels


def test_type_the_alg_says_wrong_then_solved(ran):
    assert ran["typed"] == [True, True, True]


def test_recognition_with_a_part_in_view_lists_the_cases_that_look_the_same(ran):
    assert ran["alike"] == [True, True]


def test_a_step_of_what_costs_time_opens_its_drill(ran):
    assert ran["time"] is True and ran["timeGo"] == "type"


def test_nothing_is_hidden_until_you_pick_your_events(ran):
    assert ran["fresh"] == [None, ["<b>3x3</b>", "<b>2x2</b>", "<b>Letter pairs</b>"]] and ran["back"] is None


def test_the_home_view_shows_only_your_events_in_your_order(ran):
    order, has_333, rows, of_3x3, of_2x2 = ran["mine"]
    assert order == ["two", "bld"] and not has_333 and rows == ["<b>2x2</b>", "<b>Letter pairs</b>"] and (of_3x3, of_2x2) == (False, True)


def test_where_you_left_off_is_kept_escaped_and_follows_your_events(ran):
    assert ran["left"] == ["lesson:cube", True] and ran["leftHidden"] is None


def test_today_libraries_and_settings_have_the_new_parts(ran):
    assert ran["today"] and ran["printButton"] and ran["settings"]


def test_the_print_sheet_escapes_names_and_credits_the_sources(ran):
    assert "<i>" not in ran["sheet"] and "&lt;i&gt;" in ran["sheet"] and "SpeedCubeDB" in ran["sheet"]


def test_the_4x4_blindfolded_levels_show_where_you_are(ran):
    assert ran["levels"] == ["you are at level 3", ", you are here"]


def test_timer_keys_act_on_the_last_solve_and_never_while_typing_or_just_after_a_stop(ran):
    t = ran["timer"]
    assert t["otherKeyLeftItRunning"] and (t["quietAfterStop"], t["whileTyping"], t["dnf"], t["plus"]) == ("", "", "DNF", "+2")
    assert (t["deleted"], t["offered"], t["restored"], t["comment"]) == (0, True, 1, "slipped")


def test_the_timer_shows_the_goal_and_the_large_timer_leaves_with_escape(ran):
    t = ran["timer"]
    assert t["goal"].startswith("1 of 1 solve under 1:00.00 (100%).")
    assert t["big"] and t["left"]


def test_your_own_scrambles_run_in_order_and_one_without_a_time_is_not_skipped(ran):
    t = ran["timer"]
    assert t["problem"] and t["first"] == ["R U' B", True] and t["again"] == "R U' B"
    assert t["next"] == ["R U' B", "L R U"] and t["stopped"]


def test_any_key_stops_only_when_chosen_and_escape_still_cancels(ran):
    assert (ran["timer"]["anyKey"], ran["timer"]["escCancels"]) == (1, 1)


def test_the_chosen_averages_and_the_time_needed_for_the_goal(ran):
    t = ran["timer"]
    assert "<b>ao25</b> 11.00" in t["bar"] and "<b>mo3</b> DNF" in t["bar"] and "<b>ao50</b> —" in t["bar"]      # 30 solves are too few, and its line is there already
    assert t["needed"][0] == "For an ao5 under the goal, the next solve has to be 14.998 or faster."
    assert t["needed"][1] == "The next ao5 cannot be under the goal." and t["needed"][2] == ""


def test_the_new_packs_drill_and_have_lessons(ran):
    assert ran["pairs"] == {"zbls": [True, True], "sbls": [True, True]}          # the drill ends, the lesson shows its links


def test_the_roux_plan_starts_at_the_first_unread_lesson_whatever_else_you_know(ran):
    assert ran["rouxStart"] == ["what", "hold"]          # a known COLL case is not Roux; opening one lesson does not skip two


def test_a_roux_round_takes_every_pack_and_leads_back_to_the_plan(ran):
    assert ran["mixed_round"] == {"packs": ["cmll", "eo4a"], "back": True, "done": True, "cleared": True}


def test_due_big_blind_cases_follow_the_buffer():
    before = c.get("/api/bigbld/setup").json()
    buffers = {k: v for k, v in before.get("buffers", {}).items()} if isinstance(before.get("buffers"), dict) else {}
    old = before["orbits"]["wing"]["buffer"]
    mine = next(x["id"] for x in c.get("/api/fourbld/cases").json()["cases"] if x["set"] == "wing")
    assert c.put(f"/api/state/bigbld/{mine}", json={"status": "learning"}).status_code == 200
    due = lambda: next(e for e in c.get("/api/events/overview").json() if e["event"] == "bigbld")["due"]
    assert mine in due()
    letters = before["orbits"]["wing"]["scheme"]
    other = next(x for x in letters if x not in (old, letters["ABCDEFGHIJKLMNOPQRSTUVWX".index(old)] if old in "ABCDEFGHIJKLMNOPQRSTUVWX" else old))
    try:
        assert c.put("/api/bigbld/setup", json={"wing_buffer": other}).status_code == 200
        assert mine not in due()
    finally:
        c.put("/api/bigbld/setup", json={"wing_buffer": letters["ABCDEFGHIJKLMNOPQRSTUVWX".index(old)]})
    assert mine in due()


def test_a_text_export_comes_back_with_its_scrambles_and_comments():
    rows = [("fto", "BR F' R' BL U'", 61230, "", "a [b] c"), ("megaminx", "R++ D-- U'\nR-- D++ U", 90000, "+2", ""), ("square1", "(1,0) / -3,-1 /", 20000, "DNF", "x"), ("6x6", "3Rw2 Uw' F", 200000, "", "")]
    with main.con:
        main.con.execute("DELETE FROM solves WHERE session='text'")
        for e, s, t, p, n in rows:
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,note,ts) VALUES(?,'text',?,?,?,?,'')", (e, s, t, p, n))
    for e, s, t, p, n in rows:
        text = c.get("/api/solve-list/export", params={"event": e, "session": "text", "kind": "txt"}).text
        [got] = cstimer.parse_text(text)
        assert (got["scramble"], got["time_ms"], got["penalty"], got["note"]) == (" ".join(s.split()), t, p, n)
    assert [x["scramble"] for x in cstimer.parse_text("12.34 a good one\n13.00\n2. 14.00")] == [None, None, None]


def test_the_name_of_an_emptied_session_can_be_used_again_and_its_note_is_kept():
    api = "/api/solve-list"
    with main.con:
        main.con.execute("DELETE FROM solves WHERE event='pyra'")
        for s in ("A", "B"):
            main.con.execute("INSERT INTO solves(event,session,scramble,time_ms,penalty,note,ts) VALUES('pyra',?,'R',5000,'','','')", (s,))
    assert c.put(f"{api}/info", json={"event": "pyra", "session": "A", "note": "old words"}).status_code == 200
    assert c.post(f"{api}/rename", json={"event": "pyra", "session": "B", "name": "A"}).status_code == 409
    ids = [r["id"] for r in c.get(api, params={"event": "pyra", "session": "A"}).json()["rows"]]
    c.post(f"{api}/move", json={"ids": ids, "session": "B"})
    assert c.post(f"{api}/rename", json={"event": "pyra", "session": "B", "name": "A"}).status_code == 200
    r = c.get(api, params={"event": "pyra", "session": "A"}).json()
    assert r["total"] == 2 and "old words" in json.dumps(r)


def test_an_icon_style_applies_at_once_and_is_saved(ran):
    assert ran["icons"] == [6, "puzzle", "puzzle"]


def test_profiles_show_names_as_text_and_tell_a_page_that_was_left_behind(ran):
    assert ran["profiles"] == [True, False, "Profile: Main"]
    assert "Reload" in ran["stale"][0] and ran["stale"][1] is True


def test_the_trainers_for_the_start_of_a_solve_work_on_the_page(ran):
    o = ran["openings"]
    assert o["plain"] and o["marks"]                                      # the bad edges are not marked until asked
    assert "Wrong. There are" in o["count"] and "bad edges" in o["count"]
    assert "not moves" in o["refused"] and "is the shortest" in o["shortest"] and "after 2 moves" in o["moves"]
    assert o["ownNoMoves"] and "Covered" in o["ownCovered"] and "plan this trainer reads" in o["ownRefused"]
    assert o["ownEarly"][0] == "Choose where each piece ends." and not o["ownEarly"][1] and not o["ownEarly"][2]     # Enter too early judges nothing
    assert "does not get there yet" in o["own"] and o["own"].count("wrong. After your moves") == 2 and "Shortest" in o["own"] and o["ownKept"] == '{"one":"","two":"","cross":"","corner":"","pair":"0"}'
    assert "Covered" in o["covered"] and o["asked"] and o["answer"].count("wrong. It ends") == 2
    assert "7. Fixing them" in o["lesson"]
    assert "(FR)" in o["two"] or "(FL)" in o["two"] or "(BL)" in o["two"]
    assert "Cheapest first" in o["one"] and o["one"].count("pairrow") == 4 and o["cross"]
    s = o["solver"]                                                      # web/first-steps.js
    assert s["shell"] and "cross is not done" in s["cross"] and "data-add" in s["cross"]
    assert s["added"] == "x2 // cross\nR U R' // green-red pair" and s["back"] == "x2 // cross"
    assert "pair</h3>" in s["pairs"] and "Shortest:" in s["pairs"] and s["undone"]
    assert "not a move" in s["refused"] and "<b>" not in s["refused"]


    assert "Cheapest first" in o["one"] and o["one"].count("pairrow") == 4 and o["cross"]


def test_the_inspection_trainers_run_in_every_grade(ran):
    """Catches a grade that never reaches its answer, a clock that does not move on, or a start that cannot be typed."""
    o = ran["inspect"]
    for event in ("pyra", "two"):
        assert o[event] == {"start": [True, True], "case": [True, True, True], "solve": [True, True]}, o
    assert o["why"] == ["No start listed here gives a shorter solve than your start: 9 moves in all.",
                        "B takes 2 moves more to make than your start, but it leaves the case \"X\", which takes 4 moves instead of 9, so the solve is 3 moves shorter.",
                        "C takes 1 move fewer to make than the shortest start, and what it leaves takes 3 moves instead of 5, so the solve is 3 moves shorter."]


def test_angles_that_look_the_same_are_one_angle(ran):
    one, two = {"20", "H", "Na", "Nb"}, {"1", "21", "55", "56", "57", "E", "Z"}
    assert ran["same"] == {**{c: "0000" for c in one}, **{c: "0101" for c in two}}


def test_with_only_the_4x4_picked_its_blindfolded_cases_open_there(ran):
    assert ran["at4"] == ["fivebld", "fourbld", "fivebld"]


def test_every_event_draws_its_lessons_with_the_shared_parts(ran):
    assert ran["lessons"] and all(v == [True] for v in ran["lessons"].values()), {k: v for k, v in ran["lessons"].items() if v != [True]}
    text, parts, ticked, off = ran["parts"]
    assert text == ('<p>a &lt;b&gt;</p><ol class="lsteps"><li>one</li><li>two</li></ol>'
                    '<div class="tablebox"><table class="table"><tr><th>h</th></tr><tr><td>c</td></tr></table></div>')
    assert 'data-go="practice:x"' in parts and "What often goes wrong" in parts and (ticked, off) == (True, False)


def test_setting_up_gets_to_its_last_step_with_every_answer(ran):
    others = "Do you solve anything else?"
    assert ran["welcome"]["all"] == [others] and ran["welcome"]["other"] == ["Which events do you want to learn?"]
    assert ran["welcome"]["beginner"][-1] == others and len(ran["welcome"]["beginner"]) == 3
    assert all(ran["welcome"][k][-1] == others and len(ran["welcome"][k]) == 4 for k in ("twolook", "some")), ran["welcome"]


def test_nothing_acts_on_the_solve_before_a_failed_save_or_a_cancelled_run(ran):
    d = ran["safety"]
    assert d["failed"] == [[True, True, True], []] and d["cancelled"] == [[True, True, True], []]
    assert d["kept"] == ["", ""] and d["undone"] == [3, None]


def test_a_file_is_fetched_as_this_page_and_saved_under_the_name_the_server_gives(ran):
    d = ran["safety"]
    assert d["csv"] == [[[True, "3x3-main.csv"]], True]
    assert d["words"] == [["letter-pairs.csv"], "Saved to your downloads"]


def test_a_window_left_behind_by_a_restore_saves_nothing_and_says_why(ran):
    d = ran["safety"]
    assert "restored from a backup" in d["restored"]
    assert d["staleWords"][0] == 0 and d["staleWords"][1].startswith("Not saved:")


def test_a_profile_that_did_not_open_is_named_on_the_first_page_as_text(ran):
    assert ran["safety"]["unopened"] == "The profile &lt;b&gt;Gone&lt;/b&gt; could not be opened, so Main is open. "


def test_more_sets_can_be_flashed(ran):
    """Catches a pack that does not load, a part that shows the whole pack, and a round without answers to choose."""
    assert ran["flashSets"] == [[42, False, 6], [72, True, 6], [27, True, 6]]


def test_the_app_opens_on_today_the_first_lesson_or_the_chosen_page(ran):
    a = ran["startAt"]
    assert a["plain"] == ["session"] and a["named"] == ["two", "library"] and a["unknown"] == ["session"]
    assert a["firstLesson"] == ["lessons", "route"] and a["hasStarted"] == ["session"]
    assert a["library"] == ["oll"] and a["nothingLeft"] == ["session"] and a["last"] == ["timer", None] == a["notSettings"]
    assert a["offByDefault"] == "timer" and a["otherNew"] == ["two", "lesson:cube"] and a["otherBegun"] == ["session"]


def test_a_beginner_starts_with_the_3x3_alone_in_the_menu(ran):
    assert ran["newMenu"] == "333"


def test_today_without_the_3x3_shows_the_first_events_lesson_and_cases_and_nothing_of_the_3x3(ran):
    days = ran["eventToday"]
    assert set(days) == {"oh", "two", "bld", "fourbld"}
    assert all(d["lesson"] and d["plan"] and not d["three"] for d in days.values()), days
    assert days["oh"]["cases"] and days["two"]["cases"]
    assert ran["timerOn"] == "2x2" and ran["with333"] and ran["titled"]


def test_the_menu_keeps_one_group_open_and_the_marked_entry_in_view(ran):
    assert ran["oneOpen"] == "two" and ran["manyOpen"] == "two,bld" and ran["closed"] == "two"
    assert ran["scrolled"] == [1795 + 30 - 800 + 250 + 8, 400 - 90 - 8, 100, 1795 + 30 - 800 + 8]


def test_the_tour_steps_with_the_arrows_closes_with_escape_and_leaves_no_trace(ran):
    t = ran["tour"]
    assert t["dialogs"] == 1 and t["first"] == [1, 8] and len(t["titles"]) == 8
    assert t["pages"] == ["session", "session", "oll", "lessons", "plan", "timer", "due", "due"], t
    assert t["stopsAtTheEnd"] and t["back"] == 7 and t["typing"] == 7
    assert t["closed"] == [False, "settings"] and t["visitsKept"]


def test_the_tour_places_its_card_beside_a_target_it_can_see_at_any_text_size(ran):
    assert ran["placing"]["box"] == [96, 196, 208, 48]
    assert ran["placing"]["sides"] == ["below", "above", "right", "left", "middle", "corner"]
    assert ran["target"] == [True, 16]


def test_a_double_click_in_the_setup_saves_one_plan(ran):
    assert ran["plansSaved"] == 1


def test_a_button_of_an_exercise_does_not_leave_the_blindfolded_lesson(ran):
    assert ran["staysInLesson"] == [True, True]


def test_a_new_case_is_taught_before_it_is_asked_and_the_end_names_the_next_step(ran):
    """Catches a new case asked blind, and a drill that stops at Done with only Back."""
    d = ran["practice"]
    assert d["teach"] == [True, True, False] and d["asked"] == [True, False]           # the alg is hidden again when asked
    assert d["done"] == [True, True, True] and d["done3"] == [True, True, True]


def test_the_memo_hides_the_cube_and_saves_one_result_for_each_scramble(ran):
    d = ran["practice"]
    assert d["hidden"] == [True, True] and d["shown"] is True and d["memo"] == [0, 1, True]


def test_letters_can_be_typed_onto_the_net(ran):
    letters, buffer, moved_on = ran["practice"]["net"]
    assert letters == "BZC" and buffer and moved_on              # the second z moves it to the next sticker, and the first one takes the B that was there


def test_the_setup_line_does_not_take_the_click_of_a_card(ran):
    assert ran["practice"]["setup"] == [True, False]


def test_a_long_library_opens_folded_and_a_search_is_not_hidden_by_it(ran):
    headings, many, opened, known, main, quiet = ran["practice"]["library"]
    assert headings == 1 and many and opened == 1 and known and main == "Practise next (10)" and quiet
    assert ran["practice"]["searched"] == [True, True]


def test_the_megaminx_finder_explains_an_impossible_top_and_points_to_the_pairs(ran):
    assert ran["practice"]["mega"] == [True, True]


def test_a_star_is_checked_and_compared_with_the_shortest_way(ran):
    assert ran["practice"]["star"] == [True] * 4


def test_a_timed_round_of_blindfolded_algs(ran):
    assert ran["practice"]["timed"] == [True, 12, True, True, 12]         # ten cases, two of them once more, and every try is kept


def test_a_multi_blind_attempt_takes_the_rested_route(ran):
    offered, said, before, during, used = ran["practice"]["routes"]
    assert offered == "r2" and said == "8 places, not used yet."
    assert before and during and used == [True, True]


def test_statistics_start_with_times_and_keep_pictures_behind_a_button(ran):
    times_first, pictures_at_once, pictures_asked, two, three, button = ran["practice"]["stats"]
    assert times_first and not pictures_at_once and pictures_asked
    assert two and not three and not button                       # a 2x2 solver gets no 3x3 wall


def test_the_3x3_alg_is_not_shown_while_it_is_timed_and_a_peek_gives_no_time(ran):
    """Catches the alg coming back when the clock for it starts, or a looked-at try counted as recall."""
    d = ran["practice"]
    assert d["blind"] == [False, True, True, True]
    assert d["peek"] == [True, True, True, 2, None, None, True]


def test_a_case_rated_again_comes_back_after_three_others_at_most_twice(ran):
    d = ran["practice"]
    order, counts, five = d["again"]
    assert order == [0, 1, 2, 3, 0, 4] and counts == ["1 of 5", "2 of 6", "3 of 6", "4 of 6", "5 of 6", "6 of 6"] and five
    assert d["twice"] == [3, True]
    same, seen, five = d["againEvent"]
    assert same == [True, False, False, False, True, False] and seen == ["1 of 5", "2 of 6", "3 of 6", "4 of 6", "5 of 6", "6 of 6"] and five


def test_the_square1_parity_page_teaches_drills_and_shows_both_ways(ran):
    """Catches a page that does not open from the menu, an exercise that does not reveal its count, and two ways the wrong
    way round for a shape with a mark."""
    got = ran["sqParity"]
    assert got["learn"] == ["parity", 13, True, 32]          # 8 + 4 + 4 pieces numbered, corners and edges
    assert got["exercise"] == ["Shapes to practise: 5 of 169", True, True, 1, 7, True, True]
    assert got["ways"] == [True, True, True]


def test_my_solve_is_split_copied_and_a_wrong_word_is_named(ran):
    """Catches a page that does not draw the steps, a copy without them, or an old answer left under an error."""
    d = ran["mysolve"]
    for name in ("Cross", "Pair 4: green-red", "OLL skip", "PLL T"):
        assert f"<b>{name}</b>" in d["made"]
    assert "The cross took 12 turns." in d["made"] and "Practise the cross" in d["made"] and "Open PLL T" in d["made"]
    assert "Pair 1: blue-red: " in d["copied"] and "OLL skip: skip" in d["copied"]
    assert '"<b>" (line 1, word 2)' in d["wrong"] and d["cleared"]
    assert "do not solve the cube" in d["left"]


def test_a_speed_round_saves_one_round_and_never_reviews(ran):
    got = ran["speed"]
    assert got["first"] == ["1 of 14", True, False, "8 of 14", False, True]
    assert got["a"] == [True, True, False] and got["b"] == [False, True, True, True]
    assert [x[0] for x in got["sent"]] == ["/api/rounds"] * 2
    assert [x[4:] for x in got["sent"]] == [[0, False], [3, True]]
    assert got["left"] == [0, False]


def test_a_guide_waits_goes_on_where_you_left_it_and_counts_a_case_only_if_you_did_it(ran):
    g = ran["guide"]
    assert g["one"] == [1, True] and g["waits"] and g["stays"] and g["heard"].endswith("r")
    assert g["left"] == {"at": "b", "memory": {"seen": True}} and g["closed"] is False
    assert g["resumed"] and g["goesOn"] and g["remembers"] and g["finished"] == "done" and g["visits"] and g["broken"] is None
    assert g["liveWaits"] and g["liveStays"] and g["liveGoesOn"] and g["liveEnd"] == ["done", 1, False] and g["liveLeft"] == [None, 2, False]
    assert g["notDone"] == [0, ""] and g["already"] == [0, "in 10 minutes"] and g["offline"] == ""
    assert g["once"] == [1, "45", 3, "in 10 minutes"] and g["looked"] == 2 and g["leftAlone"] == 2


def test_a_solve_is_filmed_only_after_the_switch_and_the_camera_is_closed_on_leaving(ran):
    """Catches a camera opened without a click, sound asked for, no clip after a solve, or a camera left on."""
    f = ran["film"]
    assert f["beforeClick"] == 0 and f["opened"] == [1, False, True, False]
    assert f["clip"] == [False, False] and f["closed"] == [True, True]


def test_a_solve_on_the_cube_on_the_screen_is_saved_with_its_moves(ran):
    """Catches a clock started by a turn of the whole cube, a solve that never stops, or a given up one that is saved."""
    s = ran["screen"]
    assert (s["rotation"], s["first"]) == ("ready", "running")
    assert s["saved"] == [1, True, True, True] and s["shown"] and s["givenUp"] == ["ready", 1]


def test_two_algs_of_a_case_against_each_other(ran):
    t = ran["trial"]
    assert (t["first"], t["now"], t["take"], t["rows"]) == (3, 1, 1, 2)           # the one you use and the next one are chosen
    assert t["warm"] and t["tries"] == 1 + 2 + 6 * 2                              # the failed try is done again, the first round does not count
    assert t["more"] and t["left"] == 1 and not t["used"]
    assert not [u for u in t["calls"] if "prefs" not in u]                        # no review and no round is saved


def test_the_last_turn_is_asked_and_explained(ran):
    t = ran["lastturn"]
    assert t["options"] == 4 and t["hidden"] and t["said"] and t["next"] and t["groups"] >= 2
    assert t["calls"] == []                                                       # a question here is no review


def test_a_case_you_missed_comes_back_after_three_others(ran):
    for quiz, rounds in ran["comeback"].items():
        assert len(rounds) == 4 and all(len(r) == 6 and all(r) for r in rounds), quiz
        assert all(r[4] == r[0] and r[0] not in r[1:4] for r in rounds), (quiz, rounds)


def test_reviews_without_any_case_lead_to_the_study_plan(ran):
    assert ran["firstPlan"] == [True, "plan"]


def test_the_mixed_session_has_no_new_cases_before_a_competition(ran):
    assert ran["compTrain"] == ["GET /api/coach/plan", "GET /api/coach/plan?new=false"]
