// The blindfolded library: every letter, every pair, every flip and twist to look up, and the panel of one case.
import { notesHtml } from './case-notes.js';
import { caseTabs, wireTabs } from './case-tabs.js';
import { setPicture } from './printsheet.js';
import { $, esc, api, post, S, STATUSES, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { copyText, label } from './browse.js';
import { pickHtml } from './pick.js';
import { box, modal, showModal, closeModal, CLOSE } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { showMemo } from './bld-suggest.js';
import { startTrial, trialButton } from './alg-trial.js';
import { SB, SETS, setName, haveSets, ending, paintPieces, bldData, bldState, saveBld, algsFor, activeIndex, activeFor, fullName, where, written, invert, only, movesWord, spot, bufferOf, shelf, pairsFrom } from './bld-data.js';

const F = { q: '', status: '', kind: '' }, MOST = 200;
const setNow = () => { const s = store.getItem('bldSet'); return haveSets().some(x => x[0] === s) ? s : SB.method ? 'letters' : 'corner'; };
const table = () => store.getItem('bldLibView') === 'table' && ['corner', 'edge'].includes(setNow()) && !F.q.trim();
export const drillBld = ids => { S.bldIds = ids; switchTab('bld', 'algs'); };

/** 3 the name itself, 2 the start of a name or a place, 1 part of the moves, 0 nothing. */
function score(c, q) {
  const low = q.toLowerCase(), names = [c.name, ...(c.spots || []), ...c.pieces, c.turn || '', c.kind].map(x => x.toLowerCase());
  if (c.name.toLowerCase() === low) return 3;
  const words = low.split(' ');
  if (words.every(w => names.includes(w))) return 2;
  if (words.length === 1 && c.set !== 'turned' && names[0].startsWith(low)) return 2;
  return q.length > 2 && algsFor(c).some(a => ` ${a.alg} `.includes(` ${q} `) || a.notation.includes(q)) ? 1 : 0;
}
function shown() {
  const q = F.q.replace(/[’`]/g, "'").replace(/[,+]/g, ' ').replace(/\s+/g, ' ').trim();
  const fits = c => (!F.status || bldState(c.id).status === F.status) && (!F.kind || c.direct === (F.kind === 'direct'));
  if (!q) return shelf().filter(c => c.set === setNow() && fits(c));
  const at = SETS.map(s => s[0]);                                     // a search looks in every set
  return shelf().map(c => [score(c, q), c]).filter(([n, c]) => n && fits(c)).sort((a, b) => b[0] - a[0] || at.indexOf(a[1].set) - at.indexOf(b[1].set)).map(x => x[1]);
}
const row = c => {
  const st = bldState(c.id), a = activeFor(c);
  return `<div class="brow" role="button" tabindex="0" data-id="${c.id}"><b class="bname${c.set === 'turned' ? ' small' : ''}">${esc(c.name)}</b><span class="muted">${esc(where(c))}</span><span class="body">${written(a)}</span><span class="muted">${movesWord(a.length)}</span>
    <span class="ctl"><span class="dot st-${st.status}"></span>${pickHtml('status', st.status, `Status of ${fullName(c)}`, 'data-act="status"')}</span></div>`;
};
const ABOUT = { letters: 'A setup, the swap, and the setup undone.', corner: 'Both letters of a pair with one short sequence, a commutator.', edge: 'Both letters of a pair with one short sequence, a commutator.', turned: 'Two pieces that are in the right place, but turned. One alg turns both.', parity: 'The last corner letter and the swap of the edges UB and UL, in one alg.', ltct: 'The last corner letter, one more corner twisted and the swap of the edges UB and UL, in one alg.' };
const SAVES = { parity: 'It saves doing the last corner letter and the parity alg one after the other.', ltct: 'It saves the twisted corner\u2019s own alg or two more letters, besides the last corner letter and the parity alg.' };

export function renderLib(host, ctx) {
  host.innerHTML = `<div class="filters"><div class="seg" id="bset">${haveSets().map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
      <input type="search" id="q" aria-label="Search" placeholder="Search" title="Letters such as BD, places such as UF UR, flip UF, or moves. Press / to jump here" value="${esc(F.q)}">
      <select id="bstat" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}">${label(s)}</option>`).join('')}</select><select class="keep" id="bkind" aria-label="Setup"><option value="">All pairs</option><option value="direct">No setup</option><option value="setup">With setup</option></select></div>
    <div class="row blibhead"><span class="muted" id="bcount"></span><span class="grow"></span><select class="keep" id="bfrom" aria-label="Buffer" title="The place your pairs start from"></select><div class="seg keep" id="bview"><button data-v="list">List</button><button data-v="table">Table</button></div><button class="ghost" data-printsheet>Print</button><button class="primary" id="bdrill"></button></div>
    <div id="blist" data-pics="bld"></div><p class="muted">A place is written with the side of the sticker first: UF is the top of that edge, FU its front. The pairs start from your own buffers, unless you choose another place above the list. <button class="ghost sm" id="bfloat">Why another place</button> <button class="ghost sm" id="banyb">Any buffer at all</button>${SB.method ? '<button class="ghost sm" id="bsets">All setups on one page</button>' : ''}</p>`;
  $('#bstat').value = F.status; $('#bkind').value = F.kind;
  const draw = () => {
    const list = shown(), searching = !!F.q.trim(), pairs = ['corner', 'edge'].includes(setNow());
    $('#bset').querySelectorAll('button').forEach(b => b.classList.toggle('on', !searching && b.dataset.v === setNow()));
    $('#bview').hidden = searching || !pairs; $('#bfrom').hidden = searching || !pairs || !SB.others[setNow()]?.length;
    if (!$('#bfrom').hidden) {
      $('#bfrom').innerHTML = `<option value="">From ${esc(spot(ctx.names(setNow(), SB.buffers[setNow()])))}, your buffer</option>${SB.others[setNow()].map(o => `<option value="${esc(o.letter)}">From ${esc(o.spot)}</option>`).join('')}`;
      $('#bfrom').value = SB.from[setNow()]?.[0].buffer || '';
    } $('#bkind').hidden = !searching && !pairs; if ($('#bkind').hidden && F.kind) { F.kind = $('#bkind').value = ''; return draw(); }
    $('#bview').querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'table') === table()));
    $('#bcount').textContent = searching ? `${list.length} found in all sets` : `${list.length} of ${shelf().filter(c => c.set === setNow()).length}. ${ABOUT[setNow()]}`;
    $('#bdrill').textContent = `Drill the ${list.length} shown`; $('#bdrill').disabled = !list.length;
    if (table()) { $('#blist').innerHTML = grid(list, ctx); return; }
    const groups = new Map(), of = c => searching ? setName(c.set) : c.set === 'letters' ? c.kind === 'edge' ? 'Edges' : 'Corners' : c.set === 'turned' ? c.turn === 'flip' ? 'Two flipped edges' : 'Two twisted corners' : c.set === 'parity' ? 'Parity' : c.set === 'ltct' ? `${c.pieces[1]} twisted` : `${c.letters[0]} first`;
    list.slice(0, searching ? MOST : list.length).forEach(c => groups.set(of(c), [...(groups.get(of(c)) || []), c]));
    $('#blist').innerHTML = [...groups].map(([g, cs]) => `<div class="group-head"><h2>${esc(g)}</h2><span>${cs.length}</span></div>${cs.map(row).join('')}`).join('') + (searching && list.length > MOST ? `<p class="muted">The first ${MOST} are shown. Type more to narrow it down.</p>` : '') || '<div class="empty">Nothing matches. Try the letters of a pair, such as BD, or two places, such as UF UR.</div>';
  };
  SB.redraw = () => { if ($('#blist')) draw(); };
  const drawNet = () => setPicture('bld', id => { const c = SB.by[id], marks = Object.fromEntries([...(c.set === 'turned' ? [] : [[bufferOf(c), 'on']]), ...c.letters.map(l => [l, 'to'])].map(([l, ring]) => [ctx.cell(c.kind, l), { ring, text: l }])); return netSvg(net, 130, marks); });
  Promise.resolve(net || api('/api/tools/draw?scramble=&top=BLD')).then(n => { net ||= n; drawNet(); }).catch(() => {});
  let wait; $('#q').oninput = e => { F.q = e.target.value; clearTimeout(wait); wait = setTimeout(() => $('#blist') && draw(), 90); };
  $('#bstat').onchange = e => { F.status = e.target.value; draw(); }; $('#bkind').onchange = e => { F.kind = e.target.value; draw(); };
  $('#bset').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('bldSet', b.dataset.v); F.q = $('#q').value = ''; draw(); } };
  $('#bview').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('bldLibView', b.dataset.v); draw(); } };
  $('#bdrill').onclick = () => drillBld(shown().map(c => c.id));
  $('#bfrom').onchange = async e => {
    const sel = e.target, kind = setNow(); sel.disabled = true;
    try { await pairsFrom(kind, sel.value); } catch (err) { toast(`That did not work: ${err.message}`); }
    if (sel.isConnected) { sel.disabled = false; draw(); drawNet(); }
  };
  $('#bfloat').onclick = () => { switchTab('bld', 'lesson:floating'); };
  $('#banyb').onclick = () => switchTab('bld', 'comm'); if ($('#bsets')) $('#bsets').onclick = () => { store.setItem('bldMoves', SB.method); switchTab('bld', 'moves'); };
  const el = $('#blist');
  el.onclick = e => { if (e.target.closest('.ctl')) return; const id = e.target.closest('[data-id]')?.dataset.id; if (id) openBld(id, ctx); };
  el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('brow')) { e.preventDefault(); openBld(e.target.dataset.id, ctx); } };
  el.onchange = async e => { const id = e.target.closest('.brow').dataset.id; try { await saveBld(id, { status: e.target.value }); toast(`${fullName(SB.by[id])} is now ${e.target.value}`); } catch (err) { toast(`That did not work: ${err.message}`); } draw(); };
  draw();
}
/** First letter down, second letter across. A dot shows what you know; a missing dot is the same piece twice. */
function grid(list, ctx) {
  const kind = setNow(), at = Object.fromEntries(list.map(c => [c.name, c])), used = shelf().filter(c => c.set === kind), letters = [...ctx.scheme[kind]].filter(x => used.some(c => c.letters[0] === x));
  return `<div class="wide"><table class="bgrid"><tr><td></td>${letters.map(x => `<th>${x}</th>`).join('')}</tr>${letters.map(x => `<tr><th>${x}</th>${letters.map(y => { const c = at[x + y]; return c ? `<td><button data-id="${c.id}" title="${esc(`${x + y}: ${activeFor(c).notation || activeFor(c).alg}`)}" aria-label="${x + y}, ${bldState(c.id).status}"><span class="dot st-${bldState(c.id).status}"></span></button></td>` : '<td></td>'; }).join('')}</tr>`).join('')}</table></div>
    <p class="muted">The first letter is on the left, the second one on top. Point at a dot to see the moves, or open it.</p>`;
}

// ---- the panel of one case
let CTX = null;
export async function openBld(id, ctx = CTX) { CTX = ctx; await bldData(); if (modal.hidden) S.stack = []; S.modalKey = ['bldalg', id]; await panel(id); showModal(); box.scrollTop = 0; }
let net = null;
async function panel(id) {
  net ||= await api('/api/tools/draw?scramble=&top=BLD');
  const ctx = CTX, c = SB.by[id], st = bldState(id), algs = algsFor(c), use = activeIndex(c, algs), a = algs[use], why = a.k ? a : algs.find(x => x.k), pair = ['corner', 'edge'].includes(c.set);
  const siblings = Object.values(SB.by).filter(x => x.set === c.set && (x.buffer || '') === (c.buffer || ''));
  const seen = [...document.querySelectorAll('#blist .brow')].map(x => x.dataset.id), ids = seen.includes(id) ? seen : siblings.map(x => x.id), at = ids.indexOf(id);
  const back = pair && siblings.find(x => x.name === c.letters[1] + c.letters[0]), redo = async () => { await panel(id); SB.redraw?.(); };
  const buffer = bufferOf(c), marks = Object.fromEntries([...(c.set === 'turned' ? [] : [[buffer, 'on']]), ...c.letters.map(l => [l, 'to'])].map(([l, ring]) => [ctx.cell(c.kind, l), { ring, text: l }]));
  const pieces = paintPieces(c, ctx.place(c.kind, buffer));
  const does = ending(c) ? `${where(c)}. No other piece moves.` : c.set === 'letters' ? `The piece in your buffer ${buffer} goes to ${c.name}, and the piece from there comes to the buffer.` : c.set === 'turned' ? `${where(c)}. No other piece moves.` : `The piece in your buffer ${buffer} goes to ${c.letters[0]}, the one from there to ${c.letters[1]}, and the one from there to the buffer. No other piece moves.`;
  box.innerHTML = `<header class="phead"><div class="ptitle"><h2>${esc(fullName(c))}</h2></div>
      <label class="pstatus"><span class="dot st-${st.status}"></span><select id="tst" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label>
      <div class="grow"></div><button class="ghost ic" data-step="-1" title="Previous case (left arrow)" aria-label="Previous case"></button><span class="muted ppos">${at + 1} of ${ids.length}</span><button class="ghost ic" data-step="1" title="Next case (right arrow)" aria-label="Next case"></button>${CLOSE}</header>
    <section class="panel phero"><div class="pfigs bnet">${netSvg(net, 270, marks)}</div>
      <div class="pmain"><div class="muted">Your alg</div><div class="bigalg">${written(a)}</div>${a.notation || a.setup ? `<div class="alg muted">${esc(a.alg)}</div>` : ''}<div class="muted">${movesWord(a.length)}${a.custom || c.mine ? ', yours' : ''}</div>
        ${notesHtml('bldalg', id, a.alg)}<div class="row"><button class="primary" id="tdo">${st.status === 'unseen' ? 'Learn it' : 'Drill'}</button><button data-watch="${use}">Watch</button><button class="ghost" data-copy="${use}">Copy the moves</button></div></div></section>
    <div data-under="${use}"></div>
    ${caseTabs([['read', 'How it works', `<h3>What it does</h3><p>${esc(does)}</p>${pair ? '<h3>Your picture for it</h3><div id="bword"></div>' : ''}${ending(c) ? `<h3>Who it is for</h3><p>Advanced solvers, once the commutators or single letters are safe.</p><p>${esc(SAVES[c.set])}</p><h3>In your memo</h3><p>Trace the edges as if UB and UL had traded places: where you would write the letter of one, write the letter of the other. The edge letters then come out even, and this alg puts the two edges right.</p>` : ''}
    ${a.a ? `<h3>Its parts</h3>${partsHtml(a)}` : ''}
    ${why ? explainHtml(why, why === a, c, ctx) : ''}`], ['algs', c.set === 'letters' ? 'Your setup' : `Algs (${algs.length})`, `${c.set === 'letters' ? '' : `<h3>Other algs</h3>${algs.length > 1 ? '' : '<p class="muted">None yet.</p>'}${algs.map((x, i) => i === use ? '' : `<div class="algrow"><div class="ralg">${written(x)}<div class="muted same">${esc(x.notation ? `${x.alg}, ` : '')}${movesWord(x.length)}${x.custom ? ', yours' : ''}</div>${notesHtml('bldalg', id, x.alg, ['alg'])}</div><span class="acts">${x.custom ? `<button class="ghost sm" data-remove="${i}">Remove</button>` : ''}<button class="ghost sm" data-copy="${i}">Copy</button></span><button class="sm" data-watch="${i}">Watch</button><button class="sm" data-use="${i}">Use</button></div><div data-under="${i}"></div>`).join('')}`}
    ${c.set !== 'letters' ? `${trialButton(algs)}<details class="ownalg"><summary class="muted">Add your own alg</summary><div class="row"><input id="town" placeholder="For example [R U R', D2] or the plain moves" aria-label="Your own alg"><button id="tadd">Check and add</button></div><div class="bad" id="tmsg" role="alert"></div></details>`
      : id.startsWith('m2-') ? '' : `<details class="ownalg"><summary class="muted">Use your own setup</summary><div class="row"><input id="town" value="${esc(a.setup)}" placeholder="For example D' L2" aria-label="Your own setup"><button id="tset">Check and use</button>${c.mine ? '<button class="ghost" id="tdef">Back to the default</button>' : ''}</div><div class="bad" id="tmsg" role="alert"></div></details>`}`]], 'read')}
    ${back ? `<h3>The other way round</h3><div class="twins"><button class="twin" data-to="${back.id}"><span><b>${esc(back.name)}</b><span class="muted">The same moves backwards do this one: <span class="alg">${esc(invert(a.alg))}</span></span></span></button></div>${a.a ? `<p class="muted">${a.setup ? 'It is the same alg backwards because undoing [S: [A, B]] gives [S: [B, A]]: the same setup and the same two parts, the other part first.' : 'It is the same alg backwards because undoing [A, B] gives [B, A]: the same two parts, the other one first.'}</p>` : ''}` : ''}
    <p class="muted credit">Found by the app's own search and checked on the simulator. White on top, green in front.</p>`;
  if (pair) showMemo($('#bword'), c.name).then(some => {
    if (some || !$('#bword') || S.modalKey[1] !== id) return;
    $('#bword').innerHTML = `<p class="muted">You have no word for ${esc(c.name)} yet. <button class="ghost sm">Add your words</button></p>`;
    $('#bword button').onclick = () => { closeModal(); store.setItem('bldPairs', 'words'); switchTab('bld', 'pairs'); };
  });
  const safe = fn => async e => { try { await fn(e); } catch (err) { $('#tmsg').textContent = err.message; } };
  wireTabs(box);
  $('#tst').onchange = async e => { await saveBld(id, { status: e.target.value }); redo(); };
  $('#tdo').onclick = () => { closeModal(); drillBld([id]); };
  const goTo = next => { S.modalKey = ['bldalg', next]; panel(next); box.scrollTop = 0; };
  box.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => goTo(ids[(at + +b.dataset.step + ids.length) % ids.length]); });
  box.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => goTo(b.dataset.to); });
  box.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyText(algs[+b.dataset.copy].alg, b); });
  box.querySelectorAll('[data-use]').forEach(b => { b.onclick = async () => { await saveBld(id, { active_alg: algs[+b.dataset.use].key }); redo(); }; });
  $('#mtrial')?.addEventListener('click', () => {
    const tab = S.tab, sub = S.sub; closeModal(false);
    startTrial({ key: `bldalg:${id}`, title: fullName(c), algs: algs.map((x, i) => ({ alg: x.alg, html: written(x), moves: movesWord(x.length), now: i === use, use: () => saveBld(id, { active_alg: x.key }) })),
      back: [`Back to ${fullName(c)}`, async () => { await switchTab(tab, sub); openBld(id, ctx); }] });
  });
  box.querySelectorAll('[data-remove]').forEach(b => { b.onclick = async () => { await api(`/api/custom_alg/bldalg/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alg: algs[+b.dataset.remove].text }) }); SB.states = await api('/api/bld/states'); redo(); toast('Alg removed'); }; });
  box.querySelectorAll('[data-watch]').forEach(b => { b.onclick = () => {
    const host = box.querySelector(`[data-under="${b.dataset.watch}"]`), again = !!host.innerHTML, x = algs[+b.dataset.watch];
    box.querySelectorAll('[data-under]').forEach(h => { h.innerHTML = ''; h.className = ''; }); if (again) return;
    host.className = 'panel under'; mountPlayer(host, { setup: `z2 ${invert(x.alg)}`, alg: x.alg, size: 200, paint: only(pieces), note: 'Only the pieces that matter are coloured. At the end they are home.' }).play(); host.scrollIntoView({ block: 'nearest' });
  }; });
  if ($('#tadd')) $('#tadd').onclick = safe(async () => { await post(`/api/custom_alg/bldalg/${id}`, { alg: $('#town').value }); SB.states = await api('/api/bld/states'); await redo(); toast('Checked and added'); });
  const setup = async value => { await api('/api/bld/setup', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: c.kind, letter: c.letters[0], setup: value }) }); await bldData(true); await redo(); toast(value === null ? 'Back to the default setup' : 'Checked and in use'); };
  if ($('#tset')) $('#tset').onclick = safe(() => setup($('#town').value)); if ($('#tdef')) $('#tdef').onclick = safe(() => setup(null));
}
const KIND_SAYS = {
  pure: 'A pure commutator: no setup, the two parts work as the cube stands.',
  shift: 'A cyclic shift: the setup cancels into the commutator, so it costs no extra moves.',
  setup1: 'One setup move, then the commutator, then the setup undone.',
  setup2: 'Two setup moves, then the commutator, then the setup undone.',
  setup3: 'Three setup moves, then the commutator, then the setup undone.' };
/** Why a 3-style alg works, in words and in your letters. `mine`: it is the alg you use. */
function explainHtml(a, mine, c, ctx) {
  const letter = x => ctx.scheme[c.kind]['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(x)];
  const sticker = u => `${u} (${spot(ctx.names(c.kind, u))}${u === bufferOf(c) ? ', the buffer' : ''})`;
  let link = '';
  if (a.link) {
    const [p, q] = [...a.link].map(letter), third = [bufferOf(c), ...c.letters].find(x => x !== p && x !== q);
    link = `${a.setup ? 'After the setup, one' : 'One'} turn, ${a.int}, takes sticker ${sticker(p)} to the place ${a.setup ? 'where' : 'of'} sticker ${sticker(q)}${a.setup ? ' then is' : ''}. The third one, ${sticker(third)}, is left to the insert.`;
  }
  return `<h3>How it works</h3>${mine ? '' : `<p class="muted">About another alg of this case: <span class="alg">${esc(a.notation)}</span></p>`}<p>${esc(KIND_SAYS[a.k])}</p><p>Insert: <span class="alg">${esc(a.ins)}</span>. Interchange: <span class="alg">${esc(a.int)}</span>. The ${a.a === a.ins ? 'insert' : 'interchange'} comes first.</p>${link ? `<p>${esc(link)}</p>` : ''}`;
}
/** A commutator taken apart, in the order your hands do it. */
const part = (a, moves, n) => `${n} part${a.ins === moves ? ', the insert' : a.int === moves ? ', the interchange' : ''}.`;
export const partsHtml = a => `<ol class="cparts">${[[a.setup, 'Setup: brings the pieces to where the rest works.'], [a.a, part(a, a.a, 'First')], [a.b, part(a, a.b, 'Second')], [invert(a.a), 'First part undone.'], [invert(a.b), 'Second part undone. Now only the pieces you want have moved.'], [a.setup && invert(a.setup), 'Setup undone.']].filter(x => x[0]).map(([m, t]) => `<li><span class="alg">${esc(m)}</span><span class="muted">${t}</span></li>`).join('')}</ol>`;
