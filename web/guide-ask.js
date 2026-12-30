// A question inside a guide: a few answers to press, and what Atlas says to each.
import { esc } from './html.js';

/** `answers`: [text, what he says, is it right]. A wrong one stays marked and you try again. `above` may draw a picture first. */
export const askOne = (answers, above) => (host, g) => {
  host.innerHTML = `${above ? '<div class="gshow"></div>' : ''}<div class="gopts one">${answers.map(([text], i) => `<button data-i="${i}">${esc(text)}</button>`).join('')}</div>`;
  if (above) above(host.querySelector('.gshow'));
  host.querySelector('.gopts').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return;
    const [, why, right] = answers[+b.dataset.i];
    if (!right) { b.disabled = true; b.classList.add('no'); return g.tell(why, 'think'); }
    host.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; }); b.classList.add('yes'); g.tell(why, 'speak'); g.done();
  };
};
