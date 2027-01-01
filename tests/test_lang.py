"""Another language: the word lists fit together, and what is not in them stays as it is."""
import json
import re
from pathlib import Path

import pytest

from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

LANG = Path(__file__).resolve().parent.parent / "web" / "lang"
# The languages whose guides and clues are finished. The tests below hold them to that.
DONE = ("ru",)
LISTS = sorted(p.stem for p in LANG.glob("*.json"))
START = """globalThis.document = { documentElement: { dataset: {} } }; globalThis.addEventListener = () => {};
const L = await import(web + '/lang.js'); """


def words(lang):
    pairs = json.loads((LANG / f"{lang}.json").read_text("utf-8"), object_pairs_hook=list)
    assert len({k for k, _ in pairs}) == len(pairs)
    return dict(pairs)


@pytest.mark.parametrize("lang", LISTS)
def test_both_sides_have_the_same_places(lang):
    number = re.compile(r"\{\d\}|\d+(?:[.:,]\d+)*")
    plain = lambda s: number.sub(lambda m: m[0] if m[0][0] == "{" else "#", s)
    seen = {}
    for en, to in words(lang).items():
        assert to.strip() == to and en.strip() == en and to, en
        assert plain(en).count("#") == plain(to).count("#") and en.count("{}") == to.count("{}"), en
        assert sorted(re.findall(r"\{\d\}", en)) == sorted(re.findall(r"\{\d\}", to)), en
        assert "\u2013" not in to and "\u2014" not in to and "!" not in to, en
        assert seen.setdefault(plain(en), plain(to)) == plain(to), en          # two entries that only differ in a number say the same


def test_the_list_of_languages_is_the_folder():
    got = node(START + "console.log(JSON.stringify(L.LANGS.map(l => l[0]))); process.exit(0)", None)
    assert sorted(got) == sorted(["en", *LISTS])


def test_numbers_names_and_unknown_texts():
    asks = ["57 of 57", " 12 of 57\n", "3x3 library", "Move OLL 45 up", "Learn OLL 44", "Learn one group until it runs, then add the next.", "Open PLL T",
            "R U R' U'", "2", "Nobody wrote this", "Status of AB, edges from UF: Unseen", "4. 2-look OLL: make the cross", "Move PLL Ga to another stage: Stage 3", "7. The first layer", "Next: 12. When a corner is in an odd place", "3. Nobody wrote this", "It comes up about once in 21 solves.", "5 solves, the last one 12.07 today.", "11 moves", "Four pairs in 30 moves. Two of them can be planned one pair ahead.", "Pyraminx: 9. Find the yellow edge first"]
    got = node(START + "const list = JSON.parse((await import('fs')).readFileSync(data[0], 'utf8')); L.useWords(list); console.log(JSON.stringify([data[1].map(L.t), [...L.missing]])); process.exit(0)",
               [str(LANG / "ru.json"), asks])
    said, missing = got
    assert said[0] == "57 из 57" and said[1] == " 12 из 57\n" and said[2] == "Библиотека 3x3"
    assert said[3] == "Поднять OLL 45" and said[4] == "Учить OLL 44" and said[6] == "Открыть PLL T"
    assert said[5] == asks[5] and said[7:10] == asks[7:10] and "Nobody wrote this" in missing          # never half a sentence
    assert said[11].startswith("4. OLL в 2 шага") and said[12] == "Перенести PLL Ga на другой этап: Этап 3"
    assert said[13] == "7. Первый слой" and said[14].startswith("Дальше: 12. Когда угол") and said[15] == asks[15]
    assert said[16] == "Встречается примерно раз в 21 сборку." and said[17] == "5 сборок, последняя сегодня: 12.07."
    assert said[20] == "Pyraminx: 9. Сначала найди жёлтое ребро"
    assert said[18] == "11 ходов" and said[19].startswith("Четыре пары за 30 ходов. Две")


def test_a_clue_is_translated_when_all_its_sentences_are_known():
    got = node(START + "L.useWords({ 'A bar in front.': 'Una barra delante.', 'Hold 2 at the back.': 'Sujeta 2 detrás.' }); console.log(JSON.stringify(data.map(L.t))); process.exit(0)",
               ["A bar in front. Hold 3 at the back.", "A bar in front. Nobody wrote this."])
    assert got == ["Una barra delante. Sujeta 3 detrás.", "A bar in front. Nobody wrote this."]


def test_russian_counts_in_three_ways():
    got = node(START + """L.useWords({ '2 moves': '2 [ход|хода|ходов]', '2 cases of {}, 3 left.': '2 [случай|случая|случаев] {}, осталось 3.' });
      console.log(JSON.stringify(data.map(L.t))); process.exit(0)""", ["1 moves", "3 moves", "5 moves", "11 moves", "14 moves", "21 moves", "112 moves", "2.5 moves", "7 cases of OLL 45, 3 left."])
    assert got == ["1 ход", "3 хода", "5 ходов", "11 ходов", "14 ходов", "21 ход", "112 ходов", "2.5 хода", "7 случаев OLL 45, осталось 3."]


def test_english_needs_no_list():
    assert node(START + "console.log(JSON.stringify([L.t('Close'), L.langNow()])); process.exit(0)", None) == ["Close", "en"]


def test_words_and_settings_are_found_in_the_language_of_the_app():
    page = """globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
      globalThis.window = globalThis; Object.assign(globalThis.document, { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: {} });"""
    got = node("""globalThis.document = { documentElement: { dataset: {}, style: {} } }; globalThis.addEventListener = () => {};""" + page + """
      const L = await import(web + '/lang.js'), p = await import(web + '/words-page.js');
      const ask = () => [p.fits('slot', 'место пары'), p.fits('auf', 'последний ход'), p.fits('slot', 'slot')];
      const en = ask(); L.useWords(data); console.log(JSON.stringify([en, ask()])); process.exit(0)""", {"Slot": "Слот, место пары", "Adjusting the U face: the last turn of the top that lines everything up.": "Подгонка верха: последний ход, который всё выравнивает."})
    assert got == [[False, False, True], [True, True, True]]


@pytest.mark.parametrize("lang", DONE)
def test_every_clue_of_the_events_that_are_done_is_there(lang):
    """The clues are built from few sentences. A rebuilt data file with new words needs them in the list as well."""
    data = LANG.parent.parent / "data"
    clues = set()

    def walk(x, inside=False):
        if isinstance(x, dict):
            for k, v in x.items():
                walk(v, inside or k in ("clue", "clues", "hold", "rule"))
        elif isinstance(x, list):
            for v in x:
                walk(v, inside)
        elif inside and isinstance(x, str) and re.search(r"[a-z]{3}", x):
            clues.update(s for s in re.split(r"\n|(?<=[.?]) (?=[A-Z])", x) if s)
    for f in ("cfop_dataset", "two_cases", "pyra_cases", "skewb_cases", "mega_cases", "sq_cases", "pyra_packs", "mega_packs", "fto_packs", "sq_packs", "hls_cases", "leg1_cases"):
        walk(json.loads((data / f"{f}.json").read_text("utf-8")))
    # a case or a trigger in a sentence is a part of its own on the page: {0}
    plain = lambda t: re.sub(r"\d+(?:[.:,]\d+)*", "#", re.sub(r"\{\d\}|OLL \d+|Anti-Sune|Sune", "@", t))
    have = {plain(s) for k in words(lang) for s in [k, *re.split(r"(?<=[.?]) (?=[A-Z])", k)]}
    missing = sorted(c for c in clues if plain(c) not in have)
    assert len(clues) > 200 and not missing, missing[:20]


@pytest.mark.parametrize("lang", DONE)
def test_whole_clues_come_out_translated(lang):
    """As the page does it: a clue is only translated when every sentence of it is an entry of its own."""
    files = ["two_cases", "pyra_cases", "skewb_cases", "mega_cases", "sq_cases", "fto_cases", "pyra_packs", "mega_packs", "fto_packs", "sq_packs",
             "hls_cases", "leg1_cases", "two_packs", "skewb_packs", "big_cases", "coll_cases", "zbll_cases", "ollcp_cases", "ell_cases", "vls_cases",
             "slot_cases", "cls_cases", "zbls_cases", "sbls_cases", "roux_cases"]
    left = node(START + f"""const fs = await import('node:fs'), root = new URL(web + '/../').pathname.replace(/^\\/(?=[A-Z]:)/, '');
const read = f => JSON.parse(fs.readFileSync(decodeURI(root) + f, 'utf8')); L.useWords(read('web/lang/{lang}.json')); const bad = []; let all = 0;
const walk = (x, inside) => {{ if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => walk(v, inside || k === 'clue' || k === 'clues'));
  else if (inside && typeof x === 'string' && /[a-z]{{3}}/.test(x)) {{ all++; if (L.t(x) === x) bad.push(x); }} }};
for (const f of {json.dumps(files)}) walk(read(`data/${{f}}.json`), false);
console.log(JSON.stringify([all, bad.length, bad.slice(0, 10)])); process.exit(0)""", None)
    assert left[0] > 4000 and left[1] == 0, left


GUIDES = ("first-solve", "first-case", "read-picture", "learn-alg", "first-pair", "plan-cross", "read-pll", "read-oll", "read-pyra", "read-two", "read-skewb", "read-mega", "read-fto", "event-guide-text")


@pytest.mark.parametrize("lang", DONE)
@pytest.mark.parametrize("name", GUIDES)
def test_what_atlas_says_is_there(name, lang):
    """What he says and the titles of his steps, sentence by sentence, as the page looks them up."""
    text = (LANG.parent / f"{name}.js").read_text("utf-8")
    split = lambda t: re.split(r"(?<=[.?]) (?=[A-Z])", t)
    plain = lambda t: re.sub(r"\d+(?:[.:,]\d+)*", "#", t)
    have = {plain(s) for k in words(lang) for s in [k, *split(k)]}
    said = [m[2].replace("\\'", "'") for m in re.finditer(r"\b(?:say|title|done): (['\"`])((?:\\.|(?!\1).)*)\1", text)]
    found = [s for t in said for part in re.split(r"\$\{[^}]*\}", t) for s in split(part.strip()) if re.search(r"[a-z]{2}", s) and s[-1] in ".?" or s and part == t]
    missing = [s for s in found if plain(s) not in have]
    assert len(found) >= 10 and not missing, missing[:10]


def test_a_name_may_stand_in_one_sentence_of_a_longer_text():
    got = node("""
        const L = await import(web + '/lang.js'); L.useWords({ 'This is the {} before.': 'Este es el {} antes.', 'It moves.': 'Se mueve.', 'Hold 2 of {}.': 'Toma 2 de {}.' });
        console.log(JSON.stringify([L.t('This is the Skewb before. It moves.'), L.t('It moves. Hold 3 of OLL 45.'), L.t('It moves. Nobody knows this one.'), L.t('Next: 4. This is the T perm before.'), L.t('Next: It moves.')])); process.exit(0)""", None)
    assert got == ["Este es el Skewb antes. Se mueve.", "Se mueve. Toma 3 de OLL 45.", "It moves. Nobody knows this one.", "Next: 4. Este es el T perm antes.", "Next: Se mueve."]


def test_every_lesson_is_translated():
    """All texts of the lessons and their rounds, looked up as the page does it. Names of cases and triggers stay as they are."""
    left = node((Path(__file__).parent / "lesson_words.mjs").read_text("utf-8"), None)
    names = re.compile(r"^(?:A Sune|Anti-Sune|Barrel|Kite|Megaminx|Peanut|Pyraminx|Sexy|Skewb|CFOP|Sune|Yau|Hoya|Muffin|Ortega|Roux|Scallop|Shield|Star|(?:Left Sexy|Super Sledge|Sledge|Good Niky|Hedge)\.?|(?:Corner move|Corners|Edges) \d+)$")
    # the pictures {e:U}, {parity} and {eb} are filled in by the page
    missing = [(f, x) for f, list_ in left.items() for x in list_ if not names.match(x) and not re.match(r"[\w:.]+(?:\+[\w:.]+)+$", x) and "{" not in x and "3034 of the 3397" not in x]
    assert not missing, missing[:15]


def test_names_of_lessons_after_a_word():
    js = """const L = await import(process.argv[1] + '/lang.js'); L.useWords({ 'After that:': 'Потом:', 'Open:': 'Открыть:', 'One, two': 'Раз, два', 'Three': 'Три', '# round right and it rests.': 'Ещё #.', 'Time.': 'Пора.' });
      console.log(JSON.stringify(['After that: One, two, Three.', 'Open: Three', 'Open: Four', 'Time. 1 round right and it rests.'].map(L.t)))"""
    import json, subprocess
    from pathlib import Path
    web = (Path(__file__).parent.parent / "web").as_uri()
    out = subprocess.run(["node", "--input-type=module", "-e", js, web], capture_output=True, text=True, encoding="utf-8")
    assert json.loads(out.stdout or "null") == ["Потом: Раз, два, Три.", "Открыть: Три", "Open: Four", "Пора. Ещё 1."], out.stderr


TODAY = [
    "Review 1 case",
    "Review 5 cases",
    "Speed round: OLL 21",
    "Speed round: PLL Gc",
    "Learn OLL 21",
    "Learn PLL Gc",
    "Learn F2L 7",
    "This round takes the first 12.",
    "Tell them apart: OLL 21 and OLL 22",
    "Tell them apart: PLL Ga, PLL Gb and PLL Gc",
    "Still apart? G perms",
    "Your alg has 14 moves and takes you 3.4 s.",
    "At the speed of your other OLLs it would take 2.1 s.",
    "At the speed of your other PLLs it would take 2.1 s.",
    "Two slow tries, five fast ones, then four timed among other cases.",
    "Your crosses take 3.4 s.",
    "Your pairs take 3.4 s.",
    "Your OLLs take 3.4 s.",
    "Your PLLs take 3.4 s.",
    "A sub-20 solve leaves about 2.5 s for it.",
    "A sub-20 solve leaves about 2.5 s for each.",
    "30% of the last ones did not work out.",
    "You are learning 1 case and set yourself 2 at once.",
    "You are learning 2 cases and set yourself 3 at once.",
    "You named the wrong case in 3 of your last 10 looks at this set.",
    "Mostly OLL 21 and OLL 22, 3 times.",
    "Mostly OLL 21 and OLL 22, 1 time.",
    "You last looked at them 5 days ago.",
    "You last looked at them 1 day ago.",
    "One round shows whether you still tell them apart.",
    "At your usual speed",
    "You",
    "Aim",
    "The app has 3 solves of yours.",
    "The app has 1 solve of yours.",
    "The app has no solves of yours.",
    "With five it can say what fits your level.",
    "Your solves are around 23.8 s, but the app does not know which part takes the time.",
    "You know 50% of what comes up.",
    "The rest costs you a second look.",
    "Work on your cross",
    "Work on your F2L pairs",
    "Work on your OLL",
    "Work on your PLL",
    "More to gain here than anywhere else: about 1.5 s per solve.",
    "To gain: about 1.5 s per solve.",
    "Your last 12 solves took 0.8 s longer there than the 12 before.",
    "In one solve of four it takes at least 1.3 s longer than usual.",
    "This comes from the step times of your own solves.",
    "Cross: find out what is behind it",
    "F2L: find out what is behind it",
    "OLL: find out what is behind it",
    "PLL: find out what is behind it",
    "Cross and F2L: find out what is behind it",
    "Last layer: find out what is behind it",
    "You took OLL 21 and OLL 22 for each other 3 times in the quiz.",
    "Go on with the lesson Keyhole",
    "4 of its 12 cases are done.",
    "It comes up about once in 18 solves.",
    "Time five solves",
    "1011 solves, the last one 22.516 yesterday.",
    "1011 solves, the last one 22.516 today.",
    "1011 solves, the last one 22.516 5 days ago.",
    "1 solve, the last one 22.516 today.",
    "0% of cases marked known",
    "Next new: PLL Gc, PLL Nb.",
    "Known well enough",
    "Not wanted"
]


def test_the_first_page_is_translated():
    """Sentences as app/suggest.py and web/today.js make them, with real numbers and names."""
    got = node(START + "L.useWords(JSON.parse((await import('fs')).readFileSync(data[0], 'utf8'))); console.log(JSON.stringify(data[1].map(L.t))); process.exit(0)", [str(Path(__file__).resolve().parent.parent / "web/lang/ru.json"), TODAY])
    assert [(a, b) for a, b in zip(TODAY, got) if half(b)] == []


def half(text):
    """Not translated, or only in part: brackets or an English word are left. Names of lessons and sets stay."""
    return "[" in text or "{" in text or not any("а" <= c <= "я" for c in text) or re.search(r"[a-z]{3,}", re.sub(r"Keyhole|Cross|G perms", "", text))


def test_what_waits_for_a_review_is_translated():
    """The first card of Today as the app makes it, with every mix of known, learning and flagged cases, few and many."""
    from datetime import datetime, timedelta, timezone
    from itertools import product
    from app import suggest
    now, ids, said = datetime(2026, 12, 28, 18, 0, tzinfo=timezone.utc), [str(i) for i in range(1, 58)], set()
    kinds = ({"status": "comfortable", "comfort": 3}, {"status": "learning", "comfort": 3}, {"status": "comfortable", "comfort": 2})
    for many in product((0, 1, 3, 15), repeat=3):
        for days in (1, 2, 5):
            mine = [k for k, n in zip(kinds, many) for _ in range(n)]
            states = {f"oll:{i}": {**k, "due": (now - timedelta(days=days, hours=1)).isoformat()} for i, k in zip(ids, mine)}
            card = suggest.due([{"stage": "oll", "case_id": k.split(":")[1], "kind": "overdue", "reason": ""} for k in states], states, now)
            said |= {card["title"], *card["why"]} if card else set()
    said = sorted(said); assert any("waiting" in x for x in said) and len(said) > 60
    got = node(START + "L.useWords(JSON.parse((await import('fs')).readFileSync(data[0], 'utf8'))); console.log(JSON.stringify(data[1].map(L.t))); process.exit(0)", [str(LANG / "ru.json"), said])
    assert [(a, b) for a, b in zip(said, got) if half(b)] == []


def test_solving_your_own_cube_is_translated():
    """What the beginner's helper says, step by step, on real cubes, and about stickers that cannot be right."""
    import random
    from app import beginner
    from pipeline.cube import Cube
    rng, said = random.Random(8), set()
    for i in range(160):
        cube = Cube.solved().apply(" ".join(rng.choice("URFDLB") + rng.choice(("", "'", "2")) for _ in range(20)))
        said |= {step["say"] for step in beginner.walk(cube, bool(i % 2))}
    solved = {"U": "Y" * 9, "R": "O" * 9, "F": "G" * 9, "D": "W" * 9, "L": "R" * 9, "B": "B" * 9}
    for other in "YOGWRB":
        for side, c in solved.items():
            if c[0] != other:
                said.add(beginner.problem({**solved, side: other + c[1:]})["problem"])
    said = sorted(said); assert len(said) > 130
    got = node(START + "L.useWords(JSON.parse((await import('fs')).readFileSync(data[0], 'utf8'))); console.log(JSON.stringify(data[1].map(L.t))); process.exit(0)", [str(LANG / "ru.json"), said])
    assert [(a, b) for a, b in zip(said, got) if half(b.replace("Anti-Sune", ""))] == []


def test_every_sentence_with_a_number_chooses_its_words():
    """No brackets with three forms reach the page, also when a number stands in an open place or has two words of its own."""
    got = node(START + """L.useWords({ 'Review {} cases': 'Повторить {} [случай|случая|случаев]', '2 solves are left out.': '2 [сборка|сборки|сборок] не [учтена|учтены|учтены].' });
        console.log(JSON.stringify(['Review 5 cases', 'Review 1 cases', '21 solves are left out.', '5 solves are left out.'].map(L.t))); process.exit(0)""", None)
    assert got == ["Повторить 5 случаев", "Повторить 1 случай", "21 сборка не учтена.", "5 сборок не учтены."]


def test_the_explanations_of_the_f2l_lessons_are_translated():
    """They come from the server, and a page translates them paragraph by paragraph."""
    from fastapi.testclient import TestClient
    from app.main import app
    said, found = set(), TestClient(app).get("/api/lessons").json()

    def walk(x, key=""):
        if isinstance(x, (dict, list)):
            for k, v in x.items() if isinstance(x, dict) else ((key, v) for v in x):
                walk(v, k)
        elif isinstance(x, str) and key in ("how", "look"):
            said.update(p for p in x.split("\n") if p)
    walk(found); said = sorted(said); assert len(said) > 15
    got = node(START + "L.useWords(JSON.parse((await import('fs')).readFileSync(data[0], 'utf8'))); console.log(JSON.stringify(data[1].map(L.t))); process.exit(0)", [str(LANG / "ru.json"), said])
    assert [(a, b) for a, b in zip(said, got) if half(b)] == []


def test_a_sentence_put_into_an_element_that_is_there_is_seen_whole():
    """The glossary marks a word in it at once, so the page tells of three new parts. The sentence around them has to be looked up, not the parts."""
    code = (LANG.parent / "lang.js").read_text("utf-8")
    assert "m.addedNodes.length > 1 && m.target.isConnected && !m.target.closest(SKIP)) sentence(m.target)" in code


def test_a_puzzle_with_black_where_others_have_yellow():
    """Square-1 and Megaminx may be black there, and then the texts say so. The list only has the yellow ones."""
    got = node(START + "L.useWords({ 'Yellow on top, red in front.': 'Жёлтый сверху, красный спереди.', 'White on top, or yellow below.': 'Белый сверху или снизу жёлтый.', 'A black line.': 'Чёрная линия.', 'The grey side, in the middle.': 'Серая сторона, в середине.' }); "
               "console.log(JSON.stringify([data.map(L.t), [...L.missing]])); process.exit(0)",
               ["Black on top, red in front.", "White on top, or black below.", "A black line.", "A black box.", "The black side, in the middle.", "The brown side, in the middle."])
    assert got == [["Чёрный сверху, красный спереди.", "Белый сверху или снизу чёрный.", "Чёрная линия.", "A black box.", "Чёрная сторона, в середине.", "Коричневая сторона, в середине."], ["A black box."]]
