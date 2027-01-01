// Everything due: one queue over all events. You say which puzzles are within reach and how long you have; the cases then
// come event by event, in the drill each event already has. Nothing here changes a plan or an alg.
import { $, esc, api, S, head } from './core.js';
import { store } from './store.js';
import { english } from './lang.js';
import { switchTab } from './app.js';
import { mine, isMine } from './myevents.js';
import { startDrill } from './practice-screens.js';
import { EVENT, placeOf } from './progress.js';
import { PACKS, infoOf } from './sets-text.js';
import { dueSkills, skillRows, wireSkills } from './skills.js';

const SETS = [...Object.keys(PACKS), 'own'].map(p => `sets-${p}`);          // the extra 3x3 sets, a pack each
const packOf = event => event.startsWith('sets-') ? event.slice(5) : '';

// in the order of the round: all that one puzzle serves stays together, so you pick each puzzle up once
const PUZZLES = [['333', '3x3 cube', ['333', ...SETS, 'oh', 'bld', 'fmc']], ['two', '2x2', ['two']], ['four', '4x4', ['four']], ['five', '5x5', ['five']], ['six', '6x6', ['six']], ['seven', '7x7', ['seven']],
  ['pyra', 'Pyraminx', ['pyra']], ['skewb', 'Skewb', ['skewb']], ['mega', 'Megaminx', ['mega']], ['sq', 'Square-1', ['sq']], ['fto', 'FTO', ['fto']], ['bigbld', '4x4 or 5x5, blindfolded', ['bigbld']], ['none', 'Letter pairs (no cube)', ['pairs']]];
const ORDER = PUZZLES.flatMap(p => p[2]);
const MINUTES = [['5', '5 min'], ['10', '10 min'], ['20', '20 min'], ['30', '30 min'], ['0', 'All of it']];
const PAIRS_AT_ONCE = 30;                                         // flashcards in one round

export const nameOf = event => event === '333' ? '3x3' : event === 'pairs' ? 'Letter pairs' : packOf(event) ? infoOf(packOf(event)).name : EVENT[event].name;
const count = (n, one = 'case', many = 'cases') => `${n} ${n === 1 ? one : many}`;
const away = () => (store.getItem('dueAway') || '').split(',').filter(Boolean);
const minutes = () => MINUTES.some(m => m[0] === store.getItem('dueMinutes')) ? store.getItem('dueMinutes') : '10';
const extras = () => store.getItem('dueExtras') === '1';
const lengthOf = seconds => seconds < 90 ? 'about a minute' : `about ${Math.round(seconds / 60)} minutes`;

const REVIEWS = ['Back to Reviews', () => switchTab('due')];
let round = null, watcher = null;                                  // the round you are in; gone when the app closes

/** The cases of one event that can go into a round. */
function wanted(e) {
  const more = extras() ? [...e.learning, ...(e.next || [])] : [];
  return [...new Set([...e.due, ...more])];
}

/** Fills the time event by event. What does not fit is left for another time. */
function plan(events) {
  const off = away(), limit = +minutes() * 60 || Infinity, steps = []; let used = 0;
  for (const id of ORDER) {
    const puzzle = PUZZLES.find(p => p[2].includes(id)), e = events.find(x => x.event === id);
    if (!e || off.includes(puzzle[0])) continue;
    const all = wanted(e); if (!all.length) continue;
    let room = Math.floor((limit - used) / e.seconds); if (!steps.length) room = Math.max(1, room);
    if (room < 1) continue;
    const ids = all.slice(0, id === 'pairs' ? Math.min(room, PAIRS_AT_ONCE) : room), n = ids.length;
    used += n * e.seconds;
    steps.push({ event: id, ids, n, seconds: e.seconds, due: e.due, done: false });
  }
  return { steps, seconds: used };
}

const isDone = () => [...document.querySelectorAll('#view h3')].some(h => ['Done', 'That was the last pair'].includes(english(h)));

/** Watches the drill of an event, and puts a way back under its last screen. */
function watch(step, tab, back = REVIEWS) {
  watcher?.disconnect();
  const view = $('#view');
  watcher = new MutationObserver(() => {
    if (S.tab !== tab) return watcher.disconnect();
    if (!isDone()) return;
    step.done = true;
    if (view.querySelector('[data-dueback]') || step.event === '333') return;       // the 3x3 drill has its own button back
    const h = [...view.querySelectorAll('h3')].find(x => ['Done', 'That was the last pair'].includes(english(x)));
    h.parentElement.insertAdjacentHTML('beforeend', `<p class="row center"><button class="primary" data-dueback>${back[0]}</button></p>`);
    h.parentElement.querySelectorAll('button.primary:not([data-dueback])').forEach(b => b.classList.remove('primary'));
    view.querySelector('[data-dueback]').onclick = e => { e.stopPropagation(); watcher.disconnect(); back[1](); };
  });
  watcher.observe(view, { childList: true, subtree: true });
}

async function practise(step, back = REVIEWS) {
  if (step.event === '333') {
    const from = S.tab;                                                     // Reviews, or Today
    watch(step, 'due');
    const fresh = key => !(S.user[key]?.reps) && ['unseen', 'learning'].includes(S.user[key]?.status || 'unseen');
    S.user = await api('/api/state'); if (S.tab !== from) return;
    const items = step.ids.map(key => { const [stage, case_id] = key.split(':'); return { kind: fresh(key) ? 'new' : step.due.includes(key) ? 'overdue' : 'review', stage, case_id, reason: ['comfortable', 'mastered'].includes(S.user[key]?.status) && !S.user[key].reps ? 'you marked it as known' : 'being learned' }; });
    return startDrill(items, [back[0], () => { watcher?.disconnect(); back[1](); }]);
  }
  if (step.event === 'pairs') { store.setItem('bldPairs', 'drill'); S.cardsGo = [...step.ids]; watch(step, 'bld', back); return switchTab('bld', 'pairs'); }
  const pack = packOf(step.event);
  if (pack) { S.setsIds = [...step.ids]; watch(step, 'sets', back); return switchTab('sets', `due:${pack}`); }
  const v = placeOf(step.event, step.ids);
  S[v.ids] = [...step.ids]; watch(step, v.tab, back); switchTab(v.tab, v.page);
}

/** Repeats these cases of one event in its own drill. `due` are all that are due there. */
export const repeat = (event, ids, due, back) => practise({ event, ids: [...ids], due }, back);

const openPlan = event => packOf(event) ? switchTab('sets', `pack:${packOf(event)}`) : event === '333' ? switchTab('plan') : event === 'pairs' ? switchTab('bld', 'pairs') : switchTab(EVENT[event].tab, 'plan');

/** One line per event that has something, or that you have started. */
function rows(events) {
  return ORDER.map(id => events.find(e => e.event === id)).filter(e => e && (e.touched || e.due.length)).map(e => {
    const parts = [e.due.length ? `${count(e.due.length, e.event === 'pairs' ? 'pair' : 'case', e.event === 'pairs' ? 'pairs' : 'cases')} due` : 'nothing due',
      e.learning.length && `${e.learning.length} being learned`, e.next?.length && `${e.next.length} new next in the plan`];
    return `<div class="session-item"><b>${nameOf(e.event)}</b><span class="muted">${parts.filter(Boolean).join(', ')}</span><div class="grow"></div><button class="ghost sm" data-plan="${e.event}">${e.event === 'pairs' || packOf(e.event) ? 'Open' : 'Study plan'}</button></div>`;
  }).join('');
}

function timeNote(events, steps) {
  const used = steps.map(s => events.find(e => e.event === s.event));
  if (used.every(e => e.measured === 'own')) return 'The time comes from the pauses between your own ratings.';
  if (used.every(e => e.measured === 'guess')) return `The time is a guess of ${Math.round(used[0].seconds)} seconds a case. After a few reviews the app uses your own pace.`;
  return 'The time is rough. For some events there are not enough reviews yet to know your pace there.';
}

function start(events) {
  const touched = events.some(e => e.touched);
  if (!touched) return '<p>You have not started any cases yet, so nothing can be due. Open the study plan of an event, and its cases come back here when it is time to repeat them.</p><p><button class="primary" data-firstplan>Open the study plan</button></p>';
  const off = away(), have = PUZZLES.filter(p => p[2].some(id => { const e = events.find(x => x.event === id); return e && wanted(e).length; }));
  const p = plan(events), due = events.reduce((n, e) => n + e.due.length, 0), reach = events.filter(e => !off.includes(PUZZLES.find(x => x[2].includes(e.event))[0])).reduce((n, e) => n + e.due.length, 0), taken = p.steps.reduce((n, s) => n + s.ids.filter(i => events.find(e => e.event === s.event).due.includes(i)).length, 0);
  const next = events.map(e => e.next_due).filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0];
  const nothing = !due ? `<p><b>Nothing is due.</b> ${next ? `The next case comes due ${new Date(next).toDateString() === new Date().toDateString() ? 'later today' : `on ${new Date(next).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}.` : ''}</p>` : '';
  const extraBox = `<p><label><input type="checkbox" id="dextras" ${extras() ? 'checked' : ''}> ${isMine('333') ? 'Also take the cases I am learning, and the next new ones of the 3x3 plan' : 'Also take the cases I am learning'}</label></p>`;
  if (!have.length) return nothing + extraBox;
  return `${nothing}<h3>What is within reach</h3><div class="picks">${have.map(([id, name]) => `<button class="pick" data-puzzle="${id}" aria-pressed="${!off.includes(id)}">${name}</button>`).join('')}</div>
    <h3>How long</h3><div class="seg" role="group" aria-label="How long">${MINUTES.map(([v, l]) => `<button data-min="${v}" class="${v === minutes() ? 'on' : ''}" aria-pressed="${v === minutes()}">${l}</button>`).join('')}</div>
    ${extraBox}
    ${p.steps.length ? `<div class="panel"><p><b>This round, ${lengthOf(p.seconds)}:</b> ${p.steps.map(s => `<span>${nameOf(s.event)}</span> <span>${count(s.n, s.event === 'pairs' ? 'pair' : 'case', s.event === 'pairs' ? 'pairs' : 'cases')}</span>`).join(', <span>then</span> ')}.</p>
      <p class="muted">${timeNote(events, p.steps)}${taken < reach ? ` ${count(reach - taken)} due ${reach - taken === 1 ? 'waits' : 'wait'} for another time. Cases you are learning or find shaky come first, then the ones that have waited longest.` : ''}${p.steps.some(s => s.event === 'pairs') ? ` Of the letter pairs at most ${PAIRS_AT_ONCE} come in one round.` : ''}</p>
      <p class="row"><button class="primary" id="dgo">Start with ${nameOf(p.steps[0].event)}</button></p></div>` : '<p class="muted">Nothing to practise with what you chose.</p>'}`;
}

function between(events) {
  const i = round.steps.findIndex(s => !s.done), step = round.steps[i];
  const list = round.steps.map(s => `<div class="session-item"><b>${nameOf(s.event)}</b><span class="muted">${s.done ? 'done' : s === step ? `now, ${count(s.ids.length)}` : `after that, ${count(s.ids.length)}`}</span></div>`).join('');
  if (!step) {
    const left = events.filter(e => e.due.length);
    return `<div class="panel"><h2>This round is done</h2><p>${left.length ? `Still due: ${left.map(e => `${nameOf(e.event)} ${e.due.length}`).join(', ')}.` : 'Nothing is due any more.'}</p><p class="row"><button class="primary" id="dend">${left.length ? 'Plan another round' : 'Close the round'}</button></p></div>${list}`;
  }
  const change = i && PUZZLES.find(p => p[2].includes(step.event)) !== PUZZLES.find(p => p[2].includes(round.steps[i - 1].event));
  return `<div class="panel"><h2>${change ? 'Next' : 'Go on with'}: ${nameOf(step.event)}</h2><p class="muted">${count(step.ids.length)}, ${lengthOf(step.n * step.seconds)}.</p>
    <p class="row"><button class="primary" id="dgo">Practise</button><button id="dskip">Skip this event</button><button class="ghost" id="dend">End the round</button></p></div>${list}`;
}

/** A case you already rated in a step you left halfway is not asked again. */
function trim(events) {
  round.steps.forEach(s => {
    if (s.done) return;
    const e = events.find(x => x.event === s.event), still = new Set(e ? wanted(e) : []), was = s.ids.length;
    s.ids = s.ids.filter(i => still.has(i)); s.n -= was - s.ids.length; s.done = !s.ids.length;
  });
}

/** Events in which so many cases wait that looking them through first is quicker. */
const MANY = 15; export const sortable = e => e.due.length >= MANY && !['pairs', 'bld', 'bigbld', 'fmc', 'sets-1lll'].includes(e.event);
const sortHtml = events => { const list = events.filter(sortable);
  return !list.length ? '' : `<div class="panel dsort"><h3>Many cases wait</h3><p>Look them through first. You see each picture once and say whether you still know it. What you still know comes back later, and only the rest stays due.</p>
    <p class="row">${list.map(e => `<button data-sort="${e.event}"><span>${nameOf(e.event)}</span> <span>${count(e.due.length)}</span></button>`).join('')}</p></div>`; };

export async function renderDue(arg = '') {
  const gen = S.gen; watcher?.disconnect();
  if (String(arg).startsWith('sort:')) { round = null; return (await import('./due-sort.js')).renderSort(arg.slice(5)); }
  const recognition = '<button data-type>Type the alg</button><button data-flash>Recognition</button>';
  $('#view').innerHTML = `<div class="page">${head('Reviews', recognition)}</div>`;
  const [{ events }, skills] = await Promise.all([api('/api/due'), dueSkills().catch(() => [])]);
  if (gen !== S.gen) return;
  if (round) trim(events);
  const draw = () => {
    $('#view').innerHTML = `<div class="page">${head('Reviews', recognition)}${round ? between(events) : `<p class="muted">Repeats the cases that are due, from all your events, one after the other.</p>${skills.length ? `<h3>Skills to check</h3>${skillRows(skills)}<p class="muted">You passed these in a lesson. A round or two shows whether they stayed.</p>` : ''}${sortHtml(events)}${start(events)}${rows(events) ? `<h3>By event</h3>${rows(events)}<p class="muted">New cases of the other events are chosen in their study plans.</p>` : ''}`}</div>`;
    wireSkills($('#view'), switchTab);
  };
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('flash' in b.dataset) switchTab('flash');
    else if ('firstplan' in b.dataset) { const first = mine()[0]; first === '333' || !first ? switchTab('plan') : switchTab(first, 'plan'); }
    else if ('type' in b.dataset) switchTab('type');
    else if (b.dataset.puzzle) { const off = away(), id = b.dataset.puzzle; store.setItem('dueAway', (off.includes(id) ? off.filter(x => x !== id) : [...off, id]).join(',')); draw(); $(`[data-puzzle="${id}"]`)?.focus(); }
    else if (b.dataset.min) { store.setItem('dueMinutes', b.dataset.min); draw(); $(`[data-min="${b.dataset.min}"]`)?.focus(); }
    else if (b.dataset.sort) switchTab('due', `sort:${b.dataset.sort}`);
    else if (b.dataset.plan) openPlan(b.dataset.plan);
    else if (b.id === 'dgo') { round ||= plan(events); practise(round.steps.find(s => !s.done)); }
    else if (b.id === 'dskip') { round.steps.find(s => !s.done).done = true; draw(); }
    else if (b.id === 'dend') { round = null; draw(); }
  };
  $('#view').onchange = e => { if (e.target.id === 'dextras') { store.setItem('dueExtras', e.target.checked ? '1' : ''); draw(); $('#dextras')?.focus(); } };
  draw();
}
