"""The page "What can it do?" (web/features.js): every button opens something that exists."""
import re
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
read = lambda name: (WEB / name).read_text("utf-8")
TEXT = read("features.js")
ROWS = TEXT.split("export const FEATURES = [")[1].split("\n];")[0]


def test_every_page_it_opens_exists():
    pages = read("app.js").split("const PAGES = {")[1].split("};")[0]
    for name in set(re.findall(r"(?:to|part)\('(\w+)'", ROWS)) - {"oll"}:          # the three parts of the library are drawn by one page
        assert re.search(rf"\b{name}: ", pages), name
    menu = set(re.findall(r'data-tab="(\w+)" data-sub="(\w+)"', read("index.html")))
    for event, sub in re.findall(r"to\('(two|mega|sq|bld|mbld|fmc)', '(\w+)'\)", ROWS):
        assert (event, sub) in menu, (event, sub)


def test_the_settings_and_guides_it_names_exist():
    known = read("search-index.js").split("export const SETTINGS = [")[1].split("\n];")[0]
    for where, tab in re.findall(r"setting\('([^']+)', '([^']+)'\)", ROWS):
        assert where == "#plist" or re.search(rf"\['{re.escape(where)}', '[^']+', '{tab}'", known), (where, tab)
    guides = set(re.findall(r"^  (\w+): \{ tab: ", read("page-steps.js"), re.M))
    shown = set(re.findall(r", '(\w+)'\],$", ROWS, re.M)) | set(re.findall(r": '(\w+)'", TEXT.split("const SHOWS = {")[1].split("}")[0]))
    assert len(shown) > 20 and shown <= guides, shown - guides


def test_every_exercise_of_the_practice_page_is_on_it():
    groups = re.findall(r"^  \['([^']+)', \[$", read("practice-page.js"), re.M)
    assert groups and all(f"'{g}'" in TEXT for g in groups), groups
    trainers = set(re.findall(r"^    \['([\w-]+)', '", read("practice-page.js"), re.M))
    assert {"round", "judging"} <= trainers and set(re.findall(r"exercise\('(\w+)'\)", ROWS)) == {"round", "judging"}
    assert set(re.findall(r"'?([\w-]+)'?: '", TEXT.split("const SHOWS = {")[1].split("}")[0])) <= trainers


def test_it_can_be_reached_from_today_settings_search_and_help():
    assert all("switchTab('features')" in read(f) for f in ("today.js", "today-event.js", "settings.js", "search-things.js", "app.js", "news.js"))
