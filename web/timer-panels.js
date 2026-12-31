// Where the panels beside the clock stand: left or right of it, in which order, and which ones are put away. The clock itself
// never moves. The panels are arranged in a mode of its own, in which the timer does not listen.
import { store } from './store.js';

export const PANELS = [['times', 'Averages'], ['next', 'Next solve'], ['list', 'Latest solves'], ['tools', 'Tools'], ['more', 'A second tool']];
const IDS = PANELS.map(p => p[0]), SIDES = ['left', 'right', 'off'], NAME = Object.fromEntries(PANELS), KEY = 'timerPanels';
export const USUAL = { left: ['times', 'next', 'list'], right: ['tools'], off: ['more'] };

/** The kept layout, with every panel in it exactly once, whatever was kept. */
export function readLayout(text) {
  let x = {}; try { x = JSON.parse(text || '{}') || {}; } catch { /* nothing usable */ }
  const seen = new Set(), out = {};
  for (const s of SIDES) out[s] = (Array.isArray(x[s]) ? x[s] : []).filter(id => IDS.includes(id) && !seen.has(id) && seen.add(id));
  for (const s of SIDES) for (const id of USUAL[s]) if (!seen.has(id)) out[s].push(id);
  return out;
}
/** The layout after a panel went to a place: `at` counts among the panels already there, without the one that moves. */
export function moved(layout, id, side, at = Infinity) {
  const out = Object.fromEntries(SIDES.map(s => [s, layout[s].filter(x => x !== id)]));
  out[side].splice(Math.max(0, Math.min(at, out[side].length)), 0, id);
  return out;
}
/** One place up (-1) or down (1). */
export function nudged(layout, id, by) {
  const side = SIDES.find(s => layout[s].includes(id)), at = layout[side].indexOf(id) + by;
  return at < 0 || at >= layout[side].length ? layout : moved(layout, id, side, at);
}
export const layoutNow = () => readLayout(store.getItem(KEY));
export const isShown = (id, layout = layoutNow()) => !layout.off.includes(id);

/** Puts the panels of a timer where the layout says. */
export function place(timer, layout = layoutNow()) {
  const of = id => timer.querySelector(`[data-panel="${id}"]`);
  for (const [side, box] of [['left', '.tleft'], ['right', '.tright'], ['off', '.tleft']]) {
    const col = timer.querySelector(box);
    layout[side].forEach(id => { const p = of(id); if (!p) return; p.hidden = side === 'off'; col.append(p); });
  }
  for (const side of ['left', 'right']) {
    timer.classList.toggle(`no-${side}`, !layout[side].length);
    timer.classList.toggle(`wide-${side}`, layout[side].some(id => id === 'tools' || id === 'more'));
  }
}

/** Which place a point means: the nearer column, and before which of its panels. `cols`: { left: {box, mids}, right: … }, mids the middles of its panels. */
export function target(x, y, cols) {
  const far = b => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
  const side = far(cols.left.box) <= far(cols.right.box) ? 'left' : 'right';
  return { side, at: cols[side].mids.filter(m => m < y).length };
}

/** The mode in which the panels are moved. `changed` hears the new layout; the answer ends the mode. */
export function arrange(timer, changed, ended) {
  let layout = layoutNow(), drag = null;
  const events = new AbortController(), on = { signal: events.signal }, $ = s => timer.querySelector(s), $$ = s => [...timer.querySelectorAll(s)];
  const bar = document.createElement('div'), line = document.createElement('div'); bar.className = 'tarrange'; line.className = 'tdrop'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Arrange the panels');
  const set = (next, focus) => { layout = next; store.setItem(KEY, JSON.stringify(layout)); place(timer, layout); changed(layout); heads(); if (focus) $(`[data-panel="${focus[0]}"] [data-do="${focus[1]}"]:not(:disabled), [data-panel="${focus[0]}"] [data-do]:not(:disabled)`)?.focus(); };
  function heads() {
    $$('.tphead').forEach(h => h.remove());
    for (const side of ['left', 'right']) layout[side].forEach((id, i) => {
      const h = document.createElement('div'); h.className = 'tphead';
      h.innerHTML = `<b>${NAME[id]}</b><button type="button" class="sm" data-do="up" ${i ? '' : 'disabled'} title="Up" aria-label="${NAME[id]}: up">↑</button><button type="button" class="sm" data-do="down" ${i < layout[side].length - 1 ? '' : 'disabled'} title="Down" aria-label="${NAME[id]}: down">↓</button><button type="button" class="sm" data-do="over" title="Other side" aria-label="${NAME[id]}: other side">${side === 'left' ? '→' : '←'}</button><button type="button" class="sm" data-do="off" title="Hide" aria-label="${NAME[id]}: hide">×</button>`;
      $(`[data-panel="${id}"]`).prepend(h);
    });
    bar.innerHTML = `<span class="muted">Drag a panel, or use its arrows.</span>${layout.off.map(id => `<button type="button" class="sm" data-show="${id}">Show: ${NAME[id]}</button>`).join('')}<span class="grow"></span><button type="button" class="sm ghost" data-usual>As it was</button><button type="button" class="sm primary" data-done>Done</button>`;
  }
  const drop = keep => { if (!drag) return; const d = drag; drag = null; line.remove(); d.el.classList.remove('dragged'); if (keep && d.to) set(moved(layout, d.id, d.to.side, d.to.at)); };
  function follow(e) {
    if (!drag || e.pointerId !== drag.pointer) return;
    if (!drag.going && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.going = true; drag.el.classList.add('dragged');
    const col = side => { const el = $(side === 'left' ? '.tleft' : '.tright'), all = layout[side].filter(id => id !== drag.id).map(id => $(`[data-panel="${id}"]`)); return { el, all, box: el.getBoundingClientRect(), mids: all.map(p => { const b = p.getBoundingClientRect(); return b.top + b.height / 2; }) }; };
    const cols = { left: col('left'), right: col('right') }; drag.to = target(e.clientX, e.clientY, cols);
    const { el, all } = cols[drag.to.side], next = all[drag.to.at], top = el.getBoundingClientRect().top;       // the line lies over the page, so nothing moves while you look for a place
    const y = next ? next.getBoundingClientRect().top - 7 : all.length ? all.at(-1).getBoundingClientRect().bottom + 5 : top + 4;
    if (line.parentNode !== el) el.append(line);
    line.style.top = `${y - top}px`;
  }
  timer.classList.add('arranging'); timer.append(bar); heads(); bar.querySelector('[data-done]').focus();
  timer.addEventListener('pointerdown', e => {
    const h = e.target.closest('.tphead'); if (!h || e.target.closest('button') || e.button) return;
    e.preventDefault(); const el = h.closest('[data-panel]'); drag = { id: el.dataset.panel, el, pointer: e.pointerId, x: e.clientX, y: e.clientY, to: null, going: false };
  }, on);
  addEventListener('pointermove', follow, on);
  addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pointer) drop(drag.going); }, on);
  addEventListener('pointercancel', () => drop(false), on); addEventListener('blur', () => drop(false), on);
  timer.addEventListener('click', e => {
    const b = e.target.closest('button'), id = b?.closest('[data-panel]')?.dataset.panel; if (!b) return;
    if (b.dataset.done !== undefined) return end();
    if (b.dataset.usual !== undefined) return set(readLayout(''));
    if (b.dataset.show) return set(moved(layout, b.dataset.show, USUAL.left.includes(b.dataset.show) ? 'left' : 'right'), [b.dataset.show, 'up']);
    const what = b.dataset.do; if (!what) return;
    const side = layout.left.includes(id) ? 'left' : 'right';
    if (what === 'off') { set(moved(layout, id, 'off')); bar.querySelector(`[data-show="${id}"]`).focus(); }
    else set(what === 'over' ? moved(layout, id, side === 'left' ? 'right' : 'left') : nudged(layout, id, what === 'up' ? -1 : 1), [id, what]);
  }, on);
  addEventListener('keydown', e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); if (drag) drop(false); else end(); }, { ...on, capture: true });
  function end() { drop(false); events.abort(); bar.remove(); $$('.tphead').forEach(h => h.remove()); timer.classList.remove('arranging'); ended?.(); }
  return end;
}
