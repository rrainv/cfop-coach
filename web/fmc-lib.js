// The fewest moves library: all cases to browse and search, a lookup for the cube in your hand, and the panel of one case.
import { notesHtml } from './case-notes.js';
import { caseTabs, wireTabs } from './case-tabs.js';
import { $, esc, api, post, S, STATUSES, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { copyText, label } from './browse.js';
import { pickHtml } from './pick.js';
import { box, modal, showModal, closeModal, CLOSE } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { undo, movesOf } from './fmc-show.js';
import { FM, SETS, ABOUT, LESSON, setName, fmcData, fmcState, saveFmc, algsFor, activeFor, fullName, setupOf, marksOf, paintOf, placeAt, EDGE_CELLS } from './fmc-data.js';

const F = { q: '', status: '', group: '' };
const setNow = () => { const s = store.getItem('fmcSet'); return SETS.some(x => x[0] === s) ? s : 'corner'; };
const LOOK = ['corner', 'edge', 'eo'];                                    // sets with a lookup of their own
const mine = () => store.getItem('fmcLibView') === 'mine' && LOOK.includes(setNow());
export const drillFmc = ids => { S.fmcIds = ids; switchTab('fmc', 'practice'); };
const letters = x => [...x].sort().join('');

/** 3 the name itself, 2 every word is a place of the case, 1 part of an alg, 0 nothing. */
function score(c, q) {
  const low = q.toLowerCase(), words = low.split(' '), places = (c.cycle || c.bad || c.pieces).map(x => letters(x.toLowerCase())), name = c.name.toLowerCase();
  if (name === low || name.split(' ')[0] === low) return 3;
  if (words.every(w => places.includes(letters(w)) || c.group.toLowerCase().includes(w))) return 2;
  return q.length > 2 && algsFor(c).some(a => ` ${a.alg} `.includes(` ${q} `)) ? 1 : 0;
}
function shown() {
  const q = F.q.replace(/[’`]/g, "'").replace(/[,+]/g, ' ').replace(/\s+/g, ' ').trim(), at = SETS.map(s => s[0]);
  const fits = c => (!F.status || fmcState(c.id).status === F.status) && (!F.group || c.group === F.group);
  if (!q) return FM.cases.filter(c => c.set === setNow() && fits(c));
  return FM.cases.map(c => [score(c, q), c]).filter(([n, c]) => n && fits(c)).sort((a, b) => b[0] - a[0] || at.indexOf(a[1].set) - at.indexOf(b[1].set)).map(x => x[1]);
}
const picture = (c, width) => netSvg(c.net, width, width < 200 && c.set !== 'eo' ? {} : marksOf(c));   // numbers are too small to read in a row
const row = c => {
  const st = fmcState(c.id), a = activeFor(c);
  return `<div class="brow frow" role="button" tabindex="0" data-id="${c.id}">${picture(c, 96)}<span class="fname"><b>${esc(c.name)}</b><span class="muted">${esc(c.clue)}</span></span><span class="body"><span class="alg">${esc(a.alg)}</span></span><span class="muted">${movesOf(a.length)}</span>
    <span class="ctl"><span class="dot st-${st.status}"></span>${pickHtml('status', st.status, `Status of ${fullName(c)}`, 'data-act="status"')}</span></div>`;
};

export function renderFmcLib(host) {
  host.innerHTML = `<div class="filters"><div class="seg" id="lset">${SETS.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
      <input type="search" id="q" aria-label="Search" placeholder="Search" title="Places such as UF DR, a kind such as 4c2e, or moves. Press / to jump here" value="${esc(F.q)}">
      <select class="keep" id="lgroup" aria-label="Kind"></select>
      <select class="keep" id="lstat" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}">${label(s)}</option>`).join('')}</select></div>
    <div class="row blibhead"><span class="muted" id="bcount"></span><div class="seg keep" id="lview"><button data-v="all">All cases</button><button data-v="mine">On your cube</button></div><button class="ghost" data-printsheet>Print</button><button class="primary keep" id="ldrill"></button></div>
    <div id="lmine"></div><div id="blist"></div><p class="muted">White on top, green in front. In a picture, grey is what does not matter yet. <button class="ghost sm" id="llesson">Lesson for this set</button></p>`;
  $('#lstat').value = F.status;
  const groups = () => { const all = [...new Set(FM.cases.filter(c => c.set === setNow()).map(c => c.group))]; if (!all.includes(F.group)) F.group = ''; $('#lgroup').innerHTML = `<option value="">All kinds</option>${all.map(g => `<option ${g === F.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}`; };
  const draw = () => {
    const searching = !!F.q.trim(), list = shown(), own = mine() && !searching;
    $('#lset').querySelectorAll('button').forEach(b => b.classList.toggle('on', !searching && b.dataset.v === setNow()));
    $('#lview').hidden = searching || !LOOK.includes(setNow()); $('#lview').querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'mine') === own));
    $('#lgroup').hidden = $('#lstat').hidden = own; $('#lgroup').hidden ||= searching; $('#llesson').hidden = searching; $('#ldrill').hidden = own; $('#blist').hidden = own; $('#lmine').hidden = !own;
    if (own) { $('#bcount').textContent = setNow() === 'eo' ? 'Tap the bad edges of your cube, and see the shortest ways to turn them.' : 'Tap where the first sticker is, then where it has to go, then where that one has to go.'; return; }
    $('#bcount').textContent = searching ? `${list.length} found in all sets` : `${list.length} of ${FM.cases.filter(c => c.set === setNow()).length}. ${ABOUT[setNow()]}`;
    $('#ldrill').textContent = `Drill the ${list.length} shown`; $('#ldrill').disabled = !list.length;
    const by = new Map(), of = c => searching ? setName(c.set) : c.group;
    list.forEach(c => by.set(of(c), [...(by.get(of(c)) || []), c]));
    $('#blist').innerHTML = [...by].map(([g, cs]) => `<div class="group-head"><h2>${esc(g)}</h2><span>${cs.length}</span></div>${cs.map(row).join('')}`).join('') || '<div class="empty">Nothing matches. Try places such as UF DR, or a kind such as 4c2e.</div>';
  };
  const change = () => { groups(); if (mine()) lookup($('#lmine'), setNow()); draw(); };
  FM.redraw = () => { if ($('#lset')) draw(); };
  let wait; $('#q').oninput = e => { F.q = e.target.value; if (F.q.trim()) F.group = $('#lgroup').value = ''; clearTimeout(wait); wait = setTimeout(() => $('#lset') && draw(), 90); };
  $('#lstat').onchange = e => { F.status = e.target.value; draw(); }; $('#lgroup').onchange = e => { F.group = e.target.value; draw(); };
  $('#lset').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('fmcSet', b.dataset.v); F.q = $('#q').value = F.group = ''; change(); } };
  $('#lview').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('fmcLibView', b.dataset.v); change(); } };
  $('#ldrill').onclick = () => drillFmc(shown().map(c => c.id)); $('#llesson').onclick = () => switchTab('fmc', `lesson:${LESSON[setNow()]}`);
  const el = $('#blist');
  el.onclick = e => { if (e.target.closest('.ctl')) return; const id = e.target.closest('[data-id]')?.dataset.id; if (id) openFmc(id); };
  el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('brow')) { e.preventDefault(); openFmc(e.target.dataset.id); } };
  el.onchange = async e => { const id = e.target.closest('.brow').dataset.id; try { await saveFmc(id, { status: e.target.value }); toast(`${fullName(FM.by[id])} is now ${e.target.value}`); } catch (err) { toast(`That did not work: ${err.message}`); } draw(); };
  change();
}

// ---- the cube in your hand
const GREY = Object.fromEntries([...'URFDLB'].map(f => [f, `XXXX${{ U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' }[f]}XXXX`]));
const ALL = [...'ULFRBD'].flatMap(f => [...'012345678'].map(i => f + i));     // the order in which netSvg draws its squares
function lookup(host, set) {
  const edges = set === 'eo', size = set === 'corner' ? 3 : 2, usable = edges ? EDGE_CELLS : ALL.filter(c => placeAt(c).length === size && c[1] !== '4');
  let picked = [], asked = 0;
  host.innerHTML = `<div class="panel flook"><div><div data-net></div><p class="row"><button class="ghost sm" data-clear>Start again</button></p>
      <label class="fl">Or type the places<br><input class="alg" data-type autocomplete="off" spellcheck="false" placeholder="${edges ? 'UF DR FL BL' : set === 'corner' ? 'UFR UBL RDF' : 'UF RB DL'}"></label></div>
      <div><p class="muted">${edges ? 'Look at these twelve stickers only. Bad is red or orange, and also green or blue when the other sticker of that edge is white or yellow.' : 'A place is written with the side of the sticker first: UFR is the top of that corner, RUF its right side.'}</p><div data-out aria-live="polite"></div><div data-watch></div></div></div>`;
  const at = q => host.querySelector(q), typed = at('[data-type]');
  const draw = () => {
    const over = Object.fromEntries(picked.map((c, i) => [c, { ring: 'on', text: edges ? '' : String(i + 1) }]));
    at('[data-net]').innerHTML = netSvg(GREY, 300, over);
    const svg = at('[data-net] svg'); svg.querySelectorAll('.ncell').forEach((r, i) => { if (usable.includes(ALL[i])) { r.classList.add('can'); r.dataset.cell = ALL[i]; } });
  };
  const ask = async names => {
    const n = ++asked, out = at('[data-out]'); at('[data-watch]').innerHTML = '';
    if (!names.length || (!edges && names.length < 3)) { out.innerHTML = names.length ? `<p class="muted">${names.length === 1 ? 'Now tap where it has to go.' : 'Now tap where that one has to go.'}</p>` : ''; return; }
    out.innerHTML = '<p class="muted">Looking</p>';
    try {
      const { algs } = await api(edges ? `/api/fmc/edges?bad=${encodeURIComponent(names.join(' '))}` : `/api/fmc/cycle?places=${encodeURIComponent(names.join(' '))}`);
      if (n !== asked) return;
      out.innerHTML = algs.length ? algs.map(a => `<div class="algrow"><div class="ralg"><span class="alg">${esc(a.alg)}</span><div class="muted same">${movesOf(a.length)}</div></div><span class="acts"><button class="ghost sm" data-copy="${esc(a.alg)}">Copy</button></span><button class="sm" data-play="${esc(a.alg)}">Watch</button></div>`).join('') : '<p>The app knows no short alg for these three. Turn the stickers of one piece in your mind and check the order again.</p>';
    } catch (e) { if (n === asked) out.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  };
  const names = () => picked.map(placeAt), fresh = () => { typed.value = names().join(' '); draw(); ask(names()); };
  host.onclick = e => {
    const cell = e.target.dataset?.cell, play = e.target.closest('[data-play]'), copy = e.target.closest('[data-copy]');
    if (cell) {
      if (picked.includes(cell)) picked = picked.filter(x => x !== cell);
      else if (edges) picked.push(cell);
      else { if (picked.length === 3) picked = []; if (picked.some(x => letters(placeAt(x)) === letters(placeAt(cell)))) return toast('That is the same piece. Tap another one.'); picked.push(cell); }
      return fresh();
    }
    if (e.target.closest('[data-clear]')) { picked = []; return fresh(); }
    if (copy) return copyText(copy.dataset.copy, copy);
    if (play) { const alg = play.dataset.play, pieces = names().map(letters); mountPlayer(at('[data-watch]'), { setup: `z2 ${undo(alg)}`, alg, size: 190, paint: paintOf({ set, pieces: edges ? [] : pieces }) }).play(); at('[data-watch]').scrollIntoView({ block: 'nearest' }); }
  };
  let wait; typed.oninput = () => { clearTimeout(wait); wait = setTimeout(() => {
    const words = typed.value.toUpperCase().split(/[\s,]+/).filter(Boolean), cells = words.map(w => usable.find(c => letters(placeAt(c)) === letters(w) && (edges || placeAt(c)[0] === w[0])));
    if (cells.some(c => !c)) { at('[data-out]').innerHTML = words.length ? `<p class="muted">Write ${edges ? 'edges such as UF' : set === 'corner' ? 'corners such as UFR' : 'edges such as UF'}.</p>` : ''; asked++; return; }
    picked = [...new Set(cells)]; draw(); ask(names());
  }, 250); };
  draw();
}

// ---- the panel of one case
export async function openFmc(id) { await fmcData(); if (modal.hidden) S.stack = []; S.modalKey = ['fmcalg', id]; await panel(id); showModal(); box.scrollTop = 0; }
const DOES = { corner: 'Only these three corners change places. Use it at the end, or insert it where its first or last turns cancel.', edge: 'Only these three edges change places. Use it at the end, or insert it where its first or last turns cancel.',
  eo: 'All twelve edges are good afterwards. The corners do not matter yet. Several ways are equally short, and each leaves a different domino step, so write down more than one.',
  dr: 'The cube is a domino afterwards: white and yellow only on top and bottom, and the four middle edges in the middle layer.', htr: 'Afterwards half turns alone can solve the cube.', end: 'It solves the cube.' };
async function panel(id) {
  const c = FM.by[id], st = fmcState(id), algs = algsFor(c), use = Math.min(st.active_alg, algs.length - 1), a = algs[use], redo = async () => { await panel(id); FM.redraw?.(); };
  const seen = [...document.querySelectorAll('#blist .brow')].map(x => x.dataset.id), ids = seen.includes(id) ? seen : FM.cases.filter(x => x.set === c.set).map(x => x.id), at = ids.indexOf(id), cycle = ['corner', 'edge'].includes(c.set);
  box.innerHTML = `<header class="phead"><div class="ptitle"><h2>${esc(fullName(c))}</h2></div>
      <label class="pstatus"><span class="dot st-${st.status}"></span><select id="tst" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label>
      <div class="grow"></div><button class="ghost ic" data-step="-1" title="Previous case (left arrow)" aria-label="Previous case"></button><span class="muted ppos">${at + 1} of ${ids.length}</span><button class="ghost ic" data-step="1" title="Next case (right arrow)" aria-label="Next case"></button>${CLOSE}</header>
    <section class="panel phero"><div class="pfigs bnet">${picture(c, 270)}</div>
      <div class="pmain"><div class="muted">Your alg</div><div class="bigalg"><span class="alg">${esc(a.alg)}</span></div><div class="muted">${movesOf(a.length)}${a.custom ? ', yours' : ''}</div>
        ${notesHtml('fmcalg', id, a.alg)}<div class="row"><button class="primary" id="tdo">${st.status === 'unseen' ? 'Learn it' : 'Drill'}</button><button data-watch="${use}">Watch</button><button class="ghost" data-copy="${use}">Copy</button></div></div></section>
    <div data-under="${use}"></div>
    ${caseTabs([['read', 'How it works', `<h3>How to see it</h3><p>${esc(c.clue)}${c.group === c.name ? '' : ` ${esc(c.group)}.`}</p><h3>What it does</h3><p>${DOES[c.set]} <button class="ghost sm" id="tlesson">Lesson</button></p>
    ${cycle ? `<h3>The other way round</h3><p>When 1 has to go to 3 instead, do the moves backwards: <span class="alg">${esc(undo(a.alg))}</span></p>` : ''}`], ['algs', `Algs (${algs.length})`, `<h3>Other algs</h3>${algs.length > 1 ? cycle ? '<p class="muted">They all do the same. What counts is how each one begins and ends, because that is where turns cancel.</p>' : '' : '<p class="muted">None yet.</p>'}
    ${algs.map((x, i) => i === use ? '' : `<div class="algrow"><div class="ralg"><span class="alg">${esc(x.alg)}</span><div class="muted same">${movesOf(x.length)}${x.custom ? ', yours' : ''}</div>${notesHtml('fmcalg', id, x.alg, ['alg'])}</div><span class="acts">${x.custom ? `<button class="ghost sm" data-remove="${i}">Remove</button>` : ''}<button class="ghost sm" data-copy="${i}">Copy</button></span><button class="sm" data-watch="${i}">Watch</button><button class="sm" data-use="${i}">Use</button></div><div data-under="${i}"></div>`).join('')}
    <details class="ownalg"><summary class="muted">Add your own alg</summary><div class="row"><input id="town" placeholder="${esc(c.algs[0].alg)}" aria-label="Your own alg" autocomplete="off" spellcheck="false"><button id="tadd">Check and add</button></div><div class="bad" id="tmsg" role="alert"></div></details>`]], 'read')}
    <p class="muted credit">Found by the app's own search and checked on the simulator. White on top, green in front.</p>`;
  wireTabs(box);
  $('#tst').onchange = async e => { await saveFmc(id, { status: e.target.value }); redo(); };
  $('#tdo').onclick = () => { closeModal(); drillFmc([id]); };
  $('#tlesson').onclick = () => { closeModal(); switchTab('fmc', `lesson:${LESSON[c.set]}`); };
  box.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => { const next = ids[(at + +b.dataset.step + ids.length) % ids.length]; S.modalKey = ['fmcalg', next]; panel(next); box.scrollTop = 0; }; });
  box.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyText(algs[+b.dataset.copy].alg, b); });
  box.querySelectorAll('[data-use]').forEach(b => { b.onclick = async () => { await saveFmc(id, { active_alg: +b.dataset.use }); redo(); }; });
  box.querySelectorAll('[data-remove]').forEach(b => { b.onclick = async () => { await api(`/api/custom_alg/fmcalg/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alg: algs[+b.dataset.remove].text }) }); FM.states = await api('/api/fmc/states'); redo(); toast('Alg removed'); }; });
  box.querySelectorAll('[data-watch]').forEach(b => { b.onclick = () => {
    const host = box.querySelector(`[data-under="${b.dataset.watch}"]`), again = !!host.innerHTML;
    box.querySelectorAll('[data-under]').forEach(h => { h.innerHTML = ''; h.className = ''; }); if (again) return;
    host.className = 'panel under'; mountPlayer(host, { setup: setupOf(c), alg: algs[+b.dataset.watch].alg, size: 200, paint: paintOf(c) }).play(); host.scrollIntoView({ block: 'nearest' });
  }; });
  $('#tadd').onclick = async () => { try { await post(`/api/custom_alg/fmcalg/${id}`, { alg: $('#town').value }); FM.states = await api('/api/fmc/states'); await redo(); toast('Checked and added'); } catch (e) { $('#tmsg').textContent = e.message; } };
}
