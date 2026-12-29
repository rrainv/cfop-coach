"""The pure parts of practice and the libraries: what to practise next, when a case comes back, lettering, Square-1 colours."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"


def node(script):
    if not shutil.which("node"):
        pytest.skip("needs node")
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr[-2000:]
    return json.loads(r.stdout)


def test_what_is_next_takes_due_then_learning_then_new_and_at_most_ten():
    """Catches the main button drilling the whole list, or cases that are known and not due."""
    got = node(f"""
      const {{ whatsNext }} = await import({json.dumps((WEB / 'event-data.js').as_uri())});
      const states = {{ k: 'mastered', s: 'suspended', l: 'learning', d: 'comfortable' }};
      const D = {{ state: id => ({{ status: states[id] || 'unseen' }}), due: id => id === 'd' }};
      const list = ['k', 'n1', 's', 'l', 'd', ...Array.from({{ length: 20 }}, (_, i) => 'x' + i)].map(id => ({{ id }}));
      console.log(JSON.stringify(whatsNext(D, list).map(c => c.id)));""")
    assert got[:4] == ["d", "l", "n1", "x0"] and len(got) == 10 and "k" not in got and "s" not in got


def test_when_a_case_comes_back_is_said_in_words():
    got = node(f"""
      const {{ comesBack }} = await import({json.dumps((WEB / 'event-data.js').as_uri())});
      const now = new Date(2026, 4, 10, 12), at = (...a) => comesBack(new Date(2026, 4, ...a).toISOString(), now);
      console.log(JSON.stringify([at(10, 11), at(10, 12, 1), at(10, 12, 10), at(10, 20), at(11, 1), at(14, 9)]));""")
    assert got == ["now", "in 1 minute", "in 10 minutes", "later today", "tomorrow", "in 4 days"]


def test_a_letter_typed_on_the_net_keeps_all_24_different():
    got = node(f"""
      const {{ setLetter }} = await import({json.dumps((WEB / 'bld-letters.js').as_uri())});
      const a = 'ABCDEFGHIJKLMNOPQRSTUVWX';
      console.log(JSON.stringify([setLetter(a, 0, 'C'), setLetter(a, 1, 'Z'), setLetter(a, 2, 'C')]));""")
    assert got[0] == "CBADEFGHIJKLMNOPQRSTUVWX" and got[1][:3] == "AZC" and got[2] == "ABCDEFGHIJKLMNOPQRSTUVWX"
    assert all(len(set(x)) == 24 for x in got)


def luminance(colour):
    parts = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in parts]
    return .2126 * r + .7152 * g + .0722 * b


def contrast(a, b):
    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + .05) / (lo + .05)


def test_square_1_grey_pieces_stand_out_in_the_dark_theme():
    """Catches the shapes going back to a grey that melts into the card (it was 1.6 to 1)."""
    css = (WEB / "style.css").read_text(encoding="utf-8")
    dark = css[:css.index("[data-theme=light]{")]
    card = re.search(r"--surface:(#[0-9a-f]{6})", dark).group(1)
    grey = re.search(r":root\{--sq-X:(#[0-9a-f]{6})\}", css).group(1)
    body = re.search(r"const BODY = '(#[0-9a-f]{6})'", (WEB / "sq3d.js").read_text(encoding="utf-8")).group(1)
    assert contrast(grey, card) >= 4 and contrast(grey, body) >= 4.5
    assert "var(--sq-X, var(--c-X))" in (WEB / "sq3d.js").read_text(encoding="utf-8")
    print(round(contrast(grey, card), 2), round(contrast(grey, body), 2))
