// The case lists: filters, cards, the learning row.
import { allNotes } from './case-notes.js';
import { store } from './store.js';
import { t } from './lang.js';
import { triggers } from './triggers.js';
import { enter, reflow } from './motion.js';
import { $, esc, api, put, STATUSES, S, caseOf, stateOf, head, toast } from './core.js';
import { activeAlg, setView, SLOTS, slotNow, setupOf, chunksHtml, applyFocus, diagram, legendHtml, toggleFocus } from './cases.js';
import { box, openCase, openCompare } from './modal.js';
import { startQuiz, startDrill, pick } from './practice-screens.js';
import { switchTab } from './app.js';
import { renderFinder } from './finder.js';
import { renderPairs } from './pairs.js';
import { renderLookahead } from './lookahead.js';
import { f2lMode, modeHtml, wireMode, mountTechniques, inTechnique } from './f2l.js';
import { run } from './coach.js';
import { pickHtml, setList } from './pick.js';
import { lean } from './lean.js';

// ---------- browse ----------
function matches(stage, c) {
  const st = stateOf(stage, c.id);
  if (stage === 'oll' && S.tier !== '' && S.tier !== undefined && String(st.tier ?? c.suggested_tier) !== String(S.tier)) return false;
  if (S.group && c.group !== S.group) return false;
  if (stage === 'f2l' && !inTechnique(c.id)) return false;
  if (S.status && st.status !== S.status) return false;
  if (!S.q) return true;
  const q = S.q.trim().toLowerCase().replace(/^(oll|pll|f2l)\s*/, '');
  if (/^\d+$/.test(q)) return String(c.id) === q;             // a bare number means that case, not every alg with a 2 in it
  return [c.id, c.name, c.group, ...c.algs.map(a => a.alg)].some(x => String(x).toLowerCase().includes(q)) || q.length > 2 && allNotes(stage, c.id).includes(q);
}
export const label = s => s[0].toUpperCase() + s.slice(1);
setList('status', STATUSES.map(s => [s, label(s)]));
// the list is grouped by shape unless you asked for number (or, for PLL, name) order
const sortOf = stage => store.getItem('sort:' + stage) === 'number' ? 'number' : 'shape';
function cardHtml(stage, c) {
  const st = stateOf(stage, c.id), a = activeAlg(stage, c), flagged = st.comfort <= 2;
  return `<article class="case-card" role="button" tabindex="0" data-id="${esc(c.id)}">
    <div class="fig">${lean(diagram(stage, c, a, 92))}</div>
    <div class="hd"><b>${stage.toUpperCase()} ${esc(c.id)}</b><span class="nm">${esc(String(c.name) !== String(c.id) && stage !== 'f2l' ? c.name : '')}</span></div>
    <div class="body">${chunksHtml(a)}
      <div class="setupline alg" title="Setup: do this from solved to get the case.">${t('Setup')} ${esc(setupOf(stage, c))} <button class="ghost ic" data-act="copysetup" title="${t('Copy the setup')}">${t('Copy the setup')}</button></div></div>
    <div class="ctl"><span class="dot st-${st.status}"></span>
      ${pickHtml('status', st.status, 'Status', 'data-act="status"')}
      <span class="acts ${flagged ? 'keep' : ''}">
        <button class="ghost ic ${flagged ? 'flagged' : ''}" data-act="flag" title="${flagged ? 'Flagged: comes back in every session until you clear the flag' : 'Flag: practise this one more often'}">${flagged ? 'Flagged' : 'Flag'}</button>
        <button class="ghost ic" data-act="copy" title="Copy the alg">Copy</button><button class="ghost ic" data-act="drill" title="Drill this case">Drill</button>
      </span></div></article>`;
}
const shown = stage => S.data.stages[stage].filter(c => matches(stage, c) && !(S.hideKnown && ['comfortable', 'mastered'].includes(stateOf(stage, c.id).status)));
// what you are working on right now, one click away; hidden while you are searching or filtering
function learningRow(stage) {
  if (S.q || S.group || S.status || (stage === 'f2l' && S.tech) || (S.tier ?? '') !== '') return '';
  const now = S.data.stages[stage].filter(c => { const st = stateOf(stage, c.id); return ['learning', 'shaky'].includes(st.status) || (st.status !== 'suspended' && st.comfort <= 2); });
  if (!now.length) return '';
  return `<div class="group-head"><h2>Learning now</h2><span>${now.length}</span></div><div class="pinned">${now.map(c =>
    `<button data-pin="${esc(c.id)}">${lean(diagram(stage, c, activeAlg(stage, c), 44))}<span>${stage.toUpperCase()} ${esc(c.id)}</span></button>`).join('')}</div>`;
}
export function renderGrid() {
  const stage = S.tab, list = shown(stage);
  const groups = [...new Set(list.map(c => c.group))];
  const cards = cs => `<div class="grid">${cs.map(c => cardHtml(stage, c)).join('')}</div>`;
  const body = !list.length ? '' : sortOf(stage) === 'number'
    ? cards([...list].sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true })))
    : groups.map(g => { const cs = list.filter(c => c.group === g); return `
    <div class="group-head"><h2>${esc(g)}</h2><span>${cs.length}</span><button class="ghost sm" data-compare="${esc(g)}">Compare</button></div>
    ${cards(cs)}`; }).join('');
  const at = document.activeElement?.closest?.('#grid .case-card'), id = at?.dataset.id, act = document.activeElement?.dataset?.act;
  reflow($('#grid'), () => { $('#grid').innerHTML = learningRow(stage) + (body || '<div class="empty">No cases match these filters. Clear the search, or set the filters back to all.</div>'); });
  $('#count').textContent = `${list.length} of ${S.data.stages[stage].length}`;
  const d = $('#drillShown'); d.textContent = `Drill the ${list.length} shown`; d.disabled = !list.length;
  if (at && !at.isConnected) {             // keyboard users stay on the card they were on
    const card = $(`#grid .case-card[data-id="${CSS.escape(id)}"]`);
    ((act && card?.querySelector(`[data-act="${act}"]`)) || card)?.focus({ preventScroll: true });
  }
  applyFocus(); updateCounts();
}
export function renderBrowse() {
  const stage = S.tab, cases = S.data.stages[stage];
  const redraw = () => switchTab(stage);
  if (stage === 'f2l' && f2lMode() === 'find') return renderFinder(modeHtml, wireMode, redraw);
  if (stage === 'f2l' && f2lMode() === 'pairs') return renderPairs(modeHtml, wireMode, redraw);
  if (stage === 'f2l' && f2lMode() === 'ahead') return renderLookahead(modeHtml, wireMode, redraw);
  const groups = [...new Set(cases.map(c => c.group))];
  const view = `<details class="menu" id="viewmenu"><summary>View</summary><div class="menu-body"><div class="opt">Order</div><div class="seg" id="sortby" aria-label="Order the cases by">${[['shape', 'By shape'], ['number', stage === 'pll' ? 'By name' : 'By number']].map(([v, t]) => `<button data-v="${v}" class="${sortOf(stage) === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="opt">Pictures</div><div class="seg" id="vm" aria-label="Pictures"><button data-v="top" class="${S.views[stage] === 'top' ? 'on' : ''}">Top</button><button data-v="3d" class="${S.views[stage] === '3d' ? 'on' : ''}">3D</button></div>${stage === 'f2l' ? '' : '<button data-markknown>Mark what you know</button>'}</div></details>`;
  $('#view').innerHTML = `
    <div class="bar">
    <div class="head"><h1>${stage.toUpperCase()}</h1>${S.pageButton?.(stage.toUpperCase()) || ''}<span class="muted" id="count"></span><div class="grow"></div>${stage === 'f2l' ? modeHtml() : ''}
      ${view}
      <button class="ghost" data-printsheet>Print</button>
      <details class="menu"><summary class="primary">Practice</summary><div class="menu-body">
        ${stage !== 'f2l' ? '<button id="quizBtn">Recognition quiz</button><button id="lookBtn">Lookalike drills</button>' : ''}${stage === 'oll' ? '<button id="quizAuf">Case and pre-AUF quiz</button>' : ''}
        <button id="drillShown"></button>
        ${stage === 'pll' ? `<label class="opt"><input type="checkbox" data-pref="pllTwo" ${store.getItem('pllTwo') !== '0' ? 'checked' : ''}>Show two sides only</label>` : ''}
        ${stage === 'f2l' ? `<label class="opt"><input type="checkbox" data-pref="f2lAny" ${store.getItem('f2lAny') === '1' ? 'checked' : ''}>Drill random slots</label>` : ''}</div></details></div>
    <div class="filters">
      <input type="search" id="q" aria-label="Search" placeholder="Search" title="Number, name or moves. Press / to jump here" value="${esc(S.q)}">
      ${stage === 'f2l' ? `<select id="slots" aria-label="Slot" title="The slot the pair goes into">${SLOTS.map(([k, l]) => `<option value="${k}" ${k === slotNow() ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
      <select id="fg" aria-label="Group"><option value="">All shapes</option>${groups.map(g => `<option ${g === S.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select id="fs" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}" ${s === S.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select>
      ${stage === 'oll' ? `<select id="ft" aria-label="Stage" title="Stage in your study plan"><option value="">All stages</option>${[{ name: 'Not in the plan', t: 0 }, ...S.plan.stages.map((s, i) => ({ name: `${i + 1}. ${s.name}`, t: i + 1, oll: s.cases.some(k => k.startsWith('oll:')) })).filter(s => s.oll)].map(s => `<option value="${s.t}" ${String(S.tier) === String(s.t) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
      ${stage === 'f2l' ? '<select id="fw" aria-label="Technique"><option value="">Any technique</option></select>' : ''}
      <label><input type="checkbox" id="hk" ${S.hideKnown ? 'checked' : ''}>Hide known</label>
      <div class="grow"></div>${legendHtml()}
    </div>
    ${stage === 'f2l' ? '<div class="filters techinfo" id="techinfo" hidden></div>' : ''}
    </div>
    <div id="strip" class="strip"></div>
    <div id="grid"></div>`;
  $('#q').oninput = e => { S.q = e.target.value; clearTimeout(renderBrowse.typing); renderBrowse.typing = setTimeout(() => { if ($('#grid')) renderGrid(); }, 90); };
  if (stage === 'f2l') {
    wireMode(redraw);
    mountTechniques($('#fw'), $('#techinfo'), renderGrid, async id => { const gen = S.gen, items = await api(`/api/f2l/upgrades/${id}/practice`); if (gen === S.gen) run(items, 'lesson', ['f2l']); });
  }
  $('#slots')?.addEventListener('change', e => { store.setItem('f2lSlot', e.target.value); enter($('#grid'), renderGrid); });
  document.querySelectorAll('[data-pref]').forEach(box => box.onchange = () => store.setItem(box.dataset.pref, box.checked ? '1' : '0'));
  $('#fg').onchange = e => { S.group = e.target.value; renderGrid(); };
  $('#fs').onchange = e => { S.status = e.target.value; renderGrid(); };
  $('#hk').onchange = e => { S.hideKnown = e.target.checked; renderGrid(); };
  $('#ft')?.addEventListener('change', e => { S.tier = e.target.value; renderGrid(); });
  $('[data-markknown]')?.addEventListener('click', () => switchTab('known', stage));
  $('#sortby').onclick = e => { const v = e.target.dataset.v; if (!v) return; store.setItem('sort:' + stage, v); $('#sortby').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); enter($('#grid'), renderGrid); };
  $('#vm').onclick = e => { const v = e.target.dataset.v; if (!v) return; setView(stage, v); $('#vm').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); enter($('#grid'), renderGrid); };
  $('#trigmenu').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k) toggleFocus(b.dataset.k); else switchTab('settings', 'triggers'); };
  const ids = () => shown(stage).map(c => String(c.id));
  $('#drillShown').onclick = () => startDrill(ids().sort(() => Math.random() - .5).slice(0, 40).map(id => pick(stage, id, 'from your filter')));
  $('#quizBtn')?.addEventListener('click', () => startQuiz(stage, null, false, ids()));
  $('#lookBtn')?.addEventListener('click', () => switchTab('lookalikes', stage));
  $('#quizAuf')?.addEventListener('click', () => startQuiz(stage, null, true, ids()));
  const grid = $('#grid');
  grid.onclick = onGridClick;
  grid.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('case-card')) { e.preventDefault(); openCase(stage, e.target.dataset.id); } };
  grid.onchange = e => { if (e.target.dataset.act === 'status') setStatus(stage, e.target.closest('.case-card').dataset.id, e.target.value); };
  renderGrid(); fillStrip();
}
export async function setStatus(stage, id, status) {
  S.user[`${stage}:${id}`] = await put(`/api/state/${stage}/${id}`, { status });
  toast(`${stage.toUpperCase()} ${id}: ${label(status)}.${['shaky', 'learning'].includes(status) ? ' It is queued for today.' : ''}`);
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
  else if (act === 'copysetup') copyText(setupOf(stage, c), e.target);
  else if (act === 'flag') { const st = stateOf(stage, c.id); put(`/api/state/${stage}/${c.id}`, { comfort: st.comfort <= 2 ? 3 : 1 }).then(r => { S.user[`${stage}:${c.id}`] = r; if ($('#grid')) renderGrid(); toast(r.comfort <= 2 ? 'Flagged and added to the repair queue' : 'Flag cleared'); }); }
  else if (act === 'drill') startDrill([pick(stage, c.id)]);
}
export function copyText(t, btn) { navigator.clipboard?.writeText(t).catch(() => {}); if (!btn) return;
  clearTimeout(btn.back); const icon = getComputedStyle(btn, '::before').content !== 'none';   // the icon turns into a tick; a button without one says it
  btn.classList.toggle('copied', icon);
  $('#said').textContent = 'Copied';
  if (!icon) { btn.dataset.words ??= btn.textContent; btn.textContent = 'Copied'; }
  btn.back = setTimeout(() => { btn.classList.remove('copied'); $('#said').textContent = ''; if (!icon) { btn.textContent = btn.dataset.words; delete btn.dataset.words; } }, 1000); }

// ---------- header strip on the case lists ----------
async function fillStrip() {
  const el = $('#strip'); if (!el || S.settings?.simple_mode) return;
  const gen = S.gen, [t, f] = await Promise.all([api('/api/today'), api('/api/focus?n=1')]);
  if (gen !== S.gen) return;
  const pct = Math.min(100, Math.round(100 * t.reviews_today / t.goal));
  el.innerHTML = `<span><b>Today</b> <span data-count="today">${t.reviews_today}</span>/${t.goal} <span class="progress sm"><i style="width:${pct}%"></i></span></span><span>${t.days_of_7} of the last 7 days</span><span>queued <span data-count="queued">${t.queued}</span></span><span>1-look OLL <b>${f.known_pct}%</b></span>
    <button data-go="session" class="sm">Review</button><button data-go="learn" class="sm">Learn next</button>`;
  el.onclick = e => e.target.dataset.go && switchTab(e.target.dataset.go);
}

export function updateCounts() { for (const st of ['oll', 'pll', 'f2l']) if ($('#n-' + st)) $('#n-' + st).textContent = S.data.stages[st].filter(c => ['learning', 'shaky'].includes(stateOf(st, c.id).status)).length || ''; }
export async function refresh() { S.user = await api('/api/state'); if ($('#grid')) renderGrid(); }
