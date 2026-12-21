import { ollSvg, viewSvg, rotateMask } from './svg.js';
import { mountTimer, fmt } from './timer.js';
import { trendChart, histogram, spark } from './charts.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const api = (u, o) => fetch(u, o).then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.detail || r.status))));
const put = (u, b) => api(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const post = (u, b) => api(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

const KINDS = [ // legend: kind, label, canonical moves
  ['sexy', 'Sexy', "R U R' U'"], ['antisexy', 'Anti-Sexy', "U R U' R'"], ['sledge', 'Sledge', "R' F R F'"],
  ['hedge', 'Hedge', "F R' F' R"], ['sune', 'Sune / Anti-Sune', "R U R' U R U2 R'"], ['wide', 'Wide Trigger', "r U r'"],
  ['pll', 'PLL Core (T/Y)', "R' F R2 U R' U' F'"], ['ru2r2', 'R U2 R2', 'R U2 R2'], ['insert', 'F2L Insert', "R U R'"],
  ['left', 'Lefty', "L' U' L U"]];
const TRIG_TOKENS = { sexy: 'sexy', antisexy: 'antisexy', sledge: 'sledge', hedge: 'hedge', sune: 'sune', wide: 'wide', pll: 'pll', insert: 'insert', left: 'left', ru2r2: 'ru2r2' };
const KCOL = k => `var(--k-${k})`;
const STATUSES = ['unseen', 'learning', 'shaky', 'comfortable', 'mastered', 'suspended'];

let mounted = null;
const S = { data: null, user: {}, tab: 'oll', view: '2d', focus: new Set(), q: '', group: '', status: '', stack: [], timers: new Set() };
const caseOf = (stage, id) => S.data.stages[stage].find(c => String(c.id) === String(id));
const stateOf = (stage, id) => S.user[`${stage}:${id}`] || { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [] };

// ---------- timers (all rAF loops are cancelled on tab switch / modal close) ----------
function startTimer(el) {
  const t0 = performance.now(); let raf = 0, stopped = false;
  const tick = () => { if (stopped) return; el.textContent = ((performance.now() - t0) / 1000).toFixed(2); raf = requestAnimationFrame(tick); };
  const h = { stop() { stopped = true; cancelAnimationFrame(raf); S.timers.delete(h); return performance.now() - t0; } };
  S.timers.add(h); tick(); return h;
}
const cancelTimers = () => { [...S.timers].forEach(h => h.stop()); mounted?.destroy(); mounted = null; };

// ---------- algs / chunks ----------
function algsOf(stage, c) {
  const st = stateOf(stage, c.id);
  return [...c.algs, ...st.custom_algs.map(a => ({ alg: a, chunks: [{ text: a, kind: 'plain' }], custom: true, stm: a.split(/\s+/).filter(t => !/^[xyz]/.test(t)).length }))];
}
function activeAlg(stage, c) { const a = algsOf(stage, c); return a[Math.min(stateOf(stage, c.id).active_alg, a.length - 1)] || a[0]; }
function chunksHtml(a) {
  return `<span class="alg">${a.chunks.map(ch => `<span class="chunk" data-k="${ch.kind}" style="--kc:${KCOL(ch.kind)}">${esc(ch.text)}</span>`).join(' ')}</span>`;
}
function applyFocus(root = document) {
  root.querySelectorAll('.chunk').forEach(el => el.classList.toggle('dim', S.focus.size > 0 && !S.focus.has(el.dataset.k)));
}

// ---------- tokens: {{OLL:45}} {{PLL:T}} {{F2L:23}} {{TRIG:sexy}} ----------
function tokenize(text) {
  let t = esc(text)
    .replace(/\bOLL (\d{1,2})\b/g, '{{OLL:$1}}').replace(/\bF2L (\d{1,2})\b/g, '{{F2L:$1}}')
    .replace(/\b(Sexy|Anti-Sexy|Sledge|Hedge|Sune|Anti-Sune)\b/g, (m, w) => `{{TRIG:${w.toLowerCase().replace('anti-sexy', 'antisexy').replace('anti-sune', 'sune')}}}`)
    .replace(/\bT-perm\b/gi, '{{PLL:T}}');
  return t.replace(/\{\{(OLL|PLL|F2L|TRIG):([^}]+)\}\}/g, (_, k, v) => {
    if (k === 'TRIG') { const kind = TRIG_TOKENS[v]; return kind ? `<span class="ref trig" tabindex="0" data-ref="TRIG:${kind}" style="--kc:${KCOL(kind)}">${KINDS.find(x => x[0] === kind)[1].split(' /')[0]}</span>` : v; }
    return `<span class="ref" tabindex="0" data-ref="${k}:${v}">${k} ${v}</span>`;
  });
}

// ---------- popover (hover / focus) ----------
const pop = $('#pop');
function popHtml(ref) {
  const [k, v] = ref.split(':');
  if (k === 'TRIG') { const t = KINDS.find(x => x[0] === v); return `<b>${t[1]}</b><div class="alg">${t[2]}</div>`; }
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

// ---------- diagrams ----------
function diagram(stage, c, alg, size = 84, mode = S.view) {
  if (stage === 'oll') return ollSvg(alg.exec_mask || c.canonical_mask, size, mode);
  return viewSvg(c.view, size);
}

// ---------- 3-part execution-anchored recognition cues ----------
const side3 = s => s[0] === s[1] && s[1] === s[2] ? '3-bar' : s[0] === s[2] ? 'headlights' : s[0] === s[1] ? '2-bar (left)' : s[1] === s[2] ? '2-bar (right)' : 'no matches';
const ollSide = s => ({ '111': '3-bar', '101': 'headlights', '110': '2-bar (left)', '011': '2-bar (right)', '010': 'centre only', '100': 'corner (left)', '001': 'corner (right)', '000': 'blank' }[s]);
function recognition(stage, c, alg) {
  if (stage === 'oll') {
    const m = alg.exec_mask || c.canonical_mask, ones = [...m.slice(0, 9)].filter(x => x === '1').length;
    const corners = [0, 2, 6, 8].filter(i => m[i] === '1').length, edges = [1, 3, 5, 7].filter(i => m[i] === '1').length;
    return {
      top_shape: `${c.group}: ${edges} yellow edges, ${corners} yellow corners on U (${ones}/9).`,
      binary_diff: c.cue.replace(/^[^·]*·\s*/, ''),
      exec_anchor: `Zero pre-AUF when U matches the diagram. Back ${ollSide(m.slice(9, 12))}, Right ${ollSide(m.slice(12, 15))}, Front ${ollSide(m.slice(15, 18))}, Left ${ollSide(m.slice(18, 21))}.${alg.pre_auf ? ` (Seed setup needs ${alg.pre_auf} first.)` : ''}`
    };
  }
  const v = c.view, F = v.slice(9, 12), R = [v[18], v[19], v[20]];
  if (stage === 'pll') {
    const shift = ((alg.angle || 0) - (c.algs[0].angle || 0) + 4) % 4;
    return {
      top_shape: `${c.group}: top is all yellow; recognise by the side stickers only.`,
      binary_diff: `2-sided (F + R only): Front ${side3(F)} [${[...F].join(' ')}], Right ${side3(R)} [${[...R].join(' ')}]; F-right ${F[2] === R[0] ? '=' : '≠'} R-front corner colour.`,
      exec_anchor: `Hold as drawn (F = green side${shift ? `, then turn the cube ${['', 'y', 'y2', "y'"][shift]} for this alg's angle` : ''}).${alg.pre_auf ? ` Pre-AUF ${alg.pre_auf}.` : ' No pre-AUF.'} Ends with post-AUF ${alg.post_auf || 'none'}.`
    };
  }
  return { top_shape: `${c.group}: cross solved on D, pair shown at the Front-Right slot.`, binary_diff: `Setup from solved: ${c.setup}`, exec_anchor: `Execute at slot angle y-turn ${alg.slot_rot || 0}${alg.pre_auf ? `, pre-AUF ${alg.pre_auf}` : ''} (U layer is free).` };
}

// ---------- legend ----------
function renderLegend() {
  const el = $('#legend');
  el.innerHTML = `<span class="lt" id="lt">▾ Trigger colours</span><div class="chips">${KINDS.map(([k, l, m]) =>
    `<span class="lchip ${S.focus.has(k) ? 'on' : ''}" data-k="${k}" tabindex="0" role="button" style="--kc:${KCOL(k)}"><i></i>${l} <code>${m}</code></span>`).join('')}
    <span class="muted" style="font-size:11px">click to focus a family</span></div>`;
  $('#lt').onclick = () => { el.classList.toggle('collapsed'); $('#lt').textContent = (el.classList.contains('collapsed') ? '▸' : '▾') + ' Trigger colours'; };
  el.querySelectorAll('.lchip').forEach(ch => { ch.onclick = () => toggleFocus(ch.dataset.k); ch.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFocus(ch.dataset.k); } }; });
}
function toggleFocus(k) { S.focus.has(k) ? S.focus.delete(k) : S.focus.add(k); renderLegend(); applyFocus(); }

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
function cardHtml(stage, c) {
  const st = stateOf(stage, c.id), a = activeAlg(stage, c);
  const tier = stage === 'oll' ? `<span class="pill" title="Initial curriculum hint only">tier ${c.suggested_tier}</span>` : '';
  return `<article class="case-card" role="button" tabindex="0" data-id="${esc(c.id)}">
    <div class="hd"><b>${stage.toUpperCase()} ${esc(c.id)}</b><span class="nm">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span>${tier}
      <span class="st st-${st.status}" title="status">${st.status}</span></div>
    <div class="mid">${diagram(stage, c, a)}<div><div>${chunksHtml(a)}</div><div class="muted">${a.stm} STM · ${esc(c.group)}${c.prob_label || c.prob ? ' · p ' + (c.prob_label || c.prob) : ''}</div></div></div>
    <div class="ctl">
      <select data-act="status" title="Set status">${STATUSES.map(s => `<option ${s === st.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <button data-act="flag" title="Flag uncomfortable (comfort ${st.comfort}/5)">${st.comfort <= 2 ? '⚑ flagged' : '⚐ flag'}</button>
      <button data-act="copy">Copy alg</button><button data-act="copysetup">Copy setup</button>
      <button data-act="group" class="pill">${esc(c.group)}</button><button data-act="drill">Drill</button>
    </div></article>`;
}
function renderBrowse() {
  const stage = S.tab, cases = S.data.stages[stage];
  const groups = [...new Set(cases.map(c => c.group))];
  const list = cases.filter(c => matches(stage, c) && !(S.hideKnown && ['comfortable', 'mastered'].includes(stateOf(stage, c.id).status)));
  $('#view').innerHTML = `<div id="strip" class="strip"></div><div class="toolbar">
    <input type="search" id="q" placeholder="Search id, name, group, alg…  ( / )" value="${esc(S.q)}">
    <select id="fg"><option value="">All groups</option>${groups.map(g => `<option ${g === S.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <select id="fs"><option value="">Any status</option>${STATUSES.map(s => `<option ${s === S.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
    ${stage !== 'f2l' ? '<button id="quizBtn" class="primary">Recognition quiz</button>' : ''}${stage === 'oll' ? '<button id="quizAuf">Pre-AUF + case</button>' : ''}
    <button id="cmpBtn" ${S.group ? '' : 'disabled'} title="Pick a group first">Compare lookalikes</button>
    ${stage === 'oll' ? `<select id="ft" title="Suggested learning order (tier 0 = baseline)"><option value="">All tiers</option>${[0, 1, 2, 3, 4].map(t => `<option value="${t}" ${String(S.tier) === String(t) ? 'selected' : ''}>${t === 0 ? 'Baseline' : 'Tier ' + t}</option>`).join('')}</select>` : ''}
    <label><input type="checkbox" id="hk" ${S.hideKnown ? 'checked' : ''}> hide known</label><button id="drillShown" title="Drill the cases currently shown">Drill shown (${list.length})</button>
    <span class="muted">${list.length}/${cases.length} cases</span></div>
    <div class="grid" id="grid">${list.map(c => cardHtml(stage, c)).join('')}</div>`;
  $('#q').oninput = e => { S.q = e.target.value; const p = e.target.selectionStart; renderBrowse(); const q = $('#q'); q.focus(); q.setSelectionRange(p, p); };
  $('#fg').onchange = e => { S.group = e.target.value; renderBrowse(); };
  $('#fs').onchange = e => { S.status = e.target.value; renderBrowse(); };
  $('#hk').onchange = e => { S.hideKnown = e.target.checked; renderBrowse(); };
  $('#ft')?.addEventListener('change', e => { S.tier = e.target.value; renderBrowse(); });
  $('#drillShown').onclick = () => { const ids = list.map(c => String(c.id)).sort(() => Math.random() - .5).slice(0, 40); if (!ids.length) return toast('No cases shown'); startDrill(ids.map(id => ({ kind: stateOf(stage, id).reps ? 'review' : 'new', stage, case_id: id, reason: 'drill of the shown cases' }))); };
  fillStrip();
  $('#quizBtn')?.addEventListener('click', () => startQuiz(stage, null, false, list.map(c => String(c.id))));
  $('#quizAuf')?.addEventListener('click', () => startQuiz(stage, null, true, list.map(c => String(c.id))));
  $('#cmpBtn').onclick = () => openCompare(stage, S.group);
  $('#grid').onclick = onGridClick;
  $('#grid').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('case-card')) { e.preventDefault(); openCase(stage, e.target.dataset.id); } };
  $('#grid').onchange = e => { if (e.target.dataset.act === 'status') { e.stopPropagation(); setStatus(stage, e.target.closest('.case-card').dataset.id, e.target.value); } };
  $('#grid').querySelectorAll('select').forEach(s => s.onclick = e => e.stopPropagation());
  applyFocus(); updateCounts();
}
async function setStatus(stage, id, status) {
  S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { status });
  toast(`${stage.toUpperCase()} ${id} → ${status}${['shaky', 'learning', 'unseen'].includes(status) ? ' (queued for today)' : ''}`);
  S.tab === stage && $('#grid') ? renderBrowse() : null;
}
function onGridClick(e) {
  const card = e.target.closest('.case-card'); if (!card) return;
  const act = e.target.closest('[data-act]')?.dataset.act, stage = S.tab, c = caseOf(stage, card.dataset.id);
  if (!act) return openCase(stage, c.id);
  e.stopPropagation();
  if (act === 'copy') copyText(activeAlg(stage, c).alg, e.target);
  else if (act === 'copysetup') copyText(c.fixed_setup || c.setup, e.target);
  else if (act === 'flag') { const st = stateOf(stage, c.id); put(`/api/state/${stage}/${c.id}`, { comfort: st.comfort <= 2 ? 3 : 1 }).then(r => { S.user[`${stage}:${c.id}`] = r; renderBrowse(); toast(r.comfort <= 2 ? 'Flagged: added to repair queue' : 'Flag cleared'); }); }
  else if (act === 'group') { S.group = c.group; renderBrowse(); }
  else if (act === 'drill') startDrill([{ kind: 'new', stage, case_id: String(c.id), reason: 'manual drill' }]);
}
function copyText(t, btn) { navigator.clipboard?.writeText(t).catch(() => {}); if (btn) { const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = o, 800); } }

// ---------- modal ----------
const modal = $('#modal'), box = $('.modal-box', modal);
function openCase(stage, id, push = false) {
  if (!modal.hidden && push) S.stack.push(S.modalKey); else if (modal.hidden) S.stack = [];
  S.modalKey = [stage, String(id)]; renderModal(); modal.hidden = false;
}
function renderModal() {
  const [stage, id] = S.modalKey, c = caseOf(stage, id); if (!c) return;
  const st = stateOf(stage, id), algs = algsOf(stage, c), act = activeAlg(stage, c), rec = recognition(stage, c, act);
  const prev = S.stack[S.stack.length - 1];
  box.innerHTML = `${prev ? `<span class="crumb" id="back">← Back to ${prev[0].toUpperCase()} ${esc(prev[1])}</span>` : ''}
    <h2>${stage.toUpperCase()} ${esc(c.id)} <span class="muted" style="font-size:13px">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span> <span class="st st-${st.status}">${st.status}</span></h2>
    <div class="row">
      <div class="panel">${stage === 'oll' ? ollSvg(act.exec_mask, 150, '2d') : viewSvg(c.view, 150)}${stage === 'oll' ? ollSvg(act.exec_mask, 150, '2sided') : ''}<div class="muted" style="font-size:11px">${stage === 'oll' ? '2D · 2-sided (U+F+R)' : '2-sided: U + F + R'} at the active alg's angle</div></div>
      <div style="flex:1;min-width:280px"><dl class="recog panel">
        <dt>Top shape</dt><dd>${tokenize(rec.top_shape)}</dd><dt>Binary diff</dt><dd>${tokenize(rec.binary_diff)}</dd><dt>Execution anchor</dt><dd>${tokenize(rec.exec_anchor)}</dd></dl>
        <div class="row" style="margin-top:6px"><label>Status <select id="mst">${STATUSES.map(s => `<option ${s === st.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Comfort <select id="mcf">${[1, 2, 3, 4, 5].map(n => `<option ${n === st.comfort ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <button id="mdrill">Drill</button><a class="muted" href="${esc(c.scdb_url)}" target="_blank" rel="noopener">SpeedCubeDB ↗</a></div></div></div>
    <div class="muted" style="margin-top:6px">Your times (last ${(st.telemetry.total_ms || []).length}): ${spark(st.telemetry.total_ms)} · recog ${spark(st.telemetry.recog_ms)}</div>
    <h3>Algorithms (${algs.length}) <span class="muted" style="font-size:11px">all simulator-verified${stage === 'oll' ? '' : ''}</span></h3>
    ${algs.map((a, i) => `<div class="algrow ${i === Math.min(st.active_alg, algs.length - 1) ? 'active' : ''}">
      <button data-use="${i}">${i === Math.min(st.active_alg, algs.length - 1) ? '✓ Active' : 'Use'}</button><div style="flex:1">${chunksHtml(a)}</div>
      <span class="meta">${a.stm} STM${a.pre_auf ? ' · pre ' + a.pre_auf : ''}${a.custom ? ' · custom' : ''}${(a.slice_equivalents || []).length ? ' · ≡ ' + esc(a.slice_equivalents[0]) : ''}</span>
      <button data-copy="${i}">Copy</button></div>`).join('')}
    <div class="row" style="margin-top:8px"><input id="newalg" placeholder="Add custom alg (checked by the 3D simulator)" style="flex:1;min-width:220px"><button id="addalg">Add</button></div>
    <div class="muted" id="algmsg"></div>
    <p class="muted" style="font-size:11px">Setup: <span class="alg">${esc(c.fixed_setup || c.setup)}</span></p>`;
  $('#back')?.addEventListener('click', () => { S.modalKey = S.stack.pop(); renderModal(); });
  $('#mst').onchange = async e => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { status: e.target.value }); renderModal(); refresh(); };
  $('#mcf').onchange = async e => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { comfort: +e.target.value }); refresh(); };
  $('#mdrill').onclick = () => { closeModal(); startDrill([{ kind: 'new', stage, case_id: String(id), reason: 'manual drill' }]); };
  box.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => { S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { active_alg: +b.dataset.use }); renderModal(); refresh(); });
  box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(algs[+b.dataset.copy].alg, b));
  $('#addalg').onclick = async () => {
    try { const r = await post(`/api/custom_alg/${stage}/${id}`, { alg: $('#newalg').value }); S.user = await api('/api/state'); renderModal(); toast('Verified and added: ' + r.alg); }
    catch (err) { $('#algmsg').textContent = '✗ ' + err.message; }
  };
  applyFocus(box);
}
function openCompare(stage, group) {
  const cs = S.data.stages[stage].filter(c => c.group === group);
  box.innerHTML = `<h2>Lookalikes: ${esc(group)} <span class="muted" style="font-size:13px">${cs.length} cases, active algs, at their own angles</span></h2>
    <div class="cmp">${cs.map(c => { const a = activeAlg(stage, c), r = recognition(stage, c, a); return `<div class="panel cmpc" tabindex="0" data-open="${esc(c.id)}">
      <b>${stage.toUpperCase()} ${esc(c.id)}</b> <span class="muted">${esc(String(c.name) !== String(c.id) ? c.name : '')}</span>
      <div class="row" style="gap:4px;flex-wrap:nowrap">${stage === 'oll' ? ollSvg(a.exec_mask, 92, '2d') + ollSvg(a.exec_mask, 92, '2sided') : viewSvg(c.view, 92)}</div>
      <div class="muted" style="font-size:11px">${tokenize(r.binary_diff)}</div><div>${chunksHtml(a)}</div></div>`; }).join('')}</div>`;
  box.querySelectorAll('.cmpc').forEach(el => el.onclick = e => { if (!e.target.closest('.ref')) { S.stack = []; S.modalKey = [stage, el.dataset.open]; renderModal(); } });
  modal.hidden = false; applyFocus(box);
}
function closeModal() { modal.hidden = true; S.stack = []; cancelTimers(); pop.hidden = true; refresh(); }
modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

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
    const svg = stage === 'oll' ? ollSvg(rotateMask(a.exec_mask, rot), 190, S.view) : viewSvg(c.view, 190);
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
      $('#qres').innerHTML = `${caseOk ? '✓ Case correct' : '✗ It was ' + esc(caseLabel(stage, c))} in ${(recogMs / 1000).toFixed(2)} s${withAuf && caseOk ? (aufOk ? ' · ✓ AUF correct' : ` · ✗ AUF was ${needed || 'none'}`) : ''}<div>${chunksHtml(a)}</div><div class="muted">${esc(recognition(stage, c, a).binary_diff)}</div><button class="primary" id="qnext">Next (Space)</button>`;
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
    document.addEventListener('keydown', onKey);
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
    const it = queue[idx], stage = it.stage, c = caseOf(stage, it.case_id), a = activeAlg(stage, c), st = stateOf(stage, c.id);
    const rot = Math.floor(Math.random() * 4);
    const physical = !!S.physical && ['oll', 'pll', 'f2l'].includes(stage), study = it.kind === 'new' && !st.reps;
    const scr = physical ? await api(`/api/scramble?event=${stage}&case=${encodeURIComponent(c.id)}`).catch(() => null) : null;
    const svg = physical && scr ? `<div class="scr alg" style="font-size:22px;margin:14px 0">${esc(scr.scramble)}</div>` : stage === 'oll' ? ollSvg(rotateMask(a.exec_mask, rot), 170, S.view) : viewSvg(c.view, 170);
    let phase = (physical && scr) || study ? -1 : 0, recog = 0, exec = 0, timer = null;
    const idle = study ? 'NEW CASE — study the alg below, practise it slowly on your cube, then press Space to be timed' : 'Apply the scramble on your cube, then press Space to start recognising';
    $('#view').innerHTML = `<div class="drill"><div class="muted">${idx + 1}/${queue.length} · <span class="kind kind-${it.kind}">${it.kind}</span> ${esc(it.reason)}${physical ? ' · physical cube' : ''}</div>
      ${svg}<div class="big" id="clock">0.00</div><div id="hint" class="muted">${phase === -1 ? idle : 'Space = recognised → Space = finished executing'}</div>
      <div id="reveal" class="panel" hidden></div><div class="rate" id="rate" hidden>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}">${k} ${l}</button>`).join('')}</div>
      <p><button id="skip">Skip</button> <button id="quit">End session</button></p></div>`;
    const startClock = () => { timer = startTimer($('#clock')); };
    if (phase === 0) startClock();
    if (!physical && ['oll', 'pll', 'f2l'].includes(stage)) api(`/api/scramble?event=${stage}&case=${encodeURIComponent(c.id)}`).then(r => { const h = $('#hint'); if (h) h.insertAdjacentHTML('afterend', `<details class="muted"><summary>Physical cube scramble</summary><span class="alg">${esc(r.scramble)}</span></details>`); }).catch(() => {});
    const reveal = () => { $('#reveal').hidden = false; $('#reveal').innerHTML = `<b>${stage.toUpperCase()} ${esc(c.id)}</b> ${esc(c.group)}<div>${chunksHtml(a)}</div><div class="muted">${stage === 'oll' && !physical ? `Pre-AUF for this view: ${['', "U'", 'U2', 'U'][rot]}` : ''}</div>`; applyFocus($('#reveal')); };
    if (study) reveal();
    const finish = async rating => {
      document.removeEventListener('keydown', onKey);
      S.user[`${stage}:${c.id}`] = await post('/api/review', { stage, case_id: c.id, rating, recog_ms: recog, exec_ms: exec, total_ms: recog + exec });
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
    document.addEventListener('keydown', onKey);
    $('#rate').onclick = e => e.target.dataset.r && finish(+e.target.dataset.r);
    $('#skip').onclick = () => { document.removeEventListener('keydown', onKey); cancelTimers(); idx++; step(); };
    $('#quit').onclick = () => { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); };
  };
  step();
}
async function renderSession(autoStart) {
  const [items, today] = await Promise.all([api('/api/session'), api('/api/today')]);
  if (autoStart) { const cases = items.filter(i => i.stage !== 'cross'); if (cases.length) return startDrill(items); }
  $('#view').innerHTML = `<h3>Today's adaptive queue <span class="muted">${items.length} items: overdue → repair → isolation → new → warm-up</span></h3>
    <p class="muted">Reviews today ${today.reviews_today}/${today.goal} · streak ${today.streak} day${today.streak === 1 ? '' : 's'}</p>
    ${items.map(i => `<div class="session-item"><span class="kind kind-${i.kind}">${i.kind}</span><b>${i.stage.toUpperCase()} ${esc(i.case_id)}</b><span class="muted">${esc(i.reason)}</span></div>`).join('') || '<p class="muted">Nothing due — mark some cases shaky or unseen to feed the queue.</p>'}
    <p><label><input type="checkbox" id="phys" ${S.physical ? 'checked' : ''}> Physical-cube mode (show the scramble, time recognition and execution on your real cube)</label></p>
    <p><button class="primary" id="go">Start drilling</button></p>`;
  $('#phys').onchange = e => { S.physical = e.target.checked; localStorage.setItem('physical', S.physical ? '1' : ''); };
  $('#go').onclick = () => startDrill(items);
}
async function renderStats() {
  const s = await api('/api/stats');
  $('#view').innerHTML = `<h3>Solve history</h3><div id="hist"></div><h3>Expected time per solve</h3><table class="table"><tr><th>E[T] OLL</th><td>${s.E_T_oll.toFixed(2)} s</td></tr><tr><th>E[T] PLL</th><td>${s.E_T_pll.toFixed(2)} s</td></tr></table>
    <p class="muted">Computed from exact case probabilities (216 / 72 states), your logged times, and the 4.0 s / 4.5 s two-look fallback for unlearned cases.</p>
    <h3>Confusion pairs</h3><div id="conf" class="muted">loading…</div>
    <h3>Highest-ROI actions</h3><table class="table"><tr><th>Case</th><th>Gain / solve</th><th>Priority</th></tr>
    ${s.top_roi.map(r => `<tr><td><span class="ref" tabindex="0" data-ref="${r.stage.toUpperCase()}:${esc(r.case_id)}">${r.stage.toUpperCase()} ${esc(r.case_id)}</span></td><td>−${r.gain_ms} ms</td><td>${r.priority}</td></tr>`).join('')}</table>`;
  renderHistory($('#hist'));
  api('/api/confusions').then(rows => { $('#conf').innerHTML = rows.length ? `<table class="table"><tr><th>Pair</th><th>Mix-ups</th><th></th></tr>${rows.map(r => `<tr><td>${r.stage.toUpperCase()} ${esc(r.a)} ↔ ${esc(r.b)}</td><td>${r.count}</td><td><button data-pair="${r.stage}|${esc(r.a)}|${esc(r.b)}">Isolate</button></td></tr>`).join('')}</table>` : 'No mix-ups logged yet — take a recognition quiz.';
    $('#conf').onclick = e => { const p = e.target.dataset.pair?.split('|'); if (p) startQuiz(p[0], [p[1], p[2]]); }; });
}

// ---------- Timer (3x3 / OLL / PLL / F2L / 3BLD with memo+exec split) ----------
const EVENT_LABEL = { '3x3': '3x3 (full solve)', oll: 'OLL (case scrambles)', pll: 'PLL (case scrambles)', ll: 'OLL → PLL (full last layer)', f2l: 'F2L (single pair)', '3bld': '3BLD (memo + exec)' };
function renderTimer(ev = S.timerEvent || '3x3') {
  S.timerEvent = ev; cancelTimers();
  $('#view').innerHTML = `<div class="toolbar" style="justify-content:center"><label>Event <select id="tev">${Object.entries(EVENT_LABEL).map(([k, v]) => `<option value="${k}" ${k === ev ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Session <select id="tsess"></select></label><button id="tnew">New session</button> <span class="muted">${ev === '3bld' ? 'Space starts memo, Space again starts execution, Space again stops. Mark DNF if the solve failed.' : 'Hold Space, release to start.'}</span></div><div id="tmount"></div>`;
  $('#tev').onchange = e => renderTimer(e.target.value);
  S.timerSession = S.timerSession || {}; const cur = S.timerSession[ev] || 'main';
  api('/api/sessions?event=' + ev).then(r => { const names = [...new Set([cur, ...r.sessions.map(x => x.name)])]; $('#tsess').innerHTML = names.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join(''); });
  $('#tsess').onchange = e => { S.timerSession[ev] = e.target.value; renderTimer(ev); };
  $('#tnew').onclick = () => { const n = prompt('New session name'); if (n) { S.timerSession[ev] = n.trim(); renderTimer(ev); } };
  mounted = mountTimer($('#tmount'), { hold: S.settings?.hold_to_start ? 300 : 0, session: cur, event: ev, phases: ev === '3bld' ? 2 : 1, inspection: ev === '3x3',
    scramble: async () => { const r = await api('/api/scramble?event=' + ev); const pill = r.case_scramble ? `<span class="pill">case scramble${r.case ? ' · ' + ev.toUpperCase() + ' ' + esc(r.case) : ''}${r.oll ? ' · OLL ' + esc(r.oll) + ' + PLL ' + esc(r.pll) : ''}</span>` : r.random_state ? '<span class="pill">random-state</span>' : '<span class="pill">random-move scramble (random-state tables still building)</span>';
      return { scramble: r.scramble, extra: { case: r.case || null, oll: r.oll || null, pll: r.pll || null, random_state: r.random_state }, html: pill }; } });
}

// ---------- Cross Lab ----------
function renderCross() {
  cancelTimers();
  const cfg = JSON.parse(localStorage.getItem('crossCfg') || '{"n":4,"face":"D","plus1":false}');
  $('#view').innerHTML = `<div class="toolbar" style="justify-content:center">
    <label>Optimal moves <select id="cn">${[3, 4, 5, 6, 7, 8].map(n => `<option ${n === cfg.n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Cross <select id="cf"><option value="D" ${cfg.face === 'D' ? 'selected' : ''}>White (D)</option><option value="U" ${cfg.face === 'U' ? 'selected' : ''}>Yellow (U)</option><option value="dual" ${cfg.face === 'dual' ? 'selected' : ''}>Dual (random)</option></select></label>
    <label><input type="checkbox" id="cp" ${cfg.plus1 ? 'checked' : ''}> Cross+1 (track a pair)</label></div><div id="tmount"></div>`;
  const save = () => localStorage.setItem('crossCfg', JSON.stringify({ n: +$('#cn').value, face: $('#cf').value, plus1: $('#cp').checked }));
  ['cn', 'cf', 'cp'].forEach(i => $('#' + i).onchange = () => { save(); renderCross(); });
  const SLOTS = [['FR', 'green-red'], ['FL', 'green-orange'], ['BR', 'blue-red'], ['BL', 'blue-orange']];
  mounted = mountTimer($('#tmount'), { hold: S.settings?.hold_to_start ? 300 : 0, event: 'cross', phases: 1, inspection: true,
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
  const sess = (await api('/api/sessions?event=' + ev)).sessions; if (!sess.find(x => x.name === session)) session = sess[0]?.name || 'main';
  const s = await api(`/api/solves/series?event=${ev}&session=${encodeURIComponent(session)}`), st = s.stats;
  el.innerHTML = `<div class="toolbar"><label>Event <select id="he">${Object.entries(HIST_EVENTS).map(([k, v]) => `<option value="${k}" ${k === ev ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Session <select id="hs">${sess.map(x => `<option value="${esc(x.name)}" ${x.name === session ? 'selected' : ''}>${esc(x.name)} (${x.count})</option>`).join('')}</select></label>
    <button id="himp">Import csTimer / times…</button><input type="file" id="hfile" accept=".json,.txt,.csv" hidden><button id="hdel" title="Delete this session's solves">Delete session</button></div>
    ${trendChart(s)}<div class="hist"><div><div class="muted">Distribution</div>${histogram(s.times)}</div>
    <table class="table" style="max-width:340px"><tr><th>solves</th><td>${st.count} (${st.dnf} DNF)</td></tr>${['best', 'worst', 'mean', 'mo3', 'ao5', 'ao12', 'ao50', 'ao100', 'best_ao5', 'best_ao12', 'best_ao100'].map(k => `<tr><th>${k.replace('_', ' ')}</th><td>${st[k] == null ? '—' : fmt(st[k])}</td></tr>`).join('')}</table>
    <div><div class="muted">PB history</div>${s.pbs.slice(-8).reverse().map(p => `<div class="alg">${fmt(p.time_ms)} <span class="muted">#${p.index + 1}</span></div>`).join('') || '—'}</div></div>`;
  $('#he').onchange = e => renderHistory(el, e.target.value, 'main'); $('#hs').onchange = e => renderHistory(el, ev, e.target.value);
  $('#himp').onclick = () => $('#hfile').click();
  $('#hfile').onchange = async e => {
    try { const f = e.target.files[0], text = await f.text(); let data = text; try { data = JSON.parse(text); } catch { }
      const r = await post('/api/import/cstimer', { data, event: typeof data === 'object' ? undefined : ev, session: typeof data === 'object' ? undefined : f.name.replace(/\.\w+$/, '') });
      toast('Imported ' + r.imported.map(x => `${x.count} → ${x.event}/${x.session}`).join(', ')); renderHistory(el, r.imported[0].event, r.imported[0].session); }
    catch (err) { toast('Import failed: ' + err.message); }
  };
  $('#hdel').onclick = async () => { if (confirm(`Delete all ${st.count} solves in "${session}"?`)) { await api(`/api/sessions/${ev}/${encodeURIComponent(session)}`, { method: 'DELETE' }); renderHistory(el, ev, 'main'); } };
}

// ---------- BLD (3BLD memo trainer, letter-pair drill) ----------
const fmtPairs = (cycles, kind) => cycles.map(c => c.length ? c.join('').replace(/(..)/g, '$1 ').trim() : '').filter(Boolean).join('  |  ') || '— (all solved)';
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWX', COLS = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
async function renderBld(sub = S.bldSub || 'memo') {
  S.bldSub = sub; cancelTimers(); const ms = await api('/api/bld/methods'), cfg = ms.setup;
  const L = (kind, k) => k === 'corner' ? cfg.bld_corner_scheme : cfg.bld_edge_scheme;
  const user = (kind, speffz) => L(null, kind)[ALPHA.indexOf(speffz)];
  const opts = kind => [...L(null, kind)].map((u, i) => `<option value="${u}" ${u === cfg[kind === 'corner' ? 'bld_corner_buffer' : 'bld_edge_buffer']}>${u} — ${esc(ms.names[kind][ALPHA[i]])}</option>`).join('');
  $('#view').innerHTML = `<div class="toolbar" style="justify-content:center">${[['memo', 'Memo trainer'], ['pairs', 'Letter pairs'], ['timer', '3BLD timer']].map(([k, l]) => `<button class="${k === sub ? 'primary' : ''}" data-bs="${k}">${l}</button>`).join('')}</div>
    <details class="panel" id="bsetup" style="max-width:820px;margin:0 auto 10px"><summary><b>Setup</b> <span class="muted">corners buffer ${esc(cfg.bld_corner_buffer)} · edges buffer ${esc(cfg.bld_edge_buffer)} · ${COLS[cfg.bld_top]} top / ${COLS[cfg.bld_front]} front</span></summary>
      <div class="row" style="margin-top:8px"><span class="muted">Presets:</span>${Object.entries(ms.methods).map(([k, v]) => `<button data-preset="${k}">${esc(v.name)}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><label>Corner buffer <select id="bcb">${opts('corner')}</select></label><label>Edge buffer <select id="beb">${opts('edge')}</select></label>
        <label>Top <select id="btop">${Object.entries(COLS).map(([k, v]) => `<option value="${k}" ${k === cfg.bld_top ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Front <select id="bfront">${Object.entries(COLS).map(([k, v]) => `<option value="${k}" ${k === cfg.bld_front ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div style="margin-top:8px" class="muted">Your lettering: type the letter you use for each Speffz position (A…X in order, 24 different letters from A–Z).</div>
      <div class="row" style="margin-top:4px"><label>Corners <input id="bcs" class="alg" style="width:15em" maxlength="24" value="${esc(cfg.bld_corner_scheme)}"></label><label>Edges <input id="bes" class="alg" style="width:15em" maxlength="24" value="${esc(cfg.bld_edge_scheme)}"></label>
        <button id="bsave">Save lettering</button><button id="breset">Reset to Speffz</button></div><div id="bmsg" class="muted"></div></details>
    <div id="bldbody"></div>`;
  const save = async obj => { try { await put('/api/settings', obj); renderBld(sub); } catch (e) { $('#bmsg').textContent = '✗ ' + e.message; $('#bsetup').open = true; } };
  document.querySelectorAll('[data-bs]').forEach(b => b.onclick = () => b.dataset.bs === 'timer' ? switchTab('timer', '3bld') : renderBld(b.dataset.bs));
  document.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { const m = ms.methods[b.dataset.preset]; save({ bld_corner_buffer: user('corner', m.corner), bld_edge_buffer: user('edge', m.edge), bld_method: b.dataset.preset }); });
  $('#bcb').onchange = e => save({ bld_corner_buffer: e.target.value, bld_method: 'custom' }); $('#beb').onchange = e => save({ bld_edge_buffer: e.target.value, bld_method: 'custom' });
  $('#btop').onchange = e => save({ bld_top: e.target.value }); $('#bfront').onchange = e => save({ bld_front: e.target.value });
  $('#bsave').onclick = () => { const c = $('#bcs').value.toUpperCase(), ed = $('#bes').value.toUpperCase(); if (new Set(c).size !== 24 || new Set(ed).size !== 24 || /[^A-Z]/.test(c + ed)) { $('#bmsg').textContent = '✗ each scheme needs exactly 24 different letters A–Z'; return; }
    const ci = cfg.bld_corner_scheme.indexOf(cfg.bld_corner_buffer), ei = cfg.bld_edge_scheme.indexOf(cfg.bld_edge_buffer);   // keep the same physical buffers
    save({ bld_corner_scheme: c, bld_edge_scheme: ed, bld_corner_buffer: c[ci], bld_edge_buffer: ed[ei] }); };
  $('#breset').onclick = () => save({ bld_corner_scheme: ALPHA, bld_edge_scheme: ALPHA, bld_corner_buffer: ALPHA[cfg.bld_corner_scheme.indexOf(cfg.bld_corner_buffer)], bld_edge_buffer: ALPHA[cfg.bld_edge_scheme.indexOf(cfg.bld_edge_buffer)] });
  if (sub === 'memo') bldMemo(); else bldPairs();
}
async function bldMemo() {
  const body = $('#bldbody'); const sc = await api('/api/bld/scramble');
  body.innerHTML = `<div class="timer"><div class="scr alg">${esc(sc.scramble)}</div>${sc.random_state ? '' : '<div class="muted">random-move scramble (random-state tables still building)</div>'}
    <div class="clock" id="mclock" style="font-size:54px">0.00</div>
    <div id="mphase"><button class="primary" id="mdone">Done memorising (Space)</button> <button id="mnew">New scramble</button></div>
    <div id="mcheck" hidden class="panel" style="text-align:left"><div>Corners (letters, any spacing) <input id="mc" style="width:60%" autocomplete="off"></div><div style="margin-top:6px">Edges <input id="me" style="width:60%" autocomplete="off"></div>
      <div style="margin-top:6px"><button class="primary" id="mchk">Check</button> <button id="mrev">Reveal memo</button></div><div id="mres"></div></div></div>`;
  const clock = $('#mclock'); let t = startTimer(clock), ms = 0;
  const done = () => { if (!t) return; ms = t.stop(); t = null; $('#mphase').hidden = true; $('#mcheck').hidden = false; clock.textContent = (ms / 1000).toFixed(2); $('#mc').focus(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.code === 'Space' && !e.target.matches?.('input')) { e.preventDefault(); done(); } };
  document.addEventListener('keydown', key);
  $('#mdone').onclick = done; $('#mnew').onclick = () => { document.removeEventListener('keydown', key); cancelTimers(); bldMemo(); };
  const show = (m) => `<div class="memo"><div>Corners: ${m.corner_pairs.map(p => `<span class="p">${p}</span>`).join('') || '—'} <span class="muted" style="font-size:12px">${esc(fmtPairs(m.corner_cycles))}</span></div>
    <div>Edges: ${m.edge_pairs.map(p => `<span class="p">${p}</span>`).join('') || '—'} <span class="muted" style="font-size:12px">${esc(fmtPairs(m.edge_cycles))}</span></div></div>
    <div>${m.parity ? '<b class="bad">Parity</b> (odd swap count)' : 'No parity'} · twisted corners: ${m.corner_twists.map(x => x.cubie).join(', ') || 'none'} · flipped edges: ${m.edge_flips.map(x => x.cubie).join(', ') || 'none'}</div>`;
  $('#mrev').onclick = async () => { $('#mres').innerHTML += await api('/api/bld/memo?scramble=' + encodeURIComponent(sc.scramble)).then(show); };
  $('#mchk').onclick = async () => {
    const r = await post('/api/bld/check', { scramble: sc.scramble, corners: $('#mc').value, edges: $('#me').value });
    const part = (n, x) => `<div class="${x.correct ? 'good' : 'bad'}">${n}: ${x.correct ? '✓ correct' : `✗ first error at letter ${x.first_error + 1}`} <span class="muted memo" style="font-size:14px">${x.correct ? '' : 'expected ' + esc(x.expected.join(' '))}</span></div>`;
    $('#mres').innerHTML = part('Corners', r.corners) + part('Edges', r.edges) + `<div class="muted">${r.twists_flips.parity ? 'Parity ' : ''}${r.twists_flips.corner_twists.length ? 'twists: ' + r.twists_flips.corner_twists.map(x => x.cubie).join(',') + ' ' : ''}${r.twists_flips.edge_flips.length ? 'flips: ' + r.twists_flips.edge_flips.map(x => x.cubie).join(',') : ''}</div>`;
    await post('/api/solves', { event: 'bld-memo', time_ms: Math.round(ms), scramble: sc.scramble, penalty: r.all_correct ? '' : 'DNF', extra: { corners_ok: r.corners.correct, edges_ok: r.edges.correct } });
    toast(r.all_correct ? 'Memo correct!' : 'Memo had errors (logged as DNF in "BLD memo checks")');
  };
}
async function bldPairs() {
  const body = $('#bldbody'); const list = await api('/api/bld/pairs/due?new=8');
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
    document.addEventListener('keydown', onKey);
    $('#prate').onclick = e => e.target.dataset.r && rate(+e.target.dataset.r); $('#pquit').onclick = () => { document.removeEventListener('keydown', onKey); renderBld('memo'); };
  };
  step();
}

// ---------- Learn: focus path, coverage, loops, recognition guides, audit ----------
async function renderLearn() {
  cancelTimers();
  const [f, lp, today] = await Promise.all([api('/api/focus?n=4'), api('/api/loops'), api('/api/today')]);
  const mini = (stage, id, size = 56) => { const c = caseOf(stage, id), a = activeAlg(stage, c); return diagram(stage, c, a, size, '2d'); };
  const chip = id => `<span class="ref" tabindex="0" data-ref="OLL:${id}">OLL ${id}</span>`;
  const act = id => { const c = caseOf('oll', id); return stateOf('oll', id).active_alg; };
  const loopsFor = lp.fidget.filter(l => l.alg === Math.min(stateOf('oll', l.case).active_alg, caseOf('oll', l.case).algs.length - 1) && l.visits.some(v => v.oll && v.oll !== l.case));
  const pairs = lp.inverse_pairs.filter((p, i, a) => a.findIndex(q => q.a === p.a && q.b === p.b) === i);
  $('#view').innerHTML = `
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
  const [t, f] = await Promise.all([api('/api/today'), api('/api/focus?n=1')]);
  const pct = Math.min(100, Math.round(100 * t.reviews_today / t.goal));
  el.innerHTML = `<span><b>Today</b> ${t.reviews_today}/${t.goal} <span class="progress sm"><i style="width:${pct}%"></i></span></span><span>🔥 ${t.streak}d</span><span>queued ${t.queued}</span><span>1-look OLL <b>${f.known_pct}%</b></span>
    <button data-go="session" class="primary" style="padding:1px 8px">Review</button><button data-go="learn" style="padding:1px 8px">Learn next</button>`;
  el.onclick = e => e.target.dataset.go && switchTab(e.target.dataset.go);
}

// ---------- Settings ----------
const SETTING_DEFS = [
  ['two_look_oll', 'Two-look OLL fallback time (s)', 'number'], ['two_look_pll', 'Two-look PLL fallback time (s)', 'number'], ['two_look_f2l', 'F2L pair fallback time (s)', 'number'],
  ['target_oll', 'OLL target (recog+exec, s)', 'number'], ['target_pll', 'PLL target (s)', 'number'], ['target_f2l', 'F2L pair target (s)', 'number'],
  ['new_per_day', 'New cases per daily session', 'int'], ['daily_goal', 'Daily review goal', 'int'], ['simple_mode', 'Simple mode: hide the Learn tab and the status strip (all tools stay available)', 'bool'], ['hold_to_start', 'Timer: hold Space ~0.3 s before it arms (off = start on release)', 'bool']];
async function renderSettings() {
  cancelTimers(); const cfg = await api('/api/settings'); S.settings = cfg;
  $('#view').innerHTML = `<div class="panel" style="max-width:640px"><h3 style="margin-top:0">Settings</h3>${SETTING_DEFS.map(([k, l, t]) => `<div class="algrow"><label style="flex:1">${l}</label>${t === 'bool' ? `<input type="checkbox" data-k="${k}" ${cfg[k] ? 'checked' : ''}>` : `<input data-k="${k}" data-t="${t}" type="number" step="${t === 'int' ? 1 : 0.1}" value="${cfg[k]}" style="width:90px">`}</div>`).join('')}
    <p class="muted">Targets and fallbacks drive the "time gain" priority that orders what you learn and review next.</p></div>`;
  $('#view').onchange = async e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.dataset.t === 'int' ? parseInt(e.target.value) : parseFloat(e.target.value);
    try { S.settings = await put('/api/settings', { [k]: v }); applySimple(); toast('Saved'); } catch (err) { toast(err.message); } };
}

// ---------- keyboard help ----------
function showHelp() {
  box.innerHTML = `<h2>Keyboard & tips</h2><table class="table">${[['/', 'focus search'], ['Esc', 'close dialog / leave drill'], ['Space', 'drill: recognised → finished; timer: hold, release to start, press to stop'], ['1–4 / A S D F', 'rate a drill, or answer a quiz'], ['Enter', 'open a focused card'], ['?', 'this help']].map(([k, d]) => `<tr><td><code>${k}</code></td><td>${d}</td></tr>`).join('')}</table>
    <p class="muted">Cards: click anywhere to open. Status, flag, copy, drill and group buttons act without opening. Hover any case or trigger chip for a preview with your active alg.</p>`;
  modal.hidden = false;
}

function applySimple() { const simple = !!S.settings?.simple_mode; document.querySelector('[data-tab=learn]').hidden = simple; if (simple && S.tab === 'learn') switchTab('oll'); }

// ---------- chrome ----------
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2200); }
function updateCounts() { for (const st of ['oll', 'pll', 'f2l']) $('#n-' + st).textContent = S.data.stages[st].filter(c => ['unseen', 'learning', 'shaky'].includes(stateOf(st, c.id).status)).length + ' to learn'; }
async function refresh() { S.user = await api('/api/state'); if (['oll', 'pll', 'f2l'].includes(S.tab) && !$('.drill')) renderBrowse(); }
function switchTab(tab, arg) {
  cancelTimers(); S.tab = tab; $('#legend').hidden = !['oll', 'pll', 'f2l'].includes(tab); $('#view').onclick = $('#view').onchange = null; S.group = S.status = ''; S.q = '';
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab || (tab === 'timer' && arg === '3bld' && b.dataset.tab === 'bld')));
  if (tab === 'session') renderSession(false); else if (tab === 'stats') renderStats(); else if (tab === 'cross') renderCross(); else if (tab === 'timer') renderTimer(arg); else if (tab === 'bld') renderBld(); else if (tab === 'learn') renderLearn(); else if (tab === 'settings') renderSettings(); else renderBrowse();
}
$('#tabs').onclick = e => e.target.dataset.tab && switchTab(e.target.dataset.tab);
$('#startSession').onclick = () => { S.tab = 'session'; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'session')); renderSession(true); };
$('#viewMode').onclick = () => { S.view = S.view === '2d' ? '2sided' : '2d'; $('#viewMode').textContent = S.view === '2d' ? '2-sided' : '2D'; localStorage.setItem('view', S.view); if (['oll', 'pll', 'f2l'].includes(S.tab)) renderBrowse(); };
$('#theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('theme', t); };
$('#help').onclick = showHelp; $('#cog').onclick = () => switchTab('settings');
$('#export').onclick = async () => { const b = new Blob([JSON.stringify(await api('/api/export'))], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `cfop-coach-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
$('#import').onclick = () => $('#importFile').click();
$('#importFile').onchange = async e => {
  try { const j = JSON.parse(await e.target.files[0].text());
    if (j.format === 'cfop-coach-backup') { if (!confirm('Replace ALL current progress with this backup?')) return; const c = await post('/api/import/backup', j); S.user = await api('/api/state'); toast(`Restored ${c.case_state} cases, ${c.solves} solves`); return switchTab('oll'); }
    const r = await post('/api/import/v4', j); S.user = await api('/api/state'); toast(`Imported ${r.imported} cases${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}`); switchTab('oll'); }
  catch (err) { toast('Import failed: ' + err.message); }
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !modal.hidden) closeModal();
  else if (e.key === '/' && !e.target.matches?.('input,select,textarea')) { e.preventDefault(); $('#q')?.focus(); }
  else if (e.key === '?' && !e.target.matches?.('input,select,textarea')) showHelp();
});
document.addEventListener('visibilitychange', () => document.hidden && cancelTimers());

(async function init() {
  document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark';
  S.view = localStorage.getItem('view') || '2d'; S.physical = !!localStorage.getItem('physical'); $('#viewMode').textContent = S.view === '2d' ? '2-sided' : '2D';
  [S.data, S.user, S.settings] = await Promise.all([api('/api/dataset'), api('/api/state'), api('/api/settings')]);
  window.__S = S; applySimple(); renderLegend(); switchTab('oll');
})();
