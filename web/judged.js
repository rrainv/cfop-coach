// A task of the Practice pages can also be a round of a lesson. The task says how it went with judged(); a lesson listens.
/** `ok`: solved. `help`: the answer was shown before it was solved. `once`: this was the only try, and a miss was a wrong look. */
export const judged = (el, ok, help = false, once = false) => { if (el.isConnected !== false && typeof CustomEvent === 'function') el.dispatchEvent?.(new CustomEvent('judged', { bubbles: true, detail: { ok, help, once } })); };
/** Inside `host`, "Next" belongs to the lesson and not to the task. */
export function listen(host, heard, next) {
  host.addEventListener('judged', e => { e.stopPropagation(); heard(e.detail); });
  host.addEventListener('click', e => { if (e.target.closest?.('[data-next]')) { e.stopPropagation(); e.preventDefault(); next(); } }, true);
}
