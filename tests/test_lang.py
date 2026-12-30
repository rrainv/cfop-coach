"""Another language: the word lists fit together, and what is not in them stays as it is."""
import json
import re
from pathlib import Path

import pytest

from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

LANG = Path(__file__).resolve().parent.parent / "web" / "lang"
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
            "R U R' U'", "2", "Nobody wrote this", "Status of AB, edges from UF: Unseen", "4. 2-look OLL: make the cross", "Move PLL Ga to another stage: Stage 3"]
    got = node(START + "const list = JSON.parse((await import('fs')).readFileSync(data[0], 'utf8')); L.useWords(list); console.log(JSON.stringify([data[1].map(L.t), [...L.missing]])); process.exit(0)",
               [str(LANG / "es.json"), asks])
    said, missing = got
    assert said[0] == "57 de 57" and said[1] == " 12 de 57\n" and said[2] == "Biblioteca 3x3"
    assert said[3] == "Subir OLL 45" and said[4] == "Aprende OLL 44" and said[6] == "Abrir PLL T"
    assert said[5] == asks[5] and said[7:10] == asks[7:10] and "Nobody wrote this" in missing          # never half a sentence
    assert said[11].startswith("4. OLL en 2 pasos") and said[12] == "Llevar PLL Ga a otra etapa: Etapa 3"


def test_english_needs_no_list():
    assert node(START + "console.log(JSON.stringify([L.t('Close'), L.langNow()])); process.exit(0)", None) == ["Close", "en"]


def test_words_and_settings_are_found_in_the_language_of_the_app():
    page = """globalThis.matchMedia = () => ({ matches: true, addEventListener() {} }); globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
      globalThis.window = globalThis; Object.assign(globalThis.document, { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: {} });"""
    got = node("""globalThis.document = { documentElement: { dataset: {}, style: {} } }; globalThis.addEventListener = () => {};""" + page + """
      const L = await import(web + '/lang.js'), p = await import(web + '/words-page.js');
      const ask = () => [p.fits('slot', 'hueco'), p.fits('auf', 'ultimo giro'), p.fits('slot', 'slot')];
      const en = ask(); L.useWords(data); console.log(JSON.stringify([en, ask()])); process.exit(0)""", words("es"))
    assert got == [[False, False, True], [True, True, True]]
