// The last turn: which turn of the top comes after the PLL? Found before the alg begins, from one sticker.
import { $, esc, S, stateOf, cancelTimers, onViewKey, head } from './core.js';
import { store } from './store.js';
import { activeAlg, setupOf, turnOf, chunksHtml } from './cases.js';
import { openCase } from './modal.js';
import { mountPlayer, apply } from './cube3d.js';
import { viewNamed } from './svg.js';
import { TURNS, anchor, because, factHtml, question, solves, setupFor, whole } from './last-turn-rules.js';

const KNOWN = ['learning', 'shaky', 'comfortable', 'mastered'], WAYS = [['alg', 'At the angle of your alg'], ['any', 'From any angle']];
const say = i => TURNS[i] || 'No turn', nameOf = c => `PLL ${c.id}`;
const caseOf = c => { const a = activeAlg('pll', c), setup = `${setupOf('pll', c)} ${turnOf('pll', c, a)}`.trim(); return { c, a, alg: a.alg, setup, look: anchor(setup, a.alg), status: stateOf('pll', c.id).status }; };

/** A cube with one sticker coloured: the one to look at. */
const marked = look => [...'X'.repeat(27)].map((c, i) => i === (look.side ? 18 : 9) + look.at ? 'B' : c).join('');

export function renderLastTurn() {
  cancelTimers();
  const gen = S.gen, way = store.getItem('lastTurn') === 'any' ? 'any' : 'alg', all = S.data.stages.pll.map(caseOf).filter(x => solves(x.setup, x.alg)), known = all.filter(x => KNOWN.includes(x.status)), pool = known.length ? known : all;
  // the algs that share a sticker stand together, the largest group first; the picture shows that sticker alone
  const groups = Object.values(all.reduce((by, y) => { (by[`${y.look.side}-${y.look.at}-${y.look.to}`] ||= []).push(y); return by; }, {})).sort((a, b) => b.length - a.length);
  let x = null, q = null, first = null, done = false, right = 0, asked = 0;
  $('#view').innerHTML = `<div class="page">${head('The last turn')}
    <p>After a PLL the top often needs one more turn. If you know it before the alg begins, your hands never stop to look. You can read it from one sticker.</p>
    <ol class="lsteps"><li>Your alg moves the pieces the same way every time, so for each alg there is one sticker to look at. Most often the alg leaves it on its side.</li><li>Look for the side with the centre of that colour.</li><li>The turn that brings the sticker there is the last turn.</li></ol>
    <div class="row"><div class="seg" id="ltway" role="group" aria-label="Where the case starts">${WAYS.map(([v, l]) => `<button data-v="${v}" class="${v === way ? 'on' : ''}" aria-pressed="${v === way}">${l}</button>`).join('')}</div>
      <span class="muted">${known.length ? `${known.length} ${known.length === 1 ? 'case' : 'cases'} you know or are learning` : 'You have not started any of these cases, so all of them are asked'}</span></div>
    <div class="drill" id="ltbox"></div>
    <details class="ltall"><summary>What to look at, alg by alg</summary><p class="muted">For the algs you use now, seen from the angle the alg starts at.</p>
      ${groups.map(g => `<section class="panel ltgroup"><div>${viewNamed(marked(g[0].look), 120)}</div><div><p>${factHtml(g[0].look)}</p><div class="row">${g.map(y => `<button class="ghost sm" data-case="${esc(y.c.id)}">${esc(y.c.id)}</button>`).join('')}</div></div></section>`).join('')}</details></div>`;
  const ask = () => $('#ltask').textContent = first === null && way === 'any' ? 'Which turn of the top comes before the alg?' : 'Which turn of the top comes after the alg?';
  const next = () => {
    const last = x, others = pool.filter(p => p !== last), from = others.length ? others : pool;
    x = from[Math.floor(Math.random() * from.length)]; q = question(x.setup, x.alg, way === 'any'); first = way === 'any' ? null : 0; done = false;
    $('#ltbox').innerHTML = `<div class="muted">${asked ? `${right} of ${asked} right` : '&nbsp;'}</div><h2>${nameOf(x.c)}</h2><div class="thpic">${viewNamed(q.view, 210)}</div><div>${chunksHtml(x.a)}</div>
      <p id="ltask"></p><div class="rate quiz still" id="ltopt">${TURNS.map((_, i) => `<button data-t="${i}"><kbd>${i + 1}</kbd> <span class="${i ? 'alg' : ''}">${say(i)}</span></button>`).join('')}</div>
      <div class="dbar" id="ltbar"></div><div id="ltres" class="panel" aria-live="polite" hidden></div>`;
    ask();
  };
  const answer = t => {
    if (done || gen !== S.gen) return;
    if (first === null) {
      if (q.answers.some(a => a[0] === t)) { first = t; return ask(); }
      const f = q.answers[0][0]; return finish(false, `<p>${f ? `${esc(say(f))} comes first here, not ${esc(say(t))}. That brings the case to the angle your alg starts at.` : 'No turn is needed first: the case already stands at the angle your alg starts at.'}</p>`, t, q.answers[0]);
    }
    const good = q.answers.find(a => a[0] === first); finish(good[1] === t, '', t, good);
  };
  const finish = (ok, before, chosen, [f, l]) => {
    done = true; asked++; if (ok) right++;
    const why = because(apply(q.state, TURNS[f]), x.look), mark = before ? f : l, res = $('#ltres');
    $('#ltopt').querySelectorAll('button').forEach((b, i) => { b.disabled = true; b.classList.toggle('yes', i === mark); b.classList.toggle('no', !ok && i === chosen); });
    res.hidden = false;
    res.innerHTML = `${before || `<p>${ok ? `Yes: ${esc(say(l))}.` : `${esc(say(l))} comes last, not ${esc(say(chosen))}.`}</p>`}<p>${factHtml(x.look)}</p><p>${esc(why.says)}</p><div id="ltplay"></div>`;
    $('#ltbar').innerHTML = '<button class="primary" data-lt="next">Another one</button><button data-lt="play">Watch it</button><button class="ghost" data-lt="case">Open the case</button>';
    $('#ltbar').querySelector('[data-lt=next]').focus({ preventScroll: true });
  };
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { store.setItem('lastTurn', b.dataset.v); return renderLastTurn(); }
    if (b.dataset.t) return answer(+b.dataset.t);
    if (b.dataset.case) return openCase('pll', b.dataset.case);
    if (b.dataset.lt === 'next') return next();
    if (b.dataset.lt === 'case') return openCase('pll', x.c.id);
    if (b.dataset.lt === 'play') {
      const [f, l] = q.answers.find(a => a[0] === first) || q.answers[0]; b.disabled = true;
      mountPlayer($('#ltplay'), { setup: setupFor(x.setup, q), alg: whole(q.state, x.alg, f, l), size: 200 }); $('#ltplay [data-do=play]').click();
    }
  };
  onViewKey(e => { const i = '1234'.indexOf(e.key); if (e.key.length === 1 && i >= 0 && !done) { e.preventDefault(); answer(i); } });
  next();
}
