// "Bring your solves": the solves of another timer app, from its export file. The reading is in app/cstimer.py and app/other_timers.py.
import { esc, api, post, toast, S, chooseSession } from './core.js';
import { store } from './store.js';
import { ask } from './dialog.js';
import { EVENTS } from './solve-list.js';
import { LABEL } from './timer-events.js';

/** [app, how to get its file] */
const FROM = [
  ['csTimer', 'Press Export, then Export to file.'],
  ['Twisty Timer', 'Open its menu, choose Export/Import, then Export and For backup. Send the file from your phone to this computer.'],
  ['CubeDesk', 'Open Settings, then Data. Choose Export data, then CubeDesk backup.'],
  ['Acubemy', 'Save your solves there as CSV or as JSON.'],
  ['Any other', 'A text file with one time in each line works too. The scramble may stand behind the time.'],
];
const chooseFile = () => new Promise(resolve => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,.txt,.csv';
  i.onchange = () => resolve(i.files[0] || null); i.oncancel = () => resolve(null); i.click();
});
/** Where you go on with them: [page, what it opens]. The timer has no scrambles for a puzzle the app does not know, such as Clock. */
export const goOnAt = ({ event, session }) => Object.hasOwn(LABEL, event) ? ['timer', event] : ['solves', { event, session }];
/** What came in, most first: one line for each session. */
export const broughtHtml = r => {
  const rows = r.imported.filter(x => x.count).sort((a, b) => b.count - a.count), n = rows.reduce((s, x) => s + x.count, 0);
  return `<p>${n} new ${n === 1 ? 'solve' : 'solves'}.${r.skipped ? ` ${r.skipped} were here already.` : ''}</p>${r.trash ? `<p>${r.trash} of them ${r.trash === 1 ? 'is' : 'are'} in the trash. You can take them back in the list of all solves.</p>` : ''}${rows.length ? `<table class="table">${rows.slice(0, 12).map(x => `<tr><td>${esc(EVENTS[x.event] || x.event)}</td><td data-raw>${esc(x.session)}</td><td>${x.count}</td></tr>`).join('')}</table>` : ''}
    ${rows.length > 12 ? `<p>And ${rows.length - 12} more ${rows.length === 13 ? 'session' : 'sessions'}.</p>` : ''}`;
};
/** In every event that came in, the timer stands on the session with your solves, unless the one it stands on has some already. */
async function goThere(rows) {
  for (const event of new Set(rows.map(x => x.event).filter(e => Object.hasOwn(LABEL, e)))) {
    const now = S.timerSession?.[event] || 'main', { sessions } = await api(`/api/sessions?event=${encodeURIComponent(event)}`);
    if (sessions.some(x => x.name === now && x.count)) continue;
    chooseSession(event, rows.filter(x => x.event === event).sort((a, b) => b.count - a.count)[0].session);
  }
  store.setItem('timerSession', JSON.stringify(Object.fromEntries(Object.entries(S.timerSession || {}).filter(([, n]) => n && n !== 'main' && n !== 'warm-up'))));
}
/** Asks for a file and brings it in. `event` is for a plain list, which does not say its event. Gives the session with the most
 *  new solves, or null when nothing new came in. */
export async function bringSolves(event) {
  const go = await ask({ title: 'Bring your solves', body: `<p>From another timer, with their dates and scrambles. Nothing you have here changes, and the same file twice adds nothing.</p>
    <dl class="bring">${FROM.map(([a, how]) => `<dt>${a}</dt><dd>${how}</dd>`).join('')}</dl><p>A plain list goes to this event: <b>${esc(EVENTS[event] || event)}</b></p>`,
  actions: [{ label: 'Choose the file', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
  const file = go && await chooseFile(); if (!file) return null;
  try {
    const text = await file.text(); let data = text; try { data = JSON.parse(text); } catch { /* a list or a table */ }
    const plain = !data || typeof data !== 'object';
    const r = await post('/api/import/cstimer', { data, event: plain ? event : undefined, session: plain ? file.name.replace(/\.\w+$/, '') : undefined });
    await goThere(r.imported.filter(x => x.count)).catch(() => {});
    await ask({ title: 'Your solves are here', body: broughtHtml(r), actions: [{ label: 'OK', value: true, kind: 'primary' }] });
    return r.imported.filter(x => x.count).sort((a, b) => b.count - a.count)[0] || null;
  } catch (err) { toast(`Nothing was brought in: ${err.message}`); return null; }
}
