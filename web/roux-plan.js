// The study plan of Roux, in the shape of the other events: what comes next, then stages that you can move. A stage has a
// lesson, often an exercise, and some have cases from the CMLL and EO4a packs of More sets, with what you know of them
// there. Nothing is marked or changed without a click.
import { $, esc, api, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { planOf, LIMIT } from './event-plan.js';
import { dataOf } from './event-data.js';
import { algHtml, picOf } from './sets-data.js';
import { openSetCase } from './sets.js';
import { TASKS } from './roux-tasks.js';
import { FIRST_LESSONS, LESSONS, caseName, planStages } from './roux-text.js';

const PACKS = ['cmll', 'eo4a'];
const RD = dataOf('sets');                                  // its own copy: the More sets pages keep theirs
const KEY = 'rouxPlan';
const lessonTitle = id => LESSONS.find(l => l.id === id).title;
const opened = () => (store.getItem('rouxOpened') || '').split(',').filter(Boolean);
const packOf = id => RD.by[id].set;

export async function renderRouxPlan(el) {
  const gen = S.gen;
  el.innerHTML = '<p class="muted">One moment</p>';
  const [packs, states] = await Promise.all([Promise.all(PACKS.map(p => api(`/api/sets/cases?pack=${p}`))), api('/api/sets/states')]);
  if (gen !== S.gen) return;
  RD.cases = packs.flatMap(p => p.cases); RD.by = Object.fromEntries(RD.cases.map(c => [c.id, c])); RD.states = states;
  const plan = planOf({ key: KEY, stages: () => planStages(RD.cases), state: RD.state, due: RD.due, known: RD.known });
  const done = s => s.cases.length ? s.cases.every(RD.known) : opened().includes(s.lesson);
  const names = ids => ids.slice(0, 8).map(i => caseName(RD.by[i])).join(', ') + (ids.length > 8 ? ` and ${ids.length - 8} more` : '');
  let work = [];

  const row = i => {
    const c = RD.by[i], st = RD.state(i);
    return `<button class="trow${RD.known(i) ? ' done' : ''}" data-case="${i}">${picOf(c, 44)}<b class="bname small">${esc(caseName(c))}</b><span class="body">${algHtml(RD.active(c))}</span><span class="muted"><span class="dot st-${st.status}"></span>${esc(st.status[0].toUpperCase() + st.status.slice(1))}</span></button>`;
  };
  const fill = d => {
    const host = d.querySelector('[data-rows]');
    if (d.open && !host.innerHTML) host.innerHTML = plan.stages().find(s => s.id === d.dataset.stage).cases.map(row).join('');
  };
  const nowHtml = (all, here) => {
    // nothing known of these cases (the other extra sets say nothing about Roux) and a first lesson still to read
    const now = plan.now(), seen = opened(), unread = FIRST_LESSONS.find(id => !seen.includes(id)), fresh = !!unread && !RD.cases.some(c => RD.states[c.id]);
    // new cases come from the stage you are at, never from a later one
    const next = here ? here.cases.filter(i => RD.state(i).status === 'unseen').slice(0, Math.max(0, LIMIT - now.learning.length)) : [];
    work = [...new Set([...now.due, ...now.learning, ...next])];
    const still = now.learning.filter(i => !now.due.includes(i));
    const lines = [now.due.length ? `To repeat: ${names(now.due)}.` : '', still.length ? `Learning: ${names(still)}.` : '', next.length ? `New: ${names(next)}.` : ''].filter(Boolean).join(' ');
    const title = fresh ? 'Start here' : here ? `Next: ${here.name}` : 'Nothing new is waiting';
    const say = fresh ? 'Read the three lessons under Before the first solve, then go on with the first block.'
      : lines || (here ? `Read the lesson ${lessonTitle(here.lesson)}.` : 'Every case you know comes back when it is time to repeat it.');
    const lesson = fresh ? unread : here?.lesson;
    return `<div class="panel along rnow"><div><b>${esc(title)}</b><p class="muted">${esc(say)}</p></div><div class="row">${lesson ? `<button class="primary" data-go="lesson:${lesson}">${fresh ? 'Open the lessons' : 'Lesson'}</button>` : ''}${!fresh && here?.practice ? `<button data-go="practice:${here.practice}">Practise: ${esc(TASKS[here.practice][0].toLowerCase())}</button>` : ''}${work.length && !fresh ? '<button data-work>Practise the cases</button>' : ''}</div></div>`;
  };

  function draw(open) {
    const all = plan.stages(), here = all.find(s => !done(s)), seen = opened();
    const isOpen = s => open ? open.includes(s.id) : s === here && s.cases.length > 0;
    const note = s => s.cases.length ? `${s.cases.filter(RD.known).length} of ${s.cases.length} known` : seen.includes(s.lesson) ? 'Lesson opened' : '';
    el.innerHTML = `${nowHtml(all, here)}
      <section><div class="group-head"><h2>1. Before the first solve</h2><span>${FIRST_LESSONS.length} lessons</span></div><p class="muted">What the method is, how to hold the cube, and the turns of the middle slice.</p><p class="row">${FIRST_LESSONS.map(id => `<button data-go="lesson:${id}">${esc(lessonTitle(id))}</button>`).join('')}</p></section>
      ${all.map((s, i) => `<section class="rstage"><${s.cases.length ? `details class="tstage" data-stage="${s.id}" ${isOpen(s) ? 'open' : ''}><summary` : `div class="tstage" data-stage="${s.id}"><div class="rhead"`}><b>${i + 2}. ${esc(s.name)}</b><span class="muted">${note(s)}</span></${s.cases.length ? 'summary' : 'div'}>
        <p class="muted">${esc(s.about)}</p><p class="row"><button class="ghost sm" data-go="lesson:${s.lesson}">Lesson</button>${s.practice ? `<button class="ghost sm" data-go="practice:${s.practice}">Practise: ${esc(TASKS[s.practice][0].toLowerCase())}</button>` : ''}${s.link ? `<button class="ghost sm" data-sets="${s.link[0]}">${esc(s.link[1])}</button>` : ''}<button class="ghost sm" data-move="-1" ${i ? '' : 'disabled'}>Earlier</button><button class="ghost sm" data-move="1" ${i < all.length - 1 ? '' : 'disabled'}>Later</button></p>${s.cases.length ? '<div data-rows></div></details>' : '</div>'}</section>`).join('')}
      ${store.getItem(KEY) ? '<p><button class="ghost" data-default>Back to the default order</button></p>' : ''}
      <p class="muted">The cases are those of CMLL and EO4a in More sets. What you know of them counts in both places.</p>`;
    el.querySelectorAll('details.tstage').forEach(d => { fill(d); d.addEventListener('toggle', () => fill(d)); });
  }
  draw();
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.case) return openSetCase(packOf(d.case), '', d.case, 'roux');
    if (d.sets) { S.setsFrom = 'roux'; return switchTab('sets', d.sets); }
    if ('work' in d) { S.setsIds = [...work]; S.setsFrom = 'roux'; return switchTab('sets', `due:${[...new Set(work.map(packOf))].join('+')}`); }
    if ('default' in d) { store.removeItem(KEY); return draw(); }
    if (d.move) {
      const ids = plan.stages().map(s => s.id), id = b.closest('[data-stage]').dataset.stage, i = ids.indexOf(id), open = [...el.querySelectorAll('details.tstage[open]')].map(x => x.dataset.stage);
      ids.splice(i, 1); ids.splice(i + +d.move, 0, id); store.setItem(KEY, ids.join(',')); draw(open);
      el.querySelector(`[data-stage="${id}"]`).scrollIntoView({ block: 'nearest' });
    }
  };
}
