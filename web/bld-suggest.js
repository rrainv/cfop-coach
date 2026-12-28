// Quiet word suggestions under a memo: your own word for each pair first, the ideas from your list one click away.
import { esc, api, put } from './core.js';

const known = new Map(), picked = new Map();                 // pair -> { mine, ideas }, and the word shown instead for now
export const forgetWords = () => { known.clear(); picked.clear(); };
const pairsOf = letters => letters.match(/.{1,2}/g) || [];
const all = p => { const k = known.get(p); return k ? [...new Set([k.mine, ...k.ideas].filter(Boolean))] : []; };
export const wordOf = p => word(p);
const word = p => picked.get(p) ?? all(p)[0] ?? '';

/** Shows letters in pairs with a word under each full pair. `back` is called after a click, to return to the typing. */
export async function showMemo(host, letters, { empty = 'no letters yet', back } = {}) {
  if (host.dataset.l !== letters) host.dataset.open = '';
  host.dataset.l = letters;
  const pairs = pairsOf(letters), full = [...new Set(pairs.filter(p => p.length === 2))];
  const draw = () => {
    const open = host.dataset.open;
    host.innerHTML = `<div class="mline">${pairs.map(p => `<span class="p">${p}${word(p) ? `<button class="mword${p === open ? ' on' : ''}" data-w="${p}" title="Other words for ${p}">${esc(word(p))}</button>` : ''}</span>`).join('') || `<span class="muted">${empty}</span>`}</div>
      ${open ? `<div class="mopts"><span>${open}</span>${all(open).map(w => `<button class="ghost sm${w === word(open) ? ' on' : ''}" data-pick="${esc(w)}">${esc(w)}</button>`).join('')}${word(open) !== known.get(open).mine ? '<button class="ghost sm" data-keep>Make it my word</button>' : ''}</div>` : ''}`;
  };
  host.onclick = async e => {
    const w = e.target.closest('[data-w]'), pick = e.target.closest('[data-pick]'), keep = e.target.closest('[data-keep]'), open = host.dataset.open;
    if (!w && !pick && !keep) return;
    e.stopPropagation();
    if (w) host.dataset.open = open === w.dataset.w ? '' : w.dataset.w;
    else if (pick) picked.set(open, pick.dataset.pick);
    else {
      const mine = word(open), was = known.get(open);
      await put('/api/bld/word/' + open, { word: mine });
      known.set(open, { mine, ideas: [was.mine, ...was.ideas].filter(x => x && x !== mine) });
      host.dataset.open = '';
    }
    draw(); back?.();
  };
  draw();
  const missing = full.filter(p => !known.has(p));
  const some = () => full.some(word);                       // tells the caller whether there was any word to show
  if (!missing.length) return some();
  try { Object.entries(await api('/api/bld/options?pairs=' + missing.join(','))).forEach(([p, o]) => known.set(p, o)); } catch { return true; }
  if (host.isConnected && host.dataset.l === letters) draw();
  return some();
}
