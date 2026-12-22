import { store, loadStore } from './store.js';
import { ollSvg, viewSvg, topSvg, rotateMask, ollCorner, pllCorner, f2lCorner } from './svg.js';
import { chunkAlg, setTriggers, triggers, triggerById } from './triggers.js';
import { enter, reflow, appear } from './motion.js';
import { mountPainter } from './painter.js';
import { turnFace } from './practice.js';
import { ask, blocked } from './dialog.js';
import { mountTools } from './tools.js';
import { mountTimer, fmt } from './timer.js';
import { trendChart, histogram, spark } from './charts.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const api = (u, o) => fetch(u, o).then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.detail || r.status))));
const put = (u, b) => api(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const post = (u, b) => api(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

const STATUSES = ['unseen', 'learning', 'shaky', 'comfortable', 'mastered', 'suspended'];

let mounted = null;
const S = { gen: 0, scope: new AbortController(), data: null, user: {}, tab: 'oll', views: { oll: 'top', pll: 'top', f2l: 'top' }, focus: new Set(), q: '', group: '', status: '', stack: [], timers: new Set() };
const caseOf = (stage, id) => S.data.stages[stage].find(c => String(c.id) === String(id));
const stateOf = (stage, id) => S.user[`${stage}:${id}`] || { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [] };

// ---------- timers (all rAF loops are cancelled on tab switch / modal close) ----------
function startTimer(el) {
  const t0 = performance.now(); let raf = 0, stopped = false;
  const tick = () => { if (stopped) return; el.textContent = ((performance.now() - t0) / 1000).toFixed(2); raf = requestAnimationFrame(tick); };
  const h = { stop() { stopped = true; cancelAnimationFrame(raf); S.timers.delete(h); return performance.now() - t0; } };
  S.timers.add(h); tick(); return h;
}
// Leaving a view stops its timers, removes its key handlers and marks in-flight loads as stale.
const cancelTimers = () => { S.gen++; S.scope.abort(); S.scope = new AbortController(); [...S.timers].forEach(h => h.stop()); mounted?.destroy(); mounted = null; };
const onViewKey = fn => document.addEventListener('keydown', e => { if (!blocked()) fn(e); }, { signal: S.scope.signal });     // quiet behind dialogs
const head = (title, right = '') => `<div class="head"><h1>${title}</h1><div class="grow"></div>${right}</div>`;

// ---------- algs / chunks ----------
function algsOf(stage, c, slot) {
  const st = stateOf(stage, c.id);
  const own = st.custom_algs.map((alg, i) => ({ alg, custom: true, at: st.custom_slots?.[i], ...st.custom_info?.[i], stm: alg.split(/\s+/).filter(t => !/^[xyz]/.test(t)).length }));
  if (stage !== 'f2l') return [...c.algs, ...own];
  const name = slotOf(c, slot), info = c.slots[name];
  return [...info.algs.map(i => ({ ...c.algs[i], pre_auf: info.turn[i], index: i })), ...own.filter(a => a.at === name)];
}
// F2L remembers your choice per slot; OLL and PLL have one choice per case
function activeIndex(stage, c, list, slot) {
  if (stage !== 'f2l') return Math.min(stateOf(stage, c.id).active_alg, list.length - 1);
  return Math.max(0, list.findIndex(a => a.alg === store.getItem(`f2lAlg:${c.id}:${slotOf(c, slot)}`)));
}
function activeAlg(stage, c, slot) { const list = algsOf(stage, c, slot); return list[activeIndex(stage, c, list, slot)] || list[0]; }
const setView = (stage, v) => { S.views[stage] = v; store.setItem('views', JSON.stringify(S.views)); };
// ---------- F2L slots ----------
const SLOTS = [['FR', 'Front right'], ['FL', 'Front left'], ['BL', 'Back left'], ['BR', 'Back right']];
const slotNow = () => store.getItem('f2lSlot') || 'FR';
const slotOf = (c, slot = S.slot || slotNow()) => c.slots[slot] ? slot : 'FR';
function chunksHtml(a) {
  return `<span class="alg">${chunkAlg(a.alg).map(c => c.trigger
    ? `<span class="chunk hit" data-k="${c.trigger.id}" title="${esc(c.trigger.name)}" style="--kc:${c.trigger.color}">${esc(c.text)}</span>`
    : `<span class="chunk" data-k="">${esc(c.text)}</span>`).join(' ')}</span>`;
}
function applyFocus(root = document) {
  root.querySelectorAll('.chunk').forEach(el => el.classList.toggle('dim', S.focus.size > 0 && !S.focus.has(el.dataset.k)));
}

// ---------- tokens: {{OLL:45}} {{PLL:T}} {{F2L:23}} {{TRIG:sexy}} ----------
function tokenize(text) {
  let t = esc(text)
    .replace(/\bOLL (\d{1,2})\b/g, '{{OLL:$1}}').replace(/\bF2L (\d{1,2})\b/g, '{{F2L:$1}}')
    .replace(/\b(Sexy|Anti-Sexy|Sledge|Hedge|Sune|Anti-Sune)\b/g, (m, w) => `{{TRIG:${w.toLowerCase().replace('-', '')}}}`)
    .replace(/\bT-perm\b/gi, '{{PLL:T}}');
  return t.replace(/\{\{(OLL|PLL|F2L|TRIG):([^}]+)\}\}/g, (_, k, v) => {
    if (k === 'TRIG') { const tr = triggerById(v); return tr ? `<span class="ref trig" tabindex="0" data-ref="TRIG:${tr.id}" style="--kc:${tr.color}">${esc(tr.name)}</span>` : v; }
    return `<span class="ref" tabindex="0" data-ref="${k}:${v}">${k} ${v}</span>`;
  });
}

// ---------- popover (hover / focus) ----------
const pop = $('#pop');
function popHtml(ref) {
  const [k, v] = ref.split(':');
  if (k === 'TRIG') { const t = triggerById(v); return t ? `<b>${esc(t.name)}</b><div class="alg">${esc(t.moves)}</div>` : ''; }
  const stage = k.toLowerCase(), c = caseOf(stage, v); if (!c) return `<span class="muted">Unknown ${esc(ref)}</span>`;
  const a = activeAlg(stage, c), st = stateOf(stage, c.id);
  return `<div class="row" style="gap:8px;flex-wrap:nowrap">${diagram(stage, c, a, 80)}<div><b>${k} ${esc(c.id)}</b> ${c.name && String(c.name) !== String(c.id) ? `<span class="muted">${esc(c.name)}</span>` : ''}
    <span class="st st-${st.status}">${st.status}</span><div>${chunksHtml(a)}</div><div class="muted">${a.stm} STM${a.custom ? ' · custom' : ''}</div></div></div>`;
}
function showPop(el) {
  pop.innerHTML = popHtml(el.dataset.ref); applyFocus(pop); pop.hidden = false;
  const r = el.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + 'px';
  pop.style.top = (r.bottom + 6 + pop.offsetHeight > innerHeight ? r.top - pop.offsetHeight - 6 : r.bottom + 6) + 'px';
}
document.addEventListener('mouseover', e => { const el = e.target.closest?.('.ref'); if (el) showPop(el); });
document.addEventListener('mouseout', e => { if (e.target.closest?.('.ref')) pop.hidden = true; });
document.addEventListener('focusin', e => { const el = e.target.closest?.('.ref'); if (el) showPop(el); });
document.addEventListener('focusout', e => { if (e.target.closest?.('.ref')) pop.hidden = true; });
document.addEventListener('click', e => {
  const el = e.target.closest?.('.ref'); if (!el) return;
  e.stopPropagation(); pop.hidden = true;
  const [k, v] = el.dataset.ref.split(':');
  if (k !== 'TRIG') openCase(k.toLowerCase(), v, true);
  else toggleFocus(v);
}, true);
document.addEventListener('click', e => { for (const m of document.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false; });

// ---------- diagrams ----------
function diagram(stage, c, alg, size = 84, mode = S.views[stage], rot = 0, slot) {
  if (stage === 'oll') {
    const m = alg.exec_mask || c.canonical_mask;
    if (mode === '3d' && !rot) return ollCorner(m, alg.best, size);
    return ollSvg(rot ? rotateMask(m, rot) : m, size, mode === '3d' ? '2sided' : '2d');
  }
  if (stage === 'pll') return mode === '3d' ? pllCorner(c.view, c.bl, c.best, size) : topSvg(c.view, c.bl, size, 1);
  const name = slotOf(c, slot), info = c.slots[name];             // the 3D picture only shows the front, so other slots unfold
  return mode === '3d' && name === 'FR' ? f2lCorner(info.view, info.sides, info.best, size) : topSvg(info.view, '      ', size, 3, info.sides);
}
// what you are shown in a quiz or drill: PLL gets a random top-layer turn and colour, like a real solve
function practiceDiagram(stage, c, alg, size, rot, spin, slot) {
  if (stage === 'oll' && S.views.oll === '3d') { const m = alg.exec_mask || c.canonical_mask; return ollSvg(rotateMask(m, rot), size, '2sided'); }
  if (stage !== 'pll') return diagram(stage, c, alg, size, S.views[stage], stage === 'oll' ? rot : 0, slot);
  const face = turnFace(c.view, c.bl, rot, spin);
  return store.getItem('pllTwo') !== '0' || S.views.pll === '3d' ? viewSvg(face.view, size) : topSvg(face.view, face.bl, size, 1);
}

// ---------- recognition: plain-language text computed from the stickers (see pipeline/recognition.py) ----------
function recognition(stage, c, alg) {
  if (stage === 'oll') return { ...(alg.recog || c.algs[0].recog), note: c.note };
  const own = stage === 'f2l' ? c.slots[slotOf(c)].recog : c.recog, pre = stage === 'pll' && alg.pre_auf ? ` This alg needs ${alg.pre_auf} first.` : '';
  return { ...own, hold: own.hold + pre, note: '' };
}

// a sentence that lists several clues reads better as a list
function clues(text) {
  const [lead, rest] = text.split(' Look for ');
  const items = rest ? rest.replace(/\.$/, '').split('; ') : [];
  return items.length > 1 ? `${tokenize(lead)}<ul class="clues">${items.map(i => `<li>${tokenize(i[0].toUpperCase() + i.slice(1))}</li>`).join('')}</ul>` : tokenize(text);
}

// ---------- trigger highlight menu ----------
const legendHtml = () => `<details class="menu" id="trigmenu"><summary>Triggers${S.focus.size ? ` (${S.focus.size})` : ''}</summary><div class="menu-body" style="min-width:340px">
  ${triggers().map(t => `<button class="lchip ${S.focus.has(t.id) ? 'on' : ''}" data-k="${t.id}" style="--kc:${t.color}"><i></i>${esc(t.name)}<code>${esc(t.moves)}</code></button>`).join('')}
  <button data-edit class="ghost">Edit triggers</button></div></details>`;
function toggleFocus(k) {
  S.focus.has(k) ? S.focus.delete(k) : S.focus.add(k);
  const m = $('#trigmenu');
  if (m) { m.querySelector('summary').textContent = `Triggers${S.focus.size ? ` (${S.focus.size})` : ''}`; m.querySelectorAll('.lchip').forEach(b => b.classList.toggle('on', S.focus.has(b.dataset.k))); }
  applyFocus();
}

// ---------- browse ----------
function matches(stage, c) {
  const st = stateOf(stage, c.id);
  if (stage === 'oll' && S.tier !== '' && S.tier !== undefined && String(c.suggested_tier) !== String(S.tier)) return false;
  if (S.group && c.group !== S.group) return false;
  if (S.status && st.status !== S.status) return false;
  if (!S.q) return true;
  const q = S.q.toLowerCase();
  return [c.id, c.name, c.group, ...c.algs.map(a => a.alg)].some(x => String(x).toLowerCase().includes(q));
}
const label = s => s[0].toUpperCase() + s.slice(1);
function cardHtml(stage, c) {
  const st = stateOf(stage, c.id), a = activeAlg(stage, c), flagged = st.comfort <= 2;
  return `<article class="case-card" role="button" tabindex="0" data-id="${esc(c.id)}">
    <div class="fig">${diagram(stage, c, a, 92)}</div>
    <div class="hd"><b>${stage.toUpperCase()} ${esc(c.id)}</b><span class="nm">${esc(String(c.name) !== String(c.id) && stage !== 'f2l' ? c.name : '')}</span></div>
    <div class="body">${chunksHtml(a)}</div>
    <div class="ctl"><span class="dot st-${st.status}"></span>
      <select data-act="status" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select>
      <span class="acts ${flagged ? 'keep' : ''}">
        <button class="ghost ${flagged ? 'flagged' : ''}" data-act="flag" title="Comfort ${st.comfort}/5">${flagged ? 'Flagged' : 'Flag'}</button>
        <button class="ghost" data-act="copy">Copy</button><button class="ghost" data-act="copysetup">Setup</button><button data-act="drill">Drill</button>
      </span></div></article>`;
}
const shown = stage => S.data.stages[stage].filter(c => matches(stage, c) && !(S.hideKnown && ['comfortable', 'mastered'].includes(stateOf(stage, c.id).status)));
// what you are working on right now, one click away; hidden while you are searching or filtering
function learningRow(stage) {
  if (S.q || S.group || S.status || (S.tier ?? '') !== '') return '';
  const now = S.data.stages[stage].filter(c => { const st = stateOf(stage, c.id); return ['learning', 'shaky'].includes(st.status) || (st.status !== 'suspended' && st.comfort <= 2); });
  if (!now.length) return '';
  return `<div class="group-head"><h2>Learning now</h2><span>${now.length}</span></div><div class="pinned">${now.map(c =>
    `<button data-pin="${esc(c.id)}">${diagram(stage, c, activeAlg(stage, c), 44)}<span>${stage.toUpperCase()} ${esc(c.id)}</span></button>`).join('')}</div>`;
}
function renderGrid() {
  const stage = S.tab, list = shown(stage);
  const groups = [...new Set(list.map(c => c.group))];
  reflow($('#grid'), () => { $('#grid').innerHTML = learningRow(stage) + (groups.map(g => { const cs = list.filter(c => c.group === g); return `
    <div class="group-head"><h2>${esc(g)}</h2><span>${cs.length}</span><button class="ghost sm" data-compare="${esc(g)}">Compare</button></div>
    <div class="grid">${cs.map(c => cardHtml(stage, c)).join('')}</div>`; }).join('') || '<div class="empty">No cases match these filters.</div>'); });
  $('#count').textContent = `${list.length} of ${S.data.stages[stage].length}`;
  const d = $('#drillShown'); d.textContent = `Drill the ${list.length} shown`; d.disabled = !list.length;
  applyFocus(); updateCounts();
}
function renderBrowse() {
  const stage = S.tab, cases = S.data.stages[stage];
  const groups = [...new Set(cases.map(c => c.group))];
  $('#view').innerHTML = `
    <div class="bar">
    <div class="head"><h1>${stage.toUpperCase()}</h1><span class="muted" id="count"></span><div class="grow"></div>
      <div class="seg" id="vm"><button data-v="top" class="${S.views[stage] === 'top' ? 'on' : ''}">Top</button><button data-v="3d" class="${S.views[stage] === '3d' ? 'on' : ''}">3D</button></div>
      <details class="menu"><summary class="primary">Practice</summary><div class="menu-body">
        ${stage !== 'f2l' ? '<button id="quizBtn">Recognition quiz</button>' : ''}${stage === 'oll' ? '<button id="quizAuf">Case and pre-AUF quiz</button>' : ''}
        <button id="drillShown"></button>
        ${stage === 'pll' ? `<label class="opt"><input type="checkbox" data-pref="pllTwo" ${store.getItem('pllTwo') !== '0' ? 'checked' : ''}>Show two sides only</label>` : ''}
        ${stage === 'f2l' ? `<label class="opt"><input type="checkbox" data-pref="f2lAny" ${store.getItem('f2lAny') === '1' ? 'checked' : ''}>Drill random slots</label>` : ''}</div></details></div>
    ${stage === 'f2l' ? `<div class="filters"><span class="muted">Slot</span><div class="seg" id="slots">${SLOTS.map(([k, l]) => `<button data-v="${k}" class="${k === slotNow() ? 'on' : ''}">${l}</button>`).join('')}</div></div>` : ''}
    <div class="filters">
      <input type="search" id="q" placeholder="Search number, name or moves  ( / )" value="${esc(S.q)}">
      <select id="fg" aria-label="Group"><option value="">All shapes</option>${groups.map(g => `<option ${g === S.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select id="fs" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}" ${s === S.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select>
      ${stage === 'oll' ? `<select id="ft" aria-label="Tier" title="Suggested learning order"><option value="">All tiers</option>${[0, 1, 2, 3, 4].map(t => `<option value="${t}" ${String(S.tier) === String(t) ? 'selected' : ''}>${t === 0 ? 'Baseline' : 'Tier ' + t}</option>`).join('')}</select>` : ''}
      <label><input type="checkbox" id="hk" ${S.hideKnown ? 'checked' : ''}>Hide known</label>
      <div class="grow"></div>${legendHtml()}
    </div>
    </div>
    <div id="strip" class="strip"></div>
    <div id="grid"></div>`;
  $('#q').oninput = e => { S.q = e.target.value; clearTimeout(renderBrowse.typing); renderBrowse.typing = setTimeout(() => { if ($('#grid')) renderGrid(); }, 90); };
  $('#slots')?.addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; store.setItem('f2lSlot', v); $('#slots').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); enter($('#grid'), renderGrid); });
  document.querySelectorAll('[data-pref]').forEach(box => box.onchange = () => store.setItem(box.dataset.pref, box.checked ? '1' : '0'));
  $('#fg').onchange = e => { S.group = e.target.value; renderGrid(); };
  $('#fs').onchange = e => { S.status = e.target.value; renderGrid(); };
  $('#hk').onchange = e => { S.hideKnown = e.target.checked; renderGrid(); };
  $('#ft')?.addEventListener('change', e => { S.tier = e.target.value; renderGrid(); });
  $('#vm').onclick = e => { const v = e.target.dataset.v; if (!v) return; setView(stage, v); $('#vm').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); enter($('#grid'), renderGrid); };
  $('#trigmenu').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k) toggleFocus(b.dataset.k); else switchTab('settings', 'triggers'); };
  const ids = () => shown(stage).map(c => String(c.id));
  $('#drillShown').onclick = () => startDrill(ids().sort(() => Math.random() - .5).slice(0, 40).map(id => ({ kind: stateOf(stage, id).reps ? 'review' : 'new', stage, case_id: id, reason: 'from your filter' })));
  $('#quizBtn')?.addEventListener('click', () => startQuiz(stage, null, false, ids()));
  $('#quizAuf')?.addEventListener('click', () => startQuiz(stage, null, true, ids()));
  const grid = $('#grid');
  grid.onclick = onGridClick;
  grid.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('case-card')) { e.preventDefault(); openCase(stage, e.target.dataset.id); } };
  grid.onchange = e => { if (e.target.dataset.act === 'status') setStatus(stage, e.target.closest('.case-card').dataset.id, e.target.value); };
  renderGrid(); fillStrip();
}
async function setStatus(stage, id, status) {
  S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { status });
  toast(`${stage.toUpperCase()} ${id} → ${status}${['shaky', 'learning', 'unseen'].includes(status) ? ' (queued for today)' : ''}`);
  if (S.tab === stage && $('#grid')) renderGrid();
}
function onGridClick(e) {
  const cmp = e.target.dataset.compare; if (cmp) return openCompare(S.tab, cmp);
  const pin = e.target.closest('[data-pin]'); if (pin) return openCase(S.tab, pin.dataset.pin);
  const card = e.target.closest('.case-card'); if (!card) return;
  const act = e.target.closest('[data-act]')?.dataset.act, stage = S.tab, c = caseOf(stage, card.dataset.id);
  if (!act) return openCase(stage, c.id);
  e.stopPropagation();
  if (act === 'copy') copyText(activeAlg(stage, c).alg, e.target);
  else if (act === 'copysetup') copyText(c.fixed_setup || c.setup, e.target);
  else if (act === 'flag') { const st = stateOf(stage, c.id); put(`/api/state/${stage}/${c.id}`, { comfort: st.comfort <= 2 ? 3 : 1 }).then(r => { S.user[`${stage}:${c.id}`] = r; if ($('#grid')) renderGrid(); toast(r.comfort <= 2 ? 'Flagged and added to the repair queue' : 'Flag cleared'); }); }
  else if (act === 'drill') startDrill([{ kind: 'new', stage, case_id: String(c.id), reason: 'manual drill' }]);
}
function copyText(t, btn) { navigator.clipboard?.writeText(t).catch(() => {}); if (btn) { const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = o, 800); } }

// ---------- modal ----------
const modal = $('#modal'), box = $('.modal-box', modal);
const CLOSE = '<button class="sm" data-close title="Close (Esc)">✕ Close</button>';
function openCase(stage, id, push = false) {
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
    <div class="row">
      <div class="panel center"><div class="row center">${diagram(stage, c, act, 150, 'top')}${diagram(stage, c, act, 150, '3d')}</div><div class="muted" style="font-size:12px">At your active alg's angle${stage === 'f2l' ? '' : '. 3D looks from the most telling corner'}</div></div>
      <div style="flex:1;min-width:280px"><dl class="recog panel">
        <dt>What to look for</dt><dd>${clues(rec.spot)}</dd><dt>Tell it apart</dt><dd>${tokenize(rec.apart)}</dd><dt>How to hold it</dt><dd>${tokenize(rec.hold)}</dd>${rec.note ? `<dt>Remember it as</dt><dd>${tokenize(rec.note)}</dd>` : ''}</dl>
        <div class="row" style="margin-top:6px"><label>Status <select id="mst">${STATUSES.map(s => `<option ${s === st.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Comfort <select id="mcf">${[1, 2, 3, 4, 5].map(n => `<option ${n === st.comfort ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <button id="mdrill">Drill</button><a class="muted" href="${esc(c.scdb_url)}" target="_blank" rel="noopener">SpeedCubeDB ↗</a></div></div></div>
    <div class="muted" style="margin-top:12px">Your times (last ${(st.telemetry.total_ms || []).length}): ${spark(st.telemetry.total_ms)} · recog ${spark(st.telemetry.recog_ms)}</div>
    <h3>Algorithms (${algs.length})${stage === 'f2l' ? ` <span class="muted">for the ${SLOTS.find(x => x[0] === slotOf(c))[1].toLowerCase()} slot</span>` : ''}</h3>
    ${algs.map((a, i) => `<div class="algrow ${i === use ? 'active' : ''}">
      <button data-use="${i}">${i === use ? '✓ Active' : 'Use'}</button><div style="flex:1">${chunksHtml(a)}</div>
      <span class="meta">${a.stm} STM${a.pre_auf ? ' · pre ' + a.pre_auf : ''}${a.custom ? ' · custom' : ''}${(a.slice_equivalents || []).length ? ' · ≡ ' + esc(a.slice_equivalents[0]) : ''}</span>
      <button class="ghost" data-paint="${i}" title="Select moves and save them as a trigger">Mark trigger</button><button data-copy="${i}">Copy</button></div>`).join('')}
    <div id="painter"></div>
    <div class="row" style="margin-top:8px"><input id="newalg" placeholder="Add your own alg, for example R U R' U R U2 R'" style="flex:1;min-width:220px"><button id="addalg">Add</button></div>
    <div class="preview" id="algprev"></div><div class="bad" id="algmsg"></div>
    <p class="muted" style="font-size:11px">Setup: <span class="alg">${esc(c.fixed_setup || c.setup)}</span></p>`;
  $('#back')?.addEventListener('click', () => { S.modalKey = S.stack.pop(); renderModal(); });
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
  box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(algs[+b.dataset.copy].alg, b));
  $('#newalg').oninput = e => { $('#algprev').innerHTML = chunksHtml({ alg: e.target.value }); $('#algmsg').textContent = ''; };
  $('#addalg').onclick = async () => {
    try { const r = await post(`/api/custom_alg/${stage}/${id}`, { alg: $('#newalg').value }); S.user = await api('/api/state'); renderModal(); toast('Verified and added: ' + r.alg); }
    catch (err) { $('#algmsg').textContent = '✗ ' + err.message; }
  };
  applyFocus(box);
}
// walk through the cases in the order they are listed
function stepCase(by) {
  const [stage, id] = S.modalKey;
  const cards = stage === S.tab ? [...document.querySelectorAll('#grid .case-card')].map(c => c.dataset.id) : [];
  const ids = cards.includes(id) ? cards : S.data.stages[stage].map(c => String(c.id));
  const next = ids[(ids.indexOf(id) + by + ids.length) % ids.length];
  S.stack = []; S.modalKey = [stage, next]; renderModal(); modal.scrollTop = 0;
}
function openCompare(stage, group) {
  const cs = S.data.stages[stage].filter(c => c.group === group);
  box.innerHTML = `<div class="nav-arrows">${CLOSE}</div><h2>Lookalikes: ${esc(group)} <span class="muted" style="font-size:13px">${cs.length} cases, active algs, at their own angles</span></h2>
    <div class="cmp">${cs.map(c => { const a = activeAlg(stage, c), r = recognition(stage, c, a); return `<div class="panel cmpc" tabindex="0" data-open="${esc(c.id)}">
      <b>${stage.toUpperCase()} ${esc(c.id)}</b> <span class="muted">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span>
      <div class="row" style="flex-wrap:nowrap">${diagram(stage, c, a, 92, 'top')}${diagram(stage, c, a, 92, '3d')}</div>
      <div class="muted" style="font-size:12px">${tokenize(r.spot)}</div><div>${chunksHtml(a)}</div></div>`; }).join('')}</div>`;
  box.querySelectorAll('.cmpc').forEach(el => el.onclick = e => { if (!e.target.closest('.ref')) { S.stack = []; S.modalKey = [stage, el.dataset.open]; renderModal(); } });
  showModal(); applyFocus(box);
}
function showModal() { clearTimeout(showModal.t); modal.classList.remove('closing'); modal.hidden = false; }
function closeModal() {
  S.stack = []; pop.hidden = true; modal.classList.add('closing');
  showModal.t = setTimeout(() => { modal.hidden = true; modal.classList.remove('closing'); if ($('#grid')) refresh(); }, 120);
}
modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });

// ---------- Recognition quiz (4-choice) feeding the confusion matrix ----------
function caseLabel(stage, c) { return `${stage.toUpperCase()} ${c.id}${String(c.name) !== String(c.id) ? ' · ' + c.name : ''}`; }
function pickQuizCase(stage, ids) {
  let pool = S.data.stages[stage].filter(c => stateOf(stage, c.id).status !== 'suspended' && (!ids || ids.includes(String(c.id))));
  if (pool.length < 4) pool = S.data.stages[stage].filter(c => stateOf(stage, c.id).status !== 'suspended');
  const w = pool.map(c => { const s = stateOf(stage, c.id).status; return (c.weight || 1) * ({ shaky: 4, learning: 3, unseen: 2, comfortable: 1, mastered: .5 }[s] || 1); });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[0];
}
function startQuiz(stage, forcedPair, withAuf = false, ids = null) {
  withAuf = withAuf && stage === 'oll';
  cancelTimers();
  let streak = 0, done = 0, right = 0;
  const next = () => {
    const c = forcedPair ? caseOf(stage, forcedPair[Math.floor(Math.random() * 2)]) : pickQuizCase(stage, ids);
    const sameGroup = S.data.stages[stage].filter(x => x.id !== c.id && x.group === c.group);
    const others = S.data.stages[stage].filter(x => x.id !== c.id && x.group !== c.group).sort(() => Math.random() - .5);
    const pool = forcedPair ? [caseOf(stage, forcedPair.find(i => String(i) !== String(c.id)))] : [];
    const distract = [...pool, ...sameGroup.sort(() => Math.random() - .5), ...others].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    const choices = [c, ...distract].sort(() => Math.random() - .5);
    const a = activeAlg(stage, c), rot = Math.floor(Math.random() * 4);
    const svg = practiceDiagram(stage, c, a, 190, rot, Math.floor(Math.random() * 4));
    $('#view').innerHTML = `<div class="drill"><div class="muted">${stage.toUpperCase()} recognition · ${right}/${done} correct · streak ${streak} · keys A S D F or 1–4 · Esc to exit</div>${svg}
      <div class="clock" style="font-size:34px;padding:6px" id="qclock">0.00</div>
      <div class="rate" id="qch" style="flex-wrap:wrap">${choices.map((x, i) => `<button data-id="${esc(x.id)}" style="min-width:180px">${i + 1} ${esc(caseLabel(stage, x))}</button>`).join('')}</div>
      <div id="qres" class="panel" hidden></div><p><button id="qquit">End quiz</button></p></div>`;
    const timer = startTimer($('#qclock')); let answered = false;
    const AUFS = [['', 'none'], ['U', 'U'], ["U'", "U'"], ['U2', 'U2']];
    const needed = ['', "U'", 'U2', 'U'][rot];        // diagram shows k clockwise U turns, so undo them
    let stage2 = false, caseOk = false, recogMs = 0, caseChoice = null;
    const finalize = async (aufOk) => {
      const ok = caseOk && aufOk; done++; ok ? (right++, streak++) : (streak = 0);
      S.user[`${stage}:${c.id}`] = await post('/api/review', { stage, case_id: c.id, rating: !caseOk ? 1 : !aufOk ? 2 : (recogMs < 1500 ? 4 : 3), recog_ms: recogMs, auf_ok: aufOk ? 1 : 0, confused_with: caseOk ? null : caseChoice });
      $('#qres').hidden = false;
      $('#qres').innerHTML = `${caseOk ? '✓ Case correct' : '✗ It was ' + esc(caseLabel(stage, c))} in ${(recogMs / 1000).toFixed(2)} s${withAuf && caseOk ? (aufOk ? ' · ✓ AUF correct' : ` · ✗ AUF was ${needed || 'none'}`) : ''}<div>${chunksHtml(a)}</div><div class="muted">${esc(recognition(stage, c, a).spot)} ${esc(recognition(stage, c, a).apart)}</div><button class="primary" id="qnext">Next (Space)</button>`;
      applyFocus($('#qres')); $('#qnext').onclick = () => { document.removeEventListener('keydown', onKey); next(); };
      answered = true;
    };
    const answer = async id => {
      if (answered) return;
      if (stage2) { stage2 = false; answered = true; $('#qch').innerHTML = ''; answered = false; return finalize(AUFS.find(x => x[0] === id)[0] === needed); }
      answered = true; recogMs = timer.stop(); caseChoice = id; caseOk = String(id) === String(c.id);
      $('#qch').querySelectorAll('button').forEach(b => { b.disabled = true; b.style.borderColor = String(b.dataset.id) === String(c.id) ? 'var(--ok)' : (b.dataset.id === String(id) ? 'var(--bad)' : ''); });
      if (withAuf && caseOk) {
        answered = false; stage2 = true;
        $('#qch').insertAdjacentHTML('afterend', `<div class="muted" id="qa">Which AUF brings this to the diagram's alg angle?</div><div class="rate" id="qauf">${AUFS.map(([v, l], i) => `<button data-auf="${v}">${i + 1} ${l}</button>`).join('')}</div>`);
        $('#qauf').onclick = e => { if (e.target.dataset.auf !== undefined && stage2) { $('#qauf').remove(); $('#qa').remove(); answer(e.target.dataset.auf); } };
        return;
      }
      await finalize(true);
    };
    const onKey = e => {
      if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); cancelTimers(); return switchTab(S.tab); }
      if (answered && !stage2) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); document.removeEventListener('keydown', onKey); next(); } return; }
      const i = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'asdf'.indexOf(e.key.toLowerCase());
      if (stage2) { if (i >= 0 && AUFS[i]) { $('#qauf')?.remove(); $('#qa')?.remove(); answer(AUFS[i][0]); } return; }
      if (i >= 0 && choices[i]) answer(choices[i].id);
    };
    onViewKey(onKey);
    $('#qch').onclick = e => e.target.dataset.id && answer(e.target.dataset.id);
    $('#qquit').onclick = () => { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); };
  };
  next();
}

// ---------- drill / session ----------
function startDrill(items) {
  cancelTimers();
  const queue = items.filter(i => i.stage !== 'cross'), warm = items.some(i => i.stage === 'cross'); let idx = 0, done = 0;
  if (!queue.length) return warm ? switchTab('cross') : toast('Nothing to drill right now.');
  const step = async () => {
    if (idx >= queue.length) {
      $('#view').innerHTML = `<div class="drill"><h3>Session complete 🎉</h3><p class="muted">${done} cases reviewed.</p>${warm ? '<p><button class="primary" id="wu">Start the 5-minute Cross warm-up</button></p>' : ''}<p><button id="home">Back</button></p></div>`;
      $('#wu')?.addEventListener('click', () => switchTab('cross')); $('#home').onclick = () => switchTab(S.tab === 'session' ? 'session' : S.tab); return;
    }
    const it = queue[idx], stage = it.stage, c = caseOf(stage, it.case_id), st = stateOf(stage, c.id);
    const slot = stage !== 'f2l' ? undefined : slotOf(c, store.getItem('f2lAny') === '1' ? SLOTS[Math.floor(Math.random() * 4)][0] : slotNow());
    const a = activeAlg(stage, c, slot), spin = Math.floor(Math.random() * 4);
    const scrambleUrl = `/api/scramble?event=${stage}&case=${encodeURIComponent(c.id)}${slot ? '&turn=' + c.slots[slot].k : ''}`;
    const rot = Math.floor(Math.random() * 4);
    const physical = !!S.physical && ['oll', 'pll', 'f2l'].includes(stage), study = it.kind === 'new' && !st.reps;
    const gen = S.gen;
    const scr = physical ? await api(scrambleUrl).catch(() => null) : null;
    if (gen !== S.gen) return;
    const svg = physical && scr ? `<div class="scr alg" style="font-size:22px;margin:14px 0">${esc(scr.scramble)}</div>` : practiceDiagram(stage, c, a, 170, rot, spin, slot);
    let phase = (physical && scr) || study ? -1 : 0, recog = 0, exec = 0, timer = null;
    const idle = study ? 'NEW CASE — study the alg below, practise it slowly on your cube, then press Space to be timed' : 'Apply the scramble on your cube, then press Space to start recognising';
    $('#view').innerHTML = `<div class="drill"><div class="muted">${idx + 1}/${queue.length} · <span class="kind kind-${it.kind}">${it.kind}</span> ${esc(it.reason)}${physical ? ' · physical cube' : ''}</div>
      ${svg}<div class="big" id="clock">0.00</div><div id="hint" class="muted">${phase === -1 ? idle : 'Space = recognised → Space = finished executing'}</div>
      <div id="reveal" class="panel" hidden></div><div class="rate" id="rate" hidden>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}">${k} ${l}</button>`).join('')}</div>
      <p><button id="skip">Skip</button> <button id="quit">End session</button></p></div>`;
    const startClock = () => { timer = startTimer($('#clock')); };
    if (phase === 0) startClock();
    if (!physical && ['oll', 'pll', 'f2l'].includes(stage)) api(scrambleUrl).then(r => { const h = $('#hint'); if (h) h.insertAdjacentHTML('afterend', `<details class="muted"><summary>Physical cube scramble</summary><span class="alg">${esc(r.scramble)}</span></details>`); }).catch(() => {});
    const reveal = () => { $('#reveal').hidden = false; $('#reveal').innerHTML = `<b>${stage.toUpperCase()} ${esc(c.id)}</b> ${esc(c.group)}<div>${chunksHtml(a)}</div><div class="muted">${(stage === 'oll' || stage === 'pll') && !physical ? `Top turn to reach the diagram angle: ${['none', "U'", 'U2', 'U'][rot]}` : ''}${slot ? `Slot: ${SLOTS.find(x => x[0] === slot)[1].toLowerCase()}` : ''}</div>`; applyFocus($('#reveal')); appear($('#reveal')); };
    if (study) reveal();
    const finish = async rating => {
      document.removeEventListener('keydown', onKey);
      S.user[`${stage}:${c.id}`] = await post('/api/review', { stage, case_id: c.id, rating, recog_ms: recog, exec_ms: exec, total_ms: recog + exec });
      if (gen !== S.gen) return;
      idx++; done++; step();
    };
    const onKey = e => {
      if (e.target.matches?.('input,select,textarea')) return;
      if (e.key === ' ') { e.preventDefault();
        if (phase === -1) { phase = 0; startClock(); $('#hint').textContent = 'Space = recognised → Space = finished executing'; }
        else if (phase === 0) { recog = timer.stop(); phase = 1; startClock(); $('#hint').textContent = 'Execute… Space when finished'; reveal(); }
        else if (phase === 1) { exec = timer.stop(); phase = 2; $('#rate').hidden = false; $('#hint').textContent = `Recog ${(recog / 1000).toFixed(2)}s · Exec ${(exec / 1000).toFixed(2)}s — rate 1–4`; } }
      else if (phase === 2 && '1234'.includes(e.key) && e.key) finish(+e.key);
      else if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); }
    };
    onViewKey(onKey);
    $('#rate').onclick = e => e.target.dataset.r && finish(+e.target.dataset.r);
    $('#skip').onclick = () => { document.removeEventListener('keydown', onKey); [...S.timers].forEach(h => h.stop()); idx++; step(); };
    $('#quit').onclick = () => { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); };
  };
  step();
}
async function renderSession() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Today')}</div>`;
  const [items, today] = await Promise.all([api('/api/session'), api('/api/today')]);
  if (gen !== S.gen) return;
  $('#view').innerHTML = `<div class="page">${head('Today', '<button class="primary" id="go">Start drilling</button>')}
    <p class="muted">${today.reviews_today} of ${today.goal} reviews done. ${today.streak}-day streak.</p>
    <p><label><input type="checkbox" id="phys" ${S.physical ? 'checked' : ''}>Use my real cube: show a scramble and time recognition and execution</label></p>
    ${items.map(i => `<div class="session-item"><span class="kind kind-${i.kind}">${label(i.kind)}</span><b>${i.stage === 'cross' ? 'Cross warm-up' : i.stage.toUpperCase() + ' ' + esc(i.case_id)}</b><span class="muted">${esc(i.reason)}</span></div>`).join('') || '<div class="empty">Nothing is due. Mark a case as learning or shaky and it appears here.</div>'}</div>`;
  $('#phys').onchange = e => { S.physical = e.target.checked; store.setItem('physical', S.physical ? '1' : ''); };
  $('#go').onclick = () => startDrill(items);
}
async function renderStats() {
  const gen = S.gen; $('#view').innerHTML = head('Statistics');
  const s = await api('/api/stats');
  if (gen !== S.gen) return;
  $('#view').innerHTML = `${head('Statistics')}<h3>Solve history</h3><div id="hist"></div><h3>Expected time per solve</h3><table class="table"><tr><th>E[T] OLL</th><td>${s.E_T_oll.toFixed(2)} s</td></tr><tr><th>E[T] PLL</th><td>${s.E_T_pll.toFixed(2)} s</td></tr></table>
    <p class="muted">Computed from exact case probabilities (216 / 72 states), your logged times, and the 4.0 s / 4.5 s two-look fallback for unlearned cases.</p>
    <h3>Confusion pairs</h3><div id="conf" class="muted">loading…</div>
    <h3>Highest-ROI actions</h3><table class="table"><tr><th>Case</th><th>Gain / solve</th><th>Priority</th></tr>
    ${s.top_roi.map(r => `<tr><td><span class="ref" tabindex="0" data-ref="${r.stage.toUpperCase()}:${esc(r.case_id)}">${r.stage.toUpperCase()} ${esc(r.case_id)}</span></td><td>−${r.gain_ms} ms</td><td>${r.priority}</td></tr>`).join('')}</table>`;
  renderHistory($('#hist'));
  api('/api/confusions').then(rows => { if (gen !== S.gen) return; $('#conf').innerHTML = rows.length ? `<table class="table"><tr><th>Pair</th><th>Mix-ups</th><th></th></tr>${rows.map(r => `<tr><td>${r.stage.toUpperCase()} ${esc(r.a)} ↔ ${esc(r.b)}</td><td>${r.count}</td><td><button data-pair="${r.stage}|${esc(r.a)}|${esc(r.b)}">Isolate</button></td></tr>`).join('')}</table>` : 'No mix-ups logged yet — take a recognition quiz.';
    $('#conf').onclick = e => { const p = e.target.dataset.pair?.split('|'); if (p) startQuiz(p[0], [p[1], p[2]]); }; });
}

// ---------- Timer (3x3 / OLL / PLL / F2L / 3BLD with memo+exec split) ----------
const EVENT_LABEL = { '3x3': '3x3 (full solve)', oll: 'OLL (case scrambles)', pll: 'PLL (case scrambles)', ll: 'OLL → PLL (full last layer)', f2l: 'F2L (single pair)', '3bld': '3BLD (memo + exec)' };
function renderTimer(ev = S.timerEvent || '3x3') {
  S.timerEvent = ev; cancelTimers();
  $('#view').innerHTML = `${head('Timer')}<div class="filters center"><label>Event <select id="tev">${Object.entries(EVENT_LABEL).map(([k, v]) => `<option value="${k}" ${k === ev ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Session <select id="tsess"></select></label><button id="tnew" class="ghost">New session</button>${ev === '3bld' ? '<div id="tcond" style="width:100%"></div>' : ''} <span class="muted">${ev === '3bld' ? 'Space starts memo, Space again starts execution, Space again stops. Mark DNF if the solve failed.' : 'Hold Space, release to start.'}</span></div><div id="tmount"></div>`;
  $('#tev').onchange = e => renderTimer(e.target.value);
  if (ev === '3bld') mountConditions($('#tcond'), () => renderTimer(ev));
  S.timerSession = S.timerSession || {}; const cur = S.timerSession[ev] || 'main';
  const gen = S.gen; api('/api/sessions?event=' + ev).then(r => { if (gen !== S.gen) return; const names = [...new Set([cur, ...r.sessions.map(x => x.name)])]; $('#tsess').innerHTML = names.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join(''); });
  $('#tsess').onchange = e => { S.timerSession[ev] = e.target.value; renderTimer(ev); };
  $('#tnew').onclick = async () => { const n = await ask({ title: 'New session', input: '' }); if (n) { S.timerSession[ev] = n.slice(0, 40); renderTimer(ev); } };
  mounted = mountTimer($('#tmount'), { hold: S.settings?.hold_to_start ? 300 : 0, session: cur, event: ev, phases: ev === '3bld' ? 2 : 1, inspection: ev === '3x3',
    top: ['3x3', '3bld'].includes(ev) ? 'W' : 'Y', tools: ev === '3bld' ? ['picture', 'memo'] : ev === 'f2l' ? ['picture', 'metronome'] : ev === '3x3' ? ['picture', 'cross', 'metronome'] : ['picture'],
    scramble: async () => { const r = await api(ev === '3bld' ? bldScrambleUrl() : '/api/scramble?event=' + ev); const pill = r.case_scramble ? `<span class="pill">case scramble${r.case ? ' · ' + ev.toUpperCase() + ' ' + esc(r.case) : ''}${r.oll ? ' · OLL ' + esc(r.oll) + ' + PLL ' + esc(r.pll) : ''}</span>` : r.random_state ? '<span class="pill">random-state</span>' : '<span class="pill">random-move scramble (random-state tables still building)</span>';
      return { scramble: r.scramble, extra: { case: r.case || null, oll: r.oll || null, pll: r.pll || null, random_state: r.random_state }, html: pill }; } });
}

// ---------- Cross Lab ----------
function renderCross() {
  cancelTimers();
  const cfg = JSON.parse(store.getItem('crossCfg') || '{"n":4,"face":"D","plus1":false}');
  $('#view').innerHTML = `${head('Cross')}<div class="filters center">
    <label>Optimal moves <select id="cn">${[3, 4, 5, 6, 7, 8].map(n => `<option ${n === cfg.n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Cross <select id="cf"><option value="D" ${cfg.face === 'D' ? 'selected' : ''}>White (D)</option><option value="U" ${cfg.face === 'U' ? 'selected' : ''}>Yellow (U)</option><option value="dual" ${cfg.face === 'dual' ? 'selected' : ''}>Dual (random)</option></select></label>
    <label><input type="checkbox" id="cp" ${cfg.plus1 ? 'checked' : ''}> Cross+1 (track a pair)</label></div><div id="tmount"></div>`;
  const save = () => store.setItem('crossCfg', JSON.stringify({ n: +$('#cn').value, face: $('#cf').value, plus1: $('#cp').checked }));
  ['cn', 'cf', 'cp'].forEach(i => $('#' + i).onchange = () => { save(); renderCross(); });
  const SLOTS = [['FR', 'green-red'], ['FL', 'green-orange'], ['BR', 'blue-red'], ['BL', 'blue-orange']];
  mounted = mountTimer($('#tmount'), { hold: S.settings?.hold_to_start ? 300 : 0, event: 'cross', phases: 1, inspection: true, top: 'Y', tools: ['picture', 'metronome'],
    scramble: async () => {
      const face = cfg.face === 'dual' ? ['D', 'U'][Math.floor(Math.random() * 2)] : cfg.face;
      const [r] = await api(`/api/cross/scramble?n=${cfg.n}&face=${face}`);
      const slot = cfg.plus1 ? SLOTS[Math.floor(Math.random() * 4)] : null;
      return { scramble: r.scramble, extra: { n: r.length, face, solutions: r.solutions, plus1: slot && slot[0] },
        html: `<span class="pill">${face === 'D' ? 'white' : 'yellow'} cross · ${r.length} moves optimal</span>${slot ? ` <span class="pill">track the ${slot[0]} pair (${slot[1]} edge + corner)</span>` : ''}` };
    },
    after: async (solve, cur) => `<div class="panel"><div>Your cross move count: <input id="um" type="number" min="1" max="20" data-opt="${cur.extra.n}" style="width:60px"> <span id="umr"></span></div>
      <div class="sols"><b>Optimal (${cur.extra.n}):</b>${cur.extra.solutions.map(s => `<div>${esc(s)}</div>`).join('')}</div></div>` });
  $('#tmount').addEventListener('change', e => { if (e.target.id === 'um') { const o = +e.target.dataset.opt, u = +e.target.value; $('#umr').textContent = u <= o ? '✓ optimal' : `+${u - o} over optimal`; } });
}

// ---------- Solve history (graphs, sessions, csTimer import) ----------
const HIST_EVENTS = { '3x3': '3x3', cross: 'Cross', oll: 'OLL', pll: 'PLL', ll: 'OLL→PLL', f2l: 'F2L', '3bld': '3BLD', 'bld-memo': 'BLD memo checks' };
async function renderHistory(el, ev = S.histEvent || '3x3', session = S.histSession || 'main') {
  S.histEvent = ev; S.histSession = session;
  const gen = S.gen;
  const sess = (await api('/api/sessions?event=' + ev)).sessions; if (!sess.find(x => x.name === session)) session = sess[0]?.name || 'main';
  const s = await api(`/api/solves/series?event=${ev}&session=${encodeURIComponent(session)}`), st = s.stats;
  if (gen !== S.gen) return;
  el.innerHTML = `<div class="filters"><label>Event <select id="he">${Object.entries(HIST_EVENTS).map(([k, v]) => `<option value="${k}" ${k === ev ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Session <select id="hs">${sess.map(x => `<option value="${esc(x.name)}" ${x.name === session ? 'selected' : ''}>${esc(x.name)} (${x.count})</option>`).join('')}</select></label>
    <button id="himp">Import csTimer / times…</button><input type="file" id="hfile" accept=".json,.txt,.csv" hidden><div class="grow"></div><button id="hdel" class="danger">Delete session</button></div>
    ${trendChart(s)}<div class="hist" ${st.count ? '' : 'hidden'}><div><div class="muted">Distribution</div>${histogram(s.times)}</div>
    <table class="table" style="max-width:340px"><tr><th>solves</th><td>${st.count} (${st.dnf} DNF)</td></tr>${['best', 'worst', 'mean', 'mo3', 'ao5', 'ao12', 'ao50', 'ao100', 'best_ao5', 'best_ao12', 'best_ao100'].map(k => `<tr><th>${k.replace('_', ' ')}</th><td>${st[k] == null ? '—' : fmt(st[k])}</td></tr>`).join('')}</table>
    <div><div class="muted">PB history</div>${s.pbs.slice(-8).reverse().map(p => `<div class="alg">${fmt(p.time_ms)} <span class="muted">#${p.index + 1}</span></div>`).join('') || '—'}</div></div>`;
  $('#he').onchange = e => renderHistory(el, e.target.value, 'main'); $('#hs').onchange = e => renderHistory(el, ev, e.target.value);
  $('#himp').onclick = () => $('#hfile').click();
  $('#hfile').onchange = async e => {
    try { const f = e.target.files[0], text = await f.text(); let data = text; try { data = JSON.parse(text); } catch { }
      const r = await post('/api/import/cstimer', { data, event: typeof data === 'object' ? undefined : ev, session: typeof data === 'object' ? undefined : f.name.replace(/\.\w+$/, '') });
      toast('Imported ' + r.imported.map(x => `${x.count} → ${x.event}/${x.session}`).join(', ')); renderHistory(el, r.imported[0].event, r.imported[0].session); }
    catch (err) { toast('Import failed: ' + err.message); }
    e.target.value = '';
  };
  $('#hdel').onclick = async () => { if (await ask({ title: `Delete "${session}"?`, body: `All ${st.count} solves in it are removed for good.`, actions: [{ label: 'Delete', value: true, kind: 'danger' }, { label: 'Keep', value: null }] })) { await api(`/api/sessions/${ev}/${encodeURIComponent(session)}`, { method: 'DELETE' }); renderHistory(el, ev, 'main'); } };
}

// ---------- BLD scramble conditions (csTimer-style: constrain parity, targets, cycle breaks, flips, twists) ----------
const CONDITIONS = [['edge_targets', 'Edge letters', 14], ['corner_targets', 'Corner letters', 10], ['edge_breaks', 'Edge cycle breaks', 6], ['corner_breaks', 'Corner cycle breaks', 3], ['flips', 'Flipped edges', 6], ['twists', 'Twisted corners', 4]];
const conditions = () => { try { return JSON.parse(store.getItem('bldCond') || '{}'); } catch { return {}; } };
const bldScrambleUrl = () => '/api/bld/scramble?' + new URLSearchParams(conditions());
function mountConditions(root, apply) {
  const c = conditions(), n = Object.keys(c).length;
  const num = (k, end, max) => `<select data-c="${k}_${end}" aria-label="${k} ${end}"><option value="">${end === 'min' ? 'any' : 'any'}</option>${Array.from({ length: max + 1 }, (_, i) => `<option ${String(c[`${k}_${end}`]) === String(i) ? 'selected' : ''}>${i}</option>`).join('')}</select>`;
  const pick = (k, opts) => `<select data-c="${k}">${opts.map(([v, l]) => `<option value="${v}" ${(c[k] || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  root.innerHTML = `<details class="panel cond" ${root.dataset.open ? 'open' : ''}><summary><b>Scramble conditions</b> <span class="muted">${n ? n + ' set' : 'none'}</span></summary>
    <div class="cgrid"><span>Pieces</span>${pick('pieces', [['', 'Corners and edges'], ['corners', 'Corners only'], ['edges', 'Edges only']])}<span></span>
      <span>Parity</span>${pick('parity', [['', 'Either'], ['yes', 'With parity'], ['no', 'No parity']])}<span></span>
      <span></span><span class="muted">At least</span><span class="muted">At most</span>
      ${CONDITIONS.map(([k, l, max]) => `<span>${l}</span>${num(k, 'min', max)}${num(k, 'max', max)}`).join('')}</div>
    <div class="row"><button class="primary" data-apply>New scramble with these</button><button class="ghost" data-clear>Clear</button></div></details>`;
  root.querySelector('details').ontoggle = e => { root.dataset.open = e.target.open ? '1' : ''; };
  const save = () => store.setItem('bldCond', JSON.stringify(Object.fromEntries([...root.querySelectorAll('[data-c]')].filter(s => s.value !== '').map(s => [s.dataset.c, s.value]))));
  root.querySelector('[data-apply]').onclick = () => { save(); apply(); };
  root.querySelector('[data-clear]').onclick = () => { store.removeItem('bldCond'); apply(); };
}

// ---------- BLD (3BLD memo trainer, letter-pair drill) ----------
const fmtPairs = (cycles, kind) => cycles.map(c => c.length ? c.join('').replace(/(..)/g, '$1 ').trim() : '').filter(Boolean).join('  |  ') || '— (all solved)';
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWX', COLS = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
async function renderBld(sub = S.bldSub || 'memo') {
  S.bldSub = sub; cancelTimers(); const gen = S.gen; if (!$('#bsetup')) $('#view').innerHTML = `<div class="page">${head('Blindfolded')}</div>`;
  const ms = await api('/api/bld/methods'), cfg = ms.setup;
  if (gen !== S.gen) return;
  const L = (kind, k) => k === 'corner' ? cfg.bld_corner_scheme : cfg.bld_edge_scheme;
  const user = (kind, speffz) => L(null, kind)[ALPHA.indexOf(speffz)];
  const opts = kind => [...L(null, kind)].map((u, i) => `<option value="${u}" ${u === cfg[kind === 'corner' ? 'bld_corner_buffer' : 'bld_edge_buffer']}>${u} — ${esc(ms.names[kind][ALPHA[i]])}</option>`).join('');
  $('#view').innerHTML = `<div class="page">${head('Blindfolded', `<div class="seg">${[['memo', 'Memo'], ['moves', 'Moves'], ['pairs', 'Letter pairs'], ['timer', 'Timer']].map(([k, l]) => `<button class="${k === sub ? 'on' : ''}" data-bs="${k}">${l}</button>`).join('')}</div>`)}
    <details class="panel" id="bsetup" style="margin-bottom:16px"><summary><b>Setup</b> <span class="muted">corners buffer ${esc(cfg.bld_corner_buffer)} · edges buffer ${esc(cfg.bld_edge_buffer)} · ${COLS[cfg.bld_top]} top / ${COLS[cfg.bld_front]} front</span></summary>
      <div class="row" style="margin-top:8px"><span class="muted">Presets:</span>${Object.entries(ms.methods).map(([k, v]) => `<button data-preset="${k}">${esc(v.name)}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><label>Corner buffer <select id="bcb">${opts('corner')}</select></label><label>Edge buffer <select id="beb">${opts('edge')}</select></label>
        <label>Top <select id="btop">${Object.entries(COLS).map(([k, v]) => `<option value="${k}" ${k === cfg.bld_top ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Front <select id="bfront">${Object.entries(COLS).map(([k, v]) => `<option value="${k}" ${k === cfg.bld_front ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div style="margin-top:8px" class="muted">Your lettering: type the letter you use for each Speffz position (A…X in order, 24 different letters from A–Z).</div>
      <div class="row" style="margin-top:4px"><label>Corners <input id="bcs" class="alg" style="width:15em" maxlength="24" value="${esc(cfg.bld_corner_scheme)}"></label><label>Edges <input id="bes" class="alg" style="width:15em" maxlength="24" value="${esc(cfg.bld_edge_scheme)}"></label>
        <button id="bsave">Save lettering</button><button id="breset">Reset to Speffz</button></div><div id="bmsg" class="muted"></div></details>
    <div id="bldbody"></div></div>`;
  const save = async obj => { try { await put('/api/settings', obj); renderBld(sub); } catch (e) { $('#bmsg').textContent = '✗ ' + e.message; $('#bsetup').open = true; } };
  document.querySelectorAll('[data-bs]').forEach(b => b.onclick = () => b.dataset.bs === 'timer' ? switchTab('timer', '3bld') : renderBld(b.dataset.bs));
  document.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { const m = ms.methods[b.dataset.preset]; save({ bld_corner_buffer: user('corner', m.corner), bld_edge_buffer: user('edge', m.edge), bld_method: b.dataset.preset }); });
  $('#bcb').onchange = e => save({ bld_corner_buffer: e.target.value, bld_method: 'custom' }); $('#beb').onchange = e => save({ bld_edge_buffer: e.target.value, bld_method: 'custom' });
  $('#btop').onchange = e => save({ bld_top: e.target.value }); $('#bfront').onchange = e => save({ bld_front: e.target.value });
  $('#bsave').onclick = () => { const c = $('#bcs').value.toUpperCase(), ed = $('#bes').value.toUpperCase(); if (new Set(c).size !== 24 || new Set(ed).size !== 24 || /[^A-Z]/.test(c + ed)) { $('#bmsg').textContent = '✗ each scheme needs exactly 24 different letters A–Z'; return; }
    const ci = cfg.bld_corner_scheme.indexOf(cfg.bld_corner_buffer), ei = cfg.bld_edge_scheme.indexOf(cfg.bld_edge_buffer);   // keep the same physical buffers
    save({ bld_corner_scheme: c, bld_edge_scheme: ed, bld_corner_buffer: c[ci], bld_edge_buffer: ed[ei] }); };
  $('#breset').onclick = () => save({ bld_corner_scheme: ALPHA, bld_edge_scheme: ALPHA, bld_corner_buffer: ALPHA[cfg.bld_corner_scheme.indexOf(cfg.bld_corner_buffer)], bld_edge_buffer: ALPHA[cfg.bld_edge_scheme.indexOf(cfg.bld_edge_buffer)] });
  if (sub === 'memo') bldMemo(); else if (sub === 'moves') bldMoves(); else bldPairs();
}
async function bldMemo() {
  const body = $('#bldbody'), gen = S.gen; body.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let sc;
  try { sc = await api(bldScrambleUrl()); } catch (e) { if (gen === S.gen) { body.innerHTML = '<div id="mcond"></div>'; mountConditions($('#mcond'), bldMemo); body.insertAdjacentHTML('beforeend', `<p class="bad center">${esc(e.message)}</p>`); } return; }
  if (gen !== S.gen) return;
  body.innerHTML = `<div id="mcond"></div><div class="timer"><div class="scr alg">${esc(sc.scramble)}</div>${sc.random_state ? '' : '<div class="muted">Random-move scramble while the solver tables are being built</div>'}
    <div class="clock" id="mclock" style="font-size:56px">0.00</div>
    <div class="row center" id="mphase"><button class="primary" id="mdone">Start memorising (Space)</button><button class="ghost" id="mnew">New scramble</button></div>
    <div id="mcheck" hidden class="panel" style="text-align:left"><div class="field">Corners <input id="mc" style="width:70%" autocomplete="off"></div><div class="field">Edges <input id="me" style="width:70%" autocomplete="off"></div>
      <div class="row"><button class="primary" id="mchk">Check</button><button id="mrev">Reveal memo</button><button class="ghost" id="mmoves">Show the moves</button></div><div id="mres"></div><div id="msol"></div></div><div id="mtools" class="tools"></div></div>`;
  mountConditions($('#mcond'), () => { cancelTimers(); bldMemo(); });
  const tools = mountTools($('#mtools'), 'bld-memo', ['picture']); tools.update(sc.scramble, 'W');
  const clock = $('#mclock'); let t = null, ms = 0;
  const key = e => { if (e.code === 'Space' && !e.repeat && !e.target.matches?.('input,select,textarea')) { e.preventDefault(); advance(); } };
  const advance = () => {
    if (!t) { t = startTimer(clock); $('#mdone').textContent = 'Done memorising (Space)'; return; }
    ms = t.stop(); $('#mphase').hidden = true; $('#mcheck').hidden = false; clock.textContent = (ms / 1000).toFixed(2); $('#mc').focus(); document.removeEventListener('keydown', key);
  };
  onViewKey(key);
  $('#mdone').onclick = e => { e.target.blur(); advance(); };
  $('#mnew').onclick = () => { cancelTimers(); bldMemo(); };
  const show = (m) => `<div class="memo"><div>Corners: ${m.corner_pairs.map(p => `<span class="p">${p}</span>`).join('') || '—'} <span class="muted" style="font-size:12px">${esc(fmtPairs(m.corner_cycles))}</span></div>
    <div>Edges: ${m.edge_pairs.map(p => `<span class="p">${p}</span>`).join('') || '—'} <span class="muted" style="font-size:12px">${esc(fmtPairs(m.edge_cycles))}</span></div></div>
    <div>${m.parity ? '<b class="bad">Parity</b> (odd swap count)' : 'No parity'} · twisted corners: ${m.corner_twists.map(x => x.cubie).join(', ') || 'none'} · flipped edges: ${m.edge_flips.map(x => x.cubie).join(', ') || 'none'}</div>`;
  $('#mmoves').onclick = async () => {
    try {
      const r = await api('/api/bld/solution?scramble=' + encodeURIComponent(sc.scramble));
      $('#msol').innerHTML = `<table class="table moves">${r.steps.map(s => `<tr><th>${s.kind === 'parity' ? 'Parity' : esc(s.letter) + (s.as !== s.letter ? ` as ${esc(s.as)}` : '')}</th><td class="alg">${esc(s.alg)}</td></tr>`).join('')}</table>
        ${r.flips || r.twists ? `<p class="muted">Then fix the ${r.flips} flipped edge(s) and ${r.twists} twisted corner(s) listed in the memo.</p>` : ''}`;
      appear($('#msol'));
    } catch (e) { $('#msol').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  };
  $('#mrev').onclick = async () => { $('#mres').innerHTML += await api('/api/bld/memo?scramble=' + encodeURIComponent(sc.scramble)).then(show); };
  $('#mchk').onclick = async () => {
    const r = await post('/api/bld/check', { scramble: sc.scramble, corners: $('#mc').value, edges: $('#me').value });
    const part = (n, x) => `<div class="${x.correct ? 'good' : 'bad'}">${n}: ${x.correct ? '✓ correct' : `✗ first error at letter ${x.first_error + 1}`} <span class="muted memo" style="font-size:14px">${x.correct ? '' : 'expected ' + esc(x.expected.join(' '))}</span></div>`;
    $('#mres').innerHTML = part('Corners', r.corners) + part('Edges', r.edges) + `<div class="muted">${r.twists_flips.parity ? 'Parity ' : ''}${r.twists_flips.corner_twists.length ? 'twists: ' + r.twists_flips.corner_twists.map(x => x.cubie).join(',') + ' ' : ''}${r.twists_flips.edge_flips.length ? 'flips: ' + r.twists_flips.edge_flips.map(x => x.cubie).join(',') : ''}</div>`;
    await post('/api/solves', { event: 'bld-memo', time_ms: Math.round(ms), scramble: sc.scramble, penalty: r.all_correct ? '' : 'DNF', extra: { corners_ok: r.corners.correct, edges_ok: r.edges.correct } });
    toast(r.all_correct ? 'Memo correct!' : 'Memo had errors (logged as DNF in "BLD memo checks")');
  };
}
const MOVE_NOTES = {
  m2: 'M2 edges: set the target up to UB, do M2, undo the setup. The four middle-slice targets have their own sequences. When a UF or DB sticker is the second letter of a pair, use the other one of those two (they have just traded places).',
  op: 'Old Pochmann: set the target up to the swap spot, do the T permutation (edges) or Y permutation (corners), undo the setup.' };
async function bldMoves(method = store.getItem('bldMoves') || 'm2') {
  const body = $('#bldbody'), gen = S.gen;
  const t = await api('/api/bld/table?method=' + method); if (gen !== S.gen) return;
  const rows = kind => t[kind].map(r => `<tr data-row><th>${esc(r.letter)}</th><td class="muted">${esc(r.piece)}</td><td class="alg">${r.setup ? `<span class="muted">setup</span> ${esc(r.setup)}` : ''}</td><td class="alg">${esc(r.alg)}</td></tr>`).join('');
  const all = [...t.edge.map(r => ({ ...r, kind: 'Edge' })), ...(method === 'op' ? t.corner.map(r => ({ ...r, kind: 'Corner' })) : [])];
  body.innerHTML = `<div class="row" style="justify-content:space-between"><div class="seg" id="mm">${[['m2', 'M2 edges'], ['op', 'Old Pochmann']].map(([k, l]) => `<button data-v="${k}" class="${k === method ? 'on' : ''}">${l}</button>`).join('')}</div><button class="primary" id="mquiz">Practise setups</button></div>
    <p class="muted">${MOVE_NOTES[method]} Buffers: corners ${esc(t.buffers.corner)}, edges ${esc(t.buffers.edge)}. White top, green front. Every sequence here has been run on a simulated cube.</p>
    <div id="mq"></div>
    <h3>Edges</h3><table class="table moves">${rows('edge')}</table>
    <h3>Corners (Old Pochmann)</h3><table class="table moves">${rows('corner')}</table>
    <h3>Parity (odd number of letters)</h3><p class="alg">${esc(t.parity)}</p>`;
  $('#mm').onclick = e => { const v = e.target.dataset.v; if (v) { store.setItem('bldMoves', v); bldMoves(v); } };
  $('#mquiz').onclick = () => {
    const ask = () => {
      const r = all[Math.floor(Math.random() * all.length)];
      $('#mq').innerHTML = `<div class="panel center"><div class="muted">${r.kind}</div><div class="pairc">${esc(r.letter)}</div><div class="alg" id="ans" hidden>${esc(r.alg)}</div><div class="row center"><button id="show">Show moves</button><button class="primary" id="nxt">Next letter</button></div></div>`;
      $('#show').onclick = () => { $('#ans').hidden = false; appear($('#ans')); };
      $('#nxt').onclick = ask; appear($('#mq'));
    };
    ask();
  };
}
async function bldPairs() {
  const body = $('#bldbody'), gen = S.gen; const list = await api('/api/bld/pairs/due?new=8');
  if (gen !== S.gen) return;
  let i = 0, revealed = false;
  const step = () => {
    if (i >= list.length) { body.innerHTML = '<div class="drill"><h3>Session complete 🎉</h3><button class="primary" id="again">More pairs</button></div>'; $('#again').onclick = bldPairs; return; }
    const p = list[i]; revealed = false;
    body.innerHTML = `<div class="drill"><div class="muted">${i + 1}/${list.length} ${p.due ? '· due for review' : '· new pair'}</div><div class="pairc">${p.pair}</div>
      <div id="prev" class="panel" hidden><div>Your image: <input id="pw" value="${esc(p.word)}" placeholder="type your word/image" style="width:60%"></div></div>
      <div class="muted" id="phint">Think of your image, then press Space</div><div class="rate" id="prate" hidden>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}">${k} ${l}</button>`).join('')}</div>
      <p><button id="pquit">End</button></p></div>`;
    const t0 = performance.now();
    const rate = async r => { document.removeEventListener('keydown', onKey); const w = $('#pw').value; if (w !== p.word) await put('/api/bld/word/' + p.pair, { word: w }); await post('/api/review', { stage: 'bld', case_id: p.pair, rating: r, total_ms: performance.now() - t0 }); i++; step(); };
    const onKey = e => { if (e.target.matches?.('input')) { if (e.key === 'Escape') e.target.blur(); return; }
      if (e.key === ' ' && !revealed) { e.preventDefault(); revealed = true; $('#prev').hidden = false; $('#prate').hidden = false; $('#phint').textContent = 'Rate 1–4'; }
      else if (revealed && '1234'.includes(e.key) && e.key) rate(+e.key); else if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); renderBld('pairs'); } };
    onViewKey(onKey);
    $('#prate').onclick = e => e.target.dataset.r && rate(+e.target.dataset.r); $('#pquit').onclick = () => { document.removeEventListener('keydown', onKey); renderBld('memo'); };
  };
  step();
}

// ---------- Learn: focus path, coverage, loops, recognition guides, audit ----------
async function renderLearn() {
  cancelTimers(); const gen = S.gen; $('#view').innerHTML = head('Learn');
  const [f, lp, today] = await Promise.all([api('/api/focus?n=4'), api('/api/loops'), api('/api/today')]);
  if (gen !== S.gen) return;
  const mini = (stage, id, size = 56) => { const c = caseOf(stage, id), a = activeAlg(stage, c); return diagram(stage, c, a, size, '2d'); };
  const chip = id => `<span class="ref" tabindex="0" data-ref="OLL:${id}">OLL ${id}</span>`;
  const act = id => { const c = caseOf('oll', id); return stateOf('oll', id).active_alg; };
  const loopsFor = lp.fidget.filter(l => l.alg === Math.min(stateOf('oll', l.case).active_alg, caseOf('oll', l.case).algs.length - 1) && l.visits.some(v => v.oll && v.oll !== l.case));
  const pairs = lp.inverse_pairs.filter((p, i, a) => a.findIndex(q => q.a === p.a && q.b === p.b) === i);
  $('#view').innerHTML = `${head('Learn')}
    <div class="panel"><b>1-look OLL coverage</b> <span class="muted">(cases you rate comfortable/mastered, incl. the 1/216 skip)</span>
      <div class="progress"><i style="width:${f.known_pct}%"></i><i class="next" style="left:${f.known_pct}%;width:${(f.after_pct - f.known_pct).toFixed(1)}%"></i></div>
      <b>${f.known_pct}%</b> now → <b>${f.after_pct}%</b> after the 4 cases below · today ${today.reviews_today}/${today.goal} reviews · ${today.streak}-day streak</div>
    <h3>Learn next <span class="muted" style="font-size:12px">highest time gain first, boosted when you already know their triggers</span></h3>
    <div class="grid">${f.cases.map(c => `<article class="case-card" style="cursor:default"><div class="hd"><b>OLL ${c.id}</b><span class="nm">${esc(c.name)}</span><span class="pill">${esc(c.group)}</span></div>
      <div class="mid">${mini('oll', c.id, 84)}<div>${chunksHtml(activeAlg('oll', caseOf('oll', c.id)))}<div class="muted">p ${c.weight}/216 · triggers known ${Math.round(c.readiness * 100)}%</div></div></div>
      <div class="ctl"><button class="primary" data-learn="${c.id}">Start learning</button><button data-open="${c.id}">Details</button></div></article>`).join('') || '<p class="muted">Every OLL case is already in your learning pipeline — nice.</p>'}</div>
    <h3>Progress by tier <span class="muted" style="font-size:12px">tiers are only a suggested order, never a gate</span></h3>
    <table class="table">${f.tiers.map(t => `<tr><td>${t.tier === 0 ? 'Baseline' : 'Tier ' + t.tier}</td><td>${t.known}/${t.cases}</td><td style="width:60%"><div class="progress"><i style="width:${(100 * t.known / t.cases).toFixed(0)}%"></i></div></td></tr>`).join('')}</table>
    <h3>Zero-scramble inverse loops <span class="muted" style="font-size:12px">found by the simulator: doing A then B returns to where you started</span></h3>
    <div class="cmp">${pairs.map(p => `<div class="panel"><div class="row" style="flex-wrap:nowrap">${mini('oll', p.a, 48)}${chip(p.a)} ↔ ${mini('oll', p.b, 48)}${chip(p.b)}</div>
      <div class="alg" style="font-size:11.5px">${esc(caseOf('oll', p.a).algs[p.a_alg].alg)}</div><div class="alg" style="font-size:11.5px">${esc(caseOf('oll', p.b).algs[p.b_alg].alg)}</div></div>`).join('')}</div>
    <h3>Self-resetting loops <span class="muted" style="font-size:12px">repeat your active alg from a solved cube; it walks through these cases and returns to solved</span></h3>
    <table class="table">${loopsFor.map(l => { const c = caseOf('oll', l.case), a = c.algs[l.alg]; return `<tr><td>${mini('oll', l.case, 40)}</td><td>${chip(l.case)}</td><td>${chunksHtml(a)}</td><td><b>×${l.order}</b></td><td>${l.visits.map(v => v.oll ? chip(v.oll) : '·').join(' → ')} → solved</td></tr>`; }).join('') || '<tr><td class="muted">none for your active algs</td></tr>'}</table>
    <h3>Recognition guide by shape group</h3>
    <table class="table">${Object.entries(S.data.group_guides).map(([g, gd]) => `<tr><td><b>${esc(g)}</b></td><td>${esc(gd.summary)}<div class="muted" style="font-size:11.5px">${gd.rules.map(r => tokenize(r)).join(' · ')}</div></td><td><button data-cmp="${esc(g)}">Compare</button></td></tr>`).join('')}</table>
    <h3>Verification audit</h3><p class="muted">Re-checks every alg in the catalogue with the 3D simulator right now.</p><button id="audit">Run audit</button> <span id="auditres"></span>`;
  $('#view').onclick = async e => {
    const t = e.target;
    if (t.dataset.learn) { await setStatus('oll', t.dataset.learn, 'learning'); startDrill([{ kind: 'new', stage: 'oll', case_id: t.dataset.learn, reason: 'learn next' }]); }
    else if (t.dataset.open) openCase('oll', t.dataset.open);
    else if (t.dataset.cmp) { S.group = t.dataset.cmp; openCompare('oll', S.group); }
    else if (t.id === 'audit') { t.disabled = true; const r = await api('/api/audit'); $('#auditres').innerHTML = r.failures.length ? `<span class="bad">${r.failures.length} FAILED</span>` : `<span class="good">✓ ${r.algs_checked} algs across ${r.cases} cases verified in ${r.seconds}s · ${r.leading_rotations_in_oll_pll} leading rotations</span>`; t.disabled = false; }
  };
}

// ---------- header strip on the case lists ----------
async function fillStrip() {
  const el = $('#strip'); if (!el || S.settings?.simple_mode) return;
  const gen = S.gen, [t, f] = await Promise.all([api('/api/today'), api('/api/focus?n=1')]);
  if (gen !== S.gen) return;
  const pct = Math.min(100, Math.round(100 * t.reviews_today / t.goal));
  el.innerHTML = `<span><b>Today</b> ${t.reviews_today}/${t.goal} <span class="progress sm"><i style="width:${pct}%"></i></span></span><span>${t.streak}-day streak</span><span>queued ${t.queued}</span><span>1-look OLL <b>${f.known_pct}%</b></span>
    <button data-go="session" class="sm">Review</button><button data-go="learn" class="sm">Learn next</button>`;
  el.onclick = e => e.target.dataset.go && switchTab(e.target.dataset.go);
}

// ---------- Settings ----------
const SETTING_SECTIONS = [
  ['Practice', 'What the daily queue asks of you.', [['new_per_day', 'New cases per day', 'int'], ['daily_goal', 'Daily review goal', 'int']]],
  ['Times', 'Used to rank which case saves you the most time.', [['target_oll', 'OLL target', 'number'], ['target_pll', 'PLL target', 'number'], ['target_f2l', 'F2L pair target', 'number'], ['two_look_oll', 'Two-look OLL time', 'number'], ['two_look_pll', 'Two-look PLL time', 'number'], ['two_look_f2l', 'Unlearned F2L pair time', 'number']]],
  ['Behaviour', 'How the app and the timer act.', [['hold_to_start', 'Hold Space briefly before the timer arms', 'bool'], ['simple_mode', 'Simple mode (hides the Learn section and status line)', 'bool']]]];
const UPDATE_FIELD = ['auto_update', 'Install new versions automatically', 'bool'];
const fieldHtml = (cfg, [k, l, t]) => `<div class="field"><label for="set-${k}">${l}</label>${t === 'bool' ? `<input id="set-${k}" type="checkbox" data-k="${k}" ${cfg[k] ? 'checked' : ''}>` : `<input id="set-${k}" data-k="${k}" data-t="${t}" type="number" min="0" step="${t === 'int' ? 1 : 0.1}" value="${cfg[k]}">`}</div>`;
const section = (title, note, body, id = '') => `<section class="set" ${id ? `id="${id}"` : ''}><header><h2>${title}</h2><p>${note}</p></header><div>${body}</div></section>`;
const triggerRow = t => `<div class="trow" data-id="${esc(t.id || '')}"><input type="color" class="co" value="${t.color}" aria-label="Colour"><input class="nm" value="${esc(t.name)}" placeholder="Name" maxlength="30" aria-label="Name"><input class="mv" value="${esc(t.moves)}" placeholder="R U R' U" aria-label="Moves"><button class="ghost sm" data-remove>Remove</button></div>`;
async function renderSettings(jump) {
  cancelTimers(); const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Settings')}</div>`;
  const cfg = await api('/api/settings'); if (gen !== S.gen) return; S.settings = cfg;
  const theme = document.documentElement.dataset.theme;
  $('#view').innerHTML = `<div class="page">${head('Settings')}
    ${section('Appearance', 'Theme and how cases are drawn.', `<div class="field">Theme<div class="seg" data-seg="theme">${['dark', 'light'].map(t => `<button data-v="${t}" class="${t === theme ? 'on' : ''}">${label(t)}</button>`).join('')}</div></div>
      ${['oll', 'pll', 'f2l'].map(st => `<div class="field">${st.toUpperCase()} diagrams<div class="seg" data-seg="${st}">${[['top', 'Top down'], ['3d', '3D']].map(([v, l]) => `<button data-v="${v}" class="${v === S.views[st] ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}`)}
    ${SETTING_SECTIONS.map(([t, n, fields]) => section(t, n, fields.map(f => fieldHtml(cfg, f)).join(''))).join('')}
    ${section('Triggers', 'Move groups that are highlighted in every alg, including your own. The longest match wins.', `<div id="trows">${triggers().map(triggerRow).join('')}</div>
      <div class="row" style="margin-top:10px"><button id="tadd">Add trigger</button><button class="primary" id="tsave">Save triggers</button><div class="grow"></div><button class="ghost" id="treset">Restore built-in triggers</button></div><p class="bad" id="terr"></p>
      <h3>Or paint one from an alg</h3><input id="pfrom" class="mv" style="width:100%" placeholder="Paste or type an alg, for example R U R' U R U2 R'"><div id="spainter"></div>`, 'triggers')}
    ${section('Updates', 'New versions come from your GitHub releases.', `<div class="field"><span id="upstate">Version <b id="upver"></b><small id="upmsg"></small></span>
      <span class="row"><button id="upcheck">Check for updates</button><button class="primary" id="upgo" hidden></button></span></div>${fieldHtml(cfg, UPDATE_FIELD)}`, 'updates')}
    ${section('Your data', 'Everything is stored on this computer.', `<div class="field"><span>Backup<small>Progress, solves and triggers in one file</small></span><button id="export">Download</button></div>
      <div class="field"><span>Import<small>A backup from this app, or from the v4 trainer</small></span><button id="import">Choose file</button><input type="file" id="importFile" accept=".json" hidden></div>`)}
  </div>`;
  $('#view').onchange = async e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.dataset.t === 'int' ? parseInt(e.target.value) : parseFloat(e.target.value);
    try { S.settings = await put('/api/settings', { [k]: v }); applySimple(); toast('Saved'); } catch (err) { toast(err.message); } };
  $('#view').querySelectorAll('[data-seg]').forEach(seg => seg.onclick = e => {
    const v = e.target.dataset.v; if (!v) return;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (seg.dataset.seg === 'theme') { document.documentElement.dataset.theme = v; store.setItem('theme', v); } else setView(seg.dataset.seg, v);
  });
  $('#trows').onclick = e => { if (e.target.dataset.remove !== undefined) e.target.closest('.trow').remove(); };
  $('#tadd').onclick = () => { $('#trows').insertAdjacentHTML('beforeend', triggerRow({ id: '', name: '', moves: '', color: '#8ab4a8' })); $('#trows').lastElementChild.querySelector('.nm').focus(); };
  const saved = (list, msg) => { setTriggers(list); S.focus.clear(); $('#trows').innerHTML = list.map(triggerRow).join(''); $('#terr').textContent = ''; toast(msg); };
  $('#pfrom').oninput = e => mountPainter($('#spainter'), e.target.value, list => { saved(list, 'Trigger saved'); e.target.value = ''; $('#spainter').innerHTML = ''; });
  $('#tsave').onclick = async () => {
    const list = [...document.querySelectorAll('.trow')].map(r => ({ id: r.dataset.id, name: r.querySelector('.nm').value, moves: r.querySelector('.mv').value, color: r.querySelector('.co').value }));
    try { saved(await put('/api/triggers', list), 'Triggers saved'); } catch (err) { $('#terr').textContent = err.message; }
  };
  $('#treset').onclick = async () => { if (await ask({ title: 'Restore the built-in triggers?', body: 'Your own triggers are replaced.' })) saved(await api('/api/triggers', { method: 'DELETE' }), 'Built-in triggers restored'); };
  wireUpdates();
  $('#export').onclick = exportBackup;
  $('#import').onclick = () => $('#importFile').click();
  $('#importFile').onchange = importBackup;
  if (jump) $('#' + jump)?.scrollIntoView({ behavior: 'smooth' });
}
async function exportBackup() {
  const b = new Blob([JSON.stringify(await api('/api/export'))], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = `cfop-coach-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
}
async function importBackup(e) {
  try {
    const j = JSON.parse(await e.target.files[0].text());
    if (j.format === 'cfop-coach-backup') {
      if (!await ask({ title: 'Restore this backup?', body: 'It replaces all current progress, solves and triggers.' })) return;
      const c = await post('/api/import/backup', j); toast(`Restored ${c.case_state} cases and ${c.solves} solves`);
    } else { const r = await post('/api/import/v4', j); toast(`Imported ${r.imported} cases${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}`); }
    [S.user, S.settings] = await Promise.all([api('/api/state'), api('/api/settings')]); setTriggers(await api('/api/triggers')); applySimple(); switchTab('oll');
  } catch (err) { toast('Import failed: ' + err.message); }
  e.target.value = '';
}

// ---------- updates ----------
const updateCall = path => api('/api/update/' + path, { method: 'POST', headers: { 'x-cfop': '1' } });
const restartApp = () => updateCall('restart').catch(e => toast(e.message));
function updateBar(text, action, run) {
  let bar = $('#updbar');
  if (!bar) { document.body.insertAdjacentHTML('beforeend', '<div id="updbar" role="status"><span></span><button class="primary sm" data-run></button><button class="ghost sm" data-x>Later</button></div>'); bar = $('#updbar'); }
  bar.querySelector('span').textContent = text;
  const go = bar.querySelector('[data-run]'); go.textContent = action; go.hidden = !action; go.onclick = run || null;
  bar.querySelector('[data-x]').onclick = () => bar.remove();
}
async function installUpdate(version) {
  updateBar(`Downloading version ${version}…`, '', null);
  const { ready } = await updateCall('install');
  updateBar(`Version ${ready} is installed.`, 'Restart now', restartApp);
}
/** Stays quiet unless there is something to say. Runs at start-up, every few hours, and when you come back to the window:
 *  the app is often left open for days, and a release published meanwhile has to be noticed. */
let lastCheck = 0, offered = '';
async function autoUpdate() {
  if (!S.settings || Date.now() - lastCheck < 30 * 60e3) return;   // GitHub allows 60 anonymous requests an hour
  lastCheck = Date.now();
  let info;
  try { info = await api('/api/update/check'); } catch { return; }
  if (!info.newer || info.ready || !info.installable || info.latest === offered) return;
  offered = info.latest;                                   // one offer per version: "Later" means later
  const go = () => installUpdate(info.latest).catch(e => updateBar(e.message, '', null));
  if (S.settings.auto_update) go();
  else updateBar(`Version ${info.latest} is available.`, 'Update', go);
}
setInterval(autoUpdate, 3 * 3600e3);
window.addEventListener('focus', autoUpdate);
function wireUpdates() {
  const msg = $('#upmsg'), go = $('#upgo');
  const waiting = v => { msg.textContent = `Version ${v} is installed and starts next time.`; go.textContent = 'Restart now'; go.hidden = false; go.disabled = false; go.onclick = restartApp; };
  const check = async () => {
    msg.textContent = 'Checking…'; go.hidden = true;
    try {
      const i = await api('/api/update/check'); $('#upver').textContent = i.current;
      if (i.ready) return waiting(i.ready);
      if (!i.newer) { msg.textContent = 'You have the newest version.'; return; }
      msg.textContent = i.installable ? `Version ${i.latest} is available.` : `Version ${i.latest} is available. This copy can't update itself.`;
      if (!i.installable) return;
      go.textContent = 'Install'; go.hidden = false; go.disabled = false;
      go.onclick = async () => { go.disabled = true; msg.textContent = 'Downloading…'; try { waiting((await updateCall('install')).ready); } catch (e) { msg.textContent = e.message; go.disabled = false; } };
    } catch (e) { msg.textContent = e.message; }
  };
  api('/api/version').then(v => { $('#upver').textContent = v.version; });
  $('#upcheck').onclick = check;
}

// ---------- keyboard help ----------
function showHelp() {
  box.innerHTML = `<h2>Keyboard & tips</h2><table class="table">${[['/', 'focus search'], ['Ctrl + 1–9', 'jump to a section'], ['← →', 'previous or next case in an open case'], ['Esc', 'close dialog / leave drill'], ['Space', 'drill: recognised → finished; timer: hold, release to start, press to stop'], ['1–4 / A S D F', 'rate a drill, or answer a quiz'], ['Enter', 'open a focused card'], ['?', 'this help']].map(([k, d]) => `<tr><td><code>${k}</code></td><td>${d}</td></tr>`).join('')}</table>
    <p class="muted">Cards: click anywhere to open. Status, flag, copy, drill and group buttons act without opening. Hover any case or trigger chip for a preview with your active alg.</p>`;
  showModal();
}

function applySimple() { const simple = !!S.settings?.simple_mode; document.querySelector('[data-tab=learn]').hidden = simple; if (simple && S.tab === 'learn') switchTab('oll'); else markTab(S.tab); }

// ---------- chrome ----------
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2200); }
function updateCounts() { for (const st of ['oll', 'pll', 'f2l']) $('#n-' + st).textContent = S.data.stages[st].filter(c => ['learning', 'shaky'].includes(stateOf(st, c.id).status)).length || ''; }
async function refresh() { S.user = await api('/api/state'); if ($('#grid')) renderGrid(); }
function markTab(name) {
  let on = null;
  document.querySelectorAll('#tabs button[data-tab]').forEach(b => { const hit = b.dataset.tab === name; b.classList.toggle('on', hit); if (hit) on = b; });
  if (on) { const m = $('#nav-mark'); m.style.height = on.offsetHeight + 'px'; m.style.transform = `translateY(${on.offsetTop}px)`; }
}
const PAGES = { session: () => renderSession(), stats: () => renderStats(), cross: () => renderCross(), timer: arg => renderTimer(arg), bld: () => renderBld(), learn: () => renderLearn(), settings: arg => renderSettings(arg) };
const remembered = {};                                        // filters and scroll position of each case list
function switchTab(tab, arg) {
  const main = $('#main'), again = tab === S.tab;
  if ($('#grid')) remembered[S.tab] = { q: S.q, group: S.group, status: S.status, scroll: main.scrollTop };
  cancelTimers(); S.tab = tab; const view = $('#view'); view.onclick = view.onchange = null;
  const keep = remembered[tab] || {};
  S.q = keep.q || ''; S.group = keep.group || ''; S.status = keep.status || '';
  markTab(tab === 'timer' && arg === '3bld' ? 'bld' : tab);
  const done = (PAGES[tab] || renderBrowse)(arg);
  main.scrollTop = again || PAGES[tab] ? 0 : keep.scroll || 0;
  return done;
}
addEventListener('resize', () => markTab(S.tab));
$('#tabs').onclick = e => { const b = e.target.closest('button[data-tab]'); if (!b || !S.data) return; /* still starting */ if (e.detail) b.blur(); if (b.dataset.tab !== S.tab) enter($('#view'), () => switchTab(b.dataset.tab)); else switchTab(b.dataset.tab); };
$('#help').onclick = e => { if (e.detail) e.currentTarget.blur(); showHelp(); };
// window buttons exist only in the desktop shell
function initWindowChrome() {
  if (!window.pywebview?.api?.minimize) return;
  document.documentElement.classList.add('desktop'); $('#titlebar').hidden = false; markTab(S.tab);
  $('#titlebar').onclick = e => { const b = e.target.closest('[data-win]'); if (b) window.pywebview.api[b.dataset.win](); };
  $('#tb-drag').onmousedown = e => { if (e.button === 0) window.pywebview.api[e.detail === 2 ? 'toggle_maximize' : 'drag'](); };
  $('#tb-grip').onmousedown = e => { if (e.button === 0) window.pywebview.api.resize_top(); };
}
window.addEventListener('pywebviewready', initWindowChrome);
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const typing = e.target.matches?.('input,select,textarea');
  if (!modal.hidden && !typing && box.querySelector('#mnext') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepCase(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (!modal.hidden && !typing && box.querySelector('.cmpc') && ['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) {
    const tiles = [...box.querySelectorAll('.cmpc')], i = tiles.indexOf(document.activeElement);
    if (e.key.startsWith('Arrow')) { e.preventDefault(); tiles[i < 0 ? 0 : (i + (e.key === 'ArrowLeft' ? -1 : 1) + tiles.length) % tiles.length].focus(); }
    else if (i >= 0) { e.preventDefault(); tiles[i].click(); }
  }
  else if ((e.ctrlKey || e.metaKey) && /^[1-9]$/.test(e.key)) {
    e.preventDefault(); const b = [...document.querySelectorAll('#tabs button[data-tab]')].filter(x => !x.hidden)[+e.key - 1];
    if (b && S.data) { if (!modal.hidden) closeModal(); enter($('#view'), () => switchTab(b.dataset.tab)); }
  }
  else if (e.key === 'Escape' && !modal.hidden) closeModal();
  else if (e.key === '/' && !e.target.matches?.('input,select,textarea')) { e.preventDefault(); $('#q')?.focus(); }
  else if (e.key === '?' && !e.target.matches?.('input,select,textarea')) showHelp();
});
document.addEventListener('visibilitychange', () => document.hidden && [...S.timers].forEach(h => h.stop()));

(async function init() {
  $('#view').innerHTML = '<div class="empty">Loading…</div>';
  await loadStore();
  document.documentElement.dataset.theme = store.getItem('theme') || 'dark';
  try { Object.assign(S.views, JSON.parse(store.getItem('views') || '{}')); } catch { } S.physical = !!store.getItem('physical');
  const [data, user, settings, trig] = await Promise.all([api('/api/dataset'), api('/api/state'), api('/api/settings'), api('/api/triggers')]);
  Object.assign(S, { data, user, settings }); setTriggers(trig);
  window.__S = S; applySimple(); switchTab('oll'); initWindowChrome(); autoUpdate();
})();
