// Text size: the whole interface is zoomed, so every size stays in proportion.
import { store } from './store.js';

export const SIZES = [['small', 'Small', 0.9], ['normal', 'Normal', 1], ['large', 'Large', 1.12], ['larger', 'Larger', 1.25]];
/** The layouts change at widths and heights of the window, and the browser does not zoom those: at 125% a window of 1280 has room for 1024. */
export const scaled = (query, zoom) => zoom === 1 ? query : query.replace(/((min|max)-(?:width|height):\s*)([\d.]+)px/g, (_, name, end, px) => `${name}${+(end === 'max' ? (+px + 1) * zoom - .02 : px * zoom).toFixed(2)}px`);          // "up to 1239" ends right below the scaled 1240
const written = new Map();                                                 // each rule with a width or height in it, as the style sheet has it
function scaleWidths(zoom) {
  if (zoom === 1 && !written.size) return;
  for (const sheet of document.styleSheets || []) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }          // a sheet of someone else, such as a browser extension
    for (const r of rules) if (r.media && (written.has(r) || /-(width|height):/.test(r.media.mediaText))) {
      if (!written.has(r)) written.set(r, r.media.mediaText);
      r.media.mediaText = scaled(written.get(r), zoom);
    }
  }
}
export const sizeNow = () => SIZES.find(s => s[0] === store.getItem('textSize')) || SIZES[1];
export function applyTextSize() {
  const [id, , zoom] = sizeNow(), root = document.documentElement;
  root.style.zoom = zoom === 1 ? '' : String(zoom);
  root.dataset.size = id; scaleWidths(zoom);
  root.style.setProperty?.('--vh', `${1 / zoom}vh`); root.style.setProperty?.('--vw', `${1 / zoom}vw`);   // the browser zooms these units too
}
export function setTextSize(id) { id === 'normal' ? store.removeItem('textSize') : store.setItem('textSize', id); applyTextSize(); }
/** Screen positions come zoomed; styles are written unzoomed. Divide the first by this. */
export const zoomNow = () => +globalThis.document?.documentElement.style.zoom || 1;
