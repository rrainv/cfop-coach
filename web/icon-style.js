// The icon style of the menu and the buttons. The drawings are in icon-styles.css (built by pipeline/icons.py).
import { store } from './store.js';

export const ICON_STYLES = [['wca', 'WCA'], ['line', 'Line'], ['solid', 'Solid'], ['two', 'Two-tone'], ['puzzle', 'Puzzle'], ['none', 'None']];
export const iconStyle = () => ICON_STYLES.some(([k]) => k === store.getItem('icons')) ? store.getItem('icons') : 'wca';
export const applyIcons = () => { document.documentElement.dataset.icons = iconStyle(); };
export function setIconStyle(style) { store.setItem('icons', style); applyIcons(); }

// eight icons of the menu for each choice: the line name, the name in the other styles, the puzzle, and the words
const SAMPLES = [['cube', 'ev-333', '333', '3x3'], ['cube4', 'ev-four', 'four', '4x4'], ['pyra', 'ev-pyra', 'pyra', 'Pyraminx'], ['mega', 'ev-mega', 'mega', 'Megaminx'],
  ['blind', 'ev-bld', 'bld', 'Blindfolded'], ['book', 'book', '', 'Library'], ['clock', 'clock', '', 'Timer'], ['gear', 'gear', '', 'Settings']];
const sample = style => ([line, name, puzzle, words]) => style === 'none' ? `<span>${words}</span>`
  : `<span class="isym" title="${words}" style="--i:var(--i-${style === 'line' ? line : name})"${style === 'puzzle' && puzzle ? ` data-pz="${puzzle}"` : ''}></span>`;
export const iconPicker = () => `<div class="field iconfield"><span>Icon style<small class="muted">How the icons of the side menu and the buttons are drawn. None shows words only in the menu.</small></span>
  <div id="iconstyles" data-seg="icons">${ICON_STYLES.map(([k, name]) => `<button data-v="${k}" class="${k === iconStyle() ? 'on' : ''}" aria-pressed="${k === iconStyle()}"><b>${name}</b><span class="isamples" data-icons="${k}" aria-hidden="true">${SAMPLES.map(sample(k)).join('')}</span></button>`).join('')}</div></div>`;
export function wireIconPicker(host) {
  host.onclick = e => {
    const chosen = e.target.closest('button'); if (!chosen) return;
    setIconStyle(chosen.dataset.v);
    host.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === chosen); b.setAttribute('aria-pressed', String(b === chosen)); });
  };
}
