// Today for someone without the 3x3 in their events: the next lesson and the next cases of the first event they chose.
import { $, esc, api, S, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { beginFromTimer, nextLesson, startOf } from './events.js';
import { eventName, mine } from './myevents.js';
import { PLANS } from './event-plan.js';
import { compNow, homeHtml, wireHome } from './home.js';
import { EVENTS } from './round-rules.js';
import { dueSkills, runningWeeks, hasSkills, openedOf, settled, skillLessons } from './skills.js';

/** The event of /api/timer that goes with a menu group. Fewest moves and multi-blind have none. */
export const TIMER_OF = { oh: '3x3-oh', two: '2x2', four: '4x4', five: '5x5', six: '6x6', seven: '7x7', pyra: 'pyra', skewb: 'skewb', mega: 'megaminx', sq: 'square1', fto: 'fto', bld: '3bld', fourbld: '4bld', fivebld: '5bld' };
/** The timer event of the first of your events that has one, or undefined. */
export const timerOf = () => TIMER_OF[mine().find(e => TIMER_OF[e])];
const BIG = ['four', 'five', 'six', 'seven'];
// Where each event keeps its lessons, and its cases and plan. Blindfolded and fewest moves plans are built by their own pages.
const MODULES = { oh: ['oh-text', 'oh-plan', 'oh-data', 'OH'], two: ['two-text', 'two-plan', 'two-data', 'S2'], pyra: ['pyra-text', 'pyra-plan', 'pyra-data', 'SP'],
  skewb: ['skewb-text', 'skewb-plan', 'skewb-data', 'SK'], mega: ['mega-text', 'mega-plan', 'mega-data', 'MG'], sq: ['sq-text', 'sq-plan', 'sq-data', 'SQ'], fto: ['fto-text', 'fto-plan', 'fto-data', 'FT'],
  bld: ['bld-text'], mbld: ['mbld-text'], fmc: ['fmc-text'], fourbld: ['bigbld-text'], fivebld: ['bigbld-text'] };

async function lessonsOf(event) {
  if (BIG.includes(event)) return (await import('./big-text.js')).LESSONS[event];
  const list = (await import(`./${MODULES[event][0]}.js`)).LESSONS;
  if (event === 'oh') { const { forHand } = await import('./oh-data.js'); return list.map(forHand); }          // in the words of your hand
  return event === 'fourbld' || event === 'fivebld' ? list[event] : list;
}
export async function planFor(event) {
  if (BIG.includes(event)) {
    const [{ BIG: all }, { planFor: make }] = await Promise.all([import('./big-data.js'), import('./big-plan.js')]);
    await all[event].D.load(); return make(event);
  }
  const [, plan, data, name] = MODULES[event];
  if (!plan) return null;
  const [m] = await Promise.all([import(`./${data}.js`), import(`./${plan}.js`)]);
  await m[name].load(); return PLANS[event];
}

/** The next lesson of each of your other events, so that the page is not about the first one alone. */
async function others(events = mine().slice(1, 7)) {
  const list = await Promise.all(events.map(async event => {
    try {
      const [lessons, barred] = await Promise.all([lessonsOf(event), hasSkills(event) ? skillLessons(event) : [], beginFromTimer(event, openedOf(event))]), opened = openedOf(event);
      const seen = id => hasSkills(event) ? settled(event, barred.find(l => l.id === id) || { id }, x => opened.includes(x)) : opened.includes(id);
      const next = ['mbld', 'fourbld', 'fivebld'].includes(event) ? lessons.find(l => !seen(l.id)) : nextLesson(event, lessons, seen);
      return next && { event, next, at: lessons.indexOf(next) + 1 };
    } catch { return null; }
  }));
  return list.filter(Boolean);
}

const othersHtml = list => list.length ? `<h3>Your other events</h3>${list.map(m => `<div class="session-item"><b>${esc(eventName(m.event))}</b><span class="muted">Next lesson: ${m.at}. ${esc(m.next.title)}</span><div class="grow"></div><button class="sm" data-other="${m.event}">Open lesson</button></div>`).join('')}` : '';
const wireOthers = (view, list) => view.querySelectorAll('[data-other]').forEach(b => { b.onclick = () => switchTab(b.dataset.other, `lesson:${list.find(m => m.event === b.dataset.other).next.id}`); });
/** On the page of the 3x3: the events you are new to, with their next lesson. */
export async function newEvents(host) {
  const list = await others(mine().filter(e => e !== '333' && startOf(e) === 'new').slice(0, 6)); if (!host.isConnected) return;
  host.innerHTML = othersHtml(list); wireOthers(host, list);
}

export async function renderEventToday(sessions, left) {
  const gen = S.gen, event = mine()[0];
  const [{ events }, today, lessons, plan, skills, barred, weeks, more] = await Promise.all([api('/api/due'), api('/api/today'), lessonsOf(event), planFor(event), dueSkills().catch(() => []), hasSkills(event) ? skillLessons(event) : [], runningWeeks().catch(() => []), others(), beginFromTimer(event, openedOf(event))]);
  if (gen !== S.gen) return;
  const opened = openedOf(event), seen = id => hasSkills(event) ? settled(event, barred.find(l => l.id === id) || { id }, x => opened.includes(x)) : opened.includes(id);
  const next = event === 'mbld' || event === 'fourbld' || event === 'fivebld' ? lessons.find(l => !seen(l.id)) : nextLesson(event, lessons, seen);
  const comp = compNow(), near = comp && comp.left >= 0, entered = near && (comp.events.find(e => EVENTS[e]) || comp.events.find(e => e === 'mbld' || e === 'fmc'));                      // before a competition: rounds in place of new cases
  const work = plan ? plan.now() : null, ids = !work ? [] : near ? [...new Set([...work.due, ...work.learning])] : work.work, fresh = startOf(event) === 'new';
  const names = ids.slice(0, 8).map(plan?.name || String).join(', ') + (ids.length > 8 ? ` and ${ids.length - 8} more` : '');
  const lesson = `<div class="panel along"><div><b>${next ? `Next lesson: ${lessons.indexOf(next) + 1}. ${esc(next.title)}` : hasSkills(event) ? 'You have passed every lesson' : 'You have opened every lesson'}</b><p class="muted">${next ? esc(next.goal || next.about || '') : 'They are all there to read again.'}</p></div>
    <button class="${next && (fresh || !ids.length) ? 'primary' : ''}" data-lesson="${next ? esc(next.id) : ''}">${next ? 'Open lesson' : 'Lessons'}</button></div>`;
  const round = near && comp.left > 1 && entered ? `<div class="panel along"><div><b>${EVENTS[entered] ? 'Do a round by competition rules' : 'Do an attempt by competition rules'}</b><p class="muted">Your competition is in ${comp.left} days. Until then there is no new alg here: make the ones you know solid.${fresh ? '' : ' The lessons wait in the menu.'}</p></div><button class="${fresh ? '' : 'primary'}" data-round>${EVENTS[entered] ? 'Open a round' : 'Start'}</button></div>` : '';
  const cases = !plan ? `<p><button class="ghost" data-plan>Open the study plan</button></p>` : `<div class="panel along"><div><b>${ids.length ? 'Next cases' : 'No case is waiting'}</b><p class="muted">${esc(ids.length ? names : 'Every case you know comes back when it is time to repeat it.')}</p></div>
    ${ids.length ? `<button class="${fresh && next || round ? '' : 'primary'}" data-cases>Practise these</button>` : ''}<button class="ghost" data-plan>Study plan</button></div>`;
  const timer = TIMER_OF[event], along = more.filter(m => !near || startOf(m.event) === 'new');
  $('#view').innerHTML = `<div class="page today">${head('Today', timer ? '<button id="totimer">Timer</button>' : '')}<p class="muted" id="newsline" hidden></p><div data-tour="today"><h2>${esc(eventName(event))}</h2>${round}${near && !fresh ? '' : lesson}${cases}</div>
    ${othersHtml(along)}
    ${homeHtml(events, sessions, skills, weeks)}<p class="muted tend">${today.reviews_today} ${today.reviews_today === 1 ? 'review' : 'reviews'} done today.</p></div>`;
  import('./news.js').then(m => m.newsLine($('#newsline'), false)).catch(() => {});
  const view = $('#view');
  wireOthers(view, more);
  const toLesson = view.querySelector('[data-lesson]'); if (toLesson) toLesson.onclick = () => switchTab(event, next ? `lesson:${next.id}` : event === 'bld' ? 'course' : 'lessons');
  const planButton = view.querySelector('[data-plan]'); if (planButton) planButton.onclick = () => switchTab(event, 'plan');
  const go = view.querySelector('[data-cases]'); if (go) go.onclick = () => plan.practise(ids);
  const toRound = view.querySelector('[data-round]');
  if (toRound) toRound.onclick = () => { if (!EVENTS[entered]) return switchTab(entered, entered === 'mbld' ? 'attempt' : 'attempts'); let cfg = {}; try { cfg = JSON.parse(store.getItem('roundCfg')) || {}; } catch { /* as if none was kept */ } store.setItem('roundCfg', JSON.stringify({ ...cfg, event: entered })); switchTab('round'); };
  if (timer) $('#totimer').onclick = () => switchTab('timer', timer);
  wireHome(view, events); left();
}
