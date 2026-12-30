// The theme: dark, light or whatever Windows uses, a tone for each of the two, and strong contrast. The tones are in themes.css.
import { store } from './store.js';

export const TONES = { dark: [['', 'Grey'], ['black', 'Black'], ['slate', 'Slate'], ['forest', 'Forest'], ['dusk', 'Dusk'], ['attic', 'Attic']], light: [['', 'Light grey'], ['paper', 'Paper'], ['marble', 'Marble'], ['mist', 'Mist']] };
export const MODES = [['dark', 'Dark'], ['light', 'Light'], ['system', 'Like Windows']];
const root = () => document.documentElement, dim = () => globalThis.matchMedia?.('(prefers-color-scheme: light)');
export const modeNow = () => MODES.some(([m]) => m === store.getItem('theme')) ? store.getItem('theme') : 'dark';
/** 'dark' or 'light', as it is on the screen. */
export const themeNow = (mode = modeNow()) => mode === 'system' ? dim()?.matches ? 'light' : 'dark' : mode;
export const toneNow = (theme = themeNow()) => { const t = store.getItem(`tone-${theme}`) || ''; return TONES[theme].some(([k]) => k === t) ? t : ''; };
export const strong = () => store.getItem('contrast') === 'high';

let watched = false;
export function applyTheme() {
  const theme = themeNow(), el = root();
  el.dataset.theme = theme; el.dataset.tone = toneNow(theme); el.dataset.contrast = strong() ? 'high' : '';
  if (!watched && dim()?.addEventListener) { watched = true; dim().addEventListener('change', () => { if (modeNow() === 'system') applyTheme(); }); }
}
const pic = (theme, tone) => `<span class="tpic" data-theme="${theme}" data-tone="${tone}" aria-hidden="true"><i></i><span><i></i><span><i></i><i></i><i></i></span></span></span>`;
const tonesHtml = () => { const theme = themeNow(), now = toneNow(theme); return TONES[theme].map(([t, name]) => `<button data-tone-of="${theme}" data-v="${t}" class="${t === now ? 'on' : ''}" aria-pressed="${t === now}">${pic(theme, t)}<b>${name}</b></button>`).join(''); };
export const themeHtml = () => `<div class="field">Theme<div class="seg" id="thememode">${MODES.map(([m, l]) => `<button data-v="${m}" class="${m === modeNow() ? 'on' : ''}">${l}</button>`).join('')}</div></div>
  <div id="themes" role="group" aria-label="Tone">${tonesHtml()}</div>
  <div class="field"><span>Contrast<small>Strong makes text and lines stand out more</small></span><div class="seg" id="contrast">${[['', 'Normal'], ['high', 'Strong']].map(([v, l]) => `<button data-v="${v}" class="${(v === 'high') === strong() ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
export function wireTheme(host) {
  const at = s => host.querySelector(s), mark = (box, b) => box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  at('#thememode').onclick = e => { const b = e.target.closest('button'); if (!b) return; store.setItem('theme', b.dataset.v); mark(at('#thememode'), b); applyTheme(); at('#themes').innerHTML = tonesHtml(); };
  at('#themes').onclick = e => { const b = e.target.closest('button'); if (!b) return; store.setItem(`tone-${b.dataset.toneOf}`, b.dataset.v); applyTheme(); at('#themes').innerHTML = tonesHtml(); at('#themes .on')?.focus(); };
  at('#contrast').onclick = e => { const b = e.target.closest('button'); if (!b) return; store.setItem('contrast', b.dataset.v); mark(at('#contrast'), b); applyTheme(); };
}
