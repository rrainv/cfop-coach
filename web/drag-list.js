// A list you put in order by dragging. The row follows the pointer and the others make room; with the keyboard the arrow
// keys move the row whose handle is focused. The page keeps the order: it hears the new one through `moved`.
import { still, DUR, EASE_MOVE } from './motion.js';
import { zoomNow } from './textsize.js';

/** The list with the entry at `from` put at `to`. */
export const moveTo = (list, from, to) => { const out = [...list]; out.splice(to, 0, ...out.splice(from, 1)); return out; };
/** Where the dragged row would land: `tops` and `heights` of all rows, `by` how far it was moved. */
export function landing(tops, heights, from, by) {
  const middle = tops[from] + heights[from] / 2 + by; let to = from;
  for (let i = 0; i < tops.length; i++) { const half = tops[i] + heights[i] / 2; if (i > from && middle > half) to = i; if (i < from && middle < half) { to = i; break; } }
  return to;
}

/** Rows are `[data-row]` in `host`, each with a `[data-grip]` in it. `moved(from, to, byKeyboard)` changes the order and draws again. */
export function dragList(host, moved) {
  let busy = false;                                            // a row is held, or on its way to its place
  const rows = () => [...host.querySelectorAll('[data-row]')];
  host.addEventListener('keydown', e => {
    const grip = e.target.closest('[data-grip]'), by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!grip || !by) return;
    e.preventDefault(); if (busy) return;
    const list = rows(), from = list.indexOf(grip.closest('[data-row]')), to = from + by;
    if (to >= 0 && to < list.length) moved(from, to, true);
  });
  host.addEventListener('pointerdown', e => {
    const grip = e.target.closest('[data-grip]'); if (!grip || e.button) return;
    e.preventDefault(); if (busy) return; busy = true; grip.focus({ preventScroll: true });
    const list = rows(), row = grip.closest('[data-row]'), from = list.indexOf(row), z = zoomNow(), main = host.closest('#main');
    const boxes = list.map(r => r.getBoundingClientRect()), tops = boxes.map(b => b.top / z), heights = boxes.map(b => b.height / z);
    const step = (list[from + 1] ? tops[from + 1] - tops[from] : from ? tops[from] - tops[from - 1] : heights[from]), scroll0 = main?.scrollTop || 0;
    let to = from, y = e.clientY, going = true;
    grip.setPointerCapture?.(e.pointerId); row.classList.add('dragged'); host.classList.add('dragging');
    const place = () => {
      const by = (y - e.clientY) / z + (main?.scrollTop || 0) - scroll0, low = tops[0] - tops[from], high = tops.at(-1) - tops[from];
      const at = Math.max(low - 6, Math.min(high + 6, by));
      row.style.transform = `translateY(${at}px)`; to = landing(tops, heights, from, at);
      list.forEach((r, i) => { if (r !== row) r.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
    };
    // near the edge of the page the list scrolls along
    const edge = () => { if (!going) return; if (!row.isConnected) return stop(false); const box = main?.getBoundingClientRect(); if (box) { const by = y < box.top + 40 ? -8 : y > box.bottom - 40 ? 8 : 0; if (by) { main.scrollTop += by; place(); } } requestAnimationFrame(edge); };
    const move = ev => { y = ev.clientY; place(); };
    const stop = keep => {
      if (!going) return; going = false;
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', no); grip.removeEventListener('lostpointercapture', no); removeEventListener('keydown', esc, true);
      const end = () => { busy = false; list.forEach(r => { r.style.transform = ''; }); row.classList.remove('dragged'); host.classList.remove('dragging'); if (keep && to !== from) moved(from, to, false); };
      const land = keep ? tops[to] - tops[from] + (to > from ? heights[to] - heights[from] : 0) : 0;
      if (!keep) list.forEach(r => { if (r !== row) r.style.transform = ''; });
      if (still() || !row.animate || !row.isConnected) return end();
      row.animate([{ transform: row.style.transform || 'none' }, { transform: `translateY(${land}px)` }], { duration: DUR.fast, easing: EASE_MOVE, fill: 'forwards' }).finished.then(a => { end(); a.cancel(); }, end);
    };
    const up = () => stop(true), no = () => stop(false), esc = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stop(false); } };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', no); grip.addEventListener('lostpointercapture', no); addEventListener('keydown', esc, true);
    requestAnimationFrame(edge);
  });
}
