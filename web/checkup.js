// A check-up: one round of a few skills, one after another, and then the two that need you most.
import { esc, S } from './core.js';
import { record } from './skills.js';

const begun = new Map();                                            // the results of a check-up that was left, by event, until the app closes
/** `tasks`: [{ id, title, run(host, how), n, not }] in the order in which they build on each other. `slips` as in bld-slips.js.
 *  `open(id)` opens the rounds of a skill, `back` leaves, `fine`: [words, go] when nothing went wrong. */
export function mountCheckup(el, { event, tasks, slips, open, back, fine }) {
  const live = () => el.isConnected, can = tasks.filter(t => !t.not), before = can.map(t => begun.get(event)?.[t.id]), got = [], first = before.findIndex(r => !r); let left = null;      // left: what counts when the page is left in the middle of a task
  S.scope.signal.addEventListener('abort', () => left?.(), { once: true });
  const q = s => el.querySelector(s), keep = () => begun.set(event, Object.fromEntries(can.flatMap((t, i) => got[i] ? [[t.id, got[i]]] : [])));
  const from = i => { while (got[i]) i++; task(i); };                  // the first task from here on without a result
  const steps = at => `<ol class="ckline">${can.map((t, i) => `<li class="${i !== at && got[i] ? got[i].ok ? 'yes' : 'no' : i === at ? 'on' : ''}">${esc(t.title)}</li>`).join('')}</ol>`;
  const task = i => {
    if (!live()) return; if (i >= can.length) return result();
    const t = can[i]; let over = false, open = null;
    const skip = () => { if (!over) { over = true; got[i] = open || { ok: false, skipped: true }; keep(); if (open) record(event, t.id, open); } };
    el.innerHTML = `${steps(i)}<section class="gstep"><h2>${esc(t.title)}</h2><div data-host></div></section><p class="row"><button class="ghost" data-skip>Skip this one</button><button class="ghost" data-back>Stop</button></p>`;
    left = () => { if (open) skip(); };
    q('[data-back]').onclick = () => { if (open) skip(); back(); }; q('[data-skip]').onclick = () => { skip(); from(i + 1); };
    t.run(q('[data-host]'), { n: t.n || 0, warm: false, fresh: can.some((_, k) => k > i && !got[k]) ? 'Go on' : 'See the result', next: () => { skip(); from(i + 1); }, why: () => {}, trouble: slip => { open = { ok: false, slip }; },
      done: r => { if (over) return; over = true; got[i] = r; keep(); record(event, t.id, r); if (live()) q('[data-skip]').hidden = true; } });
  };
  const result = () => {
    begun.delete(event);
    const bad = can.map((t, i) => [t, got[i]]).filter(([, r]) => !r.ok), top = bad.slice(0, 2);
    el.innerHTML = `${steps(can.length)}<section class="gstep"><h2>${top.length ? 'Practise this first' : 'Nothing is weak'}</h2>
      ${top.map(([t, r], i) => `<div class="session-item"><b>${esc(t.title)}</b><span class="muted">${esc(r.skipped ? 'Skipped.' : slips[r.slip] ? `${slips[r.slip].what} ${slips[r.slip].fix}` : 'That one was wrong.')}</span><div class="grow"></div><button class="${i ? '' : 'primary'}" data-open="${t.id}">Practise</button></div>`).join('')}
      <p>${top.length ? `${bad.length > 2 ? 'More went wrong than these two, but the later steps lean on the earlier ones, so begin here.' : 'One round is only a hint. A few more in the lesson show whether it is really weak.'}` : 'Everything you did was right the first time. The next step is something new, or whole solves.'}</p>
      <p class="row">${top.length ? '' : `<button class="primary" data-fine>${esc(fine[0])}</button>`}<button data-again>Do it again</button><button class="ghost" data-back>All lessons</button></p></section>`;
    el.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => open(b.dataset.open); });
    q('[data-back]').onclick = back; q('[data-again]').onclick = () => { got.length = 0; task(0); }; if (q('[data-fine]')) q('[data-fine]').onclick = fine[1];
  };
  el.innerHTML = `<section class="gstep"><h2>About five minutes</h2><p>${can.length} short tasks, one round each. Nobody helps you, and afterwards you see what to practise first. The rounds count for your lessons.</p><ul>${can.map(t => `<li>${esc(t.title)}</li>`).join('')}</ul><p class="row">${before.some(Boolean) ? `<button class="primary" data-goon>${first < 0 ? 'See the result' : `Go on with task ${first + 1} of ${can.length}`}</button><button data-begin>Begin again</button>` : '<button class="primary" data-begin>Begin</button>'}<button class="ghost" data-back>All lessons</button></p></section>`;
  if (q('[data-goon]')) q('[data-goon]').onclick = () => { before.forEach((r, i) => { got[i] = r; }); from(0); };
  q('[data-begin]').onclick = () => { begun.delete(event); task(0); }; q('[data-back]').onclick = back;
}
