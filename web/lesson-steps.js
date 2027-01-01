// A lesson in steps: read, see an example, do the rounds. One step on the screen at a time; each is drawn when you first open it.
import { esc } from './core.js';
import { appear } from './motion.js';

/** `steps`: [[id, name, draw(host), now], ...]; `now` draws a step at once, also when another is shown. Returns { go(id) }. */
export function mountSteps(el, steps, at = steps[0][0]) {
  const drawn = new Set(), one = steps.length < 2;
  el.innerHTML = `${one ? '' : `<div class="lstepper" role="tablist">${steps.map(([id, name], i) => `<button role="tab" data-step="${id}"><i>${i + 1}</i>${esc(name)}</button>`).join('')}</div>`}
    ${steps.map(([id]) => `<div role="tabpanel" data-panel="${id}" hidden></div>`).join('')}`;
  const panel = id => el.querySelector(`[data-panel="${id}"]`);
  const draw = id => {                                     // true when it was not there before
    if (drawn.has(id) || !panel(id)) return false;
    const i = steps.findIndex(s => s[0] === id), host = panel(id);
    drawn.add(id); host.innerHTML = '<div data-in></div>'; steps[i][2](host.querySelector('[data-in]'));
    if (i < steps.length - 1) { host.insertAdjacentHTML('beforeend', `<p class="row lgo"><button class="primary" data-on>${i + 2}. ${esc(steps[i + 1][1])}</button></p>`); host.querySelector('[data-on]').onclick = () => go(steps[i + 1][0]); }
    return true;
  };
  el.dataset.steps = ''; el.drawStep = draw;               // for the printed lesson, which changes nothing on the screen
  const go = (id, move = true) => {
    steps.forEach(([x]) => { panel(x).hidden = x !== id; const b = el.querySelector(`[data-step="${x}"]`); if (b) { b.classList.toggle('on', x === id); b.setAttribute('aria-selected', x === id); } });
    draw(id);
    if (move) { const top = document.querySelector('#main'); if (top) top.scrollTop = 0; appear(panel(id)); }
  };
  el.querySelector('.lstepper')?.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) go(b.dataset.step); });
  steps.forEach(([id, , , now]) => { if (now && id !== at) go(id, false); });       // what is on the page already stays ready
  go(at, false);
  return { go };
}
