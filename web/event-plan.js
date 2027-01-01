// The study plan of one event: where you are, what to do now, and stages of cases that you can move. Shared by all events
// except the 3x3, whose plan is older and can do more.
import { $, esc, S, head, toast } from './core.js';
import { store } from './store.js';
import { ask as sure } from './dialog.js';
import { switchTab } from './app.js';
import { applyFocus } from './cases.js';
import { STARTS, choicesHtml, setStart, startOf } from './events.js';

/** The plans made so far, by event, for Today. */
export const PLANS = {};
export const LIMIT = 3;                                                   // learning at the same time
/** `p`: { event, title, key, stages: () => [{id, name, about, lesson, cases}], state, due, known, name, row, open, touched, practise(ids),
 *  first: { title, count, about, lesson } }. The functions take the id of a case. */
/** The stages in the order you gave them on the plan page, kept under `key`. */
export function inYourOrder(key, all) {
  const saved = (store.getItem(key) || '').split(',').filter(Boolean), at = s => { const i = saved.indexOf(s.id); return i < 0 ? 1000 + all.indexOf(s) : i; };
  return [...all].sort((a, b) => at(a) - at(b));
}
export function planOf(p) {
  const stages = () => inYourOrder(p.key, p.stages());
  /** What to do now: cases that are due, cases you are learning, and the next new ones. */
  const now = () => {
    const list = stages().flatMap(s => s.cases), learning = list.filter(i => ['learning', 'shaky'].includes(p.state(i).status));
    const due = list.filter(p.due), next = list.filter(i => p.state(i).status === 'unseen').slice(0, Math.max(0, LIMIT - learning.length));
    return { due, learning, next, work: [...new Set([...due, ...learning, ...next])] };
  };
  const page = html => { $('#view').innerHTML = `<div class="page">${head(p.title, (startOf(p.event) ? '<button class="ghost" data-again>Set where I am</button>' : '') + (p.extra?.() || ''))}${html}</div>`; };
  const ask = () => page(`<h2>${STARTS[p.event].q}</h2><p class="muted">This decides where the plan begins. Your cases and times are kept, and you can answer again later.</p>${choicesHtml(p.event)}`);
  const names = ids => ids.slice(0, 8).map(p.name).join(', ') + (ids.length > 8 ? ` and ${ids.length - 8} more` : '');
  const fill = el => {
    const s = p.stages().find(x => x.id === el.dataset.stage), host = el.querySelector('[data-rows]');
    if (el.open && !host.innerHTML) host.innerHTML = s.cases.map(i => { const st = p.state(i); return `<button class="trow${p.known(i) ? ' done' : ''}" data-case="${i}">${p.row(i)}<span class="muted"><span class="dot st-${st.status}"></span>${esc(st.status[0].toUpperCase() + st.status.slice(1))}</span></button>`; }).join('');
    applyFocus(host);
  };
  function draw(open) {
    const all = stages(), n = now(), fresh = !startOf(p.event) && !p.touched(), first = startOf(p.event) === 'new' || fresh, here = all.find(s => s.cases.some(i => !p.known(i)));
    const isOpen = s => open ? open.includes(s.id) : s === here;
    page(`<div class="panel along"><div><b>${n.work.length ? 'Now' : 'Nothing is waiting'}</b><p class="muted">${[n.due.length ? `To repeat: ${names(n.due)}.` : '', n.learning.length ? `Learning: ${names(n.learning)}.` : '', n.next.length ? `New: ${names(n.next)}.` : ''].filter(Boolean).map(esc).join(' ') || 'Every case you know comes back when it is time to repeat it.'}</p></div>${n.work.length ? `<button class="${first ? '' : 'primary'}" data-work>Practise these</button>` : ''}</div>
      <section><div class="group-head"><h2>1. ${p.first.title}</h2><span>${p.first.count} lessons</span></div><p class="muted">${first ? 'Start here. ' : ''}${p.first.about}</p><p><button class="${first ? 'primary' : ''}" data-lesson="${p.first.lesson}">Open the lessons</button></p></section>
      ${all.map((s, i) => `<details class="tstage" data-stage="${s.id}" ${isOpen(s) ? 'open' : ''}><summary><b>${i + 2}. ${esc(s.name)}</b><span class="muted">${s.cases.filter(p.known).length} of ${s.cases.length} known</span></summary>
        <p class="muted stageabout"><span>${esc(s.about)}</span><button class="ghost sm" data-lesson="${s.lesson}">Lesson</button><button class="ghost sm" data-move="-1" ${i ? '' : 'disabled'}>Earlier</button><button class="ghost sm" data-move="1" ${i < all.length - 1 ? '' : 'disabled'}>Later</button></p><div data-rows></div></details>`).join('')}
      ${store.getItem(p.key) ? '<p><button class="ghost" data-default>Back to the default order</button></p>' : ''}`);
    document.querySelectorAll('.tstage').forEach(el => { fill(el); el.addEventListener('toggle', () => fill(el)); });
  }
  const again = () => draw([...document.querySelectorAll('.tstage[open]')].map(x => x.dataset.stage));
  function render() {
    if (!startOf(p.event) && !p.touched()) ask(); else draw();
    $('#view').onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset, gen = S.gen;
      if (d.startAt) {
        document.querySelectorAll('.choice').forEach(x => { x.disabled = true; });
        try { await setStart(p.event, d.startAt); } catch (err) { toast(`That did not work: ${err.message}`); return gen === S.gen && ask(); }
        if (gen !== S.gen) return;
        return d.startAt === 'new' ? switchTab(p.event, `lesson:${p.first.lesson}`) : draw();
      }
      if ('again' in d) return ask();
      if ('work' in d) return p.practise(now().work);
      if (d.lesson) return switchTab(p.event, `lesson:${d.lesson}`);
      if (d.case) return p.open(d.case, again);
      if ('default' in d) { if (await sure({ title: 'Go back to the default order?', body: 'The order you made is gone then.', actions: [{ label: 'Use the default order', value: true, kind: 'danger' }, { label: 'Keep mine', value: null }] }) && gen === S.gen) { store.removeItem(p.key); draw(); } return; }
      if (d.move) {
        const ids = stages().map(s => s.id), id = b.closest('[data-stage]').dataset.stage, i = ids.indexOf(id);
        ids.splice(i, 1); ids.splice(i + +d.move, 0, id); store.setItem(p.key, ids.join(',')); again();
        document.querySelector(`[data-stage="${id}"]`).scrollIntoView({ block: 'nearest' });
      }
    };
  }
  return PLANS[p.event] = { render, now, stages, name: p.name, practise: p.practise };
}
