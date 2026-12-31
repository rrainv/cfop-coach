// The solves of one average, to look at and to copy: times with the ones left out in brackets, and the scrambles.
import { api, toast } from './core.js';
import { esc } from './html.js';
import { ask } from './dialog.js';
import { fmt, solveStr } from './clock-text.js';
import { effective, average, spread } from './solve-stats.js';
import { leftOut, EVENTS } from './solve-list.js';
import { nameOf, readKey } from './own-averages.js';

const day = ts => { const d = new Date(ts); return !ts || isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Plain text, one solve on a line. `rows`: oldest first. */
export function sheetText({ key, event, session, rows }) {
  const { trim } = readKey(key), times = rows.map(effective), value = average(times, trim), out = leftOut(times, trim), sd = spread(times).sd;
  const from = day(rows[0]?.ts), to = day(rows.at(-1)?.ts), wide = String(rows.length).length;
  const list = rows.map((x, i) => { const t = solveStr(x); return `${String(i + 1).padStart(wide)}. ${out.has(i) ? `(${t})` : t}${x.scramble ? `   ${x.scramble.split(/\s+/).join(' ')}` : ''}`; });
  return [`${nameOf(key)}: ${value == null ? 'DNF' : fmt(value)}`, `${EVENTS[event] || event}, ${session}${to ? `, ${from && from !== to ? `${from} to ` : ''}${to}` : ''}`,
    ...(sd == null ? [] : [`Deviation ${fmt(sd)}`]), '', ...list].join('\n');
}

/** Opens the solves of an average. `rows`: oldest first. */
export async function showSheet(info) {
  const text = sheetText(info), copy = await ask({ title: `The solves of this ${nameOf(info.key)}`, body: `<pre class="avgsheet" translate="no">${esc(text)}</pre>${readKey(info.key).trim ? '<p>Times in brackets are left out of the average.</p>' : ''}`,
    actions: [{ label: 'Copy', value: 'copy', kind: 'primary' }, { label: 'Picture', value: 'picture' }, { label: 'Close', value: null }] });
  if (copy === 'picture') return (await import('./result-picture.js')).sharePicture(info);
  if (copy) navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Could not copy'));
}
/** The latest average of this kind in a session. */
export async function showLatest(event, session, key) {
  const { n } = readKey(key), r = await api(`/api/solves?event=${event}&session=${encodeURIComponent(session)}&limit=${n}`);
  if (r.solves.length < n) return toast(`${nameOf(key)} needs ${n} solves. There are ${r.solves.length}.`);
  return showSheet({ key, event, session, rows: r.solves.reverse() });
}
