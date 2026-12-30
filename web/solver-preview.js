// The picture under the scramble field of a solver: it follows while you type, so you can hold your own puzzle beside it.
import { api, S } from './core.js';

/** `draw(sides)` gives the picture. A half-written move leaves the last picture as it is. Returns stop(), for when the answer is drawn in `out`. */
export function preview(input, out, event, draw, words) {
  const gen = S.gen; let turn = 0, wait = 0;
  const show = async () => {
    const mine = ++turn, scramble = input.value.trim(); let sides;
    try { sides = await api(`/api/tools/net?event=${event}&scramble=${encodeURIComponent(scramble)}`); } catch { return; }
    if (gen !== S.gen || mine !== turn) return;
    out.innerHTML = `<div class="twoout"><div>${draw(sides)}</div><p class="muted">${scramble ? 'This is how it looks after these moves. Compare it with your own before you solve it.' : `This is ${words} before the first move. The picture follows while you type.`}</p></div>`;
  };
  input.addEventListener('input', () => { turn++; clearTimeout(wait); wait = setTimeout(show, 120); });
  show();
  return () => { turn++; clearTimeout(wait); };
}
