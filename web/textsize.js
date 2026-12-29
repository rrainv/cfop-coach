// Text size: the whole interface is zoomed, so every size stays in proportion.
import { store } from './store.js';

export const SIZES = [['small', 'Small', 0.9], ['normal', 'Normal', 1], ['large', 'Large', 1.12], ['larger', 'Larger', 1.25]];
export const sizeNow = () => SIZES.find(s => s[0] === store.getItem('textSize')) || SIZES[1];
export function applyTextSize() {
  const [id, , zoom] = sizeNow(), root = document.documentElement;
  root.style.zoom = zoom === 1 ? '' : String(zoom);
  root.dataset.size = id;
  root.style.setProperty?.('--vh', `${1 / zoom}vh`); root.style.setProperty?.('--vw', `${1 / zoom}vw`);   // the browser zooms these units too
}
export function setTextSize(id) { id === 'normal' ? store.removeItem('textSize') : store.setItem('textSize', id); applyTextSize(); }
/** Screen positions come zoomed; styles are written unzoomed. Divide the first by this. */
export const zoomNow = () => +globalThis.document?.documentElement.style.zoom || 1;
