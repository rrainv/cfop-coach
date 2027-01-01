// A lesson on paper: its text, and every cube as a picture with its moves beside it. It uses the sheet of printsheet.js.
// The page behind stays as it is: the step you are in, a round that is open, and where you scrolled to.
import { $ } from './core.js';
import { present } from './printsheet.js';

const wait = ms => new Promise(done => setTimeout(done, ms));

/** What can be read of a part of the page: no buttons, no boxes to fill in, no players to press. */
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
  copy.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  copy.querySelectorAll('[data-own-steps], [data-depth-part="steps"]').forEach(x => x.removeAttribute('hidden'));              // on paper nothing can be switched: the steps are always there
  copy.querySelectorAll('[hidden]').forEach(x => x.remove());
  return copy;
}

let busy = false;
export async function openLesson(button) {
  const page = button.closest('.rlesson, .page'); if (!page || busy) return;
  busy = true;
  try {
    const steps = page.querySelector('[data-steps]'), fresh = ['read', 'see'].map(id => steps?.drawStep?.(id)).some(Boolean);      // a part you have not opened is not drawn yet
    if (fresh) await wait(600);
    const parts = steps ? ['read', 'see'].map(id => page.querySelector(`[data-panel="${id}"]`)).filter(Boolean) : [page];
    const closed = parts.flatMap(p => [...p.querySelectorAll('details:not([open])')]);
    closed.forEach(d => { d.open = true; });                                                         // some draw their cube only when they open
    await wait(200);
    parts.forEach(p => p.querySelectorAll('.player [data-do="start"]').forEach(b => b.click()));      // each picture shows where its moves begin
    await wait(200);
    const copies = parts.map(onPaper);
    closed.forEach(d => { d.open = false; });
    if (!page.isConnected) return;
    const body = copies.filter((c, i) => !i || c.querySelector('img, svg:not(.ic)')).map(c => c.innerHTML).join('');
    const title = (page.querySelector('h1, :scope > h2') || $('#view h1'))?.textContent.trim() || 'Lesson', goal = steps && page.querySelector('.lgoal');
    present(title, `<header></header><article class="onpaper">${goal ? goal.outerHTML : ''}${body}</article><footer>Cubing Atlas</footer>`);
    $('#sheet header').append(Object.assign(document.createElement('h1'), { textContent: title }));
  } finally { busy = false; }
}
