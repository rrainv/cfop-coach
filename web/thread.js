// Pick up the thread: the cube in the middle of an alg you know. Which move comes next? For the moment in a solve when the hands stop.
import { $, esc, S, stateOf, cancelTimers, onViewKey, head } from './core.js';
import { store } from './store.js';
import { activeAlg, setupOf, turnOf } from './cases.js';
import { openCase } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { viewSvg } from './svg.js';
import { story } from './alg-story.js';
import { ask, stops } from './thread-rules.js';

const SETS = [['oll', 'OLL'], ['pll', 'PLL'], ['both', 'OLL and PLL']], KNOWN = ['learning', 'shaky', 'comfortable', 'mastered'];
const nameOf = (stage, c) => `${stage.toUpperCase()} ${c.id}${String(c.name) !== String(c.id) ? `, ${c.name}` : ''}`;

/** What is away from its place after `at` moves, and with which move it comes back. */
export function awayHtml(setup, alg, at) {
  const { parts, moves } = story(setup, alg), away = parts.flatMap(p => p.trips.filter(t => t.from < at && t.to >= at).map(t => ({ name: p.name, to: t.to })));
  if (!away.length) return 'All pairs and the cross are in their places here, so what is left is a part of its own.';
  const back = [...new Set(away.map(x => x.to))].sort((a, b) => a - b), all = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
  return back.map(to => { const xs = away.filter(x => x.to === to).map(x => `the ${x.name}`), s = all(xs);
    return esc(`${s[0].toUpperCase()}${s.slice(1)} ${xs.length > 1 ? 'are' : 'is'} out here and ${xs.length > 1 ? 'come' : 'comes'} back with move ${to + 1}, ${moves[to]}.`); }).join('<br>');
}

export function renderThread(only = '') {
  cancelTimers();
  const gen = S.gen, set = SETS.some(s => s[0] === store.getItem('threadSet')) ? store.getItem('threadSet') : 'both';
  const all = ['oll', 'pll'].filter(s => set === 'both' || s === set).flatMap(stage => S.data.stages[stage].map(c => ({ stage, c })))
    .filter(x => stops(activeAlg(x.stage, x.c).alg).length);
  const known = all.filter(x => KNOWN.includes(stateOf(x.stage, x.c.id).status)), pool = known.length ? known : all;
  let x = null, q = null, done = false, setup = '', alg = '';
  $('#view').innerHTML = `<div class="page">${head('Pick up the thread')}
    <p>The cube is in the middle of an alg you use. Say which move comes next. Do it with a cube in your hands if you like: your fingers often know it before you do.</p>
    <div class="row"><div class="seg" id="thset" role="group" aria-label="Set">${SETS.map(([v, l]) => `<button data-v="${v}" class="${v === set ? 'on' : ''}" aria-pressed="${v === set}">${l}</button>`).join('')}</div>
      <span class="muted">${known.length ? `${known.length} ${known.length === 1 ? 'case' : 'cases'} you know or are learning` : 'You have not started any of these cases, so all of them are asked'}</span></div>
    <div class="drill" id="thbox"></div></div>`;
  const next = () => {
    const last = x, others = pool.filter(p => p !== last), from = others.length ? others : pool;
    x = from[Math.floor(Math.random() * from.length)]; done = false;
    const a = activeAlg(x.stage, x.c); alg = a.alg; setup = `${setupOf(x.stage, x.c)} ${turnOf(x.stage, x.c, a)}`; q = ask(setup, alg);
    $('#thbox').innerHTML = `<h2>${esc(nameOf(x.stage, x.c))}</h2><div class="thpic">${viewSvg(q.view, 210)}</div>
      <p class="thmoves alg" id="thmoves" hidden></p>
      <div class="rate quiz still" id="thopt">${q.options.map((m, i) => `<button data-m="${esc(m)}"><kbd>${i + 1}</kbd> <span class="alg">${esc(m)}</span></button>`).join('')}</div>
      <div id="thres" class="panel" aria-live="polite" hidden></div>`;
  };
  const answer = m => {
    if (done || gen !== S.gen) return; done = true;
    const ok = m === q.next, res = $('#thres');
    $('#thopt').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('yes', b.dataset.m === q.next); b.classList.toggle('no', !ok && b.dataset.m === m); });
    $('#thmoves').hidden = false; $('#thmoves').innerHTML = q.moves.map((t, i) => `<b class="${i < q.at ? 'was' : i === q.at ? 'now' : ''}">${esc(t)}</b>`).join(' ');
    res.hidden = false;
    res.innerHTML = `<p>${ok ? `Yes, ${esc(q.next)}.` : `${esc(q.next)} comes next, not ${esc(m)}.`}</p><p>${awayHtml(setup, alg, q.at)}</p><div id="thplay"></div>
      <p class="row center"><button class="primary" data-th="next">Another one</button><button data-th="play">Watch the rest</button><button class="ghost" data-th="case">Open the case</button></p>`;
    res.querySelector('[data-th=next]').focus({ preventScroll: true });
  };
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { store.setItem('threadSet', b.dataset.v); return renderThread(); }
    if (b.dataset.m) return answer(b.dataset.m);
    if (b.dataset.th === 'next') return next();
    if (b.dataset.th === 'case') return openCase(x.stage, x.c.id);
    if (b.dataset.th === 'play') { b.disabled = true; mountPlayer($('#thplay'), { setup: `${setup} ${q.moves.slice(0, q.at).join(' ')}`, alg: q.moves.slice(q.at).join(' '), size: 200 }); $('#thplay [data-do=play]').click(); }
  };
  onViewKey(e => { const i = '1234'.indexOf(e.key); if (e.key.length === 1 && i >= 0 && !done && q.options[i]) { e.preventDefault(); answer(q.options[i]); } });
  next();
}
