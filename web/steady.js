// Boxes that keep their size while what is in them changes, so that nothing under them jumps.

/** Makes `box` as tall as it has ever been at this width. Call the answer after each change of the text.
 *  `known`: { width: height }, kept by the caller when the box is built again. `most()`: text about as long as it gets, to begin with. */
export function steady(box, known = {}, most) {
  return () => {
    const w = box.clientWidth; if (!w) return;                          // not on the page yet, or not shown
    box.style.minHeight = '';
    let tall = Math.max(known[w] || 0, box.offsetHeight);
    const text = most?.();
    if (text) { const was = box.textContent; box.textContent = text; tall = Math.max(tall, box.offsetHeight); box.textContent = was; }
    known[w] = tall;
    const limit = parseFloat(globalThis.getComputedStyle?.(box).maxHeight);          // a box with a limit, such as the scramble of the large timer
    box.style.minHeight = `${limit < tall ? limit : tall}px`;
  };
}
/** A scramble with the same number of moves, or two more, and every move as wide as the widest: about the longest there is. */
export const longest = scramble => {
  if (!scramble || scramble.includes('\n')) return '';
  const moves = scramble.split(/\s+/), wide = moves.reduce((a, b) => b.length > a.length ? b : a, '');
  return Array(moves.length + 2).fill(wide).join(' ');
};
