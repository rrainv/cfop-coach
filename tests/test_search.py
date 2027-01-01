"""The matching of the search over the whole app (web/search-index.js), run through Node."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def node(code, data=None):
    script = ("import { readFileSync } from 'node:fs'; const web = process.argv[1]; const data = JSON.parse(readFileSync(0, 'utf8')); "
              f"const s = await import(web + '/search-index.js'); {code}")
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web").as_uri()], input=json.dumps(data),
                       capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def case(key, title, *names, words=(), algs=()):
    return {"kind": "case", "key": key, "title": title, "names": [title, *names], "words": list(words), "algs": list(algs)}


ENTRIES = [
    case("oll1", "OLL 1 Runway", "OLL 1", "Runway", words=["3x3", "Dot"]),
    case("oll7", "OLL 7", "OLL 7", words=["3x3"], algs=["r U R' U R U2 r'"]),
    case("oll10", "OLL 10", "OLL 10", words=["3x3"]),
    case("oll26", "OLL 26 Anti-Sune", "OLL 26", "Anti-Sune", words=["3x3"], algs=["R U2 R' U' R U' R'"]),
    case("oll27", "OLL 27 Sune", "OLL 27", "Sune", words=["3x3"], algs=["R U R' U R U2 R'"]),
    case("pllT", "T perm", "PLL T", words=["3x3"], algs=["R U R' U' R' F R2 U' R' U' R U R' F'"]),
    case("eg1", "EG-1 Sune 3", "Sune 3", words=["2x2", "222"]),
    case("sq", "Star / 7-1", words=["Square-1", "sq1"], algs=["/ 3,0 / -1,2 /"]),
    case("pyra", "Last edge from the right", words=["Pyraminx", "pyra"]),
    case("fm", "Three corners: UFR FDL RDF", "UFR FDL RDF", algs=["D R U R' D' R U' R'"]),
    {"kind": "lesson", "key": "l1", "title": "What a commutator is", "words": ["Blindfolded", "3bld"]},
    {"kind": "page", "key": "p1", "title": "Library", "names": ["Library", "Pyraminx Library"], "words": ["Pyraminx"]},
    {"kind": "word", "key": "w1", "title": "Headlights"},
]


def found(*queries):
    got = node("const ix = s.prepare(data[0]); console.log(JSON.stringify(data[1].map(q => s.search(ix, q).map(r => r.entry.key))))", [ENTRIES, list(queries)])
    return dict(zip(queries, got))


def test_spellings_become_one():
    pairs = [("Anti-Sune", "anti sune"), ("antisune", "ANTI SUNE"), ("T-perm", "tperm"), ("T perm", "t  Perm"), ("EG-1", "eg 1"), ("Square-1", "sq1"), ("2-look", "two look")]
    got = node("console.log(JSON.stringify(data.map(p => p.map(s.normalise))))", pairs)
    for a, b in got:
        assert a == b
    assert node("console.log(JSON.stringify([s.squash('oll 7'), s.squash('star 7 1'), s.squash('t perm')]))") == ["oll7", "star7 1", "tperm"]


def test_exact_names_and_prefixes_come_first():
    assert found("UFR FDL")["UFR FDL"] == ["fm"]
    r = found("sune", "antisune", "anti-sune", "oll 1", "oll1", "oll 2", "T perm", "t-perm", "tperm", "7-1", "eg1", "eg-1 sune", "pll t")
    assert r["sune"][0] == "oll27" and set(r["sune"]) == {"oll27", "oll26", "eg1"}
    assert r["antisune"][0] == r["anti-sune"][0] == "oll26"
    assert r["oll 1"][:2] == r["oll1"][:2] == ["oll1", "oll10"]
    assert r["oll 2"][:2] == ["oll26", "oll27"]
    assert r["T perm"][0] == r["t-perm"][0] == r["tperm"][0] == r["pll t"][0] == "pllT"
    assert r["7-1"][0] == "sq"
    assert r["eg1"] == r["eg-1 sune"] == ["eg1"]


def test_typing_slips_event_names_and_nothing():
    r = found("sunne", "antisnue", "runwya", "comutator", "headlihgts", "pyraminx", "pyraminx library", "zzzz", "", "  ")
    assert r["sunne"][0] == "oll27" and r["antisnue"][0] == "oll26" and r["runwya"] == ["oll1"]
    assert r["comutator"] == ["l1"] and r["headlihgts"] == ["w1"]
    assert r["pyraminx"][0] == "p1" and "pyra" in r["pyraminx"] and r["pyraminx library"][0] == "p1"
    assert r["zzzz"] == r[""] == r["  "] == []


def test_a_name_that_could_be_moves_is_found_by_its_name():
    got = node("""const ix = s.prepare([{ kind: 'page', key: 'a', title: '1LLL' }, { kind: 'case', key: 'b', title: 'Sune', algs: ["R U R' U R U2 R'"] }]);
        console.log(JSON.stringify(['1lll', "R U R'"].map(q => s.search(ix, q).map(x => x.entry.key))))""")
    assert got == [["a"], ["b"]]


def test_search_by_moves():
    r = found("R U R' U R U2 R'", "R U R' U R U2", "(r U R' U) R U2 r'", "RUR'URU2R'", "R' F R2 U'", "r u r' u r u2 r'", "R U’ R’", "3,0/-1,2", "M2 U M2")
    assert r["R U R' U R U2 R'"][0] == r["R U R' U R U2"][0] == r["RUR'URU2R'"][0] == "oll27"
    assert r["(r U R' U) R U2 r'"][0] == "oll7"
    assert r["R' F R2 U'"] == ["pllT"]
    assert "oll7" in r["r u r' u r u2 r'"]
    assert r["R U’ R’"][0] == "oll26"
    assert r["3,0/-1,2"] == ["sq"]
    assert r["M2 U M2"] == []
    assert node("console.log(JSON.stringify(data.map(s.movesOf)))", ["sune", "T perm", "R U R'", "Rw U2 3Rw'", "R++ D--", "eg1"]) == ["", "", "R U R'", "Rw U2 3Rw'", "R++ D--", ""]


def test_grouped_by_kind_with_a_few_each():
    got = node("""const many = Array.from({ length: 30 }, (_, i) => ({ kind: i < 20 ? 'case' : 'lesson', key: 'k' + i, title: 'Edge ' + i }));
        many.push({ kind: 'word', key: 'w', title: 'Edge' });
        console.log(JSON.stringify(s.group(s.search(s.prepare(many), 'edge')).map(g => [g.kind, g.items.length, g.more])))""")
    assert got == [["word", 1, 0], ["case", 7, 13], ["lesson", 4, 6]]


def test_quick_enough_for_every_key():
    ms = node("""const faces = ['R', 'U', "R'", "U'", 'F2', 'r', 'M'], words = ['sune', 'corner', 'edge', 'parity', 'flip', 'twist', 'block', 'bar', 'headlights', 'pair'];
        const list = Array.from({ length: 2600 }, (_, i) => ({ kind: 'case', key: 'k' + i, title: `${words[i % 10]} ${words[(i * 7) % 10]} ${i}`, words: ['event ' + (i % 12), 'group' + (i % 90)],
          algs: Array.from({ length: 4 }, (_, a) => Array.from({ length: 12 }, (_, j) => faces[(i + a * 3 + j * j) % 7]).join(' ')) }));
        const ix = s.prepare(list), asked = ['s', 'su', 'e', 'c 1', 'sune', 'headlihgts', 'xqzvwk', 'corner 7', "R U R' U", 'R U', 'F2 r M U'];
        for (const q of asked) s.search(ix, q);
        const t = performance.now(); for (let n = 0; n < 5; n++) for (const q of asked) s.search(ix, q);
        console.log(JSON.stringify((performance.now() - t) / (5 * asked.length)))""")
    assert ms < 30, ms


def test_every_setting_of_the_page_can_be_found():
    page = "".join((ROOT / "web" / f"{f}.js").read_text(encoding="utf-8") for f in ("settings", "backups", "theme", "keys-page", "left-hand"))
    listed = node("console.log(JSON.stringify(s.SETTINGS.map(x => x.slice(0, 2))))")
    where = {w for w, _ in listed}
    for key, words in re.findall(r"\['(\w+)', '([^']+)', '(?:int|number|bool)'\]", page):
        assert f"#set-{key}" in where, key
    for w, name in listed:
        if w.startswith("#set-"):
            key = w[5:]
            assert f"'{key}'" in page, key
        else:
            marker = w[1:] if w.startswith("#") else w.split("=")[1][:-1]
            if marker.endswith("-scheme"):                                                             # made from the list of the schemes
                assert re.search(rf"^  {marker[:-7]}: ", (ROOT / "web" / "schemes.js").read_text("utf-8"), re.M)
                continue
            assert marker in page, w
    tabs = re.findall(r"^  \w+: \['([^']+)', '", page, re.M)
    assert len(tabs) == 12 and {t for t, in node("console.log(JSON.stringify(s.SETTINGS.map(x => [x[2]])))")} <= set(tabs)      # each opens its tab


def test_every_practice_of_every_event_is_among_the_trainers():
    from tests.test_player import node as run
    got = run("""await import(web + '/../tests/page_stub.mjs');
        const { trainers } = await import(web + '/trainers.js'), { EVENT_NAMES } = await import(web + '/event-names.js');
        const list = await trainers(), keys = list.map(t => t.event + ':' + t.id);
        console.log(JSON.stringify({ n: list.length, twice: keys.length - new Set(keys).size, bad: list.filter(t => !t.name || typeof t.open !== 'function').length,
          events: [...new Set(list.map(t => t.event))], keys })); process.exit(0)""", None)
    assert not got["twice"] and not got["bad"] and got["n"] > 100
    assert set(got["events"]) == {"3x3", "oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto", "roux", "bld", "fourbld", "fivebld", "mbld", "fmc"}
    assert {"3x3:inspect", "mega:star", "fmc:htr", "four:parity", "two:bars", "fourbld:hold"} <= set(got["keys"]) and "fivebld:hold" not in got["keys"]


def test_other_alphabets_are_found():
    """The names of the app in Russian are searched as well, with a typing slip, and й and ё as people write them."""
    data = [{"kind": "page", "key": "cross", "title": "Cross", "names": ["Cross", "Крест"], "words": ["Одной рукой"]}, {"kind": "page", "key": "timer", "title": "Timer", "names": ["Timer", "Таймер"]},
            {"kind": "lesson", "key": "star", "title": "The star", "names": ["The star", "Звёзды"]}]
    got = node("const ix = s.prepare(data); console.log(JSON.stringify(['крест', 'КРЕ', 'таймре', 'звезды', 'крест одной', 'timer', 'ничего'].map(q => s.search(ix, q).map(r => r.entry.key))))", data)
    assert got == [["cross"], ["cross"], ["timer"], ["star"], ["cross"], ["timer"], []]


def test_everyday_words_lead_somewhere():
    """What a newcomer types. Each word finds the thing it means first among the things that are neither a page nor a case."""
    source = (ROOT / "web/search-things.js").read_text("utf-8")
    table = source[source.index("const THINGS = ["):source.index("\n];") + 3].replace("const THINGS", "globalThis.THINGS")
    names = {k: 1 for k in re.findall(r"\b(switchTab|openSetting|timer|chooseSession)\(", table)}
    want = {"import": "bring", "cstimer": "bring", "how to solve a cube": "first", "notation": "moves", "ao5": "records", "pb": "records", "delete solve": "solves", "sub 20": "goal", "warmup": "warmup", "camera": "film",
            "print": "printscr", "print algs": "printcases", "account": "people", "donate": "support", "old pochmann": "op", "finger tricks": "fingers", "colour blind": "colours", "hard to recognise": "hard", "lube": "puzzle", "which cube to buy": "puzzle", "nerves": "firstcomp", "wca id": "firstcomp", "color neutral": "neutral", "sub 30": "goal", "zz": "zz", "lse": "rouxsteps", "audio": "words3", "privacy": "privacy", "печать": "printscr"}
    got = node(f"const {', '.join(f'{n} = () => 0' for n in names)}; {table} const ix = s.prepare(THINGS.map(([key, title, , , names, words]) => ({{ kind: 'page', key, title, names: [title, ...names], words }})));"
               "console.log(JSON.stringify(data.map(q => s.search(ix, q)[0]?.entry.key)))", list(want))
    assert dict(zip(want, got)) == want


def test_typos_questions_and_unknown_words_still_find_something():
    def first(*queries):
        return node("const ix = s.prepare(data.entries); console.log(JSON.stringify(data.q.map(q => s.search(ix, q)[0]?.entry.key ?? null)))", {"entries": ENTRIES, "q": queries})
    assert first("t prm", "where is the t perm", "what is a comutator", "how do i find headlihgts") == ["pllT", "pllT", "l1", "w1"]
    assert first("zzqx t perm", "sune zzqx") == ["pllT", "oll27"]                      # one word that stands for nothing
    assert first("qwertyuiop", "how do i", "  ", "zz qq") == [None] * 4
    ru = [{"key": k, "title": k, "names": [n], "words": []} for k, n in (("roux", "Что такое Roux"), ("hold", "Как держать куб"), ("parity", "Паритет"), ("film", "Снять видео"))]
    got = node("const ix = s.prepare(data.entries); console.log(JSON.stringify(data.q.map(q => s.search(ix, q)[0]?.entry.key ?? null)))", {"entries": ru, "q": ["что такое паритет", "как снять видео", "какой паритет", "тамер"]})
    assert got == ["parity", "film", "parity", None]
    # a query that is answered as it stands is not widened
    assert first("sune", "t perm", "R U R' U R U2 R'") == ["oll27", "pllT", "oll27"]
