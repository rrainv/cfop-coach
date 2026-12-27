// The six sticker colours: the standard set, one for colour blindness, or your own.
import { store } from './store.js';

export const FACE_NAMES = [['Y', 'Yellow side'], ['W', 'White side'], ['G', 'Green side'], ['B', 'Blue side'], ['R', 'Red side'], ['O', 'Orange side']];
// The second set was chosen by simulating protan, deutan and tritan vision: its closest pair is over twice as far apart
// as red and green in the standard set.
export const PALETTES = {
  standard: { name: 'Standard', colours: { Y: '#f2c31a', W: '#eeeef0', G: '#2fa857', B: '#3672c4', R: '#d6444a', O: '#ea8424' } },
  clear: { name: 'Colour-blind friendly', colours: { Y: '#ffe93b', W: '#ffffff', G: '#56c4b0', B: '#1d3fc4', R: '#6e0f2e', O: '#d9731a' } },
};
export const coloursNow = () => ({ ...PALETTES.standard.colours, ...JSON.parse(store.getItem('colours') || '{}') });
export function applyColours() {
  const root = document.documentElement.style, own = store.getItem('colours');
  for (const [k] of FACE_NAMES) own ? root.setProperty(`--c-${k}`, coloursNow()[k]) : root.removeProperty(`--c-${k}`);
  own ? root.setProperty('--yellow', coloursNow().Y) : root.removeProperty('--yellow');
}
export function setColours(colours) {
  JSON.stringify(colours) === JSON.stringify(PALETTES.standard.colours) ? store.removeItem('colours') : store.setItem('colours', JSON.stringify(colours));
  applyColours();
}
