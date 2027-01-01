// Keyboard for the timer: +2, DNF, delete with undo, next scramble, comment, and "any key stops".
import { cut } from './html.js';
import { api, post, toast } from './core.js';
import { ask, blocked } from './dialog.js';

const QUIET = 600;                 // ms after a stop: hands slamming the keyboard must not give a penalty or delete
const typing = e => e.target.matches?.('input,select,textarea,[contenteditable]');

/** timer: {state, stopped, last, setLast, forget, rows, press, refresh}, from mountTimer. Returns a function that removes the keys. */
export function timerKeys(timer, root, opts) {
  const $ = s => root.querySelector(s);
  let pressed = 0;

  async function remove(x = timer.last()) {
    if (!x) return;
    const newest = timer.last()?.id === x.id;              // an older one was picked from the list: the clock is not about it
    if (newest) timer.setLast(null);                                   // cleared first: a double press deletes once
    const at = timer.dropped(), still = () => timer.dropped() === at;   // no run cancelled and no save failed since
    let gone;
    try { gone = (await post('/api/solve-list/delete', { ids: [x.id] })).deleted; }
    catch (e) { if (newest && still()) timer.setLast(x); return toast('Not deleted: ' + e.message); }
    const putBack = newest && still() ? timer.forget(x.id) : () => {};
    await timer.refresh();
    const box = document.querySelector('#toast');
    box.setAttribute('role', 'status'); box.innerHTML = 'Solve deleted. <button class="sm" data-undo title="Ctrl+Z">Undo</button>'; box.hidden = false;
    clearTimeout(toast.t); const away = () => { if (box.contains(document.activeElement)) toast.t = setTimeout(away, 2000); else box.hidden = true; }; toast.t = setTimeout(away, 8000);
    box.querySelector('[data-undo]').onclick = async () => {
      try { await post('/api/solve-list/restore', { rows: gone }); } catch (e) { return toast('Not restored: ' + e.message); }
      if (newest && !timer.last() && still()) { timer.setLast(x); putBack(); }
      toast('Solve restored'); await timer.refresh();
    };
  }
  async function comment() {
    const x = timer.last(); if (!x) return;
    const note = await ask({ title: 'Comment on this solve', input: timer.rows().find(r => r.id === x.id)?.note || '' });
    if (note === null) return;
    await api(`/api/solve-list/solve/${x.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: cut(note, 2000) }) });
    await timer.refresh();
  }

  const actions = { 2: () => $('#tPlus').onclick(), d: () => $('#tDnf').onclick(), delete: () => remove(), backspace: () => remove(), c: comment, n: () => $('#tNew').onclick(), l: () => $('#tBig')?.onclick?.() };
  const key = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented || typing(e) || blocked()) return;
    const state = timer.state(), act = actions[String(e.key).toLowerCase()];
    if (!act || (state !== 'idle' && state !== 'done') || performance.now() - timer.stopped() < QUIET) return;
    e.preventDefault(); act();
  };
  // Taken before every other handler, so the key that stops does nothing else
  const stop = e => {
    if (!opts.anyKey || timer.state() !== 'running' || e.key === 'Escape' || e.key === 'Meta' || blocked()) return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat || performance.now() - pressed < 150) return;         // two hands at once are one press
    pressed = performance.now(); timer.press();
  };
  document.addEventListener('keydown', stop, true); document.addEventListener('keydown', key);
  $('#tDel').onclick = () => remove();                                           // the button offers the same undo
  const off = () => { document.removeEventListener('keydown', stop, true); document.removeEventListener('keydown', key); };
  off.remove = remove;                                                   // the list of times deletes the same way
  return off;
}
