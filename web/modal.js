// The case and compare panels.
import { storyHtml } from './alg-story.js';
import { mountKin } from './kin-view.js';
import { store } from './store.js';
import { appear, fly, slide, DUR } from './motion.js';
import { mountPainter } from './painter.js';
import { spark, twoLines } from './charts.js';
import { mountAngles } from './angles.js';
import { $, esc, api, put, post, STATUSES, S, caseOf, stateOf, toast } from './core.js';
import { algsOf, activeIndex, activeAlg, SLOTS, slotOf, slotNow, setupOf, turnOf, chunksHtml, applyFocus, tokenize, pop, diagram, recognition, landings } from './cases.js';
import { label, renderGrid, copyText, refresh } from './browse.js';
import { switchTab } from './app.js';
import { startDrill, pick } from './practice-screens.js';
import { startLookalikes } from './lookalikes.js';
import { startSpeedRound } from './speed-round.js';
import { startTrial, trialButton } from './alg-trial.js';
import { heldText } from './event-data.js';
import { mountPlayer, playback } from './cube3d.js';
import { caseTabs, wireTabs } from './case-tabs.js';
import { term } from './glossary.js';
import { mountForget } from './forget.js';
import { notesHtml } from './case-notes.js';
import { mountByHand } from './f2l.js';
import { findCase } from './finder.js';
import { anchor, factHtml, solves } from './last-turn-rules.js';
import { mistakes, mountWentWrong } from './went-wrong.js';

// ---------- modal ----------
export const modal = $('#modal'), box = $('.modal-box', modal);
export const CLOSE = '<button class="ghost ic" data-close title="Close (Esc)">Close</button>';
const avg = ms => (ms.reduce((a, b) => a + b, 0) / ms.length / 1000).toFixed(2);
// where the case stands in the study plan, while that still matters
function planNote(key, status) {
  if (['comfortable', 'mastered', 'suspended'].includes(status) || !S.plan) return '';
  const n = S.plan.stages.findIndex(s => s.cases.includes(key));
  return n < 0 ? '' : `${S.plan.next.includes(key) ? 'Next in your plan' : `Stage ${n + 1} of your plan`}: ${esc(S.plan.stages[n].name)}`;
}
export function openCase(stage, id, push = false) {
  if (!modal.hidden && push) S.stack.push(S.modalKey); else if (modal.hidden) S.stack = [];
  const from = modal.hidden ? cardPicture(stage, String(id)) : null;
  S.modalKey = [stage, String(id)]; renderModal(); showModal(); box.scrollTop = 0;
  // the picture grows out of its card; 'grow' stops the panel moving, so it is measured where it will be
  if (from) { modal.classList.add('grow'); if (!fly(from, panelPicture())) modal.classList.remove('grow'); }
}
// the picture of a case in the list behind the panel, and the one in the panel
const cardPicture = (stage, id) => stage !== S.tab ? null : $(`#grid .case-card[data-id="${CSS.escape(id)}"] .fig svg`) || $(`#view [data-pin="${CSS.escape(id)}"] svg`);
const panelPicture = () => $('.pfigs svg', box);
/** Which sticker tells the last turn, seen once the turn before the alg is done. */
const lastTurn = (setup, first, alg) => solves(setup, alg) ? `<div><dt>The last turn</dt><dd>${first ? `<span>Do ${esc(first)} first.</span> ` : ''}${factHtml(anchor(setup, alg))} <span>The turn that brings it to its own colour is the last one.</span> <button class="ghost sm" id="mlast">Practise this</button></dd></div>` : '';
function renderModal() {
  const [stage, id] = S.modalKey, c = caseOf(stage, id); if (!c) return;
  const st = stateOf(stage, id), algs = algsOf(stage, c), act = activeAlg(stage, c), rec = recognition(stage, c, act), use = activeIndex(stage, c, algs);
  const prev = S.stack[S.stack.length - 1];
  const ids = caseOrder(stage, id), at = ids.indexOf(id), fresh = !st.reps && ['unseen', 'learning'].includes(st.status);
  const times = st.telemetry?.total_ms || [], recog = st.telemetry?.recog_ms || [], plan = planNote(`${stage}:${id}`, st.status);
  const name = stage !== 'f2l' && String(c.name) !== String(c.id) ? c.name : '';
  // the turn to make before the alg, seen from the picture
  const pre = a => turnOf(stage, c, a) ? `<span class="pre">${term('preauf', turnOf(stage, c, a))}</span> ` : '';
  const meta = a => `${a.stm} moves${a.custom ? ', yours' : ''}`;
  const same = a => (a.slice_equivalents || []).length ? `<div class="muted same">Same turns: <span class="alg">${esc(a.slice_equivalents[0])}</span></div>` : '';
  const was = box.contains(document.activeElement) && document.activeElement.id;     // the button you pressed is redrawn
  box.innerHTML = `<header class="phead">
      <div class="ptitle">${prev ? `<button class="ghost sm" id="back">${prev[0].toUpperCase()} ${esc(prev[1])}</button>` : ''}<h2>${stage.toUpperCase()} ${esc(c.id)}</h2><span class="muted nm">${esc(name)}</span></div>
      <label class="pstatus"><span class="dot st-${st.status}"></span><select id="mst" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label>
      <div class="grow"></div><button class="ghost ic" id="mprev" title="Previous case (left arrow)" aria-label="Previous case"></button><span class="muted ppos">${at + 1} of ${ids.length}</span><button class="ghost ic" id="mnext" title="Next case (right arrow)" aria-label="Next case"></button>${CLOSE}</header>
    ${stage === 'f2l' ? `<div class="seg pslots" id="mslots" aria-label="Slot">${SLOTS.map(([k, l]) => `<button data-v="${k}" class="${k === slotOf(c) ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
    <section class="panel phero">
      <div class="pfigs">${diagram(stage, c, act, 150, 'top')}${stage === 'f2l' && slotOf(c) !== 'FR' ? '' : diagram(stage, c, act, 150, 'held')}</div>
      <div class="pmain"><div class="bigalg">${pre(act)}${chunksHtml(act)}</div><p class="oneclue">${tokenize(rec.rows[0][1])}</p>${plan ? `<p class="muted pplan">${esc(plan)}</p>` : ''}${heldText(st) ? `<p class="muted pplan">${heldText(st)}</p>` : ''}${notesHtml(stage, id, act.alg)}
        <div class="row"><button class="primary" id="mdrill">${fresh ? 'Learn it' : 'Drill'}</button><button data-watch="${use}">Watch</button><button class="ghost" data-copy="${use}">Copy</button></div></div>
    </section>
    <div data-under="${use}"></div>
    ${caseTabs([['read', 'Recognise', `<dl class="recog precog">${rec.rows.slice(1).map(([k, v]) => `<div><dt>${k}</dt><dd>${tokenize(v)}</dd></div>`).join('')}
      ${stage === 'pll' ? lastTurn(`${setupOf(stage, c)} ${turnOf(stage, c, act)}`, turnOf(stage, c, act), act.alg) : ''}
      ${rec.note ? `<div><dt>Remember it as</dt><dd>${tokenize(rec.note)}</dd></div>` : ''}</dl>
      ${landings(stage, c, act, rec)}${stage === 'f2l' ? '' : '<div id="mangles"></div>'}`],
    ['algs', `Algs (${algs.length})`, `<div class="yalg"><h3>Your alg</h3><span class="muted">${meta(act)}</span>${same(act)}<div class="grow"></div><button class="ghost sm" data-paint="${use}" title="Select moves and save them as a trigger">Mark trigger</button>${act.custom ? `<button class="ghost sm" data-remove="${use}">Remove</button>` : ''}</div>
      <div class="psetup"><span class="muted">${term('setup')}</span> <span class="alg">${esc(setupOf(stage, c))}</span><button class="ghost sm" id="msetup">Copy</button></div>
      <h3>What it does</h3>
      ${storyHtml(stage, `${setupOf(stage, c)} ${turnOf(stage, c, act)}`, act.alg)}
      <h3>Other algs</h3>
      ${algs.length > 1 ? '' : '<p class="muted">None yet.</p>'}
      ${algs.map((a, i) => i === use ? '' : `<div class="algrow"><div class="ralg">${pre(a)}${chunksHtml(a)}${same(a)}${notesHtml(stage, id, a.alg, ['alg'])}</div>
        <span class="acts">${a.custom ? `<button class="ghost sm" data-remove="${i}">Remove</button>` : ''}<button class="ghost sm" data-paint="${i}" title="Select moves and save them as a trigger">Mark trigger</button><button class="ghost sm" data-copy="${i}">Copy</button></span><span class="meta">${meta(a)}</span>
        <button class="sm" data-watch="${i}">Watch</button><button class="sm" data-use="${i}">Use</button></div><div data-under="${i}"></div>`).join('')}
      ${trialButton(algs)}<details class="ownalg"><summary class="muted">Add your own alg</summary><div class="row"><input id="newalg" placeholder="For example R U R' U R U2 R'" aria-label="Your own alg"><button id="addalg">Check and add</button></div>
        <div id="algprev"></div><div class="bad" id="algmsg"></div></details>
      ${stage === 'f2l' ? '<div id="mhand"></div>' : '<div id="mleft"></div><div id="mkin"></div>'}`],
    ['you', 'You', `${times.length > 1 ? `<div class="yalg"><h3>Your times</h3><span class="muted">The last ${times.length} average ${avg(times)} s${recog.length > 1 ? `, ${avg(recog)} s of it to recognise` : ''}.</span></div>${twoLines(recog, st.telemetry?.exec_ms) || spark(times)}` : '<p class="muted">Drill this case a few times, and your times for it show here.</p>'}
      ${stage === 'f2l' ? '' : '<p class="muted" id="mmet"></p>'}
      <h3>Practise it another way</h3>
      <div class="row"><button id="mtype">Type the alg</button>${['comfortable', 'mastered'].includes(st.status) ? '<button id="mspeed" title="Slow, then fast, then timed among other cases">Speed round</button>' : ''}</div>
      ${stage === 'f2l' && st.status === 'unseen' && st.comfort > 2 ? '' : '<h3>When it goes wrong</h3>'}
    ${stage === 'f2l' ? '' : '<p class="muted" id="mline"></p>'}
    <div class="row pforget">${stage === 'f2l' ? '' : '<button class="sm" id="mwrong" aria-expanded="false">It came out wrong</button>'}${st.status === 'unseen' ? '' : '<button class="sm" id="mforget" aria-expanded="false">I keep forgetting this</button>'}${st.comfort <= 2 ? '<button class="ghost sm flagged" id="munflag" title="Flagged cases come back in every session">Flagged. Clear</button>' : ''}</div>
    <div id="wentwrong"></div><div id="forget"></div>`]], times.length > 1 && !fresh ? 'you' : 'read')}
    <p class="muted credit">${stage === 'oll' ? 'More algs, videos and votes for this case on' : 'Algs and their order from'} <a href="${esc(c.scdb_url)}" target="_blank" rel="noopener">SpeedCubeDB</a>. Every alg here is checked by this app's own cube simulator.</p>`;
  if (was) $('#' + was)?.focus({ preventScroll: true });
  if (!modal.hidden && !box.contains(document.activeElement)) box.focus({ preventScroll: true });   // redrawn under you
  wireTabs(box);
  $('#back')?.addEventListener('click', () => { S.modalKey = S.stack.pop(); renderModal(); box.scrollTop = 0; slide(body(), -1); });
  $('#mlast')?.addEventListener('click', () => { closeModal(false); switchTab('lastturn'); });
  $('#mtype').onclick = () => { closeModal(false); switchTab('type', `333:${stage}:${id}`); };
  if (stage !== 'f2l') import('./met-cases.js').then(m => m.metLine(stage, id)).then(text => { const p = $('#mmet'); if (p && S.modalKey?.[1] === id) p.textContent = text; }).catch(() => {});
  if (stage !== 'f2l') { mountAngles($('#mangles'), stage, c); import('./left-hand.js').then(m => $('#mleft') && m.mountLeft($('#mleft'), stage, c, () => { renderModal(); refresh(); })).catch(() => {}); mountKin($('#mkin'), stage, c, act, { open: to => openCase(stage, to, true), changed: () => { renderModal(); refresh(); } }); }
  $('#msetup').onclick = e => copyText(setupOf(stage, c), e.target);
  $('#mprev').onclick = () => stepCase(-1); $('#mnext').onclick = () => stepCase(1);
  $('#mst').onchange = async e => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { status: e.target.value }); renderModal(); refresh(); };
  $('#mslots')?.addEventListener('click', e => {
    const v = e.target.dataset.v; if (!v) return;
    if (S.slot) S.slot = v; else store.setItem('f2lSlot', v);
    renderModal(); if ($('#grid')) renderGrid(); if ($('#slots')) $('#slots').value = slotNow();
  });
  $('#munflag')?.addEventListener('click', async () => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { comfort: 3 }); renderModal(); refresh(); });
  $('#mdrill').onclick = () => { const back = backTo(stage, id); closeModal(false); startDrill([pick(stage, id)], back); };
  $('#mspeed')?.addEventListener('click', () => { const back = backTo(stage, id); closeModal(false); startSpeedRound(stage, id, back); });
  const slot = stage === 'f2l' && slotOf(c), take = async i => {
    if (stage === 'f2l') store.setItem(`f2lAlg:${id}:${slot}`, algs[i].alg);
    else S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { active_alg: i });
  };
  box.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => { await take(+b.dataset.use); renderModal(); refresh(); });
  $('#mtrial')?.addEventListener('click', () => {
    const back = backTo(stage, id); closeModal(false);
    startTrial({ key: `${stage}:${id}${stage === 'f2l' ? `:${slot}` : ''}`, title: `${stage.toUpperCase()} ${id}`, algs: algs.map((a, i) => ({ alg: a.alg, html: chunksHtml(a), moves: meta(a), now: i === use, use: () => take(i) })), back });
  });
  // Watch and Mark trigger open right under the alg they belong to; the same button closes them again
  if (stage === 'f2l') mountByHand($('#mhand'), id, {
    use: i => { store.setItem(`f2lAlg:${id}:${slotOf(c)}`, algs[i].alg); renderModal(); refresh(); },
    watch: (host, hand) => { if (host.innerHTML) { host.innerHTML = ''; return; } mountPlayer(host, { setup: c.slots[slotOf(c)].setup, alg: hand.alg, size: 200 }).play(); host.scrollIntoView({ block: 'nearest' }); },
    find: async () => { await findCase(id, slotOf(c)); closeModal(false); switchTab('f2l'); },
  });
  const under = (b, i, kind, fill) => {
    const host = $(`[data-under="${i}"]`, box), again = host.dataset.kind === kind;
    box.querySelectorAll('[data-under]').forEach(h => { h.innerHTML = ''; h.className = ''; h.dataset.kind = ''; });
    box.querySelectorAll('[data-watch],[data-paint]').forEach(x => x.setAttribute('aria-expanded', 'false'));
    if (again) return;
    host.dataset.kind = kind; host.className = 'panel under'; b.setAttribute('aria-expanded', 'true'); fill(host); appear(host); host.scrollIntoView({ block: 'nearest' });
  };
  box.querySelectorAll('[data-paint]').forEach(b => b.onclick = () => under(b, b.dataset.paint, 'paint', host =>
    mountPainter(host, algs[+b.dataset.paint].alg, () => { renderModal(); if ($('#grid')) renderGrid(); toast('Trigger saved'); })));
  box.querySelectorAll('[data-watch]').forEach(b => b.onclick = () => under(b, b.dataset.watch, 'watch', host => {
    const a = algs[+b.dataset.watch];
    mountPlayer(host, { ...playback(setupOf(stage, c), a, turnOf(stage, c, a)), size: 200 }).play();
  }));
  box.querySelectorAll('[data-remove]').forEach(b => b.onclick = async () => {
    S.user[`${stage}:${id}`] = await api(`/api/custom_alg/${stage}/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alg: algs[+b.dataset.remove].alg }) });
    renderModal(); refresh(); toast('Alg removed');
  });
  if (stage !== 'f2l') {
    const got = mistakes(stage, id); got.then(m => { const p = $('#mline'); if (p && S.modalKey.join() === [stage, id].join()) { p.innerHTML = tokenize(m.line); p.hidden = !m.line; } }, () => { });
    $('#mwrong').onclick = async e => { const b = e.currentTarget, m = await got; mountWentWrong($('#wentwrong'), stage, c, m); b.setAttribute('aria-expanded', String(!!$('#wentwrong').innerHTML)); };
  }
  $('#mforget')?.addEventListener('click', e => { e.currentTarget.setAttribute('aria-expanded', String(!$('#forget').innerHTML)); mountForget($('#forget'), stage, c, async change => { if (change) { S.user = await api('/api/state'); refresh(); } renderModal(); }); });
  box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(algs[+b.dataset.copy].alg, b));
  $('#newalg').oninput = e => { $('#algprev').innerHTML = chunksHtml({ alg: e.target.value }); $('#algmsg').textContent = ''; };
  $('#newalg').onkeydown = e => { if (e.key === 'Enter') $('#addalg').click(); };
  $('#addalg').onclick = async e => {
    const add = e.currentTarget; if (add.disabled) return; add.disabled = true;
    try { const r = await post(`/api/custom_alg/${stage}/${id}`, { alg: $('#newalg').value }); S.user = await api('/api/state'); renderModal(); toast('Verified and added: ' + r.alg); }
    catch (err) { $('#algmsg').textContent = '✗ ' + err.message; add.disabled = false; }
  };
  applyFocus(box);
}
// the cases in the order they are listed
function caseOrder(stage, id) {
  const cards = stage === S.tab ? [...document.querySelectorAll('#grid .case-card')].map(c => c.dataset.id) : [];
  return cards.includes(id) ? cards : S.data.stages[stage].map(c => String(c.id));
}
export function stepCase(by) {
  const [stage, id] = S.modalKey, ids = caseOrder(stage, id);
  const next = ids[(ids.indexOf(id) + by + ids.length) % ids.length];
  S.stack = []; S.modalKey = [stage, next]; renderModal(); box.scrollTop = 0; slide(body(), by);
}
// everything in the panel under its heading
const body = () => [...box.children].filter(el => !el.classList?.contains('phead'));
/** Side by side: a whole group, or the cases in `ids` under the name `group`. */
export function openCompare(stage, group, ids) {
  const cs = S.data.stages[stage].filter(c => ids ? ids.map(String).includes(String(c.id)) : c.group === group);
  const rules = new Set(cs.map(c => recognition(stage, c, activeAlg(stage, c)).check)), one = rules.size === 1 && cs.length > 1, drill = stage !== 'f2l' && cs.length > 1 && cs.length < 7;   // one rule for all: say it once
  box.innerHTML = `<header class="phead"><div class="ptitle"><h2>Lookalikes: ${esc(group)}</h2><span class="muted nm">${cs.length} cases, each held for your alg</span></div><div class="grow"></div>${drill ? '<button id="cmpdrill">Drill these</button>' : ''}${CLOSE}</header>
    ${one ? `<p class="cmprule">${tokenize([...rules][0])}</p>` : ''}<div class="cmp">${cs.map(c => { const a = activeAlg(stage, c), r = recognition(stage, c, a); return `<div class="panel cmpc" role="button" tabindex="0" data-open="${esc(c.id)}">
      <b>${stage.toUpperCase()} ${esc(c.id)}</b> <span class="muted">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span>
      <div class="row" style="flex-wrap:nowrap">${diagram(stage, c, a, 92, 'top')}${diagram(stage, c, a, 92, 'held')}</div>
      <div class="muted" style="font-size:12px">${one ? '' : tokenize(r.check)}</div><div>${chunksHtml(a)}</div></div>`; }).join('')}</div>`;
  box.querySelectorAll('.cmpc').forEach(el => el.onclick = e => { if (!e.target.closest('.ref')) { S.stack = []; S.modalKey = [stage, el.dataset.open]; renderModal(); } });
  if (drill) $('#cmpdrill').onclick = () => { const tab = S.tab; closeModal(); startLookalikes(stage, cs.map(c => String(c.id)), group, tab === 'lookalikes' ? undefined : ['Leave the drill', () => switchTab(tab)]); };
  showModal(); applyFocus(box);
}
/** The way back to a case panel, for practice started from it: [button text, function]. */
export function backTo(stage, id) {
  const tab = S.tab;
  return [`Back to ${stage.toUpperCase()} ${id}`, () => { switchTab(tab); openCase(stage, id); }];
}
export function showModal() {
  clearTimeout(showModal.t); modal.classList.remove('closing', 'grow');
  if (modal.hidden) opener = document.activeElement;
  modal.hidden = false; $('#app').inert = true;                 // Tab stays in the panel
  if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
}
let opener = null;
// every panel is named after its heading, for screen readers
new MutationObserver(() => box.setAttribute('aria-label', box.querySelector('h2')?.textContent || 'Panel')).observe(box, { childList: true });
// the list may have redrawn behind the panel: find the same card again
function returnFocus() {
  const back = opener?.isConnected ? opener : opener?.dataset?.id && $(`#grid .case-card[data-id="${CSS.escape(opener.dataset.id)}"]`);
  back?.focus?.({ preventScroll: true });
}
export function closeModal(back) {      // back === false: you are going somewhere else, so the picture does not return
  const home = back !== false && !modal.hidden && S.modalKey && panelPicture() ? cardPicture(...S.modalKey) : null;
  if (home && fly(panelPicture(), home, DUR.fast)) modal.classList.add('grow');   // and the picture goes back into it
  const gen = S.gen;                                        // on another page by then: its own field has the focus
  S.stack = []; pop.hidden = true; modal.classList.add('closing'); $('#app').inert = false;
  showModal.t = setTimeout(() => { modal.hidden = true; modal.classList.remove('closing'); Promise.resolve($('#grid') && refresh()).then(() => { if (gen === S.gen) returnFocus(); }); }, DUR.fast);   // the list redraws first
}
modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
