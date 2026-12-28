// The three F2L pages, and what a case panel says about solving the pair by hand.
import { $, esc, api, S, caseOf, stateOf } from './core.js';
import { store } from './store.js';
import { chunksHtml, applyFocus, activeAlg, slotOf, algsOf } from './cases.js';

const MODES = [['find', 'Find a case'], ['pairs', 'Two pairs'], ['ahead', 'Look ahead'], ['all', 'All cases']];
export const f2lMode = () => MODES.some(([v]) => v === store.getItem('f2lMode')) ? store.getItem('f2lMode') : 'find';
export const modeHtml = () => `<div class="seg" id="f2lmode" aria-label="Show">${MODES.map(([v, t]) => `<button data-v="${v}" class="${f2lMode() === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
export function wireMode(redraw) {
  $('#f2lmode').onclick = e => { const v = e.target.dataset.v; if (v && v !== f2lMode()) { store.setItem('f2lMode', v); redraw(); } };
}
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const effort = (moves, turns) => `${many(moves, 'move', 'moves')}${turns ? `, ${many(turns, 'cube turn', 'cube turns')}` : ', no cube turn'}`;
const saved = s => [s.turns > 0 && many(s.turns, 'cube turn', 'cube turns'), s.moves > 0 && many(s.moves, 'move', 'moves')].filter(Boolean).join(' and ');

// under a case: solving it by hand, next to the alg worth knowing. `use` picks an alg, `watch` plays one, `find` opens the finder
export async function mountByHand(host, id, { use, watch, find }) {
  const c = caseOf('f2l', id), slot = slotOf(c), r = await api(`/api/f2l/case/${id}`);
  if (!host.isConnected || slot !== slotOf(c)) return;
  const hand = r.hand[slot], better = slot === 'FR' ? r.better : null, yours = better && activeAlg('f2l', c).alg === better.alg, there = better && algsOf('f2l', c).findIndex(a => a.alg === better.alg);
  host.innerHTML = `<h3>By hand</h3><div class="algrow"><div class="ralg">${chunksHtml(hand)}</div><span class="meta">${effort(hand.moves, hand.rotations)}</span><button class="sm" data-hand="watch">Watch</button></div>
    ${better ? `<p>${yours ? `Your alg saves at least ${saved(better.saves)}.` : `This alg saves at least ${saved(better.saves)}: <span class="alg">${esc([better.turn, better.alg].filter(Boolean).join(' '))}</span>`} ${!yours && there >= 0 ? '<button class="sm" data-hand="use">Use it</button>' : ''}</p>`
      : slot === 'FR' ? '<p class="muted">No listed alg clearly beats this, so solving it by feel is fine.</p>' : ''}
    <button class="sm" data-hand="find">More solutions in the case finder</button><div data-hand-player></div>`;
  applyFocus(host);
  host.onclick = e => {
    const what = e.target.closest('[data-hand]')?.dataset.hand;
    if (what === 'watch') watch(host.querySelector('[data-hand-player]'), hand); else if (what === 'use') use(there); else if (what === 'find') find();
  };
}

// ---- in All cases: show only the cases one technique helps with
let groups = [];
export const inTechnique = id => !S.tech || !groups.length || (groups.find(g => g.id === S.tech)?.ids || []).includes(String(id));
export async function mountTechniques(select, info, change, practise) {
  const data = await api('/api/f2l/upgrades');
  if (!select.isConnected) return;
  groups = [...data.groups.map(g => ({ id: g.id, title: g.title, idea: g.idea, ids: g.cases.map(r => r.case_id), drill: true })),
    { id: 'hand', title: 'Best by hand', idea: 'No listed alg clearly beats solving these by feel. Just look for the shortest way.', ids: data.by_hand.map(r => r.case_id) }];
  if (!groups.some(g => g.id === S.tech)) S.tech = '';
  select.innerHTML = `<option value="">Any technique</option>${groups.map(g => `<option value="${g.id}" ${g.id === S.tech ? 'selected' : ''}>${esc(g.title)} (${g.ids.length})</option>`).join('')}`;
  const show = () => {
    const g = groups.find(x => x.id === S.tech);
    info.hidden = !g; info.innerHTML = g ? `<span>${esc(g.idea)}</span>${g.drill ? '<button class="sm">Practise on my cube</button>' : ''}` : '';
    info.querySelector('button')?.addEventListener('click', () => practise(g.id));
  };
  select.onchange = () => { S.tech = select.value; show(); change(); };
  show(); if (S.tech) change();
}
