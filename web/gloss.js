// The first use of each glossary word on a lesson page gets a quiet dotted underline with the short meaning.
// The popover itself is the one of cases.js (class "term"). markText has no page code: tests/test_gloss.py runs it.
import { WORDS } from './glossary.js';

/** What counts as a use of each word. Capitals matter for the acronyms, not for the plain words. */
export const PATTERNS = {
  twolook: /2-look(?: (?:OLL|PLL))?/i, preauf: /pre-AUF/i, auf: /AUF/, oll: /OLL(?!CP)/, pll: /PLL/, f2l: /F2L/, cfop: /CFOP/, stm: /STM/,
  eo: /EO/, trigger: /triggers?/i, headlights: /headlights/i, lookalike: /lookalikes?/i, lopsided: /lopsided/i,
  wide: /wide (?:moves?|turns?)/i, slice: /slice (?:moves?|turns?)|M slice/i, rotation: /(?:cube )?rotations?/i, setup: /setup(?! moves?)/i,
  setupmoves: /setup moves?/i, buffer: /buffers?/i, commutator: /commutators?/i, parity: /parity/i, inspection: /inspection/i,
  recognition: /recognition/i, alg: /algs?/i,
  slot: /slots?/i, insert: /inserts?/i, tracing: /tracing/i, cycle: /cycles?/i, memo: /memos?/i, skeleton: /skeletons?/i,
  reduction: /reduction/i, bar: /bars?/i, wing: /wings?/i, lookahead: /look(?:ing)?[- ]ahead/i,
};
// words whose meaning here is the 3x3 one
const CUBE_ONLY = new Set(['oll', 'pll', 'f2l', 'twolook', 'wide', 'slice', 'lopsided', 'headlights', 'eo']);
const EDGE = '(?<![A-Za-z0-9-])(?:%)(?![A-Za-z0-9]|-[A-Za-z])';      // "AUF" inside "pre-AUF" or "algebra" is another word

/** `text` cut into strings and { id, text } for the first use of each word not in `used`, which is added to.
 *  Where two words start at the same place or overlap, the longer one wins. */
export function markText(text, used, skip = null) {
  const found = [];
  for (const [id, re] of Object.entries(PATTERNS)) {
    if (!WORDS[id] || used.has(id) || skip?.has(id)) continue;
    const m = new RegExp(EDGE.replace('%', re.source), re.flags).exec(text);
    if (m) found.push({ id, at: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => a.at - b.at || b.end - a.end);
  const out = []; let done = 0;
  for (const f of found) {
    if (f.at < done) continue;
    used.add(f.id); out.push(text.slice(done, f.at), { id: f.id, text: text.slice(f.at, f.end) }); done = f.end;
  }
  out.push(text.slice(done));
  return out.filter(p => p !== '');
}

const NEVER = 'h1,h2,h3,h4,h5,h6,button,a,summary,label,input,select,textarea,code,th,dt,svg,.alg,.chunk,.ref,.term,.head,.rate';
export const onLesson = S => S.tab === 'lessons' || S.sub === 'lessons' || (S.tab === 'bld' && S.sub === 'course');

function decorate(view, S) {
  if (!onLesson(S)) return;
  const used = new Set([...view.querySelectorAll('.gl')].map(e => e.dataset.ref.slice(5)));
  const skip = S.tab === 'lessons' ? null : CUBE_ONLY;
  const walk = document.createTreeWalker(view, 4 /* text */), nodes = [];
  while (walk.nextNode()) { const n = walk.currentNode; if (n.data.trim() && !n.parentElement.closest(NEVER)) nodes.push(n); }
  for (const node of nodes) {
    const parts = markText(node.data, used, skip);
    if (!parts.some(p => typeof p !== 'string')) continue;
    node.replaceWith(...parts.map(p => {
      if (typeof p === 'string') return document.createTextNode(p);
      const el = document.createElement('span');
      el.className = 'term gl'; el.tabIndex = 0; el.dataset.ref = `TERM:${p.id}`; el.textContent = p.text; el.setAttribute('aria-describedby', 'pop');
      return el;
    }));
  }
}
export function startGloss(S) {
  const view = document.querySelector('#view');
  if (!view || !document.createTreeWalker) return;
  // the marks are changes too, but a second pass finds every word already used, so it ends there
  new MutationObserver(() => decorate(view, S)).observe(view, { childList: true, subtree: true });
  // a tap does not always focus, and Escape closes the meaning before it does anything else
  document.addEventListener('click', e => { e.target.closest?.('.gl')?.focus(); });
  addEventListener('keydown', e => {
    const pop = document.querySelector('#pop');
    if (e.key !== 'Escape' || pop.hidden || !document.querySelector('.gl:hover,.gl:focus')) return;
    pop.hidden = true; e.stopPropagation(); e.preventDefault();
  }, true);
}
