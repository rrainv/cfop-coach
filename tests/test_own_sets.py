"""Your own sets of cases: saved, checked, backed up, joined, and used in the timer."""
import pytest
from fastapi.testclient import TestClient

from app import joining, main
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

c = TestClient(main.app)


@pytest.fixture(autouse=True)
def clean():
    with main.con:
        main.con.execute("DELETE FROM own_sets")
    yield
    with main.con:
        main.con.execute("DELETE FROM own_sets")


def put(**x):
    return c.put("/api/own-sets", json={"name": "Mixed up", "src": "333", "cases": ["oll:21", "pll:T"], **x})


def test_a_set_is_made_changed_and_removed():
    made = put(name="  My   slow ones ").json()
    assert made["name"] == "My slow ones" and made["cases"] == ["oll:21", "pll:T"] and made["left_out"] == 0
    put(id=made["id"], name="Other", cases=["f2l:3"])
    assert c.get("/api/own-sets").json() == [{"id": made["id"], "name": "Other", "src": "333", "cases": ["f2l:3"]}]
    c.delete(f"/api/own-sets/{made['id']}")
    assert c.get("/api/own-sets").json() == [] and put(id=made["id"]).status_code == 404


def test_a_file_from_somebody_else_is_checked():
    for bad in ({"name": ""}, {"name": "x" * 61}, {"name": 3}, {"src": "bld"}, {"src": "sets:../x"}, {"src": None}, {"cases": []}, {"cases": "oll:21"}, {"cases": [21]},
                {"cases": ["oll:999"]}, {"cases": ["oll:21"] * 501}, {"cases": ["cross:easy-cross"]}):
        assert put(**bad).status_code == 422, bad
    got = put(cases=["oll:21", "oll:21", "oll:999", "nonsense"]).json()
    assert got["cases"] == ["oll:21"] and got["left_out"] == 2


def test_a_case_belongs_to_the_library_of_its_set():
    coll = next(x["id"] for x in c.get("/api/sets/cases?pack=coll").json()["cases"])
    assert put(src="sets:coll", cases=[coll]).status_code == 200
    assert put(src="sets:zbll", cases=[coll]).status_code == 422
    two = c.get("/api/two/cases").json()["cases"][0]["id"]
    assert put(src="two", cases=[two]).status_code == 200 and put(src="pyra", cases=[two]).status_code == 422


def test_sets_are_in_the_backup_and_joined():
    put()
    saved = c.get("/api/export").json()
    assert len(saved["own_sets"]) == 1 and "own_sets" in main.BACKUP_TABLES
    mine = {k: list(v) if isinstance(v, list) else v for k, v in saved.items()}
    mine["own_sets"] = [{**saved["own_sets"][0], "name": "Here"}]
    other = {**saved, "own_sets": [*saved["own_sets"], {**saved["own_sets"][0], "id": "new", "name": "There"}]}
    out, _ = joining.joined(mine, other)
    assert sorted(x["name"] for x in out["own_sets"]) == ["Here", "There"]


def test_the_timer_finds_the_part_of_a_set_it_can_use():
    got = node("""await import(web + '/../tests/page_stub.mjs');
      const { S } = await import(web + '/core.js'); S.data = { stages: { oll: [{ id: 21, name: 'H', group: 'a', algs: [] }, { id: 22, name: 'Pi', group: 'a', algs: [] }], pll: [{ id: 'T', name: 'T', group: 'b', algs: [] }], f2l: [] } };
      let sets = [{ id: '1', name: 'Both', src: '333', cases: ['oll:21', 'pll:T'] }, { id: '2', name: 'Tops', src: '333', cases: ['oll:22', 'oll:21'] }, { id: '3', name: 'Two', src: 'two', cases: ['x'] }];
      globalThis.fetch = async u => ({ ok: true, status: 200, headers: new Map(), json: async () => String(u).includes('own-sets') ? sets : {} });
      const m = await import(web + '/own-sets.js');
      console.log(JSON.stringify([await m.setsFor('oll'), await m.setsFor('ll-pll'), (await m.timerWay(sets[0])), (await m.timerWay(sets[1])), m.readFile(m.fileOf(sets[0])), (await m.timerWay({ ...sets[0], cases: [...sets[0].cases, 'f2l:1'] }))])); process.exit(0);""", None)
    assert got[0] == [{"id": "1", "name": "Both", "ids": ["21"]}, {"id": "2", "name": "Tops", "ids": ["22", "21"]}] and got[1] == [{"id": "1", "name": "Both", "ids": ["T"]}]
    assert got[2] == ["ll", [["ll-oll", ["21"]], ["ll-pll", ["T"]]], 0] and got[3][0] == "oll" and got[3][2] == 0 and got[5][2] == 1
    assert got[4] == {"name": "Both", "src": "333", "cases": ["oll:21", "pll:T"]}


def test_two_sets_of_one_name_and_one_from_an_unknown_library():
    got = node("""await import(web + '/../tests/page_stub.mjs');
      const { S } = await import(web + '/core.js'); S.data = { stages: { oll: [{ id: 21, name: 'H', group: 'a', algs: [] }, { id: 22, name: 'Pi', group: 'a', algs: [] }], pll: [], f2l: [] } };
      let sets = [{ id: '1', name: 'Mine', src: '333', cases: ['oll:21'] }, { id: '2', name: 'Mine', src: '333', cases: ['oll:22'] }];
      globalThis.fetch = async u => ({ ok: true, status: 200, headers: new Map(), json: async () => String(u).includes('own-sets') ? sets : {} });
      const m = await import(web + '/own-sets.js'), { cut } = await import(web + '/html.js');
      console.log(JSON.stringify([await m.timerWay(sets[1]), m.srcName('clock'), m.srcName('sets:later'), cut('ab😀d', 3)])); process.exit(0);""", None)
    assert got[0] == ["oll", [["oll", ["22"]]], 0], got[0]
    assert got[1] == "clock" and "later" in got[2].lower() and got[3] == "ab😀"


def test_other_files_are_refused_with_a_sentence():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const m = await import(web + '/own-sets.js'), out = [];
      for (const t of ['', '[]', '{"kind":"x"}', 'null', '{"kind":"cubing-atlas-set","cases":5}']) try { m.readFile(t); out.push('read'); } catch (e) { out.push(e.message); }
      console.log(JSON.stringify(out)); process.exit(0);""", None)
    assert set(got) == {"This file is not a set of cases."}


def test_the_panel_offers_sets_only_where_a_case_can_be_in_one():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const m = await import(web + '/case-notes.js');
      console.log(JSON.stringify([['oll', ['case', 'alg']], ['oll', ['alg']], ['bldalg', ['case', 'alg']], ['two', ['case', 'alg']]].map(([s, w]) => m.notesHtml(s, 'x', 'R', w).includes('data-toset')))); process.exit(0);""", None)
    assert got == [True, False, False, True]
