// The 2x2 study plan: stages from the first solve to EG-2. What you know decides where you are in it.
import { $, esc, S, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { applyFocus } from './cases.js';
import { LESSONS } from './two-text.js';
import { openTwo } from './two-lib.js';
import { S2, twoData, twoState, known, isDue, activeFor, algHtml, picOf, fullName, setName } from './two-data.js';
import { STARTS, choicesHtml, setStart, startOf } from './events.js';

const ORDER = { cll: ['sune', 'antisune', 'h', 'l', 't', 'u', 'pi'], eg1: ['sune', 'antisune', 'u', 'pi', 'h', 'l', 't'], eg2: ['h', 't', 'antisune', 'sune', 'l', 'pi', 'u'] };
export const LIMIT = 3;                                                   // learning at the same time
function stages() {
  const of = (id, name, about, fn, lesson) => ({ id, name, about, lesson, cases: S2.cases.filter(fn).map(c => c.id) });
  const all = [of('tops', 'Ortega: the top', 'Seven algs that finish the side across from your first one.', c => c.kind === 'top', 'tops'),
    of('bars', 'Ortega: both layers', 'Five cases, and every cube is solved in three steps.', c => c.kind === 'bars', 'reading'),
    ...Object.entries(ORDER).flatMap(([set, shapes]) => shapes.map(s => of(`${set}-${s}`, `${setName(set)}: ${S2.by[s].name}`, set === 'cll' ? 'With the first layer solved.' : set === 'eg1' ? 'With a bar at the bottom.' : 'With no bar at the bottom.', c => c.set === set && c.shape === s, set === 'cll' ? 'cll' : 'eg')))];
  const saved = (store.getItem('twoPlan') || '').split(',').filter(Boolean), at = s => { const i = saved.indexOf(s.id); return i < 0 ? 1000 + all.indexOf(s) : i; };
  return [...all].sort((a, b) => at(a) - at(b));
}
/** What to do now: cases that are due, cases you are learning, and the next new ones. */
export function twoNow() {
  const list = stages().flatMap(s => s.cases), learning = list.filter(i => ['learning', 'shaky'].includes(twoState(i).status));
  return { due: list.filter(isDue), learning, next: list.filter(i => twoState(i).status === 'unseen').slice(0, Math.max(0, LIMIT - learning.length)) };
}
export async function renderPlan2() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('2x2 study plan')}</div>`;
  await twoData(); if (gen !== S.gen) return;
  const page = html => { $('#view').innerHTML = `<div class="page">${head('2x2 study plan', startOf('two') ? '<button class="ghost" data-again>Set where I am</button>' : '')}${html}</div>`; };
  const ask = () => { page(`<h2>${STARTS.two.q}</h2><p class="muted">This decides where the plan begins. Your cases and times are kept, and you can answer again later.</p>${choicesHtml('two')}`); };
  if (!startOf('two') && !Object.keys(S2.states).length) ask(); else draw();
  function draw() {
    const all = stages(), now = twoNow(), here = all.find(s => s.cases.some(i => !known(i))), first = startOf('two') === 'new' || (!startOf('two') && !Object.keys(S2.states).length);
    const work = [...new Set([...now.due, ...now.learning, ...now.next])], names = ids => ids.map(i => fullName(S2.by[i])).join(', ');
    page(`<div class="panel along"><div><b>${work.length ? 'Now' : 'Nothing is waiting'}</b><p class="muted">${[now.due.length ? `To repeat: ${names(now.due)}.` : '', now.learning.length ? `Learning: ${names(now.learning)}.` : '', now.next.length ? `New: ${names(now.next)}.` : ''].filter(Boolean).map(esc).join(' ') || 'Every case you know comes back when it is time to repeat it.'}</p></div>${work.length ? '<button class="primary" data-work>Practise these</button>' : ''}</div>
      <section><div class="group-head"><h2>1. Your first solve</h2><span>${LESSONS.filter(l => l.level === 'Your first solve').length} lessons</span></div><p class="muted">${first ? 'Start here. ' : ''}Three small steps, and algs you may know from the 3x3.</p><p><button class="${first ? 'primary' : ''}" data-lesson="cube">Open the lessons</button></p></section>
      ${all.map((s, n) => { const k = s.cases.filter(known).length; return `<details class="tstage" data-stage="${s.id}" ${s === here ? 'open' : ''}><summary><b>${n + 2}. ${esc(s.name)}</b><span class="muted">${k} of ${s.cases.length} known</span></summary>
        <p class="muted">${esc(s.about)} <button class="ghost sm" data-lesson="${s.lesson}">Lesson</button><button class="ghost sm" data-move="-1" ${n ? '' : 'disabled'}>Earlier</button><button class="ghost sm" data-move="1" ${n < all.length - 1 ? '' : 'disabled'}>Later</button></p>
        ${s.cases.map(i => { const c = S2.by[i], st = twoState(i); return `<button class="trow${known(i) ? ' done' : ''}" data-case="${i}">${picOf(c, 40, '3d')}<b>${esc(c.name)}</b><span class="body">${algHtml(activeFor(c))}</span><span class="muted"><span class="dot st-${st.status}"></span>${esc(st.status[0].toUpperCase() + st.status.slice(1))}</span></button>`; }).join('')}</details>`; }).join('')}
      ${store.getItem('twoPlan') ? '<p><button class="ghost" data-default>Back to the default order</button></p>' : ''}`);
    applyFocus($('#view'));
  }
  $('#view').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.startAt) { document.querySelectorAll('.choice').forEach(x => { x.disabled = true; }); await setStart('two', d.startAt); if (d.startAt === 'new') return switchTab('two', 'lesson:cube'); return draw(); }
    if ('again' in d) return ask();
    if ('work' in d) { const n = twoNow(); S.twoIds = [...new Set([...n.due, ...n.learning, ...n.next])]; return switchTab('two', 'practice:alg'); }
    if (d.lesson) return switchTab('two', `lesson:${d.lesson}`);
    if (d.case) { S2.redraw = draw; return openTwo(d.case); }
    if ('default' in d) { store.removeItem('twoPlan'); return draw(); }
    if (d.move) {
      const ids = stages().map(s => s.id), id = b.closest('[data-stage]').dataset.stage, i = ids.indexOf(id), to = i + +d.move;
      ids.splice(i, 1); ids.splice(to, 0, id); store.setItem('twoPlan', ids.join(','));
      const open = [...document.querySelectorAll('.tstage[open]')].map(x => x.dataset.stage); draw();
      document.querySelectorAll('.tstage').forEach(x => { x.open = open.includes(x.dataset.stage); }); document.querySelector(`[data-stage="${id}"]`).scrollIntoView({ block: 'nearest' });
    }
  };
}
