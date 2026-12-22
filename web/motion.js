// Motion built on the platform: View Transitions for page and dialog changes, the Web Animations API for list reflow.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** Run a DOM change as a transition. `kind` selects the CSS choreography (html[data-vt]). If the change returns a promise
 *  the old picture is held until the new page has its data (at most a quarter second), so nothing pops in afterwards. */
let running = 0;
export function transition(kind, change) {
  if (!document.startViewTransition || still() || document.hidden) return change();
  const me = ++running;
  document.documentElement.dataset.vt = kind;
  const t = document.startViewTransition(() => Promise.race([Promise.resolve(change()), new Promise(r => setTimeout(r, 250))]));
  t.finished.finally(() => { if (me === running) delete document.documentElement.dataset.vt; });
  t.ready.catch(() => {});
}

/** FLIP: cards slide from where they were to where they are after `change`; new ones fade in. */
export function reflow(container, change, key = 'data-id') {
  // a first paint or a page transition already animates the whole list; fading cards in on top of that is what flickers
  if (still() || document.documentElement.dataset.vt || !container.querySelector(`[${key}]`)) return change();
  const seen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? r : null; };
  const before = new Map([...container.querySelectorAll(`[${key}]`)].map(el => [el.getAttribute(key), seen(el)]));
  change();
  let fresh = 0;
  for (const el of container.querySelectorAll(`[${key}]`)) {
    const now = seen(el); if (!now) continue;
    const was = before.get(el.getAttribute(key));
    if (was) { const dx = was.left - now.left, dy = was.top - now.top; if (dx || dy) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 300, easing: EASE }); }
    else el.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: Math.min(fresh++, 8) * 18, easing: EASE, fill: 'backwards' });
  }
}

export function appear(el) {
  if (el && !still()) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE });
}
export function pulse(el) {
  if (el && !still()) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }], { duration: 260, easing: EASE });
}
