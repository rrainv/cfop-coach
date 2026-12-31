// The cross trainer on any colour: more choices in its Cross list, the colours you chose, and your usual time for each.
import { esc, api } from './core.js';
import { store } from './store.js';
import { mine } from './neutral-tasks.js';
import { fmt } from './timer.js';

const COLOURS = [['white', 'White'], ['yellow', 'Yellow'], ['green', 'Green'], ['blue', 'Blue'], ['red', 'Red'], ['orange', 'Orange']];
const MODES = [...COLOURS.slice(2).map(([c, n]) => [c, n]), ['any', 'My colours, one at random'], ['best', 'My colours, the best one']];
export const isNeutral = face => MODES.some(m => m[0] === face);
export const modeOptions = now => MODES.map(([v, words]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${words}</option>`).join('');
/** The boxes of the colours you chose, for the two modes that pick among them. */
export const colourBoxes = face => face === 'any' || face === 'best'
  ? `<span class="nccolours" role="group" aria-label="My colours">${COLOURS.map(([c, n]) => `<label><input type="checkbox" data-nc="${c}" ${mine().split(',').includes(c) ? 'checked' : ''}> ${n}</label>`).join('')}</span>` : '';
export function wireBoxes(root, again) {
  root.querySelectorAll('[data-nc]').forEach(x => { x.onchange = () => {
    const on = [...root.querySelectorAll('[data-nc]')].filter(y => y.checked).map(y => y.dataset.nc);
    if (!on.length) { x.checked = true; return; }
    store.setItem('crossColours', on.join(',')); again();
  }; });
}

/** A scramble for the timer. `slot`: a pair is asked for too (cross+1). */
export async function neutralScramble(cfg, withPair) {
  const r = await api(`/api/neutral/scramble?mode=${cfg.face}&colours=${mine()}&n=${cfg.n}`), best = cfg.face === 'best';
  const slot = withPair && !best ? ['FR', 'FL', 'BR', 'BL'][Math.floor(Math.random() * 4)] : null;
  return { scramble: r.scramble, extra: { n: r.length, colour: r.colour, mode: cfg.face, solutions: r.solutions, hold: r.hold, plus1: slot },
    html: best ? `<details class="ncbest"><summary>Show the best cross</summary><div class="ncover"><span class="pill">${r.colour} cross · ${r.length} moves optimal</span> <span class="muted">${esc(r.hold)}.</span><div class="sols">${r.solutions.map(s => `<div>${esc(s) || '(already solved)'}</div>`).join('')}</div></div></details>`
      : `<span class="pill">${r.colour} cross · ${r.length} moves optimal</span> <span class="muted">${esc(r.hold)}.</span>${slot ? ` <span class="pill">add the ${r.slots[slot]} pair (${slot} slot)</span>` : ''}` };
}

export async function mountTimes(el) {
  if (!el) return;
  const t = await api('/api/neutral/times').catch(() => null); if (!t || !el.isConnected) return;
  const rows = [...COLOURS, ['best', 'Best of my colours']];
  el.innerHTML = `<h3>Your usual cross time by colour</h3><table class="table nctimes"><tr><th>Colour</th><th>Usual time</th><th>Solves counted</th></tr>${rows.map(([c, n]) => `<tr><td>${n}</td><td>${t[c].usual === null ? '' : fmt(t[c].usual)}</td><td>${t[c].solves}</td></tr>`).join('')}</table><p class="muted">The middle one of your last 12 solves of each colour. The colour with the longest time is the one that is behind.</p>`;
}
