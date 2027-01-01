// How much a lesson tells you: In short, Step by step, or Why it works. Without a choice of yours your level decides: a lesson
// that lies behind you opens in short. Your choice for a lesson stays with that lesson; the setting chooses for all of them.
import { esc } from './html.js';
import { store } from './store.js';
import { averageOf } from './events.js';
import { levelFor } from './level-text.js';
import { textHtml } from './lesson-parts.js';
import { drawFigs, figsHtml } from './lesson-figs.js';
import { DEPTH } from './depth-text.js';

export const WAYS = [['short', 'In short'], ['steps', 'Step by step'], ['why', 'Why it works']];
const SAID = { new: 0, beginner: 0, twolook: 1, some: 2, all: 3 };                       // the answers of the welcome
/** Your 3x3 level, 0 to 4: from your average, your solves in the timer, or what you said at the start. Null when nothing is known. */
export function myLevel() {
  const avg = averageOf('333') || store.getItem('seen:333'); if (avg) return levelFor('333', avg);
  return SAID[store.getItem('level')] ?? null;
}
/** Looks at the solves in the timer for the next lesson you open, so that no page changes under your eyes. */
export const learnLevel = () => averageOf('333') ? null : import('./levels.js').then(m => m.measured('333')).then(f => {
  const now = f?.v ? String(f.v) : null; if (now === (store.getItem('seen:333') ?? null)) return;
  now ? store.setItem('seen:333', now) : store.removeItem('seen:333');
}).catch(() => {});
export function wayFor(id) {
  const ok = v => WAYS.some(w => w[0] === v) && v, mine = ok(store.getItem(`depth:${id}`)), all = ok(store.getItem('lessonDepth')), level = myLevel();
  if (mine || all) return { way: mine || all, by: '' };
  return level !== null && level > (DEPTH[id]?.level ?? 1) ? { way: 'short', by: 'Chosen by your level' } : { way: 'steps', by: '' };
}

const row = (html, figs) => figs?.length ? `<div class="lrow"><div>${html}</div>${figsHtml(figs)}</div>` : `<div class="lrow solo">${html}</div>`;
/** The text of a lesson, each part with its pictures. */
export const rowsHtml = (text, figs = {}) => text.map((p, i) => row(textHtml([p]), figs[i])).join('');
const whyHtml = list => list.map(x => typeof x === 'string' ? row(textHtml([x])) : row(textHtml([x.p]), x.f)).join('');
/** The switch and the three versions. `steps` is the HTML of the long one; '' when that one is already on the page (see `own`). */
export function depthHtml(id, steps) {
  const d = DEPTH[id], { way, by } = wayFor(id); if (!d) return steps;
  const part = (v, html) => `<div data-depth-part="${v}"${v === way ? '' : ' hidden'}>${html}</div>`;
  return `<div class="ldepth" data-depth="${esc(id)}"><div class="ldbar"><div class="seg" role="group" aria-label="How much this lesson tells you">${WAYS.map(([v, words]) => `<button data-way="${v}" class="${v === way ? 'on' : ''}" aria-pressed="${v === way}">${words}</button>`).join('')}</div><span class="muted">${by}</span></div>
    ${part('short', `<ul class="lshort">${d.short.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`)}${part('steps', steps)}${part('why', whyHtml(d.why))}</div>`;
}
/** Draws what is in view. Parts of a page marked data-own-steps belong to Step by step and go away with it. */
export function showDepth(root) {
  const box = root?.querySelector('[data-depth]'); if (!box) return drawFigs(root);
  const way = box.querySelector('[data-way].on')?.dataset.way;
  box.querySelectorAll('[data-depth-part]').forEach(p => { p.hidden = p.dataset.depthPart !== way; });
  root.querySelectorAll('[data-own-steps]').forEach(x => { x.hidden = way !== 'steps'; });
  drawFigs(root);
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-way]'), box = b?.closest('[data-depth]'); if (!box) return;
  box.querySelectorAll('[data-way]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
  box.querySelector('.ldbar>.muted').textContent = ''; store.setItem(`depth:${box.dataset.depth}`, b.dataset.way);
  showDepth(box.closest('.page') || box);
});
