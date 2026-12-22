// Shared state and small helpers used by every screen.
import { blocked } from './dialog.js';

export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const api = (u, o) => fetch(u, o).then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.detail || r.status))));
export const put = (u, b) => api(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
export const post = (u, b) => api(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

export const STATUSES = ['unseen', 'learning', 'shaky', 'comfortable', 'mastered', 'suspended'];

export const S = { gen: 0, scope: new AbortController(), data: null, user: {}, tab: 'oll', views: { oll: 'top', pll: 'top', f2l: 'top' }, focus: new Set(), q: '', group: '', status: '', stack: [], timers: new Set() };
export const caseOf = (stage, id) => S.data.stages[stage].find(c => String(c.id) === String(id));
export const stateOf = (stage, id) => S.user[`${stage}:${id}`] || { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [] };

// ---------- timers (all rAF loops are cancelled on tab switch / modal close) ----------
export function startTimer(el) {
  const t0 = performance.now(); let raf = 0, stopped = false;
  const tick = () => { if (stopped) return; el.textContent = ((performance.now() - t0) / 1000).toFixed(2); raf = requestAnimationFrame(tick); };
  const h = { stop() { stopped = true; cancelAnimationFrame(raf); S.timers.delete(h); return performance.now() - t0; } };
  S.timers.add(h); tick(); return h;
}
// Leaving a view stops its timers, removes its key handlers and marks in-flight loads as stale.
export const cancelTimers = () => { S.gen++; S.scope.abort(); S.scope = new AbortController(); [...S.timers].forEach(h => h.stop()); S.mounted?.destroy(); S.mounted = null; };
// quiet behind dialogs; the returned function removes the handler, for a screen that redraws itself
export const onViewKey = fn => {
  const handler = e => { if (!blocked()) fn(e); };
  document.addEventListener('keydown', handler, { signal: S.scope.signal });
  return () => document.removeEventListener('keydown', handler);
};
export const head = (title, right = '') => `<div class="head"><h1>${title}</h1><div class="grow"></div>${right}</div>`;

export function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2200); }
