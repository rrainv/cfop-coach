// A lesson on paper: its text, and every cube as a picture with its moves below. It uses the sheet of printsheet.js.
import { $ } from './core.js';
import { present } from './printsheet.js';

/** What can be read of a lesson page: no buttons, no boxes to fill in, no players to press. */
function onPaper(from) {
  const copy = from.cloneNode(true), drawn = [...from.querySelectorAll('canvas')];
  copy.querySelectorAll('canvas').forEach((c, i) => {
    const img = document.createElement('img'); img.src = drawn[i].toDataURL(); img.alt = c.getAttribute('aria-label') || ''; c.replaceWith(img);
  });
  copy.querySelectorAll('.pmoves button').forEach(b => b.replaceWith(Object.assign(document.createElement('span'), { textContent: `${b.textContent.trim()} ` })));
  copy.querySelectorAll('button').forEach(b => {                                                    // a picture you can press is still a picture
    if (b.querySelector('img, svg:not(.ic)')) { const d = document.createElement('div'); d.className = b.className; d.append(...b.childNodes); b.replaceWith(d); }
  });
  copy.querySelectorAll('#gquiz, .seg, .state, .head, .lnav, .lgo, .rfoot, .todo, .player .row, button, input, select, textarea, video').forEach(x => x.remove());
  copy.querySelectorAll('details').forEach(d => { d.open = true; });
  copy.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  copy.querySelectorAll('[hidden]').forEach(x => x.remove());
  return copy;
}

export async function openLesson(button) {
  const page = button.closest('.rlesson, .page'), read = page?.querySelector('[data-step="read"]');
  if (!page) return;
  if (read && !read.classList.contains('on')) read.click();                                        // the part to read may not be drawn yet
  page.querySelectorAll('.player [data-do="start"]').forEach(b => b.click());                       // each picture shows where its moves begin
  await new Promise(done => setTimeout(done, 400));
  if (!page.isConnected) return;
  const body = onPaper(page.querySelector('[data-panel="read"]') || page), title = (page.querySelector('h1, :scope > h2') || $('#view h1'))?.textContent.trim() || 'Lesson';
  present(title, `<header></header><article class="onpaper">${body.innerHTML}</article><footer>Cubing Atlas</footer>`);
  $('#sheet header').append(Object.assign(document.createElement('h1'), { textContent: title }));
}
