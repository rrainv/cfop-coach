// The app's motion, in one place: three durations and three easings (the same ones as in style.css), page changes,
// lists, the case picture that grows into its panel, and bars and counters that move from the old value to the new.
// Built on the Web Animations API, with transform and opacity only. Nothing here loops.
export const still = () => globalThis.document?.documentElement?.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const zoom = () => +document.documentElement.style.zoom || 1;       // the text size setting; the browser measures after it, styles count before it
export const DUR = { fast: 140, mid: 240, slow: 360 };
export const EASE = 'cubic-bezier(.22,1,.36,1)';          // arriving
export const EASE_IN = 'cubic-bezier(.4,0,1,1)';         // leaving
export const EASE_MOVE = 'cubic-bezier(.4,0,.2,1)';      // going from one place to another
const WAIT = DUR.fast;                                   // how long a page that still loads may stay blank

const running = new WeakMap();                           // the motion now running on an element; a newer one replaces it
function play(el, frames, options) {
  running.get(el)?.cancel();
  const a = el.animate(frames, options); running.set(el, a); return a;
}

/** What moves when a page comes in: all of it but its title and the bar with the filters. Those stand still, or the top of
 *  the window goes dark and comes back with every click. */
export function moving(view) {
  const page = view.children.length === 1 && view.firstElementChild.matches('.page') ? view.firstElementChild : view;
  return [...page.children].filter(x => !x.matches('.head,.bar')).slice(0, 40);
}
function pageIn(view, done, dy) {
  const settle = () => { view.classList.remove('waiting'); for (const el of moving(view)) play(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: DUR.mid, easing: EASE, fill: 'backwards' }); };
  clearTimeout(pageIn.t); pageIn.now = done;
  if (!done?.then) return settle();
  view.classList.add('waiting');
  const ready = () => { if (pageIn.now !== done) return; pageIn.now = null; clearTimeout(pageIn.t); settle(); };
  pageIn.t = setTimeout(() => { if (pageIn.now !== done) return; if (moving(view).length) return ready(); view.classList.remove('waiting'); }, WAIT);
  done.then(ready, ready);
}

/** Lets the content of `el` settle in from `dy` pixels away. */
function settleIn(el, done, { dy = 6, duration = DUR.mid } = {}) {
  const settle = () => { play(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration, easing: EASE, fill: 'backwards' }); };
  if (!done?.then) return settle();
  // a page that still has to load stays blank for a moment, so its heading does not appear before the rest and then jump
  const hold = play(el, [{ opacity: 0 }, { opacity: 0 }], { duration: WAIT });
  const ready = () => { if (running.get(el) === hold && hold.playState !== 'finished') { hold.cancel(); settle(); } };
  hold.onfinish = () => settle(); done.then(ready, ready);
}
/** Swap the content at once, then let the new content settle in. */
export function enter(el, change) {
  const done = change();
  if (el && !still()) settleIn(el, done);
  return done;
}

// ---------- page changes ----------
let shown = null;                        // the page now on screen: { tab, arg, place }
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

/** Called once the new page is in `view`. The page changes at once and comes in as one piece. A picture of the old page
 *  going out, or cards coming in one by one, both cost frames just when the browser has the most to do. */
export function arrive(view, to, done, drilling) {
  const way = wayBetween(shown, to, drilling); shown = to;
  if (way) document.querySelectorAll('.flying').forEach(x => x.remove());
  if (!way || still() || !view?.animate) return view?.classList?.remove('waiting');
  pageIn(view, done, 10 * way);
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
      if (Number.isFinite(from) && from !== to && Number.isFinite(to) && !still()) count(el, from, to);
    });
  }).observe(view, { childList: true, subtree: true });
}

// ---------- rows of choices ----------
/** The mark of a row of choices moves from the old choice to the new one, also when the click draws the row again. */
export function watchChoices(root = document) {
  root.addEventListener('click', e => {
    const seg = e.target.closest?.('.seg'), from = seg?.querySelector('button.on'), to = e.target.closest?.('.seg button');
    if (!to || !from || from === to || still()) return;
    const a = from.getBoundingClientRect(), box = seg.getBoundingClientRect(), text = to.textContent, name = seg.getAttribute('aria-label');
    setTimeout(() => {
      const now = seg.isConnected ? seg : [...document.querySelectorAll('.seg')].find(s => s.getAttribute('aria-label') === name && [...s.children].some(b => b.classList.contains('on') && b.textContent === text));
      const on = now?.querySelector('button.on'); if (!on || on.textContent !== text) return;
      const home = now.getBoundingClientRect(), b = on.getBoundingClientRect(), z = zoom(); if (!b.width || Math.abs(home.width - box.width) > 40) return;
      now.querySelector('.segmark')?.remove();
      const mark = document.createElement('i'); mark.className = 'segmark'; mark.setAttribute('aria-hidden', 'true');
      Object.assign(mark.style, { width: `${b.width / z}px`, height: `${b.height / z}px` });
      const at = (r, o) => `translate(${(r.left - o.left - now.clientLeft) / z}px,${(r.top - o.top - now.clientTop) / z}px)`;
      now.classList.add('moving'); now.append(mark);
      const run = mark.animate([{ transform: at(a, box), width: `${a.width / z}px` }, { transform: at(b, home), width: `${b.width / z}px` }], { duration: DUR.mid, easing: EASE_MOVE, fill: 'forwards' });
      run.onfinish = run.oncancel = () => { mark.remove(); if (!now.querySelector('.segmark')) now.classList.remove('moving'); };
    }, 0);
  }, true);
}
