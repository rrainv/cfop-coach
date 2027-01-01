"""The themes: every tone can be read, and the grounds stay dull, because colour belongs to the cube."""
import re
from pathlib import Path

import pytest

from tests.test_player import node, pytestmark as needs_node  # noqa: F401

WEB = Path(__file__).resolve().parent.parent / "web"
CSS = (WEB / "style.css").read_text("utf-8") + (WEB / "themes.css").read_text("utf-8")


def block(selector):
    m = re.search(re.escape(selector) + r"\{(.*?)\}", CSS, re.S)
    return dict(re.findall(r"--([\w-]+):(#[0-9a-f]{3,6})\b", m.group(1)))


def light(c):
    c = c[1:] if len(c) == 7 else "".join(x * 2 for x in c[1:])
    f = lambda v: v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4
    r, g, b = (f(int(c[i:i + 2], 16) / 255) for i in (0, 2, 4))
    return .2126 * r + .7152 * g + .0722 * b


def ratio(a, b):
    a, b = sorted((light(a), light(b)), reverse=True)
    return (a + .05) / (b + .05)


BASE = {"dark": block(":root,[data-theme=dark]")}
BASE["light"] = {**BASE["dark"], **block("[data-theme=light]")}
TONES = re.findall(r"\[data-theme=(dark|light)\]\[data-tone=(\w+)\]\{", CSS)


@pytest.mark.parametrize("theme,tone", [("dark", ""), ("light", ""), *TONES])
@pytest.mark.parametrize("strong", [False, True])
def test_text_can_be_read_in_every_tone(theme, tone, strong):
    v = {**BASE[theme], **(block(f"[data-theme={theme}][data-tone={tone}]") if tone else {}), **(block(f"[data-contrast=high][data-theme={theme}]") if strong else {})}
    for ground in ("side", "bg", "surface", "raised"):
        assert ratio(v["fg"], v[ground]) >= (12 if strong else 9), ground
        assert ratio(v["muted"], v[ground]) >= (6.5 if strong else 4.5 if ground != "raised" else 4), ground
        for tone_word in ("ok", "warn", "bad") if ground != "side" else ():          # none of them is used in the menu
            assert ratio(v[tone_word], v[ground]) >= (4.5 if ground != "raised" else 3.9), (tone_word, ground)
    assert ratio(v["on-solid"], v["solid"]) >= 9
    if strong:
        assert ratio(v["line"], v["bg"]) >= 3


def test_the_grounds_are_dull():
    for theme, tone in TONES:
        for name, c in block(f"[data-theme={theme}][data-tone={tone}]").items():
            if name in ("ok", "warn", "bad", "k-sune"):
                continue
            rgb = [int(c[i:i + 2], 16) for i in (1, 3, 5)] if len(c) == 7 else [int(x * 2, 16) for x in c[1:]]
            assert max(rgb) - min(rgb) <= (56 if name.startswith("solid") else 34), (tone, name)          # the main button may carry the tone


def test_the_choices_and_the_style_sheet_name_the_same_tones():
    got = node("""const kept = {}; globalThis.document = { documentElement: { dataset: {} } };
        let light = false, tell = null; globalThis.matchMedia = () => ({ get matches() { return light; }, addEventListener: (_, f) => { tell = f; } });
        globalThis.fetch = async () => ({ ok: true, json: async () => ({}) }); globalThis.addEventListener = () => {};
        const { store } = await import(web + '/store.js'), t = await import(web + '/theme.js'), el = document.documentElement.dataset, out = { tones: t.TONES, seen: [] };
        const see = () => out.seen.push([el.theme, el.tone, el.contrast]);
        t.applyTheme(); see();
        store.setItem('theme', 'light'); store.setItem('tone-light', 'marble'); store.setItem('contrast', 'high'); t.applyTheme(); see();
        store.setItem('theme', 'system'); store.setItem('tone-dark', 'attic'); t.applyTheme(); see(); light = true; tell(); see();
        store.setItem('theme', 'nothing'); store.setItem('tone-dark', 'gone'); store.setItem('contrast', ''); t.applyTheme(); see();
        console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert {(k, v) for k, vs in got["tones"].items() for v, _ in vs if v} == set(TONES)
    assert got["seen"] == [["dark", "", ""], ["light", "marble", "high"], ["dark", "attic", "high"], ["light", "marble", "high"], ["dark", "", ""]]


def test_the_widths_at_which_the_layout_changes_follow_the_text_size():
    """The browser does not zoom the widths in @media. Each size starts again from what the style sheet says."""
    from tests.test_player import node
    got, other = node("""const seen = { dataset: {}, style: {} }, rule = t => ({ media: { mediaText: t } }), rules = [rule('(min-width: 1240px)'), rule('(min-width: 940px) and (max-width: 1239px)'), rule('print'), {}];
      globalThis.document = { documentElement: seen, styleSheets: [{ get cssRules() { throw Error('not yours'); } }, { cssRules: rules }] };
      const kept = {}; globalThis.localStorage = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: k => { delete kept[k]; } };
      const { setTextSize, scaled } = await import(web + '/textsize.js'), now = () => rules.slice(0, 3).map(r => r.media.mediaText), out = [];
      for (const s of ['larger', 'small', 'normal']) { setTextSize(s); out.push(now()); }
      console.log(JSON.stringify([out, scaled('(max-width:100px)', 1.12)])); process.exit(0)""", None)
    assert got == [["(min-width: 1550px)", "(min-width: 1175px) and (max-width: 1549.98px)", "print"],
                   ["(min-width: 1116px)", "(min-width: 846px) and (max-width: 1115.98px)", "print"],
                   ["(min-width: 1240px)", "(min-width: 940px) and (max-width: 1239px)", "print"]]
    assert other == "(max-width:113.1px)"
