// What you chose about Atlas in the settings. Every one of these is as before until you change it.
import { store } from './store.js';
/** False: his words only, without the figure. */
export const shown = () => store.getItem('atlasShow') !== 'words';
/** True: his words appear one after the other. */
export const slowly = () => store.getItem('atlasPace') === 'words';
/** Whether he may offer his help by himself: once each time the app starts, and never again after you passed him over twice. */
export const offers = () => store.getItem('atlasOffers') !== 'off';
export function setOffers(on) { on ? store.removeItem('atlasOffers') : store.setItem('atlasOffers', 'off'); store.removeItem('atlasPassed'); }
/** You took his offer, or passed it over. */
export function answered(took) {
  if (took) return store.removeItem('atlasPassed');
  const n = (+store.getItem('atlasPassed') || 0) + 1;
  if (n >= 2) setOffers(false); else store.setItem('atlasPassed', n);
}
