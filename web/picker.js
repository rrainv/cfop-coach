// Saying what you know: presets ("2-look OLL"), single pictures, or a quick check that shows them one by one.
import { $, esc, S, caseOf, onViewKey } from './core.js';
import { checkOrder } from './check-order.js';
import { diagram, chunksHtml, applyFocus } from './cases.js';

const KNOWN = ['comfortable', 'mastered'];
export const keyName = key => key.toUpperCase().replace(':', ' ').replace(/ (\w)(\w)$/, (m, a, b) => /\d/.test(a) ? m : ` ${a}${b.toLowerCase()}`);
export const knownNow = () => new Set(Object.entries(S.user).filter(([k, s]) => /^(oll|pll):/.test(k) && KNOWN.includes(s.status)).map(([k]) => k));
const caseBy = key => caseOf(...key.split(':'));

/** Draws the picker into `host`; `known` is a Set of keys that it keeps up to date. */
export function mountPicker(host, presets, known, changed = () => {}, { keep = false } = {}) {      // keep: the quick check leaves what it did not ask
  const chip = p => `<button class="preset" data-preset="${p.id}" title="${esc(p.note)}">${esc(p.label)}<small>${p.cases.length}</small></button>`;
  // a shape is picked by its picture: the first case of the set stands for it
  const shape = p => { const c = caseBy(p.cases[0]); return `<button class="preset" data-preset="${p.id}" title="${esc(p.note)}">${diagram(p.puzzle, c, c.algs[0], 40, 'top')}<span>${esc(p.label)}</span><small>${p.cases.length}</small></button>`; };
  const block = puzzle => {
    const mine = presets.filter(p => p.puzzle === puzzle), shapes = mine.filter(p => p.kind === 'shape');
    return `<section class="known"><div class="group-head"><h2>${puzzle.toUpperCase()}</h2><span data-many="${puzzle}"></span></div>
      <div class="presets">${mine.filter(p => p.kind === 'level').map(chip).join('')}</div>
      ${shapes.length ? `<p class="muted">By shape</p><div class="shapegrid">${shapes.map(shape).join('')}</div>` : ''}
      <details><summary class="muted">Pick single cases</summary>
        <div class="picks">${S.data.stages[puzzle].map(c => `<button class="pick" data-key="${puzzle}:${esc(c.id)}" title="${esc(keyName(`${puzzle}:${c.id}`))}">${diagram(puzzle, c, c.algs[0], 46, 'top')}<span>${esc(c.id)}</span></button>`).join('')}</div></details></section>`;
  };
  const draw = () => {
    host.innerHTML = `${block('oll')}${block('pll')}<p><button data-check>Not sure? Go through the pictures one by one</button></p>`;
    host.onclick = click;                      // the quick check puts its own in while it is open
    paint();
  };
  const paint = () => {
    host.querySelectorAll('.pick').forEach(b => b.setAttribute('aria-pressed', known.has(b.dataset.key)));
    host.querySelectorAll('.preset').forEach(b => {
      const cases = presets.find(p => p.id === b.dataset.preset).cases, n = cases.filter(k => known.has(k)).length;
      b.setAttribute('aria-pressed', n === cases.length ? 'true' : n ? 'mixed' : 'false');
    });
    for (const puzzle of ['oll', 'pll']) host.querySelector(`[data-many="${puzzle}"]`).textContent = `${[...known].filter(k => k.startsWith(puzzle)).length} of ${S.data.stages[puzzle].length} known`;
  };
  const click = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.key) known.has(b.dataset.key) ? known.delete(b.dataset.key) : known.add(b.dataset.key);
    else if (b.dataset.preset) {
      const { cases } = presets.find(p => p.id === b.dataset.preset), all = cases.every(k => known.has(k));
      cases.forEach(k => all ? known.delete(k) : known.add(k));
    } else if ('check' in b.dataset) return quickCheck(host, presets, known, () => { draw(); changed(); }, changed, keep);
    else return;
    paint(); changed();
  };
  draw();
}

// ---------- the quick check ----------
function quickCheck(host, presets, known, done, changed, keep) {
  const groups = checkOrder(presets), total = groups.flat().length;
  let group = 0, at = 0, asked = 0, misses = 0, shown = false;
  const next = ok => {
    const key = groups[group][at];
    ok ? known.add(key) : known.delete(key);
    misses = ok ? 0 : misses + 1; asked++; at++; shown = false;
    if (misses >= 3) { if (!keep) groups[group].slice(at).forEach(k => known.delete(k)); asked += groups[group].length - at; at = groups[group].length; }
    if (at >= groups[group].length) { group++; at = 0; misses = 0; }
    changed(); group < groups.length ? draw() : leave();
  };
  let off = () => {};
  const leave = () => { off(); done(); };
  const draw = () => {
    const key = groups[group][at], [puzzle] = key.split(':'), c = caseBy(key);
    host.innerHTML = `<div class="quick"><div class="muted">${puzzle.toUpperCase()}, ${asked} of ${total} seen. Stop whenever you like; what you answered is kept.</div>
      ${diagram(puzzle, c, c.algs[0], 180, 'top')}
      ${shown ? `<p>The usual alg is</p><p>${chunksHtml(c.algs[0])}</p><p class="muted">Yours may be another one. Did you have an alg that solves it?</p><div class="rate"><button class="primary" data-a="y">Yes, I know it</button><button data-a="n">No, I mixed it up</button></div>`
        : '<p>Could you solve this now, without looking it up?</p><div class="rate"><button class="primary" data-a="y">Yes</button><button data-a="n">No</button></div>'}
      <p><button class="ghost" data-a="stop">Stop here</button></p></div>`;
    applyFocus(host);
  };
  const answer = a => { if (a === 'stop') return leave(); if (a === 'y' && !shown) { shown = true; return draw(); } next(a === 'y'); };
  off = onViewKey(e => { if (!host.isConnected) return; const k = e.key.toLowerCase(); if (k === 'y' || k === 'n') answer(k); });
  host.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) answer(a); };
  draw();
}

// ---------- how you turn ----------
const HANDS = [['wide', 'Wide moves (r, f)', true], ['slices', 'Slice moves (M, S)', true], ['rotations', 'Turning the whole cube during an alg', false], ['lefty', 'Left-hand algs', false]];
export const handsHtml = `<div class="hands">${HANDS.map(([k, text, on]) => `<label><input type="checkbox" data-pref="${k}" ${on ? 'checked' : ''}> ${text}</label>`).join('')}</div>`;
export const prefsOf = root => Object.fromEntries([...root.querySelectorAll('[data-pref]')].map(x => [x.dataset.pref, x.checked]));

/** The stages of a plan, each case with its alg and the reason for it. */
export function planHtml(program) {
  if (!program.stages.length) return '<p>You ticked every case, so there is nothing left to plan.</p>';
  return program.stages.map((s, n) => `<div class="group-head"><h2>${n + 1}. ${esc(s.name)}</h2><span>${s.cases.length} cases</span></div>
    <ol class="planlist">${s.cases.map(key => {
      const [puzzle] = key.split(':'), c = caseBy(key), a = program.algs ? (typeof program.algs[key] === 'number' ? c.algs[program.algs[key]] : { alg: program.algs[key] || c.algs[0].alg }) : c.algs[0];
      return `<li class="planrow built"><span class="fig">${diagram(puzzle, c, a, 40, 'top')}</span><b>${esc(keyName(key))}</b>
        <div class="body">${chunksHtml(a)}${program.why ? `<div class="muted why">${esc(program.why[key])}</div>` : ''}</div></li>`;
    }).join('')}</ol>`).join('');
}
