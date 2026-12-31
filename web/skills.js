// The rounds you have done, kept by the server, and what they say about each skill. The rules are in skill-rules.js.
import { esc, api, post, put, toast } from './core.js';
import { stateOf } from './skill-rules.js';
import { isDone } from './lesson-parts.js';
import { store } from './store.js';

/** Events whose lessons end in rounds: where the lessons are, and where a lesson opens. */
const never = async () => () => false, course = (tab, name, file = tab) => ({ tab, name, blocked: never,
  load: async () => { const C = (await import(`./${file}-course.js`)).courseOf(tab); return { course: C, LESSONS: C.lessons.map(l => C.rounds[l.id] ? { ...l, bar: C.rounds[l.id].bar || {} } : l) }; } });
const COURSES = { bld: { load: () => import('./bld-text.js'), tab: 'bld', name: 'Blindfolded',
  // some rounds need a certain setup of yours: true when this one cannot be done now
  blocked: async () => { const [{ bldContext }, { ROUNDS }] = await Promise.all([import('./bld.js'), import('./bld-rounds.js')]), ctx = await bldContext(); return l => !!ROUNDS[l.id]?.not?.(ctx); } },
  333: { ...course('333', '3x3', 'start'), tab: 'lessons' }, two: course('two', '2x2'), pyra: course('pyra', 'Pyraminx'), skewb: course('skewb', 'Skewb'), mega: course('mega', 'Megaminx'), sq: course('sq', 'Square-1'), fto: course('fto', 'FTO'),
  four: course('four', '4x4', 'big'), five: course('five', '5x5', 'big'), six: course('six', '6x6', 'big'), seven: course('seven', '7x7', 'big'), oh: course('oh', 'One-handed'), roux: course('roux', 'Roux'),
  fourbld: course('fourbld', '4x4 blindfolded', 'bigbld'), fivebld: course('fivebld', '5x5 blindfolded', 'bigbld'), mbld: course('mbld', 'Multi-blind', 'mbld'), fmc: course('fmc', 'Fewest moves') };
export const hasSkills = event => event in COURSES;
/** The lessons of an event, each with its bar. */
export const skillLessons = async event => (await COURSES[event].load()).LESSONS;

const kept = new Map();                                       // event -> { skill: rounds }
const bySkill = rows => rows.reduce((all, r) => { (all[r.skill] ||= []).push(r); return all; }, {});
export async function loadTries(event) { const all = bySkill(await api('/api/tries?event=' + event)); kept.set(event, all); return all; }
export const triesOf = (event, skill) => kept.get(event)?.[skill] || [];
export const stateFor = (event, l) => stateOf(triesOf(event, l.id), l.bar);

/** Keeps one round. The page goes on either way; a round that could not be saved is said once. */
export async function record(event, skill, { ok, slip = '', ms = null }) {
  const row = { event, skill, ok, slip: slip || '', ms: ms > 0 ? ms : null, ts: new Date().toISOString() };
  const all = kept.get(event) || {}; kept.set(event, all); (all[skill] ||= []).push(row);
  try { row.id = (await post('/api/tries', { event, skill, ok, slip: row.slip, ms: row.ms })).id; } catch (e) { toast(`This round was not saved: ${e.message}`); }
  return row;
}
/** What went wrong is sometimes found after the round. */
export async function correct(row, slip) { row.slip = slip; if (row.id) await put(`/api/tries/${row.id}`, { slip }).catch(() => {}); }

/** The ids of the lessons you have opened. */
export function openedOf(event) {
  if (event === 'bld' || event === 'mbld') { try { return Object.keys(JSON.parse(store.getItem(`${event}Course`) || '{}')); } catch { return []; } }
  return (store.getItem(`${event}Opened`) || '').split(',').filter(Boolean);
}
/** Lessons read before they had rounds stay behind you: the lists are kept once, when a version with rounds starts for the first time. */
export function keepReadBefore() {
  if (store.getItem('readBefore') === null) store.setItem('readBefore', JSON.stringify(Object.fromEntries(Object.keys(COURSES).map(e => [e, openedOf(e)]).filter(x => x[1].length))));
}
const readBefore = (event, id) => { try { return !!JSON.parse(store.getItem('readBefore') || '{}')[event]?.includes(id); } catch { return false; } };
/** Passed, or ticked by you as known. A lesson without rounds is done once you have opened it, and so is one you read before it had any, until a round goes wrong. */
export const settled = (event, l, opened) => isDone(event, l.id) || (l.bar ? stateFor(event, l).passed || readBefore(event, l.id) && triesOf(event, l.id).every(t => t.ok) : opened(l.id));
/** Time for a check. What you ticked as known is left alone. */
export const comesBack = (event, l) => !!l.bar && !isDone(event, l.id) && stateFor(event, l).isDue;
export const inDays = n => n === 1 ? 'tomorrow' : `in ${n} days`;

/** Lines for the skills that come back, for Reviews and Today; `wireSkills` opens the rounds of one. */
export const skillRows = list => list.map(s => `<div class="session-item"><b>${esc(s.title)}</b><span class="muted">${esc(s.name)}, a short check</span><div class="grow"></div><button class="sm" data-skill="${s.tab}|${s.id}">Check it</button></div>`).join('');
export const wireSkills = (root, go) => { root.querySelectorAll('[data-week]').forEach(b => { b.onclick = () => go(...JSON.parse(b.dataset.week)); }); return root.querySelectorAll('[data-skill]').forEach(b => { b.onclick = () => { const [tab, id] = b.dataset.skill.split('|'); go(tab, `lesson:${id}`); }; }); };

/** The two weeks from the pages "Stuck?" that are running, for Today: [{ event, name, tab, title, day, days, over, what, button }]. */
export async function runningWeeks(events = Object.keys(COURSES)) {
  const mineOf = events.filter(e => hasSkills(e) && store.getItem(`stuck:${e}`)); if (!mineOf.length) return [];
  const { twoWeeks } = await import('./stuck.js');
  return (await Promise.all(mineOf.map(async e => {
    const own = e === 'bld' ? (await import('./bld-stuck.js')).STUCK : (await COURSES[e].load()).course.stuck, x = twoWeeks(e, own);
    return x && { ...x, name: COURSES[e].name, tab: COURSES[e].tab };
  }))).filter(Boolean);
}
export const weekRows = list => list.map(x => `<div class="panel along week"><div><b>${esc(x.title)}</b><p class="muted">${esc(x.name)}, ${x.over ? 'the two weeks are over' : `day ${x.day} of ${x.days}`}</p>${x.over ? '' : `<p>${esc(x.what)}</p>`}</div>${x.over ? '' : `<button class="sm" data-week="${esc(JSON.stringify(x.button.to))}">${esc(x.button.words)}</button>`}<button class="sm ghost" data-week="${esc(JSON.stringify([x.tab, 'stuck']))}">${x.over ? 'See what changed' : 'The whole plan'}</button></div>`).join('');

/** Every skill that comes back today: [{ event, name, tab, id, title }]. */
export async function dueSkills(events = Object.keys(COURSES)) {
  const out = [], tried = await api('/api/tries/events'), mineOf = events.filter(e => hasSkills(e) && tried.includes(e)), all = await Promise.all(mineOf.map(event => api(`/api/tries?event=${event}`)));
  for (const [i, event] of mineOf.entries()) {
    const mine = all[i]; if (!mine.length) continue;
    kept.set(event, bySkill(mine));
    const { LESSONS } = await COURSES[event].load();
    const due = LESSONS.filter(l => comesBack(event, l)); if (!due.length) continue;
    const blocked = await COURSES[event].blocked();
    due.filter(l => !blocked(l)).forEach(l => out.push({ event, name: COURSES[event].name, tab: COURSES[event].tab, id: l.id, title: l.title }));
  }
  return out;
}
