// The app's motion, in one place: three durations and three easings (the same ones as in style.css), page changes,
// lists, the case picture that grows into its panel, and bars and counters that move from the old value to the new.
// Built on the Web Animations API, with transform and opacity only. Nothing here loops.
export const still = () => globalThis.document?.documentElement?.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const zoom = () => +document.documentElement.style.zoom || 1;       // the text size setting; the browser measures after it, styles count before it
export const DUR = { fast: 120, mid: 200, slow: 320 };
export const EASE = 'cubic-bezier(.2,.8,.2,1)';          // arriving
export const EASE_IN = 'cubic-bezier(.4,0,1,1)';         // leaving
export const EASE_MOVE = 'cubic-bezier(.4,0,.2,1)';      // going from one place to another
const OUT = DUR.fast * 2 / 3;                            // a page leaves in this time, the next one arrives in DUR.fast

const running = new WeakMap();                           // the motion now running on an element; a newer one replaces it
function play(el, frames, options) {
  running.get(el)?.cancel();
  const a = el.animate(frames, options); running.set(el, a); return a;
}

/** Runs `change` at once, then lets the new content settle in from `dy` pixels away, `delay` after now. */
function settleIn(el, done, { dy = 6, delay = 0, duration = DUR.fast, ready: then } = {}) {
  const settle = wait => { play(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration, delay: wait, easing: EASE, fill: 'backwards' }); then?.(wait); };
  if (!done?.then) return settle(delay);
  // a page that still has to load stays blank for a moment, so its heading does not appear before the rest and then jump
  // (only until the old page has gone: data that is later than that draws into the page you can see)
  const t0 = performance.now(), hold = play(el, [{ opacity: 0 }, { opacity: 0 }], { duration: OUT });
  const ready = () => { if (running.get(el) === hold && hold.playState !== 'finished') { hold.cancel(); settle(Math.max(0, delay - (performance.now() - t0))); } };
  hold.onfinish = () => settle(0); done.then(ready, ready);
}
/** Swap the content at once, then let the new content settle in. */
export function enter(el, change) {
  const done = change();
  if (el && !still()) settleIn(el, done);
  return done;
}

// ---------- page changes ----------
let leaving = false, turn = 0, shown = null;                        // the page now on screen: { tab, arg, place }
const depth = arg => typeof arg === 'string' && arg ? arg.split(':').length : arg ? 1 : 0;
/** 1 going further (down the menu, or into a page), -1 going back, 0 the same page drawn again.
 *  `place` is the position in the menu, or -1 for a page that has no button of its own. */
export function wayBetween(from, to, drilling = false) {
  if (!from) return 1;
  const same = from.tab === to.tab && JSON.stringify(from.arg ?? null) === JSON.stringify(to.arg ?? null);
  if (drilling) return same || from.tab === to.tab ? -1 : Math.sign(to.place - from.place) || 1;
  if (same) return 0;
  if (from.tab === to.tab && depth(from.arg) !== depth(to.arg)) return depth(to.arg) > depth(from.arg) ? 1 : -1;
  return from.place >= 0 && to.place >= 0 && to.place < from.place ? -1 : 1;
}

/** Which way it is from the page on screen to `to`. */
export const wayTo = to => wayBetween(shown, to);

/** Called once the new page is in `view`. */
export function arrive(view, to, done, drilling) {
  const way = wayBetween(shown, to, drilling); shown = to;
  if (!leaving) turn++;                                     // a change still waiting for its picture is overtaken
  if (way) document.querySelectorAll('.flying').forEach(x => x.remove());
  if (!way || still() || !view?.animate) return;
  settleIn(view, done, { dy: 8 * way, delay: leaving ? OUT : 0, ready: wait => stagger(view, wait || done?.then ? 5 : 20, wait) });
}

/** The first rows on screen come in one after the other. */
function stagger(view, step, wait) {
  const rows = [];
  for (const el of view.querySelectorAll('.case-card,.lesson-row,.tcard,.look,.planrow')) {
    const r = el.getBoundingClientRect(); if (r.top >= innerHeight) break;
    if (r.bottom <= 0) continue;
    if (!rows.includes(Math.round(r.top))) rows.push(Math.round(r.top));
    const row = Math.min(rows.indexOf(Math.round(r.top)), 4);
    el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: DUR.fast, delay: wait + row * step, easing: EASE, fill: 'backwards' });
  }
}

/** A page change from the menu: the old page goes out while the new one comes in. Only a picture of the old page is
 *  animated (and it takes no clicks); the new page is the real one from the first frame. Without view transitions the
 *  new page just arrives. The browser takes the picture when it next draws, and a minimised or stalled window does not
 *  draw, so the page changes without it after `PATIENCE`: a click must never wait for a picture. */
const PATIENCE = 80;
export function leave(main, way, change) {
  const doc = document;
  if (still() || !doc.startViewTransition) return change();
  doc.documentElement.dataset.way = way < 0 ? 'back' : 'on';
  main.style.viewTransitionName = 'page';
  const mine = ++turn;
  let done = false, late = 0;
  const go = drawn => {                                  // not returned: a page that loads must not freeze the screen
    main.style.viewTransitionName = ''; if (done || mine !== turn) return;
    done = true; leaving = drawn;
    try { change(); } finally { leaving = false; }
  };
  const vt = doc.startViewTransition(() => { clearTimeout(late); go(true); });
  late = setTimeout(() => { if (!done) { vt.skipTransition(); go(false); } }, PATIENCE);
  vt.ready.catch(() => {}); vt.finished.catch(() => {});
  vt.updateCallbackDone.catch(e => Promise.reject(e));   // to the app's own report of what went wrong
}

/** FLIP: cards slide from where they were to where they are after `change`; new ones fade in, together. */
export function reflow(container, change, key = 'data-id') {
  // a first paint already arrives with the page; fading its cards in as well is what flickers
  if (still() || !container.querySelector(`[${key}]`)) return change();
  const seen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? r : null; };
  const before = new Map([...container.querySelectorAll(`[${key}]`)].map(el => [el.getAttribute(key), seen(el)]));
  change();
  for (const el of container.querySelectorAll(`[${key}]`)) {
    const now = seen(el); if (!now) continue;
    const was = before.get(el.getAttribute(key));
    if (was) { const z = zoom(), dx = (was.left - now.left) / z, dy = (was.top - now.top) / z; if (dx || dy) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: DUR.slow, easing: EASE_MOVE }); }
    else el.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: DUR.mid, easing: EASE });
  }
}

export function appear(el) {
  if (el && !still()) play(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: DUR.mid, easing: EASE });
}
export function fade(el) {
  if (el?.animate && !still()) play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.fast, easing: EASE });
}
export function pulse(el) {
  if (el && !still()) play(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }], { duration: DUR.mid, easing: EASE });
}
/** A result coming to rest. */
export function settle(el) {
  if (el && !still()) play(el, [{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: DUR.slow, easing: EASE });
}
/** The parts of a panel come in from the side you are going to: `by` is 1 for next, -1 for previous. */
export function slide(parts, by) {
  if (still()) return;
  for (const el of parts) play(el, [{ opacity: 0, transform: `translateX(${24 * by}px)` }, { opacity: 1, transform: 'none' }], { duration: DUR.mid, easing: EASE });
}

/** A copy of the picture `from` travels to where `to` is, and `to` shows again when it lands.
 *  Returns false, and does nothing, when either is not on screen. */
export function fly(from, to, duration = DUR.mid) {
  if (still() || !from || !to) return false;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const off = r => !r.width || r.bottom < 0 || r.top > innerHeight;
  if (off(a) || off(b)) return false;
  const ghost = from.cloneNode(true), z = zoom(); ghost.classList.add('flying');
  Object.assign(ghost.style, { left: `${a.left / z}px`, top: `${a.top / z}px`, width: `${a.width / z}px`, height: `${a.height / z}px`, visibility: 'visible' });
  document.body.append(ghost); to.style.visibility = 'hidden';
  const run = ghost.animate([{ transform: 'none' }, { transform: `translate(${(b.left - a.left) / z}px,${(b.top - a.top) / z}px) scale(${b.width / a.width},${b.height / a.height})` }], { duration, easing: EASE_MOVE, fill: 'forwards' });
  run.onfinish = run.oncancel = () => { ghost.remove(); to.style.visibility = ''; };
  return true;
}

// ---------- bars and counters ----------
const values = new Map();                                 // what each bar or counter last showed
function count(el, from, to) {
  const t0 = performance.now(), text = el.textContent, digits = (text.split('.')[1] || '').length;
  const tick = now => {
    const t = Math.min(1, (now - t0) / DUR.slow);
    if (!el.isConnected) return;                          // the page was left
    el.textContent = t < 1 ? (from + (to - from) * t * (2 - t)).toFixed(digits) : text;
    if (t < 1) requestAnimationFrame(tick);
  };
  tick(t0);
}
/** Watches `view`: a bar or a counter that is drawn again with a new value moves there from the old one. */
export function watchValues(view) {
  new MutationObserver(() => {
    view.querySelectorAll('.progress i:not(.next),.tbars i,.cost i').forEach((el, i) => {
      if (el.dataset.seen) return; el.dataset.seen = '1';
      const key = `${shown?.tab}|bar${i}`, to = parseFloat(el.style.width), from = values.get(key) ?? 0;
      values.set(key, to);
      if (to > 0 && from !== to && !still()) el.animate([{ transform: `scaleX(${from / to})` }, { transform: 'none' }], { duration: DUR.slow, easing: EASE_MOVE });
    });
    view.querySelectorAll('[data-count]').forEach(el => {
      if (el.dataset.seen) return; el.dataset.seen = '1';
      const to = parseFloat(el.textContent), from = values.get(el.dataset.count);
      values.set(el.dataset.count, to);
      if (from !== undefined && from !== to && Number.isFinite(to) && !still()) count(el, from, to);
    });
  }).observe(view, { childList: true, subtree: true });
}
