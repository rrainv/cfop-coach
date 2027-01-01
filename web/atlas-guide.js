// The guides Atlas gives: he says a few words, shows something to look at or to do, and waits until it is done.
// A guide starts only when you ask for it. Leaving is always possible; it goes on later where you stopped.
// A guide is { id, name, steps }. A step is { id, pose, title, say, page, targets, stage, waits, enter, big }: `title` and `say` are
// words or a function of the guide's memory; `stage(host, g)` fills the place for things to do and may return { key(event) };
// a `live` step leaves the thing it points at free to use, and goes on once `until()` is true;
// a step that `waits` goes on once the stage has called g.done(). g.tell(words, pose) lets Atlas answer.
import { $, esc, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { still } from './motion.js';
import { zoomNow } from './textsize.js';
import { atlas } from './atlas.js';
import { shown, slowly } from './atlas-prefs.js';
import { boxOf, findTarget, placeCard, tagMenu } from './tour.js';

const TRIES = 60, GUARDED = ['pointerdown', 'mousedown', 'click'];
let open = null;
/** True while a guide is on screen: the pages it visits are not counted as your own visits. */
export const guiding = () => !!open;

/** The first thing on the page that a step can point at: a data-tour name, or a selector when it starts with # . or [. */
export function findAny(names) {
  for (const n of names) {
    if (!/^[#.[]/.test(n)) { const el = findTarget([n]); if (el) return el; continue; }
    for (const el of document.querySelectorAll(n)) { const r = el.getBoundingClientRect(); if (r.width >= 8 && r.height >= 8 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('dialog.guide')) return el; }
  }
  return null;
}
/** Where a guide was left: { at, memory }, 'done', or null for one never begun. */
export function leftAt(id) {
  const kept = store.getItem(`guide:${id}`); if (!kept || kept === 'done') return kept || null;
  try { const v = JSON.parse(kept); return v && typeof v.at === 'string' ? v : null; } catch { return null; }
}
/** Gives the keyboard to the page itself: to its guide button, or past it where Space belongs to a clock. */
export function focusPage() {
  const b = $('#tClock') ? null : document.querySelector('#view [data-pageguide]'); if (b) return b.focus({ preventScroll: true });
  const m = $('#main'); m.tabIndex = -1; m.focus?.({ preventScroll: true });
}
const keep = (id, v) => store.setItem(`guide:${id}`, v === 'done' ? v : JSON.stringify(v));

export function startGuide(guide, { afresh = false } = {}) {
  if (open) return;
  const { steps } = guide, left = afresh || guide.page ? null : leftAt(guide.id), begun = left && left !== 'done' ? left : null;
  const back = [S.tab, S.sub], opener = document.activeElement, openerId = opener?.id;
  const el = document.createElement('dialog'); el.className = 'tour guide'; el.setAttribute('aria-labelledby', 'gtitle');
  el.innerHTML = `<div class="tourhole"></div>${'<i class="gwall"></i>'.repeat(4)}<div class="tourcard" role="document"></div>`;
  document.body.append(el);
  const hole = el.querySelector('.tourhole'), card = el.querySelector('.tourcard');
  const passed = new Set(), memory = { ...begun?.memory };
  let at = Math.max(0, steps.findIndex(s => s.id === begun?.at)), target = null, run = 0, stage = null, busy = false, pose = '', freed = false, saying = 0, watch = 0;

  const view = () => { const zoom = zoomNow(); return { zoom, width: innerWidth / zoom, height: innerHeight / zoom }; };
  const place = () => {
    const v = view(), box = target?.isConnected ? boxOf(target.getBoundingClientRect(), v.zoom, v) : null;
    Object.assign(hole.style, box ? { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` } : { left: '50%', top: '50%', width: '0px', height: '0px' });
    const spot = placeCard(box, { width: card.offsetWidth, height: card.offsetHeight }, v);
    Object.assign(card.style, { left: `${spot.left}px`, top: `${spot.top}px` });
    if (freed) walls(box, v);
  };
  /** In a live step four walls keep the clicks to the thing in the opening. */
  const walls = (box, v) => el.querySelectorAll('.gwall').forEach((w, i) => {
    const b = box || { left: 0, top: 0, width: 0, height: 0 }, r = b.left + b.width, d = b.top + b.height;
    const [x, y, wide, high] = [[0, 0, v.width, b.top], [0, d, v.width, v.height - d], [0, b.top, b.left, b.height], [r, b.top, v.width - r, b.height]][i];
    Object.assign(w.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(0, wide)}px`, height: `${Math.max(0, high)}px` });
  });
  /** Modal while he explains; free to use, at the place he shows, while you try. */
  const free = on => { if (on !== freed) { freed = on; el.close(); on ? el.show() : el.showModal(); el.classList.toggle('live', on); } };
  const say = words => {
    clearInterval(saying); const p = card.querySelector('#gsay'); p.textContent = words; card.querySelector('.gsr').textContent = words;
    if (!slowly() || still()) return;
    p.innerHTML = words.split(' ').map(w => `<span class="unsaid">${esc(w)}</span>`).join(' ');
    const left = [...p.children]; saying = setInterval(() => { left.shift()?.classList.remove('unsaid'); if (!left.length) clearInterval(saying); }, 55);
  };
  // pages draw late, so the target is looked for, and measured, for a while
  const seek = names => {
    const mine = ++run; let tries = 0;
    const look = () => {
      if (mine !== run || !open) return;
      if (!target?.isConnected && names) { target = findAny(names); target?.scrollIntoView({ block: 'nearest' }); if (freed && target?.tabIndex >= 0) target.focus({ preventScroll: true }); }
      place(); if (++tries < TRIES) requestAnimationFrame(look);
    };
    look();
  };
  const said = v => typeof v === 'function' ? v(memory) : v;
  // a button that was used up or taken away must not take the keyboard with it
  const hold = () => { const a = document.activeElement; if (open && (!a || !card.contains(a) || a.disabled)) card.querySelector('#gtitle')?.focus({ preventScroll: true }); };
  const footer = () => {
    const s = steps[at], last = at === steps.length - 1, waiting = (s.waits || s.live) && !passed.has(s.id);
    const was = document.activeElement, held = was && card.contains(was) ? was.dataset?.g : null;
    card.querySelector('.gfoot').innerHTML = `<span class="muted">${at + 1} of ${steps.length}</span><div class="grow"></div>
      ${at ? '<button data-g="back">Back</button>' : ''}${last ? guide.page ? '<button class="primary" data-g="finish">Done</button>' : '<button data-g="finish">Stop here</button>' : `<button class="${waiting ? '' : 'primary'}" data-g="next">${waiting ? 'Skip this step' : esc(s.next || 'Next')}</button>`}`;
    if (held) card.querySelector(`[data-g="${held}"]`)?.focus({ preventScroll: true });
  };
  const g = {
    memory,
    /** Atlas answers, in the pose that fits. */
    tell(words, as) { say(words); if (as && as !== pose && shown()) card.querySelector('.gwho').innerHTML = atlas(pose = as, !!steps[at].big); place(); },
    /** What the step waited for has happened. */
    done() { if (passed.has(steps[at].id)) return; passed.add(steps[at].id); footer(); card.querySelector('[data-g=next]')?.focus({ preventScroll: true }); place(); },
    next: () => show(at + 1),
    show: () => show(at),                                 // the same step again
    /** Ends the guide as finished, and then does `then` in place of going back to where you were. */
    finish: then => end(true, then),
  };
  async function show(n) {
    if (busy) return;                                     // a step that is still being prepared
    clearInterval(watch); const mine = ++run; at = Math.max(0, Math.min(steps.length - 1, n)); stage = null; target = null;
    const s = steps[at]; if (!guide.page) keep(guide.id, { at: s.id, memory });
    if (s.enter) { busy = true; try { await s.enter(g); } finally { busy = false; } if (mine !== run || !open) return; }
    free(!!s.live);
    if (s.page && (S.tab !== s.page || S.sub)) switchTab(s.page)?.catch?.(() => {});
    pose = s.pose;
    card.className = `tourcard gcard ${s.big ? 'big' : ''} ${s.stage ? 'staged' : ''}`;
    card.innerHTML = `<button class="ghost gclose" data-g="end">Close</button><div class="gtop">${shown() ? `<div class="gwho">${atlas(s.pose, !!s.big)}</div>` : ''}
      <div class="gwords"><h2 id="gtitle" tabindex="-1">${esc(said(s.title))}</h2><p id="gsay" aria-hidden="true"></p><p class="gsr" aria-live="polite"></p></div></div>
      ${s.stage ? '<div class="gstage"></div>' : ''}<div class="row gfoot"></div>`;
    say(said(s.say)); footer(); card.scrollTop = 0;
    if (s.live) watch = setInterval(() => { if (s.until()) { clearInterval(watch); passed.add(s.id); show(at + 1); } }, 120);
    else (s.waits && !passed.has(s.id) ? card.querySelector('#gtitle') : card.querySelector('[data-g=next]') || card.querySelector('#gtitle')).focus({ preventScroll: true });
    if (s.stage) stage = s.stage(card.querySelector('.gstage'), g) || null;
    seek(s.targets);
  }
  const end = (finished, then) => {
    if (!open) return;
    run++; stage = null; clearInterval(watch); clearInterval(saying); document.removeEventListener('keydown', outside, true); GUARDED.forEach(t => document.removeEventListener(t, guard, true)); document.removeEventListener('focusin', stay, true); removeEventListener('resize', place); removeEventListener('scroll', place, true);
    if (finished || !guide.page) keep(guide.id, finished ? 'done' : { at: steps[at].id, memory });
    el.close(); el.remove(); open = null; guide.leave?.();
    if (then) return then();
    const giveBack = () => {
      if (guide.page && $('#tClock') || !opener || opener === document.body && guide.page) return focusPage();
      if (guide.page && !opener.isConnected && !document.getElementById(openerId)) return focusPage();
      const to = opener?.isConnected ? opener : openerId ? document.getElementById(openerId) : null; (to || $('#view [data-atlas]') || $('#withatlas') || $('#main')).focus?.({ preventScroll: true }); };
    if (guide.page && S.tab === back[0]) {
      giveBack(); const lost = () => { if (!open && (!document.activeElement || document.activeElement === document.body)) focusPage(); };
      return void setTimeout(lost, 400);                      // a case panel that closes now lets go of the keyboard a moment later
    }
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
    if (stage?.key?.(e)) { e.preventDefault(); return hold(); }
    if (e.key === 'ArrowLeft' && at) { e.preventDefault(); show(at - 1); }
    else if (e.key === 'ArrowRight' && at < steps.length - 1 && (!(steps[at].waits || steps[at].live) || passed.has(steps[at].id))) { e.preventDefault(); show(at + 1); }
  };
  // `at` is already on the next step while that one is prepared, and it may have nothing to wait for
  const waiting = () => !!steps[at].until && !steps[at].until();
  // in a live step the keyboard may be on the page: Escape still ends the guide
  const outside = e => { if (freed && e.key === 'Escape' && !el.contains(e.target)) { e.preventDefault(); e.stopPropagation(); end(false); }
    else if (freed && e.key === 'Tab' && !el.contains(e.target) && waiting()) {      // between the thing he shows and his card
      const all = card.querySelectorAll('button'); e.preventDefault(); e.stopPropagation(); all[e.shiftKey ? all.length - 1 : 0]?.focus();
    }
    else if (freed && !el.contains(e.target) && waiting() && !['Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); } };     // no shortcuts of the page
  document.addEventListener('keydown', outside, true);
  // the thing he shows is used as a whole: its own small buttons rest, and the keyboard stays with it
  const own = e => freed && !el.contains(e.target) && waiting() && e.target !== target;
  const guard = e => { if (!own(e)) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'click' && target?.contains(e.target)) target.click(); };
  const stay = e => { if (own(e) && target) target.focus({ preventScroll: true }); };
  GUARDED.forEach(t => document.addEventListener(t, guard, true)); document.addEventListener('focusin', stay, true);
  addEventListener('resize', place); addEventListener('scroll', place, true);
  open = el; tagMenu(); el.showModal(); show(at);
  if (!still()) requestAnimationFrame(() => el.classList.add('moves'));
}
