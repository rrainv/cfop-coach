// The "Pairs" tool of the Cross page: which first pair is cheapest, and the cross with two pairs, both only when asked.
import { TOOLS, pairsUrl, pairRows, PAIR_COLOURS } from './tools.js';
import { request } from './net.js';
import { store } from './store.js';
import { esc } from './html.js';

const get = u => request(u).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.detail); return b; });

export function twoPairsHtml(r, color) {
  if (r.length === null) return `<p class="muted">${r.stopped ? 'Stopped for a newer search.' : `None found in ${r.seconds} seconds. None has ${r.searched} moves or fewer.`}</p>`;
  return `<p class="muted">${r.length} moves. ${esc(r.hold)}.</p>${r.solutions.map(s => `<div class="pairrow"><b>${s.slots.map(x => `${PAIR_COLOURS[color][x]} (${x})`).join(' and ')}</b><div class="alg">${esc(s.moves) || '(already done)'}</div></div>`).join('')}`;
}

TOOLS.deep = { label: 'Pairs', async render(el, cur) {
  // the Cross page knows the colour of this scramble; elsewhere it is the one last picked
  const color = cur.extra?.face ? (cur.extra.face === 'U' ? 'yellow' : 'white') : store.getItem('crossColor') === 'yellow' ? 'yellow' : 'white';
  const box = document.createElement('div');
  box.innerHTML = `<p class="muted">${color === 'white' ? 'White' : 'Yellow'} cross.</p>
    <div class="row"><button type="button" data-one>Which pair is cheapest?</button><button type="button" data-two>Cross and two pairs</button>
    <label>Search for <select data-secs aria-label="Longest search"><option value="10">10 seconds</option><option value="30">30 seconds</option></select></label></div><div class="found" aria-live="polite"></div>`;
  el.replaceChildren(box);                  // a slow answer for an old scramble lands in a box that is no longer shown
  const found = box.querySelector('.found');
  const run = async (button, url, show) => {
    button.disabled = true; button.blur(); found.innerHTML = '<p class="muted">Searching...</p>';
    try { found.innerHTML = show(await get(url())); }
    catch (e) { found.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
    button.disabled = false;
  };
  box.querySelector('[data-one]').onclick = e => run(e.target, () => pairsUrl(cur.scramble, cur.top, color), r => `<p class="muted">Cheapest first. ${esc(r.hold)}.</p>${pairRows(r, color)}`);
  box.querySelector('[data-two]').onclick = e => run(e.target, () => `/api/tools/xxcross?scramble=${encodeURIComponent(cur.scramble)}&held=${cur.top}&color=${color}&seconds=${box.querySelector('[data-secs]').value || 10}`, r => twoPairsHtml(r, color));
} };
