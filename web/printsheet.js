// A sheet of cases to print: the cases the library shows, each with its picture, name and your alg. Black on white in
// either theme. The desktop window can print too, and the sheet can also be saved as a page for a browser.
import { $, esc, S, toast } from './core.js';
import { request } from './net.js';
import { english } from './lang.js';

const pictures = {};                                          // rows without a picture get one from their library
export const setPicture = (kind, draw) => { pictures[kind] = draw; };
export const CREDIT = "Cubing Atlas. Every alg is checked by the app's own simulator. PLL and F2L algs come from SpeedCubeDB (speedcubedb.com); all sources are named under Settings, About.";

const text = el => el?.textContent.trim().replace(/\s+/g, ' ') || '';
function picture(card) {
  const fig = card.querySelector('.fig') || card;
  const canvas = fig.querySelector('canvas'); if (canvas) return `<img alt="" src="${canvas.toDataURL()}">`;
  const svg = fig.querySelector('svg:not(.ic)'); if (svg) return svg.outerHTML;
  const kind = card.closest('[data-pics]')?.dataset.pics;
  return pictures[kind]?.(card.dataset.id) || '';
}
/** What one card or row of a library shows. */
export function read(card) {
  const row = card.classList.contains('brow');
  const name = text(card.querySelector(row ? '.bname, .fname b' : '.hd b'));
  const more = text(card.querySelector(row ? '.bname + .muted, .fname .muted' : '.hd:not(.wraps) .nm'));
  const body = card.querySelector('.body')?.cloneNode(true);
  body?.querySelectorAll('.setupline').forEach(x => x.remove());
  return { name, more, alg: body?.innerHTML.trim() || '', pic: picture(card) };
}
export const sheetHtml = (title, items, note = '') => `<header><h1>${esc(title)}</h1><p>${items.length} ${items.length === 1 ? 'case' : 'cases'}${note ? `. ${esc(note)}` : ''}</p></header>
  <div class="scases">${items.map(x => `<figure class="scase"><div class="spic">${x.pic}</div><figcaption><b>${esc(x.name)}</b> <span>${esc(x.more)}</span><div class="salg">${x.alg}</div></figcaption><label class="spick"><input type="checkbox" checked aria-label="Print ${esc(x.name)}"></label></figure>`).join('')}</div>
  <footer>${esc(CREDIT)}</footer>`;

async function save(title, sheet) {
  const copy = sheet.cloneNode(true); copy.querySelector('.shbar').remove();
  copy.querySelectorAll('.scase').forEach((x, i) => { if (!sheet.querySelectorAll('.spick input')[i].checked) x.remove(); else x.querySelector('.spick').remove(); });
  const css = await request('style.css').then(r => r.text());
  const page = `<!DOCTYPE html><html lang="${document.documentElement.lang || 'en'}" data-theme="light" style="${esc(document.documentElement.style.cssText.replace(/(^|;)\s*zoom\s*:[^;]*/g, ''))}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body class="sheetpage"><div id="sheet">${copy.innerHTML}</div></body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
  a.download = `cubing-atlas-${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'sheet'}.html`; a.click();
}

export function openSheet() {
  if ($('#tlist')) S.fillList?.();                             // closed groups have no cards yet
  const view = $('#view'), cards = [...view.querySelectorAll('.case-card, .brow[data-id]')];
  if (!cards.length) return toast('There is nothing to print here. Choose the list, or set the filters so that cases are shown.');
  const title = text(view.querySelector('h1')) || 'Cases', more = [...view.querySelectorAll('p.muted')].some(p => /^The first \d+ are shown/.test(english(p).trim()));
  present(title, sheetHtml(title, cards.map(read)), `Untick a case to leave it out.${more ? ' Only the cases the list shows are here; narrow it down for the rest.' : ''}`);
}
/** Shows a sheet over the page, black on white, with buttons to print it or to save it. */
let shut = null;                                              // closes the sheet that is open, with its keys
export function present(title, html, hint = '') {
  shut?.();
  const sheet = document.createElement('div'), before = document.activeElement; sheet.id = 'sheet';
  sheet.innerHTML = `<div class="shbar" role="toolbar" aria-label="Print"><button class="primary" data-sheet="print">Print</button><button data-sheet="save">Save as a page</button><span>${hint}</span><button data-sheet="close">Close</button></div>${html}`;
  // the page underneath must not hear any key, also when nothing on the sheet has the focus
  const keys = e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if ((e.ctrlKey || e.metaKey) && /^[0-9k]$/i.test(e.key)) e.preventDefault(); };
  document.body.append(sheet); document.documentElement.classList.add('sheeting');
  const close = shut = () => { shut = null; document.removeEventListener('keydown', keys, true); sheet.remove(); document.documentElement.classList.remove('sheeting'); before?.focus?.(); };
  sheet.onclick = e => {
    const what = e.target.closest('[data-sheet]')?.dataset.sheet;
    if (what === 'print') window.print(); else if (what === 'save') save(title, sheet).catch(err => toast(`That did not work: ${err.message}`)); else if (what === 'close') close();
  };
  sheet.onchange = e => { const box = e.target.closest('.scase'); if (box) box.classList.toggle('off', !e.target.checked); };
  document.addEventListener('keydown', keys, true);
  sheet.querySelector('[data-sheet=print]').focus();
}
document.addEventListener('click', e => { if (e.target.closest?.('[data-printsheet]')) openSheet();
  const lesson = e.target.closest?.('[data-printlesson]'); if (lesson) import('./lesson-sheet.js').then(m => m.openLesson(lesson)).catch(() => toast('That did not work.')); });
