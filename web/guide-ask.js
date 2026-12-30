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

/** Puzzles one after the other. `tasks`: { setup, pictures, answers: [html, label, right, why] }. `cube(host, setup)` draws one, `look` is what he says before the next. */
export function rounds(host, g, tasks, look, cube) {
  let n = 0;
  const ask = () => {
    const t = tasks[n];
    host.innerHTML = `<div class="gturns"><div><div data-c></div><div class="muted">${n + 1} of ${tasks.length}</div></div><div class="${t.pictures ? 'gpick two' : 'gopts'}">${t.answers.map(([html, label], i) => `<button data-a="${i}"${label ? ` aria-label="${esc(label)}"` : ''}>${html}</button>`).join('')}</div></div>`;
    cube(host.querySelector('[data-c]'), t.setup);
    host.onclick = e => {
      if (e.target.closest('[data-more]')) { n++; ask(); return g.tell(look, 'turn'); }
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const [, , right, why] = t.answers[+b.dataset.a];
      if (!right) { b.disabled = true; b.classList.add('no'); return g.tell(why, 'think'); }
      host.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; }); b.classList.add('yes'); g.tell(why, 'speak');
      if (n + 1 === tasks.length) return g.done();
      host.insertAdjacentHTML('beforeend', '<p class="row center"><button class="primary" data-more>Next one</button></p>'); host.querySelector('[data-more]').focus({ preventScroll: true });
    };
  };
  ask();
}
export const shuffle = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
