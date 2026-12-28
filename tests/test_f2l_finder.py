"""The F2L case finder: every place the pair can be has a solution and a setup, and the simulator agrees with both."""
import json, os, tempfile

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

from fastapi.testclient import TestClient

from app import main
from pipeline import f2l_finder as ff
from pipeline.cube import Cube

DATA = json.loads((main.ROOT / "data/f2l_finder.json").read_text("utf-8"))
SLOTS = ("FR", "FL", "BR", "BL")
ENTRIES = [(slot, key, e) for slot in SLOTS for key, e in DATA["slots"][slot].items()]
AFTER = {(slot, key): Cube.solved().apply(e["setup"]) for slot, key, e in ENTRIES}


def others(slot, key):
    return set(SLOTS) - {slot} - ff.stuck(slot, key)


def test_every_position_of_the_pair_is_there_except_the_solved_one():
    assert {s: len(DATA["slots"][s]) for s in SLOTS} == {s: 24 * 16 - 1 for s in SLOTS}


def test_the_setup_from_a_solved_cube_gives_exactly_that_position_and_leaves_the_other_slots_alone():
    for slot, key, e in ENTRIES:
        cube = AFTER[slot, key]
        assert ff.position(cube, slot) == key, (slot, key, e["setup"])
        assert ff.finished(cube) >= others(slot, key) and ff.cross_done(cube), (slot, key, e["setup"])
        assert set(m[0] for m in e["setup"].split()) <= set("RUFLDB"), "no cube turns in a setup"


def test_every_solution_solves_the_pair_and_keeps_what_was_finished():
    for slot, key, e in ENTRIES:
        for s in e["solutions"]:
            cube = AFTER[slot, key].apply(s["alg"])
            assert ff.cross_done(cube) and ff.finished(cube) >= others(slot, key) | {slot}, (slot, key, s)


def test_an_alg_that_needs_an_empty_slot_names_it_and_only_breaks_that_one():
    seen = 0
    for slot, key, e in ENTRIES:
        for s in e["empty"]:
            cube = AFTER[slot, key].apply(s["alg"])
            assert s["slot"] in others(slot, key), (slot, key, s)
            assert ff.cross_done(cube) and ff.finished(cube) >= (others(slot, key) | {slot}) - {s["slot"]}
            assert s["slot"] not in ff.finished(cube), "it would not need the empty slot"
            assert len(s["alg"].split()) <= len(e["solutions"][0]["alg"].split()) - 2, "only worth it when it is shorter"
            seen += 1
    assert seen > 100


def test_a_comfortable_solution_is_always_listed():
    for slot, key, e in ENTRIES:
        assert any(set(m[0] for m in s["alg"].split()) <= set("RUFL") for s in e["solutions"]), (slot, key)


def test_the_41_cases_are_named_in_every_slot_and_every_turn_of_the_top():
    for slot in SLOTS:
        named = [e["case"] for e in DATA["slots"][slot].values() if e.get("case")]
        assert set(named) == {str(i) for i in range(1, 42)}
        for key, e in DATA["slots"][slot].items():
            assert bool(e.get("case")) == (not ff.stuck(slot, key)), (slot, key)


def test_the_picture_shows_the_pair_where_the_position_says():
    e = DATA["slots"]["FR"]["UFR-F.UR-U"]                     # white in front, green up on the right edge
    assert e["view"][5] == "G" and e["view"][11] == "W" and e["view"][19] == "O"


def test_the_app_serves_it():
    r = TestClient(main.app).get("/api/f2l/finder")
    assert r.status_code == 200 and r.json()["slots"]["BL"]


def in_page(expr, data):
    import shutil, subprocess
    script = ("import { readFileSync } from 'node:fs'; const web = process.argv[1]; const data = JSON.parse(readFileSync(0, 'utf8'));"
              f"const m = await import(web + '/f2l-places.js'); console.log(JSON.stringify({expr}))")
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (main.ROOT / "web").as_uri()],
                       input=json.dumps(data), capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_turning_the_top_on_the_page_matches_the_cube():
    got = in_page("data.map(k => m.turnTop(k))", [k for _, k, _ in ENTRIES])
    for (slot, key, e), after in zip(ENTRIES, got):
        assert ff.position(AFTER[slot, key].apply("U"), slot) == after, (slot, key)


def test_changing_the_slot_on_the_page_keeps_the_case():
    where = {"y": {"FR": "FL", "FL": "BL", "BL": "BR", "BR": "FR"}}["y"]        # where a slot is after the cube turns y
    recolour = dict(zip("GOBR", "RGOB"))
    asked = [(s, k, t) for s, k, _ in ENTRIES for t in SLOTS]
    got = dict(zip(asked, in_page("data.map(([s, k, t]) => m.toSlot(k, s, t))", asked)))
    for slot, key, _ in ENTRIES:
        assert got[slot, key, slot] == key
        turned = Cube([(p, n, recolour.get(c, c)) for p, n, c in AFTER[slot, key].held().apply("y").stickers])
        assert ff.position(turned, where[slot]) == got[slot, key, where[slot]], (slot, key)
        back = got[slot, key, where[slot]]
        assert got[where[slot], back, slot] == key
        assert DATA["slots"][where[slot]][back].get("case") == DATA["slots"][slot][key].get("case")


def test_the_board_colours_each_piece_as_the_cube_does():
    asked = sorted({(kind, slot, k.split(".")[i]) for slot, k, _ in ENTRIES for i, kind in enumerate(("corner", "edge"))})
    got = dict(zip(asked, in_page("data.map(([kind, slot, p]) => m.stickers(kind, p, slot))", asked)))
    for slot, key, _ in ENTRIES:
        at = {}
        for p, n, c in AFTER[slot, key].held().stickers:
            at.setdefault(p, {})[ff.FACE[n]] = c
        pieces = list(at.values())
        for i, kind in enumerate(("corner", "edge")):
            assert got[kind, slot, key.split(".")[i]] in pieces, (slot, key, kind)


def test_algs_cubers_picked_are_in_and_named():
    slots = json.loads((main.ROOT / "data/f2l_finder.json").read_text("utf-8"))["slots"]
    every = [(s, x) for s, keys in slots.items() for e in keys.values() for x in e["solutions"]]
    names = (main.ROOT / "web/finder.js").read_text("utf-8")
    for source in ("expert", "zz"):
        assert {s for s, x in every if x["source"] == source} == {"FR", "FL", "BR", "BL"}, source
        assert f"{source}: 'From" in names
    assert not any(c in x["alg"] for _, x in every for c in "w3")                   # Rw is written r, so the wide switch catches it
