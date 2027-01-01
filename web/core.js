// Shared state and small helpers used by every screen.
import { blocked, keyed, pressesButton } from './dialog.js';
export { keyed };
import { request } from './net.js';

export const $ = (s, r = document) => r.querySelector(s);
import { esc } from './html.js';
export { esc };
// an error without a readable message (a crash page, a list of field errors) still says something plain
export const api = (u, o) => request(u, o).then(r => r.ok ? r.json() : r.json().catch(() => ({})).then(e => Promise.reject(Object.assign(new Error(typeof e.detail === 'string' ? e.detail : `the request failed (${r.status})`), { status: r.status }))));
export const put = (u, b) => api(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
export const post = (u, b) => api(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

export const STATUSES = ['unseen', 'learning', 'shaky', 'comfortable', 'mastered', 'suspended'];

export const S = { gen: 0, scope: new AbortController(), data: null, user: {}, tab: 'oll', views: { oll: 'top', pll: 'top', f2l: 'top' }, focus: new Set(), q: '', group: '', status: '', stack: [], timers: new Set() };
export const caseOf = (stage, id) => S.data.stages[stage].find(c => String(c.id) === String(id));
/** The session the timer opens with for an event. Warm-up is a state of the timer beside your session, which is not forgotten. */
export function chooseSession(event, name) {
  S.warm = { ...S.warm, [event]: name === 'warm-up' };
  if (name !== 'warm-up') S.timerSession = { ...S.timerSession, [event]: name };
}
export const stateOf = (stage, id) => S.user[`${stage}:${id}`] || { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [] };

// ---------- timers (all rAF loops are cancelled on tab switch / modal close) ----------
export function startTimer(el) {
  const t0 = performance.now(); let raf = 0, stopped = 0;
  const tick = () => { if (stopped) return; el.textContent = ((performance.now() - t0) / 1000).toFixed(2); raf = requestAnimationFrame(tick); };
  const h = { stop() { stopped ||= performance.now(); cancelAnimationFrame(raf); S.timers.delete(h); return stopped - t0; } };
  S.timers.add(h); tick(); return h;
}
// Leaving a view stops its timers, removes its key handlers and marks in-flight loads as stale.
export const cancelTimers = () => { S.gen++; S.scope.abort(); S.scope = new AbortController(); [...S.timers].forEach(h => h.stop()); S.mounted?.destroy(); S.mounted = null;
  const pop = globalThis.document?.getElementById('pop'); if (pop) pop.hidden = true;                     // its word is gone with the page
};
/** Something could not be fetched: say why, and let it be tried again. */
export const failed = (host, e, again) => {
  host.innerHTML = `<p>That did not work: ${esc(e.message)}</p><p class="row center"><button data-retry>Try again</button></p>`;
  const b = host.querySelector('[data-retry]'); if (b) b.onclick = () => again();
};
/** With the keyboard: the next Tab begins in the page and not in the menu, after what you pressed is gone. */
export function intoPage() {
  const main = document.querySelector('#main'); if (!keyed() || !main || $('#view')?.contains(document.activeElement)) return;
  main.tabIndex = -1; main.focus({ preventScroll: true });
}
// quiet behind dialogs; the returned function removes the handler, for a screen that redraws itself
export const onViewKey = fn => {
  const handler = e => { if (!blocked() && !pressesButton(e)) fn(e); };
  document.addEventListener('keydown', handler, { signal: S.scope.signal });
  return () => document.removeEventListener('keydown', handler);
};
// `S.pageButton(title)` is set by app.js: the button that explains the page, for pages that have a guide
export const head = (title, right = '') => `<div class="head"><h1>${title}</h1>${S.pageButton?.(title) || ''}<div class="grow"></div>${right}</div>`;

/** A short message. What went wrong and why are two texts, so that each finds its translation. A long one stays longer. */
export function toast(m) {
  const t = $('#toast'), two = /^((?:That did not work|That was not saved|This round was not saved|Nothing was brought in):) ([^]+)$/.exec(m), part = s => Object.assign(document.createElement('span'), { textContent: s });
  t.setAttribute('role', 'status'); if (two) t.replaceChildren(part(two[1]), ' ', part(two[2])); else t.textContent = m;
  t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, Math.min(9000, Math.max(2200, String(m).length * 60)));
}
