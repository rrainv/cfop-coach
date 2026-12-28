// Two F2L pairs together: pseudoslotting, and short sequences that solve both.
import { $, esc, api, S } from './core.js';
import { store } from './store.js';
import { chunksHtml, applyFocus } from './cases.js';
import { picture } from './finder.js';
import { mountPlayer } from './cube3d.js';
import { appear } from './motion.js';

const SIDES = [['right', 'Right side'], ['left', 'Left side'], ['front', 'Front'], ['back', 'Back']], VIEW = { right: 0, left: 3, front: 0, back: 2 };
const KINDS = [['pseudo', 'Pseudoslotting'], ['together', 'Both at once']], NAME = { FR: 'front right', FL: 'front left', BR: 'back right', BL: 'back left' };
let data = null;
const pickOf = (key, list) => list.some(([v]) => v === store.getItem(key)) ? store.getItem(key) : list[0][0];

const HOW = {
  pseudo: `<p>Turn the bottom first. Now one insert puts in the corner of one pair together with the edge of the other. Turn the bottom again, do a second insert for what is left, and turn it back.</p>
    <p class="muted">Try it when a corner and an edge from two different pairs already sit together, or nearly so.</p>`,
  together: `<p>Short sequences that solve both pairs. There is no single idea behind them, so pick a few and learn them by heart.</p>`,
};
// a pseudoslotting alg in its five parts
function partsHtml(r) {
  const toks = r.alg.split(' '), d = toks.flatMap((m, i) => m[0] === 'D' ? [i] : []), cut = (a, b) => toks.slice(a, b).join(' ');
  const row = (alg, text) => alg ? `<div><span class="alg">${esc(alg)}</span><span class="muted">${text}</span></div>` : '';
  return `<div class="pparts">${row(cut(0, d[0] + 1), 'Turn the bottom')}${row(cut(d[0] + 1, d[1]), `Corner of the ${NAME[r.first.corner]} pair, edge of the ${NAME[r.first.edge]} pair`)}${row(cut(d[1], d[1] + 1), 'Turn the bottom')}${row(cut(d[1] + 1, d[2] ?? toks.length), 'The other corner and edge')}${row(cut(d[2] ?? toks.length), 'Turn it back')}</div>`;
}
export async function renderPairs(modeHtml, wireMode, redraw) {
  const gen = S.gen;
  data ||= await api('/api/f2l/pairs');
  if (gen !== S.gen || S.tab !== 'f2l') return;
  const side = pickOf('pairsSide', SIDES), kind = pickOf('pairsKind', KINDS), rows = data.sides[side][kind], hide = store.getItem('pairsHide') === '1';
  const seg = (id, list, now) => `<div class="seg" id="${id}">${list.map(([v, l]) => `<button data-v="${v}" class="${v === now ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  $('#view').innerHTML = `<div class="page finder" id="pairs"><div class="head"><h1>F2L</h1><div class="grow"></div>${modeHtml()}</div>
    <p>Two pairs left next to each other? These solve both in at least 4 fewer moves than one after the other.</p>
    <div class="fbar">${seg('pkind', KINDS, kind)}${seg('pside', SIDES, side)}<div class="grow"></div><label><input type="checkbox" id="phide" ${hide ? 'checked' : ''}> Hide the algs, so I can try first</label></div>
    <div class="panel phow">${HOW[kind]}</div>
    <p class="muted">All of these were found by the app's own search and checked on its cube. No cuber has picked them, so keep only the ones that feel good.${side === 'back' ? ' The pictures show the cube from behind, the algs are done from the front as always.' : ''}</p>
    ${rows.map((r, i) => `<article class="pcase" data-i="${i}"><figure>${picture(r, 118, VIEW[side])}</figure>
      <div><span class="muted">Set it up</span><div>${chunksHtml({ alg: r.setup })}</div>
        <div class="panswer" ${hide ? 'hidden' : ''}><span class="muted">Solve both, ${r.alg.split(' ').length} moves</span><div class="pbig">${chunksHtml(r)}</div>
          ${r.first ? `<details><summary>Step by step</summary>${partsHtml(r)}</details>` : ''}
          <details><summary>One pair at a time, ${r.single.split(' ').length} moves</summary>${chunksHtml({ alg: r.single })}</details></div></div>
      <div class="pacts">${hide ? '<button class="sm" data-do="show">Show the alg</button>' : ''}<button class="sm" data-do="watch" aria-expanded="false" ${hide ? 'hidden' : ''}>Watch</button></div><div class="pplay"></div></article>`).join('')}</div>`;
  wireMode(redraw); applyFocus($('#view'));
  const again = async () => { const main = $('#main'), top = main.scrollTop; await renderPairs(modeHtml, wireMode, redraw); main.scrollTop = top; };
  $('#pkind').onclick = e => { if (e.target.dataset.v) { store.setItem('pairsKind', e.target.dataset.v); again(); } };
  $('#pside').onclick = e => { if (e.target.dataset.v) { store.setItem('pairsSide', e.target.dataset.v); again(); } };
  $('#phide').onchange = e => { store.setItem('pairsHide', e.target.checked ? '1' : '0'); again(); };
  $('#pairs').addEventListener('click', e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const card = b.closest('.pcase'), r = rows[+card.dataset.i], play = card.querySelector('.pplay');
    if (b.dataset.do === 'show') { card.querySelector('.panswer').hidden = false; card.querySelector('[data-do=watch]').hidden = false; b.remove(); return; }
    const shut = !!play.innerHTML; b.setAttribute('aria-expanded', String(!shut)); play.innerHTML = '';
    if (!shut) { mountPlayer(play, { setup: r.setup, alg: r.alg, size: 190 }).play(); appear(play); play.scrollIntoView({ block: 'nearest' }); }
  });
}
