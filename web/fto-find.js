// The FTO case finder: give the colours on the top, and the cases that agree are shown.
import { esc, post, S } from './core.js';
import { store } from './store.js';
import { COLOURS, NAMES, SIDES, ftoPic, solved } from './fto3d.js';
import { TOP_CORNERS, TOP_TRIANGLES } from './fto-rules.js';
import { FT, algHtml, picOf } from './fto-data.js';
import { openFto } from './fto-lib.js';

const MODES = [['formed', 'Triples are formed'], ['triangles', 'Only triangles are wrong'], ['whole', 'The whole top']], drafts = {};           // kept while the app is open
const ASK = { formed: 'Tap a sticker of a top corner, then its colour, and go on until one case is left. Only the corners are read, so this also finds the alg for them while the triangles are still wrong.',
  triangles: 'The top corners are home. Give the colours of the six top triangles: tap one, then its colour.',
  whole: 'Give the colours of the corners and of the triangles beside them, until one case is left. This finds the alg that does the whole top at once.' };
export async function renderFinder(el) {
  const gen = S.gen, kept = store.getItem('ftoFind'), mode = ASK[kept] ? kept : 'formed';
  await FT.load(); if (gen !== S.gen) return;
  el.innerHTML = `<div class="seg twomodes">${MODES.map(([m, l]) => `<button data-mode="${m}" class="${m === mode ? 'on' : ''}">${l}</button>`).join('')}</div><div class="bigfind"><div data-in></div><div data-out aria-live="polite"></div></div>`;
  el.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { store.setItem('ftoFind', b.dataset.mode); renderFinder(el); }; });
  board(el.querySelector('[data-in]'), el.querySelector('[data-out]'), mode);
}
const turnWords = x => x.sure === false ? 'It can still lie in more than one way. Give more stickers to see how to turn it.' : x.hold && x.hold !== 'F' ? `Turn the whole puzzle, with U still in its place, until this side is at F: <b>${NAMES[x.hold]}</b>` : x.turn ? `Turn the top with ${x.turn} first, then do the alg, then ${x.last}.` : 'You hold it as in the picture.';

function board(el, out, mode) {
  const d = drafts[mode] ||= { row: {}, at: null }, can = { formed: TOP_CORNERS, triangles: TOP_TRIANGLES, whole: [...TOP_CORNERS, ...TOP_TRIANGLES] }[mode];
  el.innerHTML = `<p>${ASK[mode]} The picture shows the top from above, the front corner at the bottom.</p><div data-board></div>
    <div class="row">${SIDES.map(f => `<button class="tcell" data-c="${f}" aria-label="${NAMES[f]}" title="${NAMES[f]}" style="background:${COLOURS[f]}"></button>`).join('')}<button class="sm" data-clear>Start again</button></div>`;
  let asked = 0;
  const place = i => `${TOP_CORNERS.includes(i) ? 'corner' : 'triangle'} sticker ${(TOP_CORNERS.includes(i) ? TOP_CORNERS : TOP_TRIANGLES).indexOf(i) + 1}`;
  const find = async () => {
    const mine = ++asked, given = Object.keys(d.row).length;
    if (!given) { out.innerHTML = '<p class="muted">Tap a sticker, then its colour.</p>'; return; }
    let r; try { r = await post('/api/fto/finder', { mode, stickers: d.row }); } catch (e) { out.innerHTML = `<p>${esc(e.message)}</p>`; return; }
    if (mine !== asked || !out.isConnected) return;
    const found = r.cases.map(x => [FT.by[x.case], x]);
    if (r.solved && given === can.length) out.innerHTML = '<p>That is solved already.</p>';
    else if (!found.length) out.innerHTML = mode === 'whole' ? '<p class="muted">No whole top looks like this. Check the colours. If the corners are home or the triples are formed, choose that above.</p>' : '<p class="muted">No case looks like this. Check the colours, or turn U and give them again.</p>';
    else if (found.length > 4) out.innerHTML = `<p class="muted">${found.length} cases still fit. Give more stickers.</p>`;
    else out.innerHTML = found.map(([c, x]) => `<div class="panel along named">${picOf(c, 110)}<div><b>${esc(c.name)}</b><p class="muted">${turnWords(x)}</p><p>${algHtml(FT.active(c))}</p></div><button data-case="${c.id}">Open the case</button></div>`).join('');
    if (mode === 'whole' && found.length && found.length <= 4 && given < can.length) out.insertAdjacentHTML('beforeend', '<p class="muted">Give the remaining colours to be sure.</p>');     // with the triples formed it is no whole top, and that may show late
    out.querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openFto(b.dataset.case); });
  };
  const draw = () => {
    if (d.at === null || d.row[d.at]) d.at = can.find(i => !d.row[i]) ?? d.at;
    const host = el.querySelector('[data-board]');
    const state = solved().map((c, i) => can.includes(i) ? d.row[i] || 'X' : TOP_CORNERS.includes(i) || TOP_TRIANGLES.includes(i) ? (mode === 'triangles' ? c : 'X') : c);
    host.innerHTML = ftoPic(state, 260);
    const svg = host.querySelector('svg'); svg.removeAttribute('aria-hidden'); svg.classList.add('tapboard');
    svg.querySelectorAll('[data-at]').forEach(p => {
      const i = +p.dataset.at; if (!can.includes(i)) return;
      p.setAttribute('role', 'button'); p.setAttribute('tabindex', '0'); p.setAttribute('aria-label', `${place(i)}${d.row[i] ? `, ${NAMES[d.row[i]]}` : ''}`);
      const tap = () => { delete d.row[i]; d.at = i; draw(); host.querySelector(`[data-at="${i}"]`)?.focus({ preventScroll: true }); };
      p.onclick = tap; p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } };
    });
    const mark = svg.querySelector(`[data-at="${d.at}"]`);
    if (mark) { const ring = mark.cloneNode(); ring.classList.add('ring'); ['data-at', 'role', 'tabindex', 'aria-label'].forEach(a => ring.removeAttribute(a)); svg.append(ring); }
    find();
  };
  el.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { if (d.at !== null) { d.row[d.at] = b.dataset.c; draw(); } }; });
  el.querySelector('[data-clear]').onclick = () => { d.row = {}; d.at = null; draw(); }; draw();
}
