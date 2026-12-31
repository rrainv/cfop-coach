"""The page holds still: what changes with your input keeps its place (steady.js, the bars of the exercises, .keep)."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

WEB = Path(__file__).parent.parent / "web"
read = lambda name: (WEB / name).read_text(encoding="utf-8")

NODE = """
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { steady, longest } = await import(process.argv[1] + 'steady.js');
const lines = { style: {}, clientWidth: 100, textContent: 'a', get offsetHeight() { return Math.max(parseFloat(this.style.minHeight) || 0, 20 * Math.ceil(this.textContent.length / 10)); } };
const known = {}, hold = steady(lines, known), out = { tall: [] };
for (const text of ['a', 'a'.repeat(35), 'a', 'a'.repeat(12)]) { lines.textContent = text; hold(); out.tall.push(lines.style.minHeight); }
lines.clientWidth = 200; hold(); out.wider = lines.style.minHeight;
lines.textContent = 'a'; steady(lines, {}, () => 'b'.repeat(45))(); out.probe = [lines.style.minHeight, lines.textContent];
out.longest = [longest("R U2 F'"), longest(''), longest('R U\\nF D')];
console.log(JSON.stringify(out));
"""


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_a_steady_box_only_grows():
    run = subprocess.run(["node", "--input-type=module", "-e", NODE, WEB.as_uri() + "/"], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert run.returncode == 0, run.stderr
    out = json.loads(run.stdout)
    assert out["tall"] == ["20px", "80px", "80px", "80px"]
    assert out["wider"] == "40px"                                # another width is measured anew
    assert out["probe"] == ["100px", "a"]                        # the probe text is taken away again
    assert out["longest"] == ["U2 U2 U2 U2 U2", "", ""]


# the buttons of an exercise come before the box the answer opens in, so the answer pushes none of them
@pytest.mark.parametrize("name, bar, answer", [
    ("practice-screens.js", 'id="qbar"', 'id="qres"'), ("practice-screens.js", 'class="dbar"><div class="dmain', 'id="reveal"'),
    ("lookalikes.js", 'id="lbar"', 'id="lres"'), ("lookahead.js", 'id="abar"', 'id="ares"'), ("flash.js", 'id="fbar"', 'id="qres"'),
    ("thread.js", 'id="thbar"', 'id="thres"'), ("type-alg.js", 'class="dbar"', 'id="tres"'), ("bld-cards.js", 'class="cbar"', 'id="cundo"'),
    ("event-drill.js", '<p class="row center" data-ask>', "<div data-out></div>"), ("bigbld-lib.js", '<p class="row center" data-ask>', "<div data-out></div>"),
    ("bld-algs.js", '<p class="row center" data-ask>', "<div data-out></div>"), ("fmc-practice.js", '<p class="row center" data-ask>', "<div data-out></div>"),
    ("course-rounds.js", '<p class="row center" data-ask>', "<div data-out></div>"), ("start-tasks.js", '<p class="row center" data-ask><button class="primary" data-ok>', "<div data-out></div>"),
    ("bld-timed.js", '<p class="row center" data-ask>', "<div data-out")])
def test_buttons_stand_above_the_answer(name, bar, answer):
    text = read(name)
    assert bar in text and answer in text
    start = text.index(bar)
    assert answer in text[start:start + 1200], f"{name}: {answer} does not follow {bar}"


def test_a_list_that_is_not_needed_keeps_its_place():
    css = read("style.css")
    assert re.search(r"\.keep\[hidden\]\{visibility:hidden", css)
    for name, ids in {"bld-lib.js": ["bkind", "bfrom", "bview"], "bigbld-lib.js": ["bbkind", "bbpart", "bbview"], "fmc-lib.js": ["lgroup", "lstat", "lview", "ldrill"],
                      "round.js": ["rCutRow", "rWaitClock", "rShow", "rCopy"]}.items():
        for i in ids:
            assert re.search(rf'class="[^"]*\bkeep\b[^"]*" id="{i}"', read(name)), f"{name}: {i}"


def test_the_ways_of_timing_share_one_place():
    text = read("timer.js")
    assert re.search(r'class="tface".{0,400}id="tClock".{0,400}id="tField"', text, re.S)
    assert re.search(r'class="tsay".{0,400}id="tHint".{0,400}id="tRead"', text, re.S)


def test_the_averages_have_their_lines_from_the_first_solve():
    src = read("timer-more.js")
    assert "if (!s) return ''" in src and "AVERAGES.filter(([k]) => names.includes(k))" in src
