// The small dropdown of a card or a row. A list can have hundreds, and the browser is very slow to lay out that many
// real ones (with content-visibility it goes through them one at a time: half a second for the OLL page). So each is a
// button that looks the same, and becomes the real <select> when you point at it or reach it with the keyboard.
import { esc } from './html.js';

const LISTS = {};
/** The choices of a kind of dropdown: [[value, words]]. */
export const setList = (kind, options) => { LISTS[kind] = options; };
/** `data` is the attribute the page looks for, such as `data-act="status"`; the page hears a normal change event. */
export const pickHtml = (kind, value, name, data) => {
  const words = LISTS[kind].find(o => String(o[0]) === String(value))?.[1] ?? '';
  return `<button type="button" class="asselect" data-pick="${kind}" data-value="${esc(value)}" aria-haspopup="listbox" aria-label="${esc(name)}: ${esc(words)}" data-name="${esc(name)}" ${data}>${esc(words)}</button>`;
};

function real(button) {
  const select = document.createElement('select'), { pick, value, name, ...rest } = button.dataset;
  for (const [v, words] of LISTS[pick]) select.add(new Option(words, v, false, String(v) === value));
  select.setAttribute('aria-label', name); Object.assign(select.dataset, rest);
  const focused = document.activeElement === button;
  button.replaceWith(select); if (focused) select.focus({ preventScroll: true });
  return select;
}
if (globalThis.document?.addEventListener) {
  const swap = e => { const b = e.target.closest?.('button.asselect[data-pick]'); if (b) real(b); };
  document.addEventListener('pointerover', swap); document.addEventListener('focusin', swap);
  // a tap or a screen reader presses it without either of them first
  document.addEventListener('click', e => { const b = e.target.closest?.('button.asselect[data-pick]'); if (!b) return; e.stopPropagation(); const s = real(b); s.focus(); try { s.showPicker(); } catch { /* not allowed without a click of the user */ } }, true);
}
