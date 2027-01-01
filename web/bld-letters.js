// Setting your lettering on a picture of the cube: tap a sticker, type its letter, the next sticker is chosen.
// It only fills the two text fields of the setup panel, so there is one way to save, and typing all 24 still works.
import { api, esc } from './core.js';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWX', AT = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };

/** The scheme with `ch` at this Speffz place. The 24 letters stay different: the place that had it gets the old one. */
export function setLetter(scheme, at, ch) {
  const out = [...scheme], had = out.indexOf(ch);
  if (had >= 0) out[had] = out[at];
  out[at] = ch;
  return out.join('');
}
/** The net with the stickers of one kind lettered. `buffer` and `at` are Speffz places. */
export function lettersSvg(net, { cells, names, scheme, buffer, at }) {
  const s = 10, face = 3 * s + 3, piece = i => [...names[ALPHA[i]].split(' ')[0]].sort().join('');
  const places = Object.fromEntries([...ALPHA].map((l, i) => [cells[l], i]));
  const stickers = Object.entries(AT).flatMap(([f, [fx, fy]]) => [...net[f]].map((c, j) => {
    const x = fx * face + (j % 3) * s, y = fy * face + Math.floor(j / 3) * s, i = places[f + j];
    const rect = `<rect class="ncell${i === undefined ? ' dim' : ''}" x="${x}" y="${y}" width="${s - .8}" height="${s - .8}" rx="1.4" fill="var(--c-${c})"/>`;
    if (i === undefined) return rect;
    const ring = (cls, inset) => `<rect class="${cls}" x="${x + inset}" y="${y + inset}" width="${s - .8 - 2 * inset}" height="${s - .8 - 2 * inset}" rx="1.2"/>`;
    const own = piece(i) === piece(buffer), words = `${names[ALPHA[i]]}, letter ${scheme[i] || 'none'}${i === buffer ? ', your buffer' : ''}`;
    return `<g role="button" tabindex="0" data-i="${i}" aria-label="${esc(words)}" aria-pressed="${i === at}">${rect}${own ? ring(`piece${i === buffer ? ' buffer' : ''}`, .9) : ''}${i === at ? ring('here', 0) : ''}<text class="${'BR'.includes(c) ? 'light' : ''}" x="${x + s / 2 - .4}" y="${y + s / 2 + 1.7}">${esc(scheme[i] || '')}</text></g>`;
  }));
  return `<svg class="lnet" viewBox="-1 -1 ${4 * face - 1} ${3 * face - 1}" role="group" aria-label="Your letters on the cube">${stickers.join('')}</svg>`;
}
/** `fields` are the two text inputs, `buffers` the Speffz places of your buffers. */
export async function mountLetters(el, { ms, fields, buffers }) {
  const net = await api('/api/tools/draw?scramble=&top=BLD');
  let kind = 'corner'; const at = { corner: 0, edge: 0 };
  el.innerHTML = `<div class="seg" data-kinds>${[['corner', 'Corners'], ['edge', 'Edges']].map(([k, l]) => `<button data-v="${k}">${l}</button>`).join('')}</div>
    <p class="muted">Tap a sticker and type its letter. The next sticker is chosen for you. The solid ring is your buffer. Press Save lettering to keep the letters.</p><div data-net></div><p class="muted" data-said aria-live="polite"></p>`;
  const q = s => el.querySelector(s), box = q('[data-net]'), scheme = () => fields[kind].value.toUpperCase();
  const draw = focus => {
    el.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    box.innerHTML = lettersSvg(net, { cells: ms.cells[kind], names: ms.names[kind], scheme: scheme(), buffer: buffers[kind], at: at[kind] });
    if (focus) box.querySelector(`[data-i="${at[kind]}"]`)?.focus({ preventScroll: true });
  };
  const choose = e => { const g = e.target.closest('[data-i]'); if (g) { at[kind] = +g.dataset.i; draw(true); } };
  box.onclick = choose;
  box.setAttribute?.('data-ownkeys', '');            // letters are typed here
  box.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return choose(e); }
    const ch = e.key.toUpperCase(); if (!/^[A-Z]$/.test(ch)) return;
    e.preventDefault(); e.stopPropagation();
    const i = at[kind], had = scheme().indexOf(ch);
    fields[kind].value = setLetter(scheme(), i, ch);
    q('[data-said]').textContent = had >= 0 && had !== i ? `${ch} was on the ${ms.names[kind][ALPHA[had]]}. That sticker now has ${scheme()[had]}.` : '';
    at[kind] = (i + 1) % 24; draw(true);
  };
  q('[data-kinds]').onclick = e => { const v = e.target.dataset.v; if (v) { kind = v; q('[data-said]').textContent = ''; draw(); } };
  for (const f of Object.values(fields)) f.addEventListener('input', () => draw());
  draw();
}
