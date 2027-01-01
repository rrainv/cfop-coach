// "You are the judge": finished cubes to look at, and things that happen at the table. Everyone who competes also judges.
import { $, esc, S, cancelTimers, onViewKey, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { CUBE, apply, lookAround, solved } from './cube3d.js';
import { deal } from './judge-rules.js';

const PARTS = [['cubes', 'Judge the cube'], ['rules', 'At the table']];
const RAD = Math.PI / 180;

export function renderJudging() {
  cancelTimers();
  const gen = S.gen, part = store.getItem('judging') === 'rules' ? 'rules' : 'cubes';
  let all = [], at = 0, right = 0, wrong = [], done = false, stop = () => {};
  $('#view').innerHTML = `<div class="page">${head('You are the judge', '<button id="jBack" class="ghost">Competition round</button>')}
    <p>At a competition everyone who competes also judges. Here you decide what an attempt is worth, before it is a real one.</p>
    <div class="row"><div class="seg" role="group" aria-label="What to practise">${PARTS.map(([v, l]) => `<button data-v="${v}" class="${v === part ? 'on' : ''}" aria-pressed="${v === part}">${l}</button>`).join('')}</div>
      <span class="muted">${part === 'cubes' ? 'Drag the cube to look around it' : 'Questions from the WCA rules'}</span></div>
    <div class="drill" id="jbox"></div>
    <p class="muted">After the WCA Regulations of 2 January 2027, in our own words. Delegates decide, and the <a href="https://www.worldcubeassociation.org/regulations/" target="_blank" rel="noreferrer">regulations</a> themselves are what counts.</p></div>`;
  $('#jBack').onclick = () => switchTab('round');
  const begin = list => { all = list; at = 0; right = 0; wrong = []; next(); };
  function show(c) {
    const canvas = $('#jcube'), cam = { ...CUBE.cam }, state = apply(solved(), c.turns || ''), angles = { '-1': c.angles[0] * RAD, 0: c.angles[1] * RAD, 1: c.angles[2] * RAD };
    const draw = () => CUBE.draw(canvas, state, cam, { axis: c.axis, layers: [-1, 0, 1], angles });
    stop = lookAround(canvas, cam, draw); draw();
  }
  function next() {
    stop(); stop = () => {};
    if (at >= all.length) return end();
    const q = all[at]; done = false;
    $('#jbox').innerHTML = `<div class="muted">Question ${at + 1} of ${all.length}</div>
      ${q.cube ? '<canvas id="jcube" class="jcube" role="img" aria-label="A finished cube. Drag to look around it"></canvas><p>The timer has stopped. What do you give?</p>' : `<h2 class="jask">${esc(q.text)}</h2>`}
      <div class="rate quiz still" id="jopt">${q.options.map((o, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd> <span>${esc(o)}</span></button>`).join('')}</div>
      <div class="dbar" id="jbar"></div><div id="jres" class="panel" aria-live="polite" hidden></div>`;
    if (q.cube) show(q.cube);
  }
  function answer(i) {
    const q = all[at]; if (done || gen !== S.gen || !q?.options[i]) return; done = true;
    const ok = q.options[i] === q.right; ok ? right++ : wrong.push(q);
    $('#jopt').querySelectorAll('button').forEach((b, k) => { b.disabled = true; b.classList.toggle('yes', q.options[k] === q.right); b.classList.toggle('no', !ok && k === i); });
    $('#jres').hidden = false;
    $('#jres').innerHTML = `<p>${ok ? '<span>Yes.</span>' : `<span>No, it is this:</span> <b>${esc(q.right)}</b>`}</p><p>${esc(q.why)}</p><p class="muted"><span>Rule</span> <span data-raw>${esc(q.rule)}</span></p>`;
    at++;
    $('#jbar').innerHTML = `<button class="primary" data-j="next">${at < all.length ? 'Next' : 'See the result'}</button>`;
    $('#jbar button').focus({ preventScroll: true });
  }
  function end() {
    at = 0; const again = wrong; done = true;
    $('#jbox').innerHTML = `<h2>${right} of ${all.length} right</h2><p>${again.length ? 'Look at the ones that went wrong once more. They come up again at once.' : 'You would have judged every one of them correctly.'}</p>
      <div class="dbar">${again.length ? '<button class="primary" data-j="again">Only the wrong ones</button>' : ''}<button data-j="new" ${again.length ? '' : 'class="primary"'}>A new round</button></div>`;
    $('#jbox').querySelector('.primary').focus({ preventScroll: true }); all = again;
  }
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { store.setItem('judging', b.dataset.v); stop(); return renderJudging(); }
    if (b.dataset.i) return answer(+b.dataset.i);
    if (b.dataset.j === 'next') return next();
    if (b.dataset.j === 'again') return begin(all);
    if (b.dataset.j === 'new') return begin(deal(part));
  };
  onViewKey(e => { const i = '123'.indexOf(e.key); if (e.key.length === 1 && i >= 0 && !done) { e.preventDefault(); answer(i); } });
  begin(deal(part));
}
