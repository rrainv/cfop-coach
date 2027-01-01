// The ladder of one event: which level you are at, what to work on there, and why.
import { $, esc, api, S, head, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { startOf, averageOf } from './events.js';
import { effective } from './solve-stats.js';
import { LEVELS, LADDER, levelFor, rangeOf } from './level-text.js';

/** Seconds from "24.5" or "1:20.5"; for fewest moves a number of moves. Empty when it can not be read. */
export function readAverage(text) {
  const m = String(text).trim().replace(',', '.').match(/^(?:(\d{1,2}):)?(\d{1,3}(?:\.\d+)?)$/); if (!m || (m[1] && +m[2] >= 60)) return '';
  const v = (+m[1] || 0) * 60 + +m[2]; return v > 0 ? String(Math.round(v * 100) / 100) : '';
}
export const showAverage = v => { const n = +v; return n >= 60 ? `${Math.floor(n / 60)}:${(n % 60).toFixed(n % 1 ? 2 : 0).padStart(n % 1 ? 5 : 2, '0')}` : String(v); };
const BIG_BLIND = { fourbld: '4bld', fivebld: '5bld' };        // no time limits: the level goes by how often a solve works
/** The solves of a timer event, newest first, over all its sessions. `only` picks the sessions. */
async function solvesOf(timer, only = () => true) {
  const { sessions } = await api(`/api/sessions?event=${timer}`), wanted = sessions.filter(s => s.count && s.name !== 'warm-up' && s.name !== 'on-screen cube' && only(s.name));
  const all = await Promise.all(wanted.map(s => api(`/api/solves?event=${timer}&session=${encodeURIComponent(s.name)}&limit=80`)));
  return all.flatMap(x => x.solves).sort((a, b) => String(b.ts).localeCompare(String(a.ts)) || b.id - a.id);
}
/** The newest n without the fastest and the slowest; null with too few, or with two that failed. */
export function averageOfLast(times, n) {
  const x = times.slice(0, n).map(t => t ?? Infinity).sort((a, b) => a - b).slice(1, -1), sum = x.reduce((a, b) => a + b, 0);
  return times.length >= n && Number.isFinite(sum) ? sum / x.length : null;
}
/** The level your full blindfolded solves show: two or three of the last five work, or one has worked at all. -1 when none has. */
export function blindLevel(solves) {
  const last = solves.slice(0, 5), worked = last.filter(s => s.penalty !== 'DNF').length;
  if (last.length === 5 && worked >= 3) return { at: 4, text: `${worked} of your last five full solves in the Timer worked` };
  if (last.length === 5 && worked === 2) return { at: 3, text: 'Two of your last five full solves in the Timer worked' };
  return solves.some(s => s.penalty !== 'DNF') ? { at: 2, text: 'You have a full solve that worked in the Timer' } : { at: -1, text: '' };
}
export async function measured(event) {
  if (BIG_BLIND[event]) return blindLevel(await solvesOf(BIG_BLIND[event]));
  if (event === 'roux') {                              // a 3x3 solve does not say its method, so only a session named for Roux counts
    const t = (await solvesOf('3x3', name => /roux/i.test(name))).filter(s => s.penalty !== 'DNF').slice(0, 12).map(s => s.time_ms + (s.penalty === '+2' ? 2000 : 0)).sort((a, b) => a - b);
    if (t.length < 5) return null;
    const v = Math.round(t.slice(1, -1).reduce((a, b) => a + b, 0) / (t.length - 2) / 10) / 100;
    return { v, text: `Your last ${t.length} in your Roux sessions of the Timer: ${showAverage(v)}` };
  }
  if (!LADDER[event].limits.length || (event !== 'fmc' && !LADDER[event].timer)) return null;     // nothing the app measures tells this
  if (event === 'fmc') { const { mean } = await api('/api/fmc/attempts'); return mean ? { v: mean, text: `Your last three attempts: ${mean} moves` } : null; }
  const all = (await solvesOf(LADDER[event].timer)).map(effective), worked = all.filter(x => x !== null);
  const [ms, n] = event === 'bld' ? [worked.length ? worked.reduce((a, b) => a + b, 0) / worked.length : null] : [12, 5].map(n => [averageOfLast(all, n), n]).find(x => x[0]) || []; if (!ms) return null;
  const v = Math.round(ms / 10) / 100; return { v, text: `${event === 'bld' ? 'Your solves that worked, in the Timer' : `Your last ${n} in the Timer`}: ${showAverage(v)}` };
}
/** `page`: for a ladder shown inside another page, its title, its row of tabs and what a tab does. */
export function renderLevels(event, page = {}) {
  const l = LADDER[event], gen = S.gen, timed = l.limits.length > 0, names = l.names || LEVELS; let open = null, first = null;
  $('#view').onkeydown = null;
  const draw = found => {
    const avg = timed ? averageOf(event) : '', at = !timed && found?.at >= 0 ? found.at : avg ? levelFor(event, avg) : found?.v ? levelFor(event, String(found.v)) : startOf(event) === 'new' ? 0 : -1; open ??= first = Math.max(at, 0);
    $('#view').innerHTML = `<div class="page">${head(page.title || `${l.name} levels`, page.tabs || '')}${timed ? `<p>The same five levels for every event. Your average shows roughly where you are. What you know can be ahead of it or behind it, so look at the level before yours as well.</p>
      <div class="panel along"><label><b>${l.ask}</b><br><input id="lavg" inputmode="decimal" autocomplete="off" value="${avg ? esc(showAverage(avg)) : ''}" placeholder="${event === 'fmc' ? 'such as 38' : l.limits[0] > 60 ? 'such as 2:30' : 'such as 24.5'}"> <span class="muted">${l.shown || l.unit}</span></label>
        <div class="grow"><p id="lsay" role="status">${at < 0 ? 'Nothing typed yet.'  : avg || found ? `That is level ${at + 1}, ${esc(names[at])}.` : 'You said you are new to this, so you begin at level 1.'}</p>${found ? `<p class="muted">${esc(found.text)} ${String(found.v) === avg ? '' : '<button class="ghost sm" id="luse">Use it</button>'}</p>` : ''}</div><button id="lset">Save</button></div>` : `<p>The same five levels for every event, here by what you can do. ${l.note}</p><p role="status">${at < 0 ? `Time a full solve as ${l.name} in the Timer, and this page shows where you are once one works.` : `${esc(found.text)}, so you are at level ${at + 1}, ${esc(names[at])}.`}</p>`}
      ${l.levels.map((x, i) => `<details class="tstage" ${i === open ? 'open' : ''} data-level="${i}"><summary><b>${i + 1}. ${names[i]}</b><span class="muted">${rangeOf(event, i)}${i === at ? ', you are here' : ''}</span></summary><p>${esc(x.goal)}</p>
        ${x.work.map(([what, why, button], n) => `<div class="lwork"><div><b>${esc(what)}</b><p class="muted">${esc(why)}</p></div><button data-work="${i}.${n}" class="${i === at && !n ? 'primary' : ''}">${esc(button)}</button></div>`).join('')}${x.later ? `<p class="muted">${esc(x.later)}</p>` : ''}</details>`).join('')}
      ${timed ? `<p class="muted">${l.note || (event === 'fto' ? 'The limits are our own estimate. The FTO is too new as a competition event to take them from results.' : 'The limits come from public WCA results in the second half of 2026: the slowest quarter, the middle and the fastest tenth of the people who competed. Most people who do not compete are slower than that.')}</p>` : ''}</div>`;
    const set = v => { store.setItem(`avg:${event}`, v); open = null; draw(found); };
    const typed = () => { const text = $('#lavg').value, v = readAverage(text); if (text.trim() && !v) { $('#lsay').textContent = `Type a ${event === 'fmc' ? 'number of moves' : 'time, such as 24.5 or 1:20'}.`; return; } set(v); };
    if (timed) {
      $('#lset').onclick = typed; $('#lavg').onkeydown = e => { if (e.key === 'Enter') typed(); };
      if ($('#luse')) $('#luse').onclick = () => set(String(found.v));
    }
    $('#view').onclick = e => { const tab = e.target.closest('[data-go]'); if (tab) return page.go(tab.dataset.go); const b = e.target.closest('[data-work]'); if (!b) return; const [i, n] = b.dataset.work.split('.'); switchTab(...l.levels[i].work[n].slice(3)); };
  };
  // without a typed average the level comes from the timer, so the page waits a moment for it and then opens in the right place at once
  const got = measured(event), typed = timed && averageOf(event), wait = !typed ? Promise.race([got.catch(() => null), new Promise(r => setTimeout(r, 400))]) : null;
  let late = true; if (wait) wait.then(f => { if (gen !== S.gen) return; late = !f; draw(f || undefined); }); else draw();
  got.then(async f => { await wait; if (f && late && gen === S.gen && !(timed && document.activeElement === $('#lavg'))) { const now = +document.querySelector('.tstage[open]')?.dataset.level || 0; open = typed || now !== first ? now : null; draw(f); } }).catch(e => toast(e.message));
  return wait;
}
