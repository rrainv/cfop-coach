// What matters at each step of a first solve; every other sticker is grey.
import { FIRST } from './route-text.js';

export const STAGES = FIRST.map(l => l.stage).filter(Boolean);
/** Greys out what a step does not care about. It goes by the colours of a piece, so it stays right while the cube turns. */
export function only(stage) {
  const level = STAGES.indexOf(stage), every = STAGES.length - 1;
  return stickers => {
    const pieces = {}; for (const [p, , c] of stickers) (pieces[p] ||= []).push(c);
    return stickers.map(([p, n, c]) => {
      const cs = pieces[p], edge = cs.length === 2, top = cs.includes('Y');
      const show = cs.length === 1 || level === every || (cs.includes('W') && (edge || level >= 1)) || (!top && level >= 2)
        || (top && level >= 3 && c === 'Y' && (edge || level >= 4)) || (top && level >= 5 && !edge);
      return [p, n, show ? c : 'X'];
    });
  };
}
/** Only the centres, the cross and one pair, so the eye goes to the pieces the lesson is about. */
export const onlyPair = pair => stickers => {
  const pieces = {}; for (const [p, , c] of stickers) (pieces[p] ||= []).push(c);
  return stickers.map(s => { const cs = pieces[s[0]], rest = cs.filter(c => c !== 'W').sort().join('');
    return cs.length === 1 || (cs.length === 2 && cs.includes('W')) || rest === [...pair].sort().join('') ? s : [s[0], s[1], 'X']; });
};
