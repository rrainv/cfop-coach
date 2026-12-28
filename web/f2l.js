// Better F2L: the cases where an alg beats solving the pair by hand, grouped by the one technique that does it.
import { $, esc, api, put, S, caseOf, cancelTimers, toast } from './core.js';
import { store } from './store.js';
import { chunksHtml, applyFocus, diagram } from './cases.js';
import { openCase } from './modal.js';
import { mountPlayer, playback } from './cube3d.js';
import { appear } from './motion.js';
import { term } from './glossary.js';
import { run } from './coach.js';
import { updateCounts } from './browse.js';
import { switchTab } from './app.js';

const KNOWN = ['comfortable', 'mastered'];
export const f2lMode = () => ['all', 'better'].includes(store.getItem('f2lMode')) ? store.getItem('f2lMode') : 'find';
export const modeHtml = () => `<div class="seg" id="f2lmode" aria-label="Show">${[['find', 'Find a case'], ['better', 'Better algs'], ['all', 'All cases']].map(([v, t]) => `<button data-v="${v}" class="${f2lMode() === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
export function wireMode(redraw) {
  $('#f2lmode').onclick = e => { const v = e.target.dataset.v; if (v && v !== f2lMode()) { store.setItem('f2lMode', v); redraw(); } };
}
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const cost = (moves, turns) => `${many(moves, 'move', 'moves')}${turns ? `, ${many(turns, 'cube turn', 'cube turns')}` : ', no cube turn'}`;
const pre = t => t ? `<span class="pre">${esc(t)}</span> ` : '';

function rowHtml(r) {
  const known = KNOWN.includes(r.status), learning = ['learning', 'shaky'].includes(r.status);
  return `<div class="uprow" data-case="${esc(r.case_id)}">
    <button class="pic" data-open title="Open F2L ${esc(r.case_id)}">${diagram('f2l', caseOf('f2l', r.case_id), null, 92, '3d', 0, 'FR')}</button>
    <div class="ways"><span class="wt"><b>F2L ${esc(r.case_id)}</b> ${r.seconds ? `<span class="muted">Your last time: ${r.seconds.toFixed(2)} s</span>` : ''}</span>
      <span class="muted">By hand</span><span>${chunksHtml({ alg: r.hand.alg })}</span><span class="muted">${cost(r.hand.moves, r.hand.rotations)}</span>
      <span>With the alg</span><span>${pre(r.turn)}${chunksHtml({ alg: r.alg })}</span><span>${cost(r.moves, r.turns)}</span></div>
    <div class="upacts">${known || learning ? `<span class="muted"><span class="dot st-${r.status}"></span>${known ? 'You know this' : 'Learning'}</span>` : ''}
      ${known || learning ? '' : '<button data-do="learn">Learn it</button>'}<button class="ghost" data-do="watch" aria-expanded="false">Watch both</button>${known ? '' : '<button class="ghost" data-do="know">I use this</button>'}</div>
    <div class="both" hidden></div></div>`;
}

export async function renderUpgrades(redraw) {
  const gen = S.gen, box = (k, text) => `<label><input type="checkbox" data-hand="${k}" ${store.getItem(k) !== '0' ? 'checked' : ''}> ${text}</label>`;
  const data = await api('/api/f2l/upgrades');
  if (gen !== S.gen || S.tab !== 'f2l' || f2lMode() !== 'better') return;
  const open = data.groups.flatMap(g => g.cases).filter(r => !KNOWN.includes(r.status)).length;
  $('#view').innerHTML = `<div class="page" id="upgrades"><div class="head"><h1>F2L</h1><div class="grow"></div>${modeHtml()}</div>
    <p>Once you solve pairs by feel, these are the cases where an alg is worth knowing, mostly because it saves you ${term('rotation', 'turning the cube')}. Not there yet? <button class="ghost sm" data-lessons>Start with the lessons</button></p>
    <p class="muted">"By hand" is the best you can do with only take-outs and inserts, worked out by the app's cube simulator. Most people need more than that, so the alg saves at least this much. The algs come from <a href="https://speedcubedb.com/a/3x3/F2L" target="_blank" rel="noopener">SpeedCubeDB</a>.</p>
    <div class="row uphands"><span class="muted">Show algs with</span>${box('f2lWide', 'wide turns (r)')}${box('f2lSlices', 'slices (M, S)')}</div>
    ${data.groups.map(g => `<section data-group="${g.id}"><div class="group-head"><h2>${esc(g.title)}</h2><span>${g.known} of ${g.cases.length} known</span><div class="grow"></div><button class="sm" data-practise>Practise on my cube</button></div>
      <p class="muted">${esc(g.idea)}</p>${g.cases.map(rowHtml).join('')}</section>`).join('')}
    <div class="group-head"><h2>Already best by hand</h2><span>${data.by_hand.length}</span></div>
    <p class="muted">The usual alg for these is no better than solving them by feel. Just look for the shortest way.</p>
    <div class="pinned">${data.by_hand.map(r => `<button data-pin="${esc(r.case_id)}">${diagram('f2l', caseOf('f2l', r.case_id), null, 44, '3d', 0, 'FR')}<span>F2L ${esc(r.case_id)}</span></button>`).join('')}</div>
    ${open ? '' : '<p>You know every one of these.</p>'}</div>`;
  applyFocus($('#view')); wireMode(redraw);
  const again = async () => { const main = $('#main'), at = main.scrollTop; await renderUpgrades(redraw); main.scrollTop = at; };
  const show = id => { S.slot = 'FR'; openCase('f2l', id); };          // the comparison is for the front-right slot
  $('#view').onchange = async e => { const k = e.target.dataset.hand; if (!k) return; store.setItem(k, e.target.checked ? '1' : '0'); await put('/api/prefs', { [k]: store.getItem(k) }); again(); };
  $('#view').onclick = async e => {
    if (e.target.closest('[data-lessons]')) return switchTab('lessons');
    const pin = e.target.closest('[data-pin]'); if (pin) return show(pin.dataset.pin);
    if (e.target.closest('[data-practise]')) {
      const items = await api(`/api/f2l/upgrades/${e.target.closest('section').dataset.group}/practice`);
      if (gen === S.gen) { cancelTimers(); run(items, 'lesson', ['f2l']); }
      return;
    }
    const row = e.target.closest('.uprow'); if (!row) return;
    const id = row.dataset.case, r = data.groups.flatMap(g => g.cases).find(x => x.case_id === id);
    if (e.target.closest('[data-open]')) return show(id);
    const b = e.target.closest('[data-do]'); if (!b) return;
    if (b.dataset.do === 'watch') {
      const both = row.querySelector('.both'), shut = !both.hidden;
      both.hidden = shut; b.setAttribute('aria-expanded', String(!shut)); both.innerHTML = '';
      if (shut) return;
      const setup = caseOf('f2l', id).slots.FR.setup;
      for (const [title, alg] of [['By hand', { alg: r.hand.alg }], ['With the alg', { alg: r.alg, pre_auf: r.turn }]]) {
        both.insertAdjacentHTML('beforeend', `<div class="panel"><b>${title}</b><div class="pl"></div></div>`);
        mountPlayer(both.lastElementChild.querySelector('.pl'), { ...playback(setup, alg), size: 170 });
      }
      return appear(both);
    }
    store.setItem(`f2lAlg:${id}:FR`, r.alg);
    S.user[`f2l:${id}`] = await put(`/api/state/f2l/${id}`, { status: b.dataset.do === 'learn' ? 'learning' : 'comfortable' });
    toast(b.dataset.do === 'learn' ? `F2L ${id} comes up in your practice on Today` : `F2L ${id} marked as known`);
    updateCounts(); again();
  };
}
