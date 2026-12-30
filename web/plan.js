// The study plan: stages of cases, learned top to bottom. Drag a case, or use its buttons.
import { $, esc, api, put, post, S, caseOf, stateOf, head, toast, cancelTimers } from './core.js';
import { activeAlg, diagram, chunksHtml, applyFocus } from './cases.js';
import { openCase } from './modal.js';
import { dropCase } from './turns.js';
import { renderBuilder } from './builder.js';
import { ask } from './dialog.js';
import { planHtml } from './picker.js';
import { goalHtml, wireGoal } from './goal.js';
import { pickHtml, setList } from './pick.js';
import { lean } from './lean.js';

const KNOWN = ['comfortable', 'mastered'];
const split = key => key.split(':');
const names = keys => keys.map(k => { const [puzzle, id] = split(k); return `${puzzle.toUpperCase()} ${id}`; }).join(', ');
// why there is, or is not, a new case today
export function waitText(p) {
  const n = p.learning.length;
  if (n >= p.limit) return `You are learning ${n} ${n === 1 ? 'case' : 'cases'} (${names(p.learning)}), so no new one is added yet.`;
  return p.next.length ? `Next new: ${names(p.next.slice(0, p.limit - n))}.` : 'Nothing left to learn in the plan.';
}

function row(key, stageNo) {
  const [puzzle, id] = split(key), c = caseOf(puzzle, id), a = activeAlg(puzzle, c), st = stateOf(puzzle, id);
  const name = `${puzzle.toUpperCase()} ${id}`;
  return `<li class="planrow ${KNOWN.includes(st.status) ? 'done' : ''}" draggable="true" data-key="${esc(key)}">
    <button class="ghost fig" data-open title="Open ${esc(name)}">${lean(diagram(puzzle, c, a, 40, 'top'))}</button>
    <b>${esc(name)}</b>${S.plan.next.includes(key) ? '<i class="tag next">next</i>' : '<i></i>'}<div class="body">${chunksHtml(a)}</div>
    <span class="status"><span class="dot st-${st.status}"></span>${esc(st.status[0].toUpperCase() + st.status.slice(1))}</span>
    <span class="acts">
      ${st.status === 'unseen' ? '<button class="ghost sm" data-next title="Learn this before every other new case">Learn next</button>' : ''}
      <button class="ghost ic" title="Move up" data-by="-1" aria-label="Move ${esc(name)} up"></button>
      <button class="ghost ic" title="Move down" data-by="1" aria-label="Move ${esc(name)} down"></button>
      ${pickHtml('stage', stageNo, `Move ${name} to another stage`, 'data-to')}
    </span></li>`;
}

function draw() {
  const again = focused(); setList('stage', S.plan.stages.map((s, i) => [i, `Stage ${i + 1}`]));
  $('#planbody').innerHTML = S.plan.stages.map((s, n) => {
    const known = s.cases.filter(k => KNOWN.includes(stateOf(...split(k)).status)).length;
    return `<section data-stage="${n}"><div class="group-head"><h2>${n + 1}. ${esc(s.name)}</h2><span>${known} of ${s.cases.length} known</span>
      <button class="ghost sm" data-stageby="-1" aria-label="Move stage ${n + 1} earlier">Earlier</button><button class="ghost sm" data-stageby="1" aria-label="Move stage ${n + 1} later">Later</button></div>
      <ol class="planlist">${s.cases.map(k => row(k, n)).join('')}</ol></section>`;
  }).join('');
  $('#planreset').hidden = !S.plan.custom;
  $('#planreset').textContent = S.plan.built ? 'Back to the built order' : 'Back to the default order';
  $('#planoriginal').hidden = !S.plan.previous;
  $('#planstate').textContent = waitText(S.plan);
  applyFocus($('#planbody'));
  if (again) $('#planbody').querySelector(again)?.focus();
}
// a selector for the control that has the keyboard, so it can be found again in the new list
function focused() {
  const el = document.activeElement, row = el?.closest?.('#planbody .planrow');
  if (!row) return null;
  const what = el.dataset.by ? `[data-by="${el.dataset.by}"]` : 'open' in el.dataset ? '[data-open]' : 'to' in el.dataset ? '[data-to]' : '[data-by="1"]';
  return `.planrow[data-key="${row.dataset.key}"] ${what}`;
}

async function save(stages) {
  try { S.plan = await put('/api/plan', { stages }); S.user = await api('/api/state'); }
  catch (e) { toast(e.message); }
  if (S.tab === 'plan') draw();
}
// the plan with one case taken out and put back before index `at` of stage `n`
function moved(key, n, at) {
  const stages = S.plan.stages.map(s => ({ name: s.name, cases: [...s.cases] }));
  for (const s of stages) { const i = s.cases.indexOf(key); if (i >= 0) { s.cases.splice(i, 1); if (s === stages[n] && i < at) at--; } }
  stages[n].cases.splice(Math.max(0, Math.min(at, stages[n].cases.length)), 0, key);
  return stages;
}
const where = key => { const n = S.plan.stages.findIndex(s => s.cases.includes(key)); return [n, S.plan.stages[n].cases.indexOf(key)]; };

function step(key, by) {
  const [n, i] = where(key), cases = S.plan.stages[n].cases;
  if (by < 0) return i ? save(moved(key, n, i - 1)) : n && save(moved(key, n - 1, S.plan.stages[n - 1].cases.length));
  return i < cases.length - 1 ? save(moved(key, n, i + 2)) : n < S.plan.stages.length - 1 && save(moved(key, n + 1, 0));
}
function nextUp(key) {
  for (const [n, s] of S.plan.stages.entries()) {
    const i = s.cases.findIndex(k => k !== key && stateOf(...split(k)).status === 'unseen');
    if (i >= 0) return save(moved(key, n, i)).then(() => toast('It is the next new case'));
  }
}

// ---------- a plan as a file ----------
async function share() {
  const what = await ask({ title: 'Share a plan', body: 'A plan file has the stages, their order and the alg for each case. It holds nothing about your progress or times.',
    actions: [{ label: 'Save my plan as a file', value: 'save', kind: 'primary' }, { label: 'Open a plan someone sent me', value: 'open' }, { label: 'Cancel', value: null }] });
  if (what === 'save') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(await api('/api/plan/file'), null, 1)], { type: 'application/json' }));
    a.download = 'cubing-atlas-plan.json'; a.click(); URL.revokeObjectURL(a.href); toast('Plan saved to your downloads');
  } else if (what === 'open') {
    const pick = document.createElement('input'); pick.type = 'file'; pick.accept = '.json';
    pick.onchange = async () => { try { preview(JSON.parse(await pick.files[0].text())); } catch { toast('This file is not a Cubing Atlas plan'); } };
    pick.click();
  }
}
function preview(file) {
  const real = Array.isArray(file?.stages) && file.stages.every(s => Array.isArray(s?.cases) && s.cases.every(k => typeof k === 'string' && /^(oll|pll):/.test(k) && caseOf(...split(k))));
  if (file?.format !== 'cfop-coach-plan' || !real) return toast('This file is not a Cubing Atlas plan');
  cancelTimers();
  $('#view').innerHTML = `<div class="page">${head('A plan from someone else', '<button class="sm" id="pno">Do not use it</button><button class="primary" id="pyes">Use this plan</button>')}
    <p class="muted">What you know stays as it is. Your current plan is kept, and you can switch back to it.</p>${planHtml({ stages: file.stages, algs: Object(file.algs) })}</div>`;
  applyFocus($('#view'));
  $('#pno').onclick = renderPlan;
  $('#pyes').onclick = async () => { try { await post('/api/plan/file', file); toast('Plan in use'); } catch (e) { toast(e.message); } renderPlan(); };
}

export async function renderPlan() {
  cancelTimers(); const gen = S.gen;
  $('#view').innerHTML = `${head('Study plan', '<button class="sm" id="planoriginal" hidden>Back to the plan before</button><button class="sm" id="planreset" hidden></button><button class="sm" id="planshare">Share</button><button class="sm" id="planbuild">Build a plan for me</button>')}
    <p class="muted">New cases are taken from the top. You learn a few at a time (Settings, Practice); the next ones wait until those hold.</p><p id="planstate"></p><div id="plangoal"></div><div id="planbody"></div>`;
  const [plan, user] = await Promise.all([api('/api/plan'), api('/api/state')]);
  if (gen !== S.gen) return;
  S.plan = plan; S.user = user; draw();
  const body = $('#planbody');
  $('#planreset').onclick = async () => {
    if (!await ask({ title: 'Go back to the default order?', body: 'The order you made is gone then.', actions: [{ label: 'Use the default order', value: true, kind: 'danger' }, { label: 'Keep mine', value: null }] })) return;
    S.plan = await api('/api/plan', { method: 'DELETE' }); S.user = await api('/api/state'); draw(); toast('Order restored'); };
  $('#planbuild').onclick = () => renderBuilder(renderPlan);
  $('#planoriginal').onclick = async () => { S.plan = await api('/api/program', { method: 'DELETE' }); S.user = await api('/api/state'); draw(); toast('Back to the plan you had before'); };
  $('#planshare').onclick = share;
  goalHtml().then(html => { if (gen === S.gen) { $('#plangoal').innerHTML = html; wireGoal($('#plangoal')); } });
  body.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.stageby) {
      const n = +b.closest('section').dataset.stage, to = n + +b.dataset.stageby;
      if (to < 0 || to >= S.plan.stages.length) return;
      const stages = [...S.plan.stages]; [stages[n], stages[to]] = [stages[to], stages[n]];
      return save(stages);
    }
    const key = b.closest('.planrow')?.dataset.key; if (!key) return;
    if (b.dataset.by) step(key, +b.dataset.by);
    else if ('next' in b.dataset) nextUp(key);
    else if ('open' in b.dataset) openCase(...split(key));
  };
  body.onchange = e => {
    if (!('to' in e.target.dataset)) return;
    const n = +e.target.value;
    save(moved(e.target.closest('.planrow').dataset.key, n, S.plan.stages[n].cases.length));
  };
  let dragged = null;
  body.ondragstart = e => { dragged = e.target.closest('.planrow')?.dataset.key; e.dataTransfer.setData('text/plain', dragged); };
  body.ondragover = e => { if (dragged && e.target.closest('.planrow, section')) e.preventDefault(); };
  body.ondrop = e => {
    e.preventDefault();
    const over = e.target.closest('.planrow'), section = e.target.closest('section');
    if (!dragged || !section) return;
    const n = +section.dataset.stage;
    if (over?.dataset.key !== dragged) save(dropCase(S.plan.stages, dragged, n, over?.dataset.key));
    dragged = null;
  };
}
