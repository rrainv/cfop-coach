// Small motions built on the Web Animations API: content settling in, and list reflow.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** Swap the content at once, then let the new content settle in. Old and new are never on screen together: cross-fading
 *  snapshots of two different layouts is what produced overlapping text and stretched "ghost" cards. */
const entering = new WeakMap();                              // the motion now running on an element; a newer page replaces it
export function enter(el, change) {
  const done = change();
  if (!el || still()) return done;
  entering.get(el)?.cancel();
  const run = (frames, options) => { const a = el.animate(frames, options); entering.set(el, a); return a; };
  const settle = () => run([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE });
  if (!done?.then) { settle(); return done; }
  // a page that still has to load stays blank for a moment, so its heading does not appear before the rest and then jump
  const wait = run([{ opacity: 0 }, { opacity: 0 }], { duration: 350 });
  const ready = () => { if (entering.get(el) === wait && wait.playState !== 'finished') { wait.cancel(); settle(); } };
  wait.onfinish = settle; done.then(ready, ready);
  return done;
}

/** FLIP: cards slide from where they were to where they are after `change`; new ones fade in. */
export function reflow(container, change, key = 'data-id') {
  // a first paint already arrives with the page; fading its cards in as well is what flickers
  if (still() || !container.querySelector(`[${key}]`)) return change();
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
