// The home view on Today: what is due in your events, and where you left off. It reads the same list as Reviews and uses
// its drills, so there is no second queue.
import { $, esc, S } from './core.js';
import { store } from './store.js';
import { sayNow } from './schemes.js';
import { english } from './lang.js';
import { switchTab } from './app.js';
import { repeat, nameOf, sortable } from './due.js';
import { on5only, only4 } from './progress.js';
import { eventName, isMine, mine } from './myevents.js';
import { STARTS, startOf } from './events.js';
import { dayOf } from './skill-rules.js';
import { openedOf } from './skills.js';
import { skillRows, weekRows, wireSkills } from './skills.js';
import { IDS, weekPlan } from './comp-week-rules.js';
import { EVENTS } from './round-rules.js';

const AT_ONCE = 10;
/** The menu group an entry of /api/due belongs to. */
const groupOf = event => event === '333' || event.startsWith('sets-') ? '333' : event === 'pairs' ? 'bld' : event === 'bigbld' ? (isMine('fivebld') ? 'fivebld' : 'fourbld') : event;
/** What is due, without the cases a 4x4 does not have when that is the one you picked. */
const dueOf = e => e.event === 'bigbld' && only4() ? { ...e, due: e.due.filter(i => !on5only(i)), unasked: (e.unasked || []).filter(i => !on5only(i)) } : e;
const TIMER = { '3x3': '333', oll: '333', pll: '333', ll: '333', f2l: '333', '3x3-oh': 'oh', '2x2': 'two', '4x4': 'four', '5x5': 'five', '6x6': 'six', '7x7': 'seven', '3bld': 'bld', '4bld': 'fourbld', '5bld': 'fivebld', megaminx: 'mega', square1: 'sq', ...Object.fromEntries(['coll', 'zbll', 'hls', 'cmll', 'own', 'easycross', 'lsll', 'corners', 'edges', 'rug', 'lse'].map(k => [k, '333'])), ...Object.fromEntries(['ortega', 'cll', 'eg1', 'eg2', 'leg1'].map(k => [`2x2-${k}`, 'two'])), 'pyra-l4e': 'pyra', 'square1-ori': 'sq', 'square1-layer': 'sq', '4x4-edges': 'four', '4x4-three': 'four', '4x4-ll': 'four' };
/** The "go on" entries of /api/suggest that are in your events. */
export const mineLeft = l => isMine(l.type === 'fmc' ? 'fmc' : l.type === 'mbld' ? 'mbld' : TIMER[l.event] || l.event);

// ---------- where you left off ----------
const kindOf = (tab, arg) => (tab === 'lessons' && arg && arg !== 'route' && arg !== 'atlas') || /^(lesson|example):/.test(String(arg)) ? 'Lesson'
  : ['oll', 'pll', 'f2l'].includes(tab) || arg === 'library' || (tab === 'sets' && /^(pack|case):/.test(String(arg))) ? 'Library' : null;
const read = kind => { try { const x = JSON.parse(store.getItem(`left${kind}`) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
/** Called by switchTab: keeps the last lesson and library page of each event, under the title of the page. */
let visits = 0;
export function noteVisit(tab, arg, done) {
  const visit = ++visits, kind = kindOf(tab, arg); if (!kind) return;
  const group = ['oll', 'pll', 'f2l', 'lessons', 'sets', 'roux'].includes(tab) ? '333' : tab;
  const to = kind === 'Library' && String(arg).startsWith('case:') && tab !== 'sets' ? 'library' : arg ?? null;
  Promise.resolve(done).then(() => new Promise(r => setTimeout(r, 0))).then(() => {
    const h = $('#view h1'), title = h && english(h).trim();     // in English, whatever the page is shown in: Today translates it again
    if (visit !== visits || S.tab !== tab || !title) return;     // not S.gen: that moves on while the code of a page is still on its way
    store.setItem(`left${kind}`, JSON.stringify([{ g: group, tab, arg: to, title }, ...read(kind).filter(x => x.g !== group)].slice(0, 20)));
  }).catch(() => {});                                          // the page says itself that it could not load
}
export const lastOf = kind => read(kind).find(x => isMine(x.g));

// ---------- where the app opens ----------
/** '' is Today, 'last' the page you left, 'library' the case library. */
export const startPage = () => ['last', 'library'].includes(store.getItem('startPage')) ? store.getItem('startPage') : '';
export function noteLast(tab, arg) {
  if (startPage() === 'last' && tab !== 'settings' && (arg === undefined || typeof arg === 'string')) store.setItem('lastPage', JSON.stringify([tab, arg ?? null]));
}
/** The page to open with, as arguments of switchTab. A page named in the address ('#two/library') wins.
 *  `reps` says whether you have reviewed anything, `known` whether a tab exists. */
export function startTarget(hash, reps, known) {
  const [named, ...rest] = String(hash || '').replace(/^#/, '').split('/');
  if (named && known(named)) return [named, rest.length ? rest.join('/') : undefined];
  const first = mine()[0];
  if (startPage() === 'library') return isMine('333') ? ['oll'] : first === 'mbld' ? ['session'] : [first, 'library'];
  if (startPage() === 'last') {
    try { const [tab, arg] = JSON.parse(store.getItem('lastPage')); if (known(tab) && (isMine('333') || tab !== 'oll')) return [tab, arg ?? undefined]; } catch { /* nothing left yet */ }
  }
  // someone who cannot solve it yet and has not begun goes to the first lesson
  if (isMine('333')) return store.getItem('level') === 'new' && !reps && !store.getItem('routeDone') && !store.getItem('routeSolve') ? ['lessons', 'route'] : ['session'];
  return startOf(first) === 'new' && !openedOf(first).length ? [first, `lesson:${STARTS[first].levels[0][3]}`] : ['session'];
}

/** A page title that already says its event is not told twice. */
const titled = (event, title) => title.toLowerCase().startsWith(event.toLowerCase()) ? title : `${event}: ${title}`;

// ---------- cases you ticked as known and were never asked ----------
const DAY = 864e5, FEW = 3;
const putOff = () => +store.getItem('unaskedOff') > Date.now();
function unaskedHtml(events) {
  const list = putOff() ? [] : events.map(dueOf).filter(e => e.event !== 'pairs' && (e.unasked || []).length >= FEW && isMine(groupOf(e.event)));
  return !list.length ? '' : `<h3>Do you still know them?</h3><p class="muted">You marked these cases as known, and the app has not asked you about them yet. One you have forgotten comes back into your reviews at once.</p>${list.map(e => `<div class="session-item"><b>${esc(nameOf(e.event))}</b><span class="muted">${e.unasked.length} cases</span><div class="grow"></div>
    <button class="sm" data-unasked="${esc(e.event)}">${e.unasked.length > AT_ONCE ? `Check ${AT_ONCE} of them` : 'Check them'}</button></div>`).join('')}<p><button class="ghost sm" data-unaskedoff>Not for two weeks</button></p>`;
}

// ---------- the competition you entered a date for ----------
export const compNow = (today = new Date().toLocaleDateString('en-CA')) => {
  let cfg; try { cfg = JSON.parse(store.getItem('compWeek') || '{}') || {}; } catch { cfg = {}; }
  let done; try { done = JSON.parse(store.getItem('compWeekDone') || '{}') || {}; } catch { done = {}; }
  const ticked = done.date === cfg.date && Array.isArray(done.ids) ? done.ids : [];
  const plan = typeof cfg.date === 'string' && cfg.date ? weekPlan({ date: cfg.date, today, events: Array.isArray(cfg.events) ? cfg.events : [], ticked }) : null, now = plan?.status === 'now' && plan.days.find(d => d.today);
  return now ? { ...now, ticked, events: Array.isArray(cfg.events) ? cfg.events : [] } : null;
};
/** The event of the round or attempt that the list has for today and that is not ticked yet: `first` if it is among them. */
export function roundToday(now, first) {
  const todo = now.tasks.filter(t => !now.ticked.includes(t.id)).map(t => /\.[rm]\.(.+)$/.exec(t.id)?.[1]).filter(Boolean);
  return todo.find(e => e === first) || todo.find(e => EVENTS[e]) || todo[0];
}
/** The first three of the two weeks after a break: their plan says that nothing new comes. */
function calm() { try { const r = JSON.parse(store.getItem('stuck:333')); return r?.id === 'away' && dayOf(Date.now()) - r.day < 3; } catch { return false; } }
/** For /api/suggest: in the week before a competition, and right after a break, it has no new cases for you. */
export function compQuery(today = new Date().toLocaleDateString('en-CA')) {
  const now = compNow(today); if (!now || now.left < 0) return calm() ? '?calm=true' : '';
  const today3 = roundToday(now, '3x3'), event = today3 || now.events.includes('3x3') && '3x3' || IDS.find(e => now.events.includes(e) && EVENTS[e]) || IDS.find(e => now.events.includes(e));
  return event ? `?days=${now.left}&event=${event}${now.left > 1 && !today3 ? '&rounds=false' : ''}` : '';
}
function compHtml(today = new Date().toLocaleDateString('en-CA')) {
  const now = compNow(today);
  if (!now) return '';
  const say = now.left > 1 ? `${now.left} days to your competition` : now.left === 1 ? 'Your competition is tomorrow' : now.left === 0 ? 'Competition day' : 'The day after your competition';
  return `<h3>Competition week</h3><div class="session-item"><b>${say}</b><span class="muted">${now.tasks.length} ${now.tasks.length === 1 ? 'thing' : 'things'} on the list for today</span><div class="grow"></div><button class="sm" data-comp>Open the list</button></div>`;
}

/** @param events the list of /api/due @param sessions the rows of the sessions you can go on with, as Today draws them */
export function homeHtml(events, sessions, skills = [], weeks = []) {
  const at = id => mine().indexOf(groupOf(id));
  const due = events.map(dueOf).filter(e => e.due.length && isMine(groupOf(e.event))).sort((a, b) => at(a.event) - at(b.event));
  const rows = due.map(e => `<div class="session-item"><b>${esc(nameOf(e.event))}</b><span class="muted">${e.due.length} ${e.event === 'pairs' ? (e.due.length === 1 ? 'pair' : 'pairs') : e.due.length === 1 ? 'case' : 'cases'} due</span><div class="grow"></div>
    ${sortable(e) ? `<button class="ghost sm" data-look="${esc(e.event)}">Look them through</button>` : ''}<button class="sm" data-repeat="${esc(e.event)}">${e.due.length > AT_ONCE ? `Repeat ${AT_ONCE} of them` : e.due.length === 1 ? 'Repeat it' : 'Repeat them'}</button></div>`).join('');
  const last = ['Lesson', 'Library'].map(kind => [kind, lastOf(kind)]).filter(x => x[1]).map(([kind, x]) => `<div class="session-item"><b>${kind === 'Lesson' ? 'Last lesson' : 'Last library page'}</b><span class="muted">${esc(titled(eventName(x.g), sayNow(x.g, x.title)))}</span><div class="grow"></div><button class="sm" data-resume="${kind}">Open</button></div>`).join('');
  return `<section class="home">${compHtml()}${weeks.length ? `<h3>Your two weeks</h3>${weekRows(weeks)}` : ''}<h3>Due in your events</h3>${skillRows(skills.filter(s => isMine(s.event))) + rows || '<p class="muted">Nothing is due. Cases from a study plan, and skills from a lesson, come back here when it is time to repeat them.</p>'}
    ${unaskedHtml(events)}${last || sessions ? `<h3>Where you left off</h3>${last}${sessions}` : ''}</section>`;
}
export function wireHome(root, events) {
  wireSkills(root, switchTab);
  root.querySelectorAll('[data-repeat]').forEach(b => { b.onclick = () => { const e = dueOf(events.find(x => x.event === b.dataset.repeat)); repeat(e.event, e.due.slice(0, AT_ONCE), e.due, ['Back to Today', () => switchTab('session')]); }; });
  root.querySelectorAll('[data-look]').forEach(b => { b.onclick = () => switchTab('due', `sort:${b.dataset.look}`); });
  root.querySelectorAll('[data-unasked]').forEach(b => { b.onclick = () => { const e = dueOf(events.find(x => x.event === b.dataset.unasked)); repeat(e.event, e.unasked.slice(0, AT_ONCE), [], ['Back to Today', () => switchTab('session')]); }; });
  root.querySelector('[data-unaskedoff]')?.addEventListener('click', () => { store.setItem('unaskedOff', String(Date.now() + 14 * DAY)); switchTab('session'); });
  root.querySelector('[data-comp]')?.addEventListener('click', () => switchTab('compweek'));
  root.querySelectorAll('[data-resume]').forEach(b => { b.onclick = () => { const x = lastOf(b.dataset.resume); switchTab(x.tab, x.arg ?? undefined); }; });
}
