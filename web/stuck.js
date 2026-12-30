// "Stuck?": what you notice, what is behind it, how to test it, and two weeks of practice with one number to watch.
// The words of each event are in a file of its own, such as bld-stuck.js.
import { esc, api } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { loadTries } from './skills.js';
import { shareRight, dayOf } from './skill-rules.js';

const DAYS = 14, LATEST = 40;
const running = event => { try { return JSON.parse(store.getItem(`stuck:${event}`)); } catch { return null; } };
const keep = (event, x) => store.setItem(`stuck:${event}`, x ? JSON.stringify(x) : '');
/** How often each slip was there in the latest rounds of all skills together. */
export function slipCount(tries, n = LATEST) {
  const all = Object.values(tries).flat().sort((a, b) => a.ts < b.ts ? 1 : -1).slice(0, n), out = {};
  all.forEach(t => { if (!t.ok && t.slip) out[t.slip] = (out[t.slip] || 0) + 1; });
  return out;
}
/** Which line of a plan a day belongs to: "Days 5 to 10", "Day 1". */
export const lineOf = (plan, day) => Math.max(0, plan.findIndex(([days]) => { const n = days.match(/\d+/g).map(Number); return day >= n[0] && day <= (n[1] ?? n[0]); }));

export async function mountStuck(el, { event, topics, watch, back }) {
  const [tries, numbers] = await Promise.all([loadTries(event), api('/api/skills/numbers?event=' + event)]); if (!el.isConnected) return;
  const d = { ...numbers, slips: slipCount(tries), share: id => shareRight(tries[id] || []) };
  const points = topics.filter(t => t.points(d)), value = (t, v) => v === null || v === undefined ? null : watch[t.watch].show(v), today = dayOf(Date.now());
  let open = null;
  const button = a => `<button class="sm" data-to="${esc(JSON.stringify(a.to))}">${esc(a.words)}</button>`;
  const now = () => {
    const r = running(event), t = r && topics.find(x => x.id === r.id); if (!t) return '';
    const day = today - r.day + 1, w = watch[t.watch], v = w.read(d), over = day > DAYS, line = t.plan[lineOf(t.plan, Math.min(day, DAYS))];
    const moved = r.from != null && v !== null ? `At the start: ${value(t, r.from)}. Now: ${value(t, v)}.` : v !== null ? `Now: ${value(t, v)}.` : 'There is too little to count yet.';
    return `<section class="gstep"><h2>${esc(t.title)}</h2><p class="muted">${over ? 'The two weeks are over' : `Day ${day} of ${DAYS}`}</p><p>${over ? esc(t.stop) : esc(line[1])}</p><div class="swatch"><span class="muted">The number to watch</span><b>${esc(w.name)}</b><span>${moved}</span></div>
      <p class="row">${over ? '' : button(line[2])}<button class="ghost" data-end>${over ? 'Close it' : 'Stop these two weeks'}</button></p></section>`;
  };
  const topic = t => {
    const v = watch[t.watch].read(d), r = running(event);
    return `<div class="stopic"><h3>What is behind it</h3>${t.why.map(x => `<p>${esc(x)}</p>`).join('')}<h3>Find out whether that is it</h3>${t.test.map(x => `<p>${esc(x)}</p>`).join('')}
      <h3>Two weeks</h3><ol class="splan">${t.plan.map(([days, what, a]) => `<li><b>${esc(days)}</b><span>${esc(what)}</span>${button(a)}</li>`).join('')}</ol>
      <h3>The number to watch</h3><p>${esc(watch[t.watch].name)}</p><p class="muted">${v === null ? 'There is too little to count yet.' : `Now: ${value(t, v)}.`}</p><h3>When to stop</h3><p>${esc(t.stop)}</p>
      <p class="row">${r?.id === t.id ? '' : `<button class="primary" data-start="${t.id}">${r ? 'Start these two weeks instead' : 'Start these two weeks'}</button>`}</p></div>`;
  };
  const row = t => `<div class="srow${t.id === open ? ' open' : ''}"><button class="lesson-row plain" data-open="${t.id}" aria-expanded="${t.id === open}"><span class="t"><b>${esc(t.title)}</b></span><span class="p muted">${points.includes(t) ? 'Your results point here' : ''}</span></button>${t.id === open ? topic(t) : ''}</div>`;
  const draw = () => {
    el.innerHTML = `<p class="row"><button class="ghost" data-back>All lessons</button></p>${now()}<h2>What do you notice?</h2><p class="muted">Take one thing at a time. Two weeks are long enough to see a change and short enough to stay with it.</p>${[...points, ...topics.filter(t => !points.includes(t))].map(row).join('')}`;
  };
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('back' in b.dataset) return back();
    if (b.dataset.to) return switchTab(...JSON.parse(b.dataset.to));
    if (b.dataset.open) { open = open === b.dataset.open ? null : b.dataset.open; draw(); el.querySelector(`[data-open="${b.dataset.open}"]`)?.focus({ preventScroll: true }); }
    else if (b.dataset.start) { const t = topics.find(x => x.id === b.dataset.start); keep(event, { id: t.id, day: today, from: watch[t.watch].read(d) }); open = null; draw(); el.scrollIntoView({ block: 'start' }); }
    else if ('end' in b.dataset) { keep(event, null); draw(); }
  };
  draw();
}
