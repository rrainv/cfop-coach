"""The icon styles: the generated file is current, no button is left without a drawing, and events can be told apart."""
import re
from pathlib import Path

import pytest

from pipeline import icons

ROOT = Path(__file__).parent.parent
read = lambda p: (ROOT / p).read_text(encoding="utf-8")
LINE, DRAWN = read("web/icons.css"), read("web/icon-styles.css")
NEW = ("wca", "solid", "two", "puzzle")


def variables(style):
    """The --i- drawings a page in this style has: the blocks that name it, later ones winning."""
    out = {}
    for heads, body in re.findall(r"^(\[data-icons=[^{\n]*)\{\n(.*?)^\}", DRAWN, re.M | re.S):
        if f"[data-icons={style}]" in heads.split(","):
            out.update(re.findall(r"--i-([\w-]+):(url\(.*\));", body))
    return out


def menu(style):
    """Selector -> drawing, for every rule of icons.css that gives an icon, as the given style shows it."""
    have, out = variables(style), {}
    for selectors, name in re.findall(r'^([^\n{]+)\{--ic:"";--i:var\(--i-([\w-]+)\)', LINE, re.M):
        for sel in re.split(r",(?![^()\[]*\])", selectors):
            out[sel] = name
    for sel, name in re.findall(r"^:is\([^)]*\) ([^{\n]+)\{--i:var\(--i-([\w-]+)\)\}", DRAWN, re.M):
        out[sel] = name
    return {sel: have[name] for sel, name in out.items()}           # a KeyError is a button without a drawing


def test_the_stylesheet_is_what_the_generator_writes():
    assert DRAWN == icons.build(), "run python -m pipeline.icons"


@pytest.mark.parametrize("style", NEW)
def test_every_icon_of_the_line_style_is_drawn_again(style):
    used = set(re.findall(r"var\(--i-([\w-]+)\)", LINE))
    assert used and used <= set(variables(style))
    assert len(menu(style)) > 80
    for name in used:                                               # and it is a new drawing, not the line one
        assert variables(style)[name] != variables("line")[name], name


@pytest.mark.parametrize("style", NEW)
def test_every_event_has_its_own_icon(style):
    shown = menu(style)
    events = re.findall(r'data-toggle="(\w+)"', read("web/index.html"))
    assert sorted(events) == sorted(icons.EVENTS)
    art = [shown[f'#tabs [data-toggle="{e}"]'] for e in events]
    assert len(set(art)) == len(events)


@pytest.mark.parametrize("style", NEW)
def test_pages_with_different_jobs_look_different(style):
    shown = menu(style)
    rules = [s for s in shown if re.fullmatch(r"#tabs (\[data-(tab|sub)=\w+\])+", s)]
    same_job = [{"practice", "algs"}, {"library", "cases"}, {"lessons", "course"}, {"solver", "finder"}]
    seen = {}
    for tab, sub in set(re.findall(r'data-tab="(\w+)"(?: data-sub="(\w+)")?', read("web/index.html"))):
        have = [f"#tabs [data-tab={tab}][data-sub={sub}]", f"#tabs [data-sub={sub}]"] if sub else [f"#tabs [data-tab={tab}]"]
        art = shown[next(s for s in have if s in rules)]
        job = sub or tab
        if job == "finder" and tab == "fmc":
            job = "insertion finder"
        job = next((min(j) for j in same_job if job in j), job)
        assert seen.setdefault(art, job) == job, (tab, sub, seen[art])


def test_the_wca_icons_are_the_files_of_the_project_with_their_licence():
    have = variables("wca")
    for event, name in icons.WCA.items():
        assert have[f"ev-{event}"] == icons.wca(event) and (icons.WCA_FILES / f"{name}.svg").exists()
        assert "<script" not in (icons.WCA_FILES / f"{name}.svg").read_text("utf-8")
    licence = (icons.WCA_FILES / "LICENSE").read_text("utf-8").strip()
    assert "Permission is hereby granted" in licence and licence in DRAWN       # MIT: the notice goes wherever the icons go


def test_puzzle_colours_follow_the_cube_colours_and_none_keeps_the_icon_only_buttons():
    colours = [r for r in DRAWN.splitlines() if "::before,[data-icons=puzzle] .isym" in r]
    assert len(colours) == len(icons.EVENTS)
    for rule in colours:
        assert "var(--c-" in rule and not re.search(r"#[0-9a-f]{6}", rule), rule
    assert re.findall(r"\[data-icons=none\][^{]*::before", DRAWN) == ["[data-icons=none] #tabs button::before"]
