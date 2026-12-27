// The case and compare panels.
import { store } from './store.js';
import { appear } from './motion.js';
import { mountPainter } from './painter.js';
import { spark } from './charts.js';
import { $, esc, api, put, post, STATUSES, S, caseOf, stateOf, toast } from './core.js';
import { algsOf, activeIndex, activeAlg, SLOTS, slotOf, setupOf, turnOf, chunksHtml, applyFocus, tokenize, pop, diagram, recognition, clues } from './cases.js';
import { label, renderGrid, copyText, refresh } from './browse.js';
import { startDrill } from './practice-screens.js';
import { mountPlayer, playback } from './cube3d.js';
import { term } from './glossary.js';
import { mountForget, cueOf } from './forget.js';

// ---------- modal ----------
export const modal = $('#modal'), box = $('.modal-box', modal);
const CLOSE = '<button class="sm" data-close title="Close (Esc)">✕ Close</button>';
export function openCase(stage, id, push = false) {
  if (!modal.hidden && push) S.stack.push(S.modalKey); else if (modal.hidden) S.stack = [];
  S.modalKey = [stage, String(id)]; renderModal(); showModal(); modal.scrollTop = 0;
}
function renderModal() {
  const [stage, id] = S.modalKey, c = caseOf(stage, id); if (!c) return;
  const st = stateOf(stage, id), algs = algsOf(stage, c), act = activeAlg(stage, c), rec = recognition(stage, c, act), use = activeIndex(stage, c, algs);
  const prev = S.stack[S.stack.length - 1];
  box.innerHTML = `<div class="nav-arrows"><button class="ghost sm" id="mprev" title="Previous case (left arrow)">‹ Previous</button><button class="ghost sm" id="mnext" title="Next case (right arrow)">Next ›</button>${CLOSE}</div>
    ${prev ? `<span class="crumb" id="back">← Back to ${prev[0].toUpperCase()} ${esc(prev[1])}</span>` : ''}
    <h2>${stage.toUpperCase()} ${esc(c.id)} <span class="muted" style="font-size:13px">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span> <span class="st st-${st.status}">${st.status}</span></h2>
    <div class="panel setupbar"><span class="muted">${term('setup')}</span> <span class="alg">${esc(setupOf(stage, c))}</span><button class="sm" id="msetup">Copy</button></div>
    <div class="row">
      <div class="panel center"><div class="row center">${diagram(stage, c, act, 150, 'top')}${diagram(stage, c, act, 150, '3d')}</div><div class="muted" style="font-size:12px">At your active alg's angle${stage === 'f2l' ? '' : '. 3D looks from the most telling corner'}</div></div>
      <div style="flex:1;min-width:280px"><dl class="recog panel">
        <dt>What to look for</dt><dd>${clues(rec.spot)}</dd><dt>Tell it apart</dt><dd>${tokenize(rec.apart)}</dd><dt>How to hold it</dt><dd>${tokenize(rec.hold)}</dd>${cueOf(stage, id) ? `<dt>Your own cue</dt><dd>${esc(cueOf(stage, id))}</dd>` : ''}${rec.note ? `<dt>Remember it as</dt><dd>${tokenize(rec.note)}</dd>` : ''}</dl>
        <div class="row" style="margin-top:6px"><label>Status <select id="mst">${STATUSES.map(s => `<option ${s === st.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Comfort <select id="mcf">${[1, 2, 3, 4, 5].map(n => `<option ${n === st.comfort ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <button id="mdrill">Drill</button><button id="mforget">I keep forgetting this</button><a class="muted" href="${esc(c.scdb_url)}" target="_blank" rel="noopener">SpeedCubeDB ↗</a></div></div></div>
    <div id="forget"></div>
    <div class="muted" style="margin-top:12px">Your times (last ${(st.telemetry.total_ms || []).length}): ${spark(st.telemetry.total_ms)} · recog ${spark(st.telemetry.recog_ms)}</div>
    <h3>Algorithms (${algs.length})${stage === 'f2l' ? ` <span class="muted">for the ${SLOTS.find(x => x[0] === slotOf(c))[1].toLowerCase()} slot</span>` : ''}</h3>
    ${algs.map((a, i) => `<div class="algrow ${i === use ? 'active' : ''}">
      <button data-use="${i}">${i === use ? '✓ Active' : 'Use'}</button><div style="flex:1">${chunksHtml(a)}</div>
      <span class="meta">${a.stm} ${term('stm')}${turnOf(stage, c, a) ? ` · ${term('preauf', 'pre')} ${turnOf(stage, c, a)}` : ''}${a.custom ? ' · custom' : ''}${(a.slice_equivalents || []).length ? ' · ≡ ' + esc(a.slice_equivalents[0]) : ''}</span>
      <button data-watch="${i}">Watch</button><button class="ghost" data-paint="${i}" title="Select moves and save them as a trigger">Mark trigger</button><button data-copy="${i}">Copy</button></div>`).join('')}
    <div id="painter"></div><div id="watch" class="panel" hidden></div>
    <p class="muted credit">${stage === 'oll' ? 'More algs, videos and votes for this case on' : 'Algs and their order from'} <a href="${esc(c.scdb_url)}" target="_blank" rel="noopener">SpeedCubeDB</a>. Every alg here is checked by this app's own cube simulator.</p>
    <div class="row" style="margin-top:8px"><input id="newalg" placeholder="Add your own alg, for example R U R' U R U2 R'" style="flex:1;min-width:220px"><button id="addalg">Add</button></div>
    <div class="preview" id="algprev"></div><div class="bad" id="algmsg"></div>
`;
  if (!modal.hidden && !box.contains(document.activeElement)) box.focus({ preventScroll: true });   // redrawn under you
  $('#back')?.addEventListener('click', () => { S.modalKey = S.stack.pop(); renderModal(); });
  $('#msetup').onclick = e => copyText(setupOf(stage, c), e.target);
  $('#mprev').onclick = () => stepCase(-1); $('#mnext').onclick = () => stepCase(1);
  $('#mst').onchange = async e => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { status: e.target.value }); renderModal(); refresh(); };
  $('#mcf').onchange = async e => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { comfort: +e.target.value }); refresh(); };
  $('#mdrill').onclick = () => { closeModal(); startDrill([{ kind: 'new', stage, case_id: String(id), reason: 'manual drill' }]); };
  box.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
    if (stage === 'f2l') store.setItem(`f2lAlg:${id}:${slotOf(c)}`, algs[+b.dataset.use].alg);
    else S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { active_alg: +b.dataset.use });
    renderModal(); refresh();
  });
  box.querySelectorAll('[data-paint]').forEach(b => b.onclick = () => {
    const host = $('#painter'); b.closest('.algrow').after(host);
    mountPainter(host, algs[+b.dataset.paint].alg, () => { renderModal(); if ($('#grid')) renderGrid(); toast('Trigger saved'); }); appear(host);
  });
  box.querySelectorAll('[data-watch]').forEach(b => b.onclick = () => {
    const host = $('#watch'), a = algs[+b.dataset.watch]; b.closest('.algrow').after(host); host.hidden = false;
    const start = stage === 'oll' ? c.fixed_setup : stage === 'f2l' ? c.slots[slotOf(c)].setup : c.fixed_setup;
    mountPlayer(host, { ...playback(start, a), size: 220 }).play(); appear(host);
  });
  $('#mforget').onclick = () => mountForget($('#forget'), stage, c, async change => { if (change) { S.user = await api('/api/state'); refresh(); } renderModal(); });
  box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(algs[+b.dataset.copy].alg, b));
  $('#newalg').oninput = e => { $('#algprev').innerHTML = chunksHtml({ alg: e.target.value }); $('#algmsg').textContent = ''; };
  $('#addalg').onclick = async () => {
    try { const r = await post(`/api/custom_alg/${stage}/${id}`, { alg: $('#newalg').value }); S.user = await api('/api/state'); renderModal(); toast('Verified and added: ' + r.alg); }
    catch (err) { $('#algmsg').textContent = '✗ ' + err.message; }
  };
  applyFocus(box);
}
// walk through the cases in the order they are listed
export function stepCase(by) {
  const [stage, id] = S.modalKey;
  const cards = stage === S.tab ? [...document.querySelectorAll('#grid .case-card')].map(c => c.dataset.id) : [];
  const ids = cards.includes(id) ? cards : S.data.stages[stage].map(c => String(c.id));
  const next = ids[(ids.indexOf(id) + by + ids.length) % ids.length];
  S.stack = []; S.modalKey = [stage, next]; renderModal(); modal.scrollTop = 0;
}
export function openCompare(stage, group) {
  const cs = S.data.stages[stage].filter(c => c.group === group);
  box.innerHTML = `<div class="nav-arrows">${CLOSE}</div><h2>Lookalikes: ${esc(group)} <span class="muted" style="font-size:13px">${cs.length} cases, active algs, at their own angles</span></h2>
    <div class="cmp">${cs.map(c => { const a = activeAlg(stage, c), r = recognition(stage, c, a); return `<div class="panel cmpc" tabindex="0" data-open="${esc(c.id)}">
      <b>${stage.toUpperCase()} ${esc(c.id)}</b> <span class="muted">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span>
      <div class="row" style="flex-wrap:nowrap">${diagram(stage, c, a, 92, 'top')}${diagram(stage, c, a, 92, '3d')}</div>
      <div class="muted" style="font-size:12px">${tokenize(r.spot)}</div><div>${chunksHtml(a)}</div></div>`; }).join('')}</div>`;
  box.querySelectorAll('.cmpc').forEach(el => el.onclick = e => { if (!e.target.closest('.ref')) { S.stack = []; S.modalKey = [stage, el.dataset.open]; renderModal(); } });
  showModal(); applyFocus(box);
}
export function showModal() {
  clearTimeout(showModal.t); modal.classList.remove('closing');
  if (modal.hidden) opener = document.activeElement;
  modal.hidden = false; $('#app').inert = true;                 // Tab stays in the panel
  if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
}
let opener = null;
// the list may have redrawn behind the panel: find the same card again
function returnFocus() {
  const back = opener?.isConnected ? opener : opener?.dataset?.id && $(`#grid .case-card[data-id="${CSS.escape(opener.dataset.id)}"]`);
  back?.focus?.({ preventScroll: true });
}
export function closeModal() {
  S.stack = []; pop.hidden = true; modal.classList.add('closing'); $('#app').inert = false;
  showModal.t = setTimeout(() => { modal.hidden = true; modal.classList.remove('closing'); Promise.resolve($('#grid') && refresh()).then(returnFocus); }, 120);   // the list redraws first
}
modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
