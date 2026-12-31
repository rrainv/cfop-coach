"""The other colour schemes: the pictures and the words change together, live, and nothing else does."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).parent.parent
WEB = ROOT / "web"
STUB = """globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.document = { documentElement: { dataset: {}, style: {} }, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }; globalThis.addEventListener = () => {};
const web = %s, s = await import(web + 'schemes.js');
""" % json.dumps(WEB.as_uri() + "/")
CHANGED = {"sq": ("U", "yellow", "black"), "mega": ("U", "grey", "black"), "fto": ("BR", "grey", "brown")}


def node(code):
    done = subprocess.run(["node", "--input-type=module", "-e", STUB + code], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def words(value):
    return [value] if isinstance(value, str) else [w for v in (value.values() if isinstance(value, dict) else value if isinstance(value, list) else []) for w in words(v)]


def test_words_and_colours_change_and_come_back():
    got = node("""const out = {}, copy = x => JSON.parse(JSON.stringify(x));
      for (const ev of ['sq', 'mega', 'fto']) {
        const m = await import(web + ev + '3d.js'), t = await import(web + ev + '-text.js'), all = () => copy({ c: m.COLOURS, n: m.NAMES || {}, l: t.LESSONS });
        const steps = [all()]; s.setSchemes({ [ev]: Object.keys(s.SCHEMES[ev].of)[1] }); steps.push(all()); s.setSchemes({ [ev]: 'pink' }); steps.push(all()); out[ev] = steps;
      }
      console.log(JSON.stringify(out));""")
    for event, (side, usual, other) in CHANGED.items():
        before, after, back = got[event]
        assert before == back and before != after                                                     # an unknown choice is the usual one
        assert {k for k in before["c"] if before["c"][k] != after["c"][k]} == {side}
        assert len(set(after["c"].values())) == len(after["c"])
        old, new = words([before["l"], before["n"]]), words([after["l"], after["n"]])
        assert len(old) == len(new) and any(re.search(rf"\b{usual}\b", w, re.I) for w in old)
        assert not [w for w in new if re.search(rf"\b{usual}\b", w, re.I)]
        assert new == [w.replace(usual, other).replace(usual.title(), other.title()) for w in old]     # ids, moves and links stay
        assert [x["id"] for x in before["l"]] == [x["id"] for x in after["l"]]


def test_only_known_words_change():
    assert node("""s.setSchemes({ sq: 'black' });
      console.log(JSON.stringify([s.say('sq', 'Yellow and yellow, yellowish'), s.say('mega', 'grey'), s.say('two', 'yellow'), s.dressed('two', { a: 'yellow' })]))""") == [
        "Black and black, yellowish", "grey", "yellow", {"a": "yellow"}]


def test_no_text_of_these_puzzles_is_left_out():
    """Every line of their pages that shows the word goes through say or dressed. What dressed covers starts at its line."""
    shared = {"sq": ["tools.js"], "mega": ["tools.js"], "fto": ["tools.js"]}
    for event, (_, usual, _) in CHANGED.items():
        for path in [p for p in WEB.glob(f"{event}*.js") if re.fullmatch(rf"{event}(3d|-[a-z-]+)?\.js", p.name) and not p.name.endswith("-course.js")] + [WEB / n for n in shared[event]]:
            inside = task = False
            for line in path.read_text("utf-8").splitlines():
                if re.match(r"\s*(//|/\*\*|\*)", line):
                    continue
                inside = (inside or "dressed('" + event in line) and not re.match(r"(\S.*)?\]?\}?\);\s*$", line) or "dressed('" + event in line
                task = (task or "task: c => say(" in line)
                line = re.sub(r"\s//\s.*$", "", line)
                shown = [s for s in re.findall(r"'(?:[^'\\]|\\.)*'|\"[^\"]*\"|>[^<`=;(){}]*<", line) if re.search(rf"\b{usual}\b", s, re.I) and " " in s]
                if path.name == "tools.js":
                    shown = [s for s in shown if usual == "yellow" and "red front" in s]
                assert not shown or inside or task or f"say('{event}'" in line or "setupNote:" in line or "start:" in line or "const MODES" in line, (path.name, shown)
                task = task and "[c.set])" not in line


def test_the_words_of_the_courses_follow():
    got = node("""const el = () => new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : el(), set: () => true, apply: () => el() });
      document.querySelector = document.createElement = () => el(); document.body = el(); globalThis.window = globalThis; globalThis.fetch = () => new Promise(() => {}); globalThis.MutationObserver = globalThis.ResizeObserver = globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
      const out = {}, seen = new Set(), texts = v => typeof v === 'string' ? [v] : v && typeof v === 'object' && !seen.has(v) ? (seen.add(v), Object.values(v).flatMap(texts)) : [];
      const all = C => { seen.clear(); return texts([C.hold, C.keys, C.rounds, C.stuck]); };
      for (const ev of ['sq', 'mega', 'fto']) { const C = (await import(web + ev + '-course.js')).COURSE, a = all(C); s.setSchemes({ [ev]: Object.keys(s.SCHEMES[ev].of)[1] }); const b = all(C); s.setSchemes({}); out[ev] = [a, b, all(C)]; }
      console.log(JSON.stringify(out)); process.exit(0);""")
    for event, (_, usual, other) in CHANGED.items():
        before, after, back = got[event]
        assert before == back and any(re.search(rf"\b{usual}\b", w, re.I) for w in before), event
        assert after == [re.sub(rf"\b{usual}\b", other, w).replace(usual.title(), other.title()) for w in before], event


def test_a_title_kept_from_before_follows():
    assert node("""const a = s.sayNow('fto', 'The grey centre'); s.setSchemes({ fto: 'brown' }); const b = s.sayNow('fto', 'The grey centre'); s.setSchemes({});
      console.log(JSON.stringify([a, b, s.sayNow('fto', b), s.sayNow('333', 'Yellow')]))""") == ["The grey centre", "The brown centre", "The grey centre", "Yellow"]


def test_the_cut_can_be_seen_on_black():
    got = node("""const m = await import(web + 'sq3d.js'), n = () => (m.sqLayers(m.solved()).match(/<line/g) || []).length, a = n(); s.setSchemes({ sq: 'black' }); console.log(JSON.stringify([a, n()]))""")
    assert got == [2, 4]


def test_every_clue_of_the_data_can_change():
    for event, (_, usual, _) in CHANGED.items():
        for case in json.loads((ROOT / "data" / f"{event}_cases.json").read_text("utf-8"))["cases"]:
            assert not [k for k, v in case.items() if k != "clue" and any(re.search(rf"\b{usual}\b", w, re.I) for w in words(v))], case["id"]
