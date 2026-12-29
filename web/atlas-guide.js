// The guides Atlas gives: he says a few words, shows something to look at or to do, and waits until it is done.
// A guide starts only when you ask for it. Leaving is always possible; it goes on later where you stopped.
// A guide is { id, name, steps }. A step is { id, pose, title, say, page, targets, stage, waits, enter, big }: `title` and `say` are
// words or a function of the guide's memory; `stage(host, g)` fills the place for things to do and may return { key(event) };
// a step that `waits` goes on once the stage has called g.done(). g.tell(words, pose) lets Atlas answer.
import { $, esc, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { still } from './motion.js';
import { zoomNow } from './textsize.js';
import { atlas } from './atlas.js';
import { boxOf, findTarget, placeCard, tagMenu } from './tour.js';

const TRIES = 60;
let open = null;
/** True while a guide is on screen: the pages it visits are not counted as your own visits. */
export const guiding = () => !!open;

/** Where a guide was left: { at, memory }, 'done', or null for one never begun. */
export function leftAt(id) {
  const kept = store.getItem(`guide:${id}`); if (!kept || kept === 'done') return kept || null;
  try { const v = JSON.parse(kept); return v && typeof v.at === 'string' ? v : null; } catch { return null; }
}
const keep = (id, v) => store.setItem(`guide:${id}`, v === 'done' ? v : JSON.stringify(v));

export function startGuide(guide, { afresh = false } = {}) {
  if (open) return;
  const { steps } = guide, left = afresh ? null : leftAt(guide.id), begun = left && left !== 'done' ? left : null;
  const back = [S.tab, S.sub], opener = document.activeElement, openerId = opener?.id;
  const el = document.createElement('dialog'); el.className = 'tour guide'; el.setAttribute('aria-labelledby', 'gtitle');
  el.innerHTML = '<div class="tourhole"></div><div class="tourcard" role="document"></div>';
  document.body.append(el);
  const hole = el.querySelector('.tourhole'), card = el.querySelector('.tourcard');
  const passed = new Set(), memory = { ...begun?.memory };
  let at = Math.max(0, steps.findIndex(s => s.id === begun?.at)), target = null, run = 0, live = null, busy = false, pose = '';

  const view = () => { const zoom = zoomNow(); return { zoom, width: innerWidth / zoom, height: innerHeight / zoom }; };
  const place = () => {
    const v = view(), box = target?.isConnected ? boxOf(target.getBoundingClientRect(), v.zoom, v) : null;
    Object.assign(hole.style, box ? { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` } : { left: '50%', top: '50%', width: '0px', height: '0px' });
    const spot = placeCard(box, { width: card.offsetWidth, height: card.offsetHeight }, v);
    Object.assign(card.style, { left: `${spot.left}px`, top: `${spot.top}px` });
  };
  // pages draw late, so the target is looked for, and measured, for a while
  const seek = names => {
    const mine = ++run; let tries = 0;
    const look = () => {
      if (mine !== run || !open) return;
      if (!target?.isConnected && names) { target = findTarget(names); target?.scrollIntoView({ block: 'nearest' }); }
      place(); if (++tries < TRIES) requestAnimationFrame(look);
    };
    look();
  };
  const said = v => typeof v === 'function' ? v(memory) : v;
  // a button that was used up or taken away must not take the keyboard with it
  const hold = () => { const a = document.activeElement; if (open && (!a || !card.contains(a) || a.disabled)) card.querySelector('#gtitle')?.focus({ preventScroll: true }); };
  const footer = () => {
    const s = steps[at], last = at === steps.length - 1, waiting = s.waits && !passed.has(s.id);
    const was = document.activeElement, held = was && card.contains(was) ? was.dataset?.g : null;
    card.querySelector('.gfoot').innerHTML = `<span class="muted">${at + 1} of ${steps.length}</span><div class="grow"></div>
      ${at ? '<button data-g="back">Back</button>' : ''}${last ? '<button data-g="finish">Stop here</button>' : `<button class="${waiting ? '' : 'primary'}" data-g="next">${waiting ? 'Skip this step' : esc(s.next || 'Next')}</button>`}`;
    if (held) card.querySelector(`[data-g="${held}"]`)?.focus({ preventScroll: true });
  };
  const g = {
    memory,
    /** Atlas answers, in the pose that fits. */
    tell(words, as) { card.querySelector('#gsay').textContent = words; if (as && as !== pose) card.querySelector('.gwho').innerHTML = atlas(pose = as, !!steps[at].big); place(); },
    /** What the step waited for has happened. */
    done() { if (passed.has(steps[at].id)) return; passed.add(steps[at].id); footer(); card.querySelector('[data-g=next]')?.focus({ preventScroll: true }); place(); },
    next: () => show(at + 1),
    show: () => show(at),                                 // the same step again
    /** Ends the guide as finished, and then does `then` in place of going back to where you were. */
    finish: then => end(true, then),
  };
  async function show(n) {
    if (busy) return;                                     // a step that is still being prepared
    const mine = ++run; at = Math.max(0, Math.min(steps.length - 1, n)); live = null; target = null;
    const s = steps[at]; keep(guide.id, { at: s.id, memory });
    if (s.enter) { busy = true; try { await s.enter(g); } finally { busy = false; } if (mine !== run || !open) return; }
    if (s.page && (S.tab !== s.page || S.sub)) switchTab(s.page)?.catch?.(() => {});
    pose = s.pose;
    card.className = `tourcard gcard ${s.big ? 'big' : ''} ${s.stage ? 'staged' : ''}`;
    card.innerHTML = `<button class="ghost gclose" data-g="end">Close</button><div class="gtop"><div class="gwho">${atlas(s.pose, !!s.big)}</div>
      <div class="gwords"><h2 id="gtitle" tabindex="-1">${esc(said(s.title))}</h2><p id="gsay" aria-live="polite">${esc(said(s.say))}</p></div></div>
      ${s.stage ? '<div class="gstage"></div>' : ''}<div class="row gfoot"></div>`;
    footer(); card.scrollTop = 0;
    (s.waits && !passed.has(s.id) ? card.querySelector('#gtitle') : card.querySelector('[data-g=next]') || card.querySelector('#gtitle')).focus({ preventScroll: true });
    if (s.stage) live = s.stage(card.querySelector('.gstage'), g) || null;
    seek(s.targets);
  }
  const end = (finished, then) => {
    if (!open) return;
    run++; live = null; removeEventListener('resize', place); removeEventListener('scroll', place, true);
    keep(guide.id, finished ? 'done' : { at: steps[at].id, memory });
    el.close(); el.remove(); open = null;
    if (then) return then();
    const giveBack = () => { const to = opener?.isConnected ? opener : openerId ? document.getElementById(openerId) : null; (to || $('#view [data-atlas]') || $('#withatlas') || $('#main')).focus?.({ preventScroll: true }); };
    Promise.resolve(switchTab(...back)).then(giveBack, () => {});            // drawn again: what the guide did may show on it
  };
  el.addEventListener('click', e => {
    const what = e.target.closest('[data-g]')?.dataset.g;
    if (what === 'end') end(at === steps.length - 1); else if (what === 'finish') end(true); else if (what === 'next') show(at + 1); else if (what === 'back') show(at - 1); else hold();
  });
  el.oncancel = e => { e.preventDefault(); end(at === steps.length - 1); };
  // keys stay in the dialog, so the page behind does not act on them
  el.onkeyup = e => e.stopPropagation();
  el.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return end(at === steps.length - 1); }
    if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (live?.key?.(e)) { e.preventDefault(); return hold(); }
    if (e.key === 'ArrowLeft' && at) { e.preventDefault(); show(at - 1); }
    else if (e.key === 'ArrowRight' && at < steps.length - 1 && (!steps[at].waits || passed.has(steps[at].id))) { e.preventDefault(); show(at + 1); }
  };
  addEventListener('resize', place); addEventListener('scroll', place, true);
  open = el; tagMenu(); el.showModal(); show(at);
  if (!still()) requestAnimationFrame(() => el.classList.add('moves'));
}
