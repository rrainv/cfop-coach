// Fill in the colours of a real puzzle, one side at a time, the way you see it. Shared by the Pyraminx and the Skewb.
import { esc } from './html.js';

const drafts = {};                                        // kept while the app is open
/** `p`: { event, colours: { G: 'Green' }, each: stickers of a colour, sides: [[letter, name, how to hold it, order of its stickers]], start, net: (net, width, now),
 *  side: (net, f, width, now), all: words above the unfolded puzzle, keys }. `done(faces)` gives back what is wrong, in words, or null. */
export function mountNet(el, p, done) {
  const ORDER = p.sides.flatMap(([f, , , order]) => order.map(i => f + i)), HOLD = Object.fromEntries(p.sides.map(s => [s[0], s]));
  const faces = drafts[p.event] ||= Object.fromEntries(p.sides.map(([f, , , order]) => [f, order.map(() => '.')])), get = a => faces[a[0]][+a[1]], set = (a, c) => { faces[a[0]][+a[1]] = c; };
  let at = Math.max(0, ORDER.findIndex(a => get(a) === '.')), say = '';
  const put = c => { set(ORDER[at], c); say = ''; if (at < ORDER.length - 1) at++; draw(); };
  const back = () => { if (get(ORDER[at]) === '.' && at) at--; set(ORDER[at], '.'); say = ''; draw(); };
  const draw = () => {
    const now = ORDER[at], [, name, hold] = HOLD[now[0]];
    el.innerHTML = `<p>${p.start} Now the <b>${name}</b> side. ${hold}</p>
      <div class="twoown btap"><div class="oneside"><span class="muted">${name[0].toUpperCase()}${name.slice(1)}, as you see it</span>${p.side(faces, now[0], 190, now)}</div>
        <div class="opal">${Object.entries(p.colours).map(([k, n]) => { const used = ORDER.filter(a => get(a) === k).length; return `<button data-c="${k}"><i style="background:var(--c-${k})"></i>${n}<span class="muted${used > p.each ? ' bad' : ''}">${used} of ${p.each}</span></button>`; }).join('')}</div>
        <div class="oneside"><span class="muted">${p.all}</span>${p.net(faces, 220, now)}</div></div>
      ${say ? `<p class="ownsay" role="alert">${esc(say)}</p>` : ''}
      <p class="row"><button class="primary" data-solve ${ORDER.every(a => get(a) !== '.') ? '' : 'disabled'}>Solve it</button><button data-back>Back one sticker</button><button class="ghost" data-clear>Clear all</button></p>
      <p class="muted">Keys: ${p.keys} for the colours, Backspace to go back. Tap any sticker to change it.</p>`;
    el.focus({ preventScroll: true });
  };
  el.onclick = async e => {
    const cell = e.target.closest('[data-at]'), b = e.target.closest('button');
    if (cell) { at = ORDER.indexOf(cell.dataset.at); draw(); }
    else if (b?.dataset.c) put(b.dataset.c);
    else if (b && 'back' in b.dataset) back();
    else if (b && 'clear' in b.dataset) { delete drafts[p.event]; mountNet(el, p, done); }
    else if (b && 'solve' in b.dataset) { b.disabled = true; say = await done(Object.fromEntries(p.sides.map(([f]) => [f, faces[f].join('')]))) || ''; if (el.isConnected) draw(); }
  };
  el.tabIndex = -1;
  el.setAttribute?.('data-ownkeys', '');            // letters paint here
  el.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (p.colours[k]) { e.preventDefault(); put(k); } else if (e.key === 'Backspace') { e.preventDefault(); back(); }
  };
  draw();
}
