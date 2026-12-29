// "Show me around": a few stops, each a short card beside the thing it is about. It starts only when you ask.
// A modal dialog holds a dimmed layer with a cut-out around the target, and the card.
import { $, esc, S } from './core.js';
import { switchTab } from './app.js';
import { isMine, mine } from './myevents.js';
import { still } from './motion.js';
import { zoomNow } from './textsize.js';
import { stepsFor } from './tour-steps.js';

const TRIES = 60, SMALL = 16, GAP = 12, EDGE = 12, PAD = 4;
let open = null;
/** True while the tour is on screen: the pages it visits are not counted as your own visits. */
export const touring = () => !!open;

/** Gives the menu the names the steps use. */
export function tagMenu() {
  const tag = (sel, name) => { const el = document.querySelector(sel); if (el) el.dataset.tour = name; };
  tag('#tabs', 'menu'); tag('#findall', 'search');
  document.querySelectorAll('#tabs button[data-tab]').forEach(b => { b.dataset.tour = `nav-${b.dataset.tab}${b.dataset.sub ? `-${b.dataset.sub}` : ''}`; });
  document.querySelectorAll('#tabs .event').forEach(g => { g.querySelector('.evhead').dataset.tour = `nav-${g.dataset.event}`; });
}

/** The first of the named targets that can be seen and is at least 16 px. */
export function findTarget(names) {
  for (const name of names) for (const el of document.querySelectorAll(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width >= SMALL && r.height >= SMALL && getComputedStyle(el).visibility !== 'hidden') return el;
  }
  return null;
}

/** Where the card goes: below, above, right or left of the box, whichever has room first; in the middle without one.
 *  All in style pixels. `box` and `card` are {left, top, width, height} and {width, height}. */
export function placeCard(box, card, view) {
  const clamp = (v, size, room) => Math.max(EDGE, Math.min(v, room - size - EDGE));
  const middle = { left: clamp((view.width - card.width) / 2, card.width, view.width), top: clamp((view.height - card.height) / 2, card.height, view.height), side: 'middle' };
  if (!box) return middle;
  const x = clamp(box.left + box.width / 2 - card.width / 2, card.width, view.width), y = clamp(box.top + box.height / 2 - card.height / 2, card.height, view.height);
  const fits = [
    ['below', view.height - (box.top + box.height) >= card.height + GAP + EDGE, { left: x, top: box.top + box.height + GAP }],
    ['above', box.top >= card.height + GAP + EDGE, { left: x, top: box.top - GAP - card.height }],
    ['right', view.width - (box.left + box.width) >= card.width + GAP + EDGE, { left: box.left + box.width + GAP, top: y }],
    ['left', box.left >= card.width + GAP + EDGE, { left: box.left - GAP - card.width, top: y }],
  ].find(f => f[1]);
  return fits ? { ...fits[2], side: fits[0] } : { left: clamp(view.width - card.width, card.width, view.width), top: clamp(view.height - card.height, card.height, view.height), side: 'corner' };
}

/** The target's box in style pixels, kept inside the window. The text size zooms the page: the browser measures after
 *  the zoom and styles count before it. */
export function boxOf(rect, zoom, view) {
  const left = Math.max(0, rect.left / zoom - PAD), top = Math.max(0, rect.top / zoom - PAD);
  return { left, top, width: Math.min(view.width, rect.right / zoom + PAD) - left, height: Math.min(view.height, rect.bottom / zoom + PAD) - top };
}

export function startTour() {
  if (open) return;
  const steps = stepsFor(isMine('333') ? '333' : mine()[0]), back = [S.tab, S.sub], opener = document.activeElement, openerId = opener?.id;
  const el = document.createElement('dialog'); el.className = 'tour'; el.setAttribute('aria-labelledby', 'tourtitle');
  el.innerHTML = '<div class="tourhole"></div><div class="tourcard" role="document"></div>';
  document.body.append(el);
  const hole = el.querySelector('.tourhole'), card = el.querySelector('.tourcard');
  let at = 0, target = null, run = 0;

  const place = () => {
    const zoom = zoomNow(), view = { width: innerWidth / zoom, height: innerHeight / zoom };
    const box = target?.isConnected ? boxOf(target.getBoundingClientRect(), zoom, view) : null;
    Object.assign(hole.style, box ? { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` }
      : { left: '50%', top: '50%', width: '0px', height: '0px' });
    const spot = placeCard(box, { width: card.offsetWidth, height: card.offsetHeight }, view);
    Object.assign(card.style, { left: `${spot.left}px`, top: `${spot.top}px` });
  };
  // pages draw late and the menu slides open, so the target is looked for, and measured, for a while
  const seek = names => {
    const mineRun = ++run; let tries = 0, scrolled = false;
    const look = () => {
      if (mineRun !== run || !open) return;
      target = target?.isConnected ? target : findTarget(names);
      if (target && !scrolled) { scrolled = true; if (!target.matches('#tabs')) target.scrollIntoView({ block: 'nearest' }); }
      place();
      if (++tries < TRIES) requestAnimationFrame(look);
    };
    look();
  };
  const show = (n, focus) => {
    at = Math.max(0, Math.min(steps.length - 1, n));
    const s = steps[at], last = at === steps.length - 1;
    card.innerHTML = `<h2 id="tourtitle">${esc(s.title)}</h2><p id="toursay" aria-live="polite">${esc(s.say)}</p>
      <div class="row"><span class="muted">${at + 1} of ${steps.length}</span><div class="grow"></div>${last ? '' : '<button class="ghost" data-t="end">Close</button>'}
      ${at ? '<button data-t="back">Back</button>' : ''}<button class="primary" data-t="${last ? 'end' : 'next'}">${last ? 'Done' : 'Next'}</button></div>`;
    target = null;
    if (s.page && (S.tab !== s.page[0] || S.sub !== s.page[1])) switchTab(...s.page)?.catch?.(() => {});
    card.querySelector(`[data-t="${focus === 'back' && at ? 'back' : last ? 'end' : 'next'}"]`).focus();
    seek(s.targets);
  };
  const end = () => {
    if (!open) return;
    run++; removeEventListener('resize', place); removeEventListener('scroll', place, true);
    el.close(); el.remove(); open = null;
    const giveBack = () => { const to = opener?.isConnected ? opener : openerId ? document.getElementById(openerId) : null; (to || $('#main')).focus?.({ preventScroll: true }); };
    if (S.tab === back[0] && S.sub === back[1]) return giveBack();
    Promise.resolve(switchTab(...back)).then(giveBack, () => {});
  };
  el.onclick = e => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'end') end(); else if (t) show(at + (t === 'back' ? -1 : 1), t); };
  el.oncancel = e => { e.preventDefault(); end(); };
  // keys stay in the dialog, so the page behind (the timer, say) does not act on them
  el.onkeyup = e => e.stopPropagation();
  el.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return end(); }
    if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -1 : 1), e.key === 'ArrowLeft' ? 'back' : 'next'); }
  };
  addEventListener('resize', place); addEventListener('scroll', place, true);
  open = el; tagMenu(); el.showModal(); show(0);
  if (!still()) requestAnimationFrame(() => el.classList.add('moves'));
}
