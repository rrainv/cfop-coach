// "Stuck?": what you notice, what is behind it, how to test it, and two weeks of practice with one number to watch.
// The words of each event are in a file of its own, such as bld-stuck.js.
import { esc, api, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { loadTries } from './skills.js';
import { shareRight, dayOf } from './skill-rules.js';
import { KINDS, WATCH, movedOn, stagesOf, stepsSay, topicsOf } from './stuck-more.js';
import { LADDER } from './level-text.js';

const DAYS = 14, LATEST = 40;
export const running = event => { try { return JSON.parse(store.getItem(`stuck:${event}`)); } catch { return null; } };
const keep = (event, x) => store.setItem(`stuck:${event}`, x ? JSON.stringify(x) : '');
/** How often each slip was there in the latest rounds of all skills together. */
export function slipCount(tries, n = LATEST) {
  const all = Object.values(tries).flat().sort((a, b) => a.ts < b.ts ? 1 : -1).slice(0, n), out = {};
  all.forEach(t => { if (!t.ok && t.slip) out[t.slip] = (out[t.slip] || 0) + 1; });
  return out;
}
/** Which line of a plan a day belongs to: "Days 5 to 10", "Day 1". */
export const lineOf = (plan, day) => Math.max(0, plan.findIndex(([days]) => { const n = days.match(/\d+/g).map(Number); return day >= n[0] && day <= (n[1] ?? n[0]); }));

/** Which stage your solves show: none yet, slower than the middle of the ladder, or faster. */
export function stageOf(event, d, ladder = LADDER[event]) {
  const t = d.lately; if (!t || !t.worked) return 's';
  if (event === 'bld' || event.endsWith('bld')) return t.solves > 9 && t.worked / t.solves >= .6 ? 'f' : 'm';
  return ladder?.limits[1] && t.total && t.total / 1000 <= ladder.limits[1] ? 'f' : 'm';
}
/** The two weeks you are in, for Today: { event, title, day, days, over, what, button } or null. */
export function twoWeeks(event, topics, today = dayOf(Date.now())) {
  const r = running(event), t = r && topicsOf(event, topics).find(x => x.id === r.id); if (!t) return null;
  const day = today - r.day + 1, line = t.plan[lineOf(t.plan, Math.min(day, DAYS))];
  return { event, title: t.title, day, days: DAYS, over: day > DAYS, what: line[1], button: line[2] };
}

export async function mountStuck(el, { event, topics: own, watch: ownWatch, back }) {
  const gen = S.gen, [tries, numbers] = await Promise.all([loadTries(event), api('/api/skills/numbers?event=' + event)]); if (!el.isConnected || gen !== S.gen) return;
  const d = { ...numbers, slips: slipCount(tries), share: id => shareRight(tries[id] || []) }, topics = topicsOf(event, own), watch = { ...WATCH, ...ownWatch }, stages = stagesOf(event);
  const said = stepsSay(event, d), points = topics.filter(t => t.points(d) || said.some(s => s.topic === t.id)), value = (t, v) => v === null || v === undefined ? null : watch[t.watch].show(v), today = dayOf(Date.now());
  const find = id => topics.find(t => t.id === id), kept = (store.getItem(`stuckAt:${event}`) || '').split(' ');
  let open = null, answer = null, stage = stages.some(s => s[0] === kept[0]) ? kept[0] : stageOf(event, d), kind = KINDS.some(k => k[0] === kept[1]) ? kept[1] : '';
  // not data-to: the page around this one listens to that and would open the link once more, in its own way
  const button = a => `<button class="sm" data-page="${esc(JSON.stringify(a.to))}">${esc(a.words)}</button>`;
  const on = (t, s = stage, k = kind) => t.stages.includes(s) && (!k || t.kind === k);
  const now = () => {
    const r = running(event), t = r && find(r.id); if (!t) return '';
    const day = today - r.day + 1, w = watch[t.watch], v = w.read(d), over = day > DAYS, line = t.plan[lineOf(t.plan, Math.min(day, DAYS))], past = t.id === 'away' ? r.past ?? d.past ?? null : null, back = past !== null && v !== null && v <= past * 1.1, moved = past !== null ? (back || null) : movedOn(w, r.from, v), next = find(t.not);
    const number = past !== null ? `Before the break: ${value(t, past)}. ${v === null ? 'There is too little to count yet.' : `Now: ${value(t, v)}.`}` : r.from != null && v !== null ? `At the start: ${value(t, r.from)}. Now: ${value(t, v)}.` : v !== null ? `Now: ${value(t, v)}.` : 'There is too little to count yet.';
    const end = past !== null ? `<p>${back ? esc(t.stop) : 'You are not within a tenth of your old times yet. That can take longer than two weeks. Go on with ordinary solves and what is due.'}</p>` : moved === false && next ? `<p>The number has not moved, so this was probably not the reason, or not the only one. Look here next: <b>${esc(next.title)}</b></p>` : moved ? `<p>The number has moved, so this was a part of it. ${esc(t.stop)}</p>` : `<p>${esc(t.stop)}</p>`;
    return `<section class="gstep"><h2>${esc(t.title)}</h2><p class="muted">${over ? 'The two weeks are over' : `Day ${day} of ${DAYS}`}</p>${over ? end : `<p>${esc(line[1])}</p>`}<div class="snum"><span class="muted">The number to watch</span><b>${esc(w.name)}</b><span>${number}</span></div>
      <p class="row">${over ? moved === false && next ? `<button data-look="${next.id}">Look at it</button>` : '' : button(line[2])}<button class="ghost" data-end>${over ? 'Close it' : 'Stop these two weeks'}</button></p></section>`;
  };
  const topic = t => {
    const v = watch[t.watch].read(d), r = running(event), next = find(t.not);
    return `<div class="stopic"><h3>What is behind it</h3>${t.why.map(x => `<p>${esc(x)}</p>`).join('')}<h3>Find out whether that is it</h3>${t.test.map(x => `<p>${esc(x)}</p>`).join('')}
      <p class="row"><button data-answer="yes" aria-pressed="${answer === 'yes'}" class="${answer === 'yes' ? 'on' : ''}">That is it</button><button data-answer="no" aria-pressed="${answer === 'no'}" class="${answer === 'no' ? 'on' : ''}">That is not it</button></p>
      ${answer === 'no' && next ? `<div class="snum"><span class="muted">Then look here next</span><b>${esc(next.title)}</b><span>${esc(next.why[0])}</span></div><p class="row"><button class="primary" data-look="${next.id}">Look at it</button></p>` : `<h3>Two weeks</h3><ol class="splan">${t.plan.map(([days, what, a]) => `<li><b>${esc(days)}</b><span>${esc(what)}</span>${button(a)}</li>`).join('')}</ol>
      <h3>The number to watch</h3><p>${esc(watch[t.watch].name)}</p><p class="muted">${v === null ? 'There is too little to count yet.' : `Now: ${value(t, v)}.`}</p><h3>When to stop</h3><p>${esc(t.stop)}</p>
      <p class="row">${r?.id === t.id ? '' : `<button class="primary" data-start="${t.id}">${r ? 'Start these two weeks instead' : 'Start these two weeks'}</button>`}</p>`}</div>`;
  };
  const row = t => `<div class="srow${t.id === open ? ' open' : ''}"><button class="lesson-row plain" data-open="${t.id}" aria-expanded="${t.id === open}"><span class="t"><b>${esc(t.title)}</b></span><span class="p muted">${points.includes(t) ? 'Your results point here' : ''}</span></button>${t.id === open ? topic(t) : ''}</div>`;
  const seconds = ms => `${(ms / 1000).toFixed(1)} s`;
  const steps = () => said.length ? `<section class="gstep"><h2>From your step times</h2>${said.map(s => `<div class="sfound"><p><b>${esc(s.step)}</b><br>${s.how === 'slower' ? `Your last 12 solves were ${seconds(s.ms)} slower here than the 12 before.` : `In one solve of four this takes at least ${seconds(s.ms)} longer than usual.`}</p><button data-look="${s.topic}">What to do about it</button></div>`).join('')}</section>` : '';
  const draw = () => {
    const list = [...points.filter(t => on(t)), ...topics.filter(t => on(t) && !points.includes(t))];
    el.innerHTML = `<p class="row"><button class="ghost" data-back>All lessons</button></p>${now()}${steps()}<h2>Where are you?</h2><div class="seg wrapseg" data-tour="stuckstage">${stages.map(([s, words]) => `<button data-stage="${s}" aria-pressed="${s === stage}" class="${s === stage ? 'on' : ''}">${esc(words)}</button>`).join('')}</div>
      <h2>What is it most like?</h2><div class="seg wrapseg leftseg">${[['', 'Show all'], ...KINDS].map(([k, words]) => `<button data-kind="${k}" aria-pressed="${k === kind}" class="${k === kind ? 'on' : ''}" ${topics.some(t => on(t, stage, k)) ? '' : 'disabled'}>${esc(words)}</button>`).join('')}</div>
      <p class="muted">Take one thing at a time. Two weeks are long enough to see a change and short enough to stay with it.</p>${list.map(row).join('')}`;
  };
  const look = id => {
    const t = find(id); if (!t) return;
    if (!t.stages.includes(stage)) stage = t.stages[0]; if (kind && kind !== t.kind) kind = '';
    open = id; answer = null; draw(); const b = el.querySelector(`[data-open="${id}"]`); b?.focus({ preventScroll: true }); b?.scrollIntoView({ block: 'start' });
  };
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('back' in b.dataset) return back();
    if (b.dataset.page) return switchTab(...JSON.parse(b.dataset.page));
    if (b.dataset.look) return look(b.dataset.look);
    if (b.dataset.stage || 'kind' in b.dataset) {
      if (b.dataset.stage) { stage = b.dataset.stage; if (!topics.some(t => on(t))) kind = ''; } else kind = b.dataset.kind;
      open = null; store.setItem(`stuckAt:${event}`, `${stage} ${kind}`.trim()); const at = b.dataset.stage ? `[data-stage="${stage}"]` : `[data-kind="${kind}"]`; draw(); el.querySelector(at)?.focus({ preventScroll: true });
    } else if (b.dataset.answer) { const a = b.dataset.answer; answer = a; draw(); el.querySelector(`[data-answer="${a}"]`)?.focus({ preventScroll: true }); }
    else if (b.dataset.open) { open = open === b.dataset.open ? null : b.dataset.open; answer = null; draw(); el.querySelector(`[data-open="${b.dataset.open}"]`)?.focus({ preventScroll: true }); }
    else if (b.dataset.start) { const t = find(b.dataset.start); keep(event, { id: t.id, day: today, from: watch[t.watch].read(d), ...t.id === 'away' && d.past ? { past: d.past } : {} }); open = null; draw(); el.scrollIntoView({ block: 'start' }); }
    else if ('end' in b.dataset) { keep(event, null); draw(); }
  };
  draw();
}
