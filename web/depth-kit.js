// What the depth-*-text.js files of the other events share: short ways to write a figure for lesson-figs.js.
export const TO = '→', g = name => ({ g: name }), cap = note => ({ note });
export const flow = (...list) => { const note = list.at(-1)?.note ? list.pop().note : undefined; return { flow: list, note }; };
export const chips = (alg, note) => ({ chips: Array.isArray(alg) ? alg : alg.split(' '), note });
export const bars = (rows, note) => ({ bars: rows, note }), scale = (rows, note) => ({ scale: rows, note });
/** `pic(words, paint, setup, more)` draws the puzzle `z` (none: the 3x3). `step(id, case, moves, words, paint, more)` draws a case of a
 *  lesson after so many moves of its alg, so the picture beside the text is the cube that the player below it shows. */
export const figsOf = (z, lessons, held = '') => {
  const pic = (w = '', p = 'all', s = '', more = {}) => ({ ...(z ? { z } : {}), s: `${held} ${s}`.trim(), p, w, ...more });
  const step = (id, i, n, w = '', p = 'all', more = {}) => {
    const c = lessons.find(l => l.id === id).cases[i], all = (c.alg || '').split(' ').filter(Boolean);
    return { ...(z ? { z } : {}), ...(z === 'mega' && c.held ? { held: c.held } : {}), ...(p === 'see' ? { see: c.see || [] } : {}), ...(p.startsWith('go:') ? { rest: all.slice(n < 0 ? all.length : n).join(' ') } : {}), s: [held, c.setup, ...all.slice(0, n < 0 ? all.length : n)].filter(Boolean).join(' '), p, w, ...more };
  };
  return { pic, step };
};
