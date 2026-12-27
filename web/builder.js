// Build a study plan from your own baseline: tick what you know, say how you like to turn, look, then use it.
import { $, esc, api, post, S, caseOf, stateOf, head, toast, cancelTimers } from './core.js';
import { diagram, chunksHtml, applyFocus } from './cases.js';
import { ask } from './dialog.js';

const KNOWN = ['comfortable', 'mastered'];
const HANDS = [['wide', 'Wide moves (r, u, f)'], ['slices', 'Slice moves (M, S, E)'], ['rotations', 'Rotating the cube during an alg (x, y, z)'], ['lefty', 'Left-hand algs']];
const split = key => key.split(':');
const name = key => key.toUpperCase().replace(':', ' ');

function tile(puzzle, c, known) {
  const key = `${puzzle}:${c.id}`;
  return `<button class="pick" data-key="${esc(key)}" aria-pressed="${known.has(key)}" title="${esc(name(key))}">${diagram(puzzle, c, c.algs[0], 46, 'top')}<span>${esc(c.id)}</span></button>`;
}
const picker = (puzzle, known) => `<div class="group-head"><h2>${puzzle.toUpperCase()} you already know</h2><span data-count="${puzzle}"></span>
    <button class="ghost sm" data-all="${puzzle}">All</button><button class="ghost sm" data-none="${puzzle}">None</button></div>
  <div class="picks">${S.data.stages[puzzle].map(c => tile(puzzle, c, known)).join('')}</div>`;

function preview(program) {
  if (!program.stages.length) return '<p>You ticked every case, so there is nothing left to plan.</p>';
  return program.stages.map((s, n) => `<div class="group-head"><h2>${n + 1}. ${esc(s.name)}</h2><span>${s.cases.length} cases</span></div>
    <ol class="planlist">${s.cases.map(key => {
      const [puzzle, id] = split(key), c = caseOf(puzzle, id), a = c.algs[program.algs[key]];
      return `<li class="planrow built"><span class="fig">${diagram(puzzle, c, a, 40, 'top')}</span><b>${esc(name(key))}</b>
        <div class="body">${chunksHtml(a)}<div class="muted why">${esc(program.why[key])}</div></div></li>`;
    }).join('')}</ol>`).join('');
}

export function renderBuilder(done) {
  cancelTimers(); const gen = S.gen;
  const known = new Set(Object.entries(S.user).filter(([k, s]) => /^(oll|pll):/.test(k) && KNOWN.includes(s.status)).map(([k]) => k));
  $('#view').innerHTML = `${head('Build your plan', '<button class="sm" id="bback">Back to the study plan</button>')}
    <p class="muted">Tick every case you can already do without looking it up. Nothing changes until you choose to use the plan.</p>
    ${picker('oll', known)}${picker('pll', known)}
    <div class="group-head"><h2>How you like to turn</h2><span>Untick what you would rather avoid; an alg without it is chosen wherever one exists.</span></div>
    <div class="panel hands">${HANDS.map(([k, text]) => `<label><input type="checkbox" data-pref="${k}" ${k === 'wide' || k === 'slices' ? 'checked' : ''}> ${text}</label>`).join('')}
      <label>Finish first <select id="bfirst"><option value="pll">PLL</option><option value="oll">OLL</option></select></label></div>
    <p><button class="primary" id="bshow">Show my plan</button></p><div id="bplan"></div>`;
  const view = $('#view'), picks = () => [...view.querySelectorAll('.pick')];
  const answers = () => ({ known: picks().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.key),
    prefs: { ...Object.fromEntries([...view.querySelectorAll('[data-pref]')].map(x => [x.dataset.pref, x.checked])), first: $('#bfirst').value } });
  let shown = null;
  const count = () => { for (const puzzle of ['oll', 'pll']) {
    const all = picks().filter(b => b.dataset.key.startsWith(puzzle));
    view.querySelector(`[data-count="${puzzle}"]`).textContent = `${all.filter(b => b.getAttribute('aria-pressed') === 'true').length} of ${all.length}`; } };
  const changed = () => { shown = null; $('#bplan').innerHTML = ''; count(); };   // the plan shown must match the answers
  count(); applyFocus(view);
  view.querySelectorAll('.pick').forEach(b => b.onclick = () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); changed(); });
  view.querySelectorAll('[data-all],[data-none]').forEach(b => b.onclick = () => {
    const puzzle = b.dataset.all || b.dataset.none;
    picks().filter(p => p.dataset.key.startsWith(puzzle)).forEach(p => p.setAttribute('aria-pressed', 'all' in b.dataset)); changed();
  });
  view.querySelectorAll('[data-pref],#bfirst').forEach(x => x.onchange = changed);
  $('#bback').onclick = done;
  $('#bshow').onclick = async () => {
    const body = answers(), program = await post('/api/program/preview', body);
    if (gen !== S.gen) return;
    shown = body;
    $('#bplan').innerHTML = preview(program) + '<p><button class="primary" id="buse">Use this plan</button></p>';
    applyFocus($('#bplan'));
    $('#buse').onclick = use;
    $('#bplan').scrollIntoView({ block: 'start' });
  };
  async function use() {
    const yes = await ask({ title: 'Use this plan?', body: 'Ticked cases become comfortable and unticked ones unseen. Your current plan is kept, and you can switch back to it.', actions: [{ label: 'Use this plan', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
    if (!yes || !shown) return;
    S.plan = await post('/api/program', shown); S.user = await api('/api/state'); toast('Your plan is ready'); done();
  }
}
