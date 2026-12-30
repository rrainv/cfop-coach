// The cases shown inside a lesson, the same for every event, and the switch between flat pictures and 3D ones above them.
import { esc } from './html.js';
import { store } from './store.js';

const key = event => `lessonPics:${event}`;
/** How the lessons of an event show their pictures: what you chose, or `home`. */
export const lessonView = (event, home, views) => { const v = store.getItem(key(event)); return !views || views.some(([id]) => id === v) ? v || home : home; };
export const keepView = (event, v) => store.setItem(key(event), v);
export const viewSwitch = (views, now) => `<div class="seg lessonview" role="group" aria-label="Pictures">${views.map(([v, words]) => `<button data-pics="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${esc(words)}</button>`).join('')}</div>`;
export const TOP_3D = [['top', 'Top'], ['3d', '3D']];
/** Hears the switches in `host`; `draw` shows the page again with the new pictures. */
export function onView(host, event, draw) {
  host.addEventListener('click', e => {
    const v = e.target.closest?.('[data-pics]')?.dataset.pics; if (!v) return;
    keepView(event, v); draw(v); host.querySelector(`[data-pics="${v}"]`)?.focus({ preventScroll: true });
  });
}
/** `p`: { event, cases, pic(case, size, view), alg(alg), active(case), count(moves), views, home, size } */
export function mountLessonCases(host, p) {
  const { event, cases, views, home = views[0][0], size = 140 } = p;
  const same = views.every(([v]) => p.pic(cases[0], size, v) === p.pic(cases[0], size, views[0][0]));          // nothing to choose
  const draw = (view = lessonView(event, home, views)) => {
    host.innerHTML = (same ? '' : viewSwitch(views, view)) + cases.map(c => { const a = p.active(c); return `<section class="twocase"><div>${p.pic(c, size, view)}</div><div><h3>${esc(p.name ? p.name(c) : c.name)}</h3><p>${esc(c.clue)}</p><div class="algrow"><div class="ralg">${p.alg(a)}</div><span class="meta">${p.count(a.moves)}</span><button class="sm" data-open="${c.id}">Open the case</button></div></div></section>`; }).join('');
  };
  onView(host, event, draw); draw();
}
