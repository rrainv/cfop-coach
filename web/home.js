// The home view on Today: what is due in your events, and where you left off. It reads the same list as Reviews and uses
// its drills, so there is no second queue.
import { $, esc, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { repeat, nameOf } from './due.js';
import { on5only, only4 } from './progress.js';
import { eventName, isMine, mine } from './myevents.js';

const AT_ONCE = 10;
/** The menu group an entry of /api/due belongs to. */
const groupOf = event => event === '333' || event.startsWith('sets-') ? '333' : event === 'pairs' ? 'bld' : event === 'bigbld' ? (isMine('fivebld') ? 'fivebld' : 'fourbld') : event;
/** What is due, without the cases a 4x4 does not have when that is the one you picked. */
const dueOf = e => e.event === 'bigbld' && only4() ? { ...e, due: e.due.filter(i => !on5only(i)) } : e;
const TIMER = { '3x3': '333', oll: '333', pll: '333', ll: '333', f2l: '333', '3x3-oh': 'oh', '2x2': 'two', '4x4': 'four', '5x5': 'five', '6x6': 'six', '7x7': 'seven', '3bld': 'bld', '4bld': 'fourbld', '5bld': 'fivebld', megaminx: 'mega', square1: 'sq' };
/** The "go on" entries of /api/suggest that are in your events. */
export const mineLeft = l => isMine(l.type === 'fmc' ? 'fmc' : l.type === 'mbld' ? 'mbld' : TIMER[l.event] || l.event);

// ---------- where you left off ----------
const kindOf = (tab, arg) => (tab === 'lessons' && arg && arg !== 'route') || String(arg).startsWith('lesson:') ? 'Lesson'
  : ['oll', 'pll', 'f2l'].includes(tab) || arg === 'library' || (tab === 'sets' && /^(pack|case):/.test(String(arg))) ? 'Library' : null;
const read = kind => { try { const x = JSON.parse(store.getItem(`left${kind}`) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
/** Called by switchTab: keeps the last lesson and library page of each event, under the title the page shows. */
export function noteVisit(tab, arg, done) {
  const kind = kindOf(tab, arg); if (!kind) return;
  const group = ['oll', 'pll', 'f2l', 'lessons', 'sets', 'roux'].includes(tab) ? '333' : tab, gen = S.gen;
  const to = kind === 'Library' && String(arg).startsWith('case:') && tab !== 'sets' ? 'library' : arg ?? null;
  Promise.resolve(done).then(() => new Promise(r => setTimeout(r, 0))).then(() => {
    const title = $('#view h1')?.textContent?.trim();
    if (gen !== S.gen || S.tab !== tab || !title) return;
    store.setItem(`left${kind}`, JSON.stringify([{ g: group, tab, arg: to, title }, ...read(kind).filter(x => x.g !== group)].slice(0, 20)));
  }).catch(() => {});                                          // the page says itself that it could not load
}
export const lastOf = kind => read(kind).find(x => isMine(x.g));

/** @param events the list of /api/due @param sessions the rows of the sessions you can go on with, as Today draws them */
export function homeHtml(events, sessions) {
  const at = id => mine().indexOf(groupOf(id));
  const due = events.map(dueOf).filter(e => e.due.length && isMine(groupOf(e.event))).sort((a, b) => at(a.event) - at(b.event));
  const rows = due.map(e => `<div class="session-item"><b>${esc(nameOf(e.event))}</b><span class="muted">${e.due.length} ${e.event === 'pairs' ? (e.due.length === 1 ? 'pair' : 'pairs') : e.due.length === 1 ? 'case' : 'cases'} due</span><div class="grow"></div>
    <button class="sm" data-repeat="${esc(e.event)}">${e.due.length > AT_ONCE ? `Repeat ${AT_ONCE} of them` : e.due.length === 1 ? 'Repeat it' : 'Repeat them'}</button></div>`).join('');
  const last = ['Lesson', 'Library'].map(kind => [kind, lastOf(kind)]).filter(x => x[1]).map(([kind, x]) => `<div class="session-item"><b>${kind === 'Lesson' ? 'Last lesson' : 'Last library page'}</b><span class="muted">${esc(eventName(x.g))}: ${esc(x.title)}</span><div class="grow"></div><button class="sm" data-resume="${kind}">Open</button></div>`).join('');
  return `<section class="home"><h3>Due in your events</h3>${rows || '<p class="muted">Nothing is due. Cases you learn in a study plan come back here when it is time to repeat them.</p>'}
    ${last || sessions ? `<h3>Where you left off</h3>${last}${sessions}` : ''}</section>`;
}
export function wireHome(root, events) {
  root.querySelectorAll('[data-repeat]').forEach(b => { b.onclick = () => { const e = dueOf(events.find(x => x.event === b.dataset.repeat)); repeat(e.event, e.due.slice(0, AT_ONCE), e.due, ['Back to Today', () => switchTab('session')]); }; });
  root.querySelectorAll('[data-resume]').forEach(b => { b.onclick = () => { const x = lastOf(b.dataset.resume); switchTab(x.tab, x.arg ?? undefined); }; });
}
