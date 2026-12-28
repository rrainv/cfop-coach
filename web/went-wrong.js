// "It came out wrong": pick what you ended up with, and read back what went wrong. The simulator did every slip
// beforehand (pipeline/mistakes.py), so nothing here is a guess about the moves.
import { $, esc, api, caseOf } from './core.js';
import { activeAlg, diagram, recognition, tokenize } from './cases.js';
import { ollSvg } from './svg.js';
import { mountPlayer } from './cube3d.js';
import { appear } from './motion.js';
import { openCompare } from './modal.js';

const SPOT = { 'front right': [93, 93], 'front left': [7, 93], 'back left': [7, 7], 'back right': [93, 7] };
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
const cap = t => t[0].toUpperCase() + t.slice(1);
const COUNT = ['No pair', 'One pair', 'Two pairs', 'Three pairs', 'All four pairs'];
const amount = b => `${COUNT[b.pairs.length]}${b.cross ? `${b.pairs.length ? ' and' : ', only'} the cross` : ''}`;
const damaged = (b, size) => ollSvg(b.mask, size).replace('</svg>', `${b.pairs.map(p => `<circle cx="${SPOT[p][0]}" cy="${SPOT[p][1]}" r="5" fill="var(--bad)"/>`).join('')}</svg>`);
const where = b => cap([b.pairs.length === 4 ? 'all pairs' : list(b.pairs), b.cross ? 'cross' : ''].filter(Boolean).join(', '));

/** What one way of going wrong is called. `moves` is the alg as it should be. Turns of the whole cube are not counted. */
export function sayWay(way, moves, stage) {
  const n = way.kind === 'angle' || way.kind === 'other' ? 0 : moves.slice(0, way.at + 1).filter(t => !/^[xyz]/.test(t)).length, t = moves[way.at];
  return {
    angle: () => ['You started from the wrong side', way.did === 'U2' ? 'The top was half a turn off. It needed U2 before the alg.' : `The top was a quarter turn off. It needed ${way.did} before the alg.`],
    other: () => ['You did the alg for another case', `This is what the alg for ${stage.toUpperCase()} ${way.case} does here, held where the two look most alike.`],
    way: () => [`Move ${n} went the wrong way`, `You turned ${way.did} instead of ${t}.`],
    skip: () => [`Move ${n} is missing`, `You left out the ${t}.`],
    half: () => [`Move ${n} was only a quarter turn`, `You turned ${way.did} instead of ${t}.`],
    twice: () => [`Move ${n} went twice`, `You turned ${way.did} instead of ${t}.`],
    narrow: () => [`Move ${n} took one layer instead of two`, `You turned ${way.did} instead of ${t}.`],
  }[way.kind]();
}

export const mistakes = (stage, id) => api(`/api/mistakes/${stage}/${encodeURIComponent(id)}`);

export function mountWentWrong(host, stage, c, data) {
  if (host.innerHTML) { host.innerHTML = ''; return; }
  const id = String(c.id), amounts = [...new Set(data.broken.map(amount))];
  host.innerHTML = `<div class="panel wrong"><h3>Are your first two layers still solved?</h3>
    <div class="row"><button data-f2l="yes" aria-pressed="false">Yes, only the top is wrong</button><button data-f2l="no" aria-pressed="false">No, they broke too</button></div><div id="wpick"></div><div id="wsay" aria-live="polite"></div></div>`;
  const pickBox = $('#wpick', host), say = $('#wsay', host), press = (root, b) => root.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  let shown = [];
  const none = '<p class="muted">None of these? Then you had another case, or more than one move went wrong. Do the alg slowly once, next to Watch.</p>';
  const tiles = (items, html) => { shown = items; return `<div class="wtiles">${items.map((x, i) => `<button data-pick="${i}" aria-pressed="false">${html(x)}</button>`).join('')}</div>${none}`; };
  const whole = x => { const r = caseOf(x.stage, x.id); return `${diagram(x.stage, r, activeAlg(x.stage, r), 84, 'top')}<span>${x.stage.toUpperCase()} ${esc(x.id)}</span>`; };
  host.querySelectorAll('[data-f2l]').forEach(b => b.onclick = () => {
    press(b.parentElement, b); say.innerHTML = '';
    if (b.dataset.f2l === 'yes') pickBox.innerHTML = data.whole.length
      ? `<h3>What is on top now?</h3><p class="muted">Turn the top until it matches one of these.</p>${tiles(data.whole, whole)}`
      : '<p>Then the alg did not leave this. It looks the same from every side, and no single wrong move keeps the first two layers solved. You may have had another case.</p>';
    else {
      pickBox.innerHTML = `<h3>How much of them is out?</h3><div class="row" id="wamount">${amounts.map((a, i) => `<button data-amount="${i}" aria-pressed="false">${a}</button>`).join('')}</div><div id="wbroken"></div>`;
      pickBox.querySelectorAll('[data-amount]').forEach(a => a.onclick = () => {
        press(a.parentElement, a); say.innerHTML = '';
        $('#wbroken', host).innerHTML = `<h3>Which one is yours?</h3><p class="muted">Hold the cube the way you finished the alg, yellow centre on top. Red dots are the pairs that are out.</p>${tiles(data.broken.filter(x => amount(x) === amounts[+a.dataset.amount]), x => `${damaged(x, 84)}<span>${where(x)}</span>`)}`;
      });
    }
    appear(pickBox);
  });
  pickBox.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    pickBox.querySelectorAll('[data-pick]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    const found = shown[+b.dataset.pick], hold = recognition(stage, c, activeAlg(stage, c)).rows.find(r => r[0] === 'Where your alg starts');
    say.innerHTML = `${found.ways.length > 1 ? `<p class="muted">${found.ways.length} mistakes end like this.</p>` : ''}${found.ways.map((w, i) => {
      const [title, text] = sayWay(w, data.moves, stage);
      return `<div class="wway"><h3>${title}</h3><p>${tokenize(text)}</p>
        ${'at' in w ? `<p class="alg">${data.moves.map((t, k) => k === w.at ? `<b class="wslip">${esc(t)}</b>` : esc(t)).join(' ')}</p>` : ''}
        ${w.kind === 'angle' && hold ? `<p class="muted">Where your alg starts: ${tokenize(hold[1])}</p>` : ''}
        <div class="row"><button class="sm" data-replay="${i}" aria-expanded="false">Watch what happened</button>${w.kind === 'other' ? `<button class="sm" data-both="${esc(w.case)}">Compare the two cases</button>` : ''}</div><div data-player="${i}"></div></div>`;
    }).join('')}${found.id && found.id !== id ? `<p>${tokenize(`To go on from here, solve {{${found.stage.toUpperCase()}:${found.id}}}.`)}</p>` : ''}`;
    say.querySelectorAll('[data-replay]').forEach(r => r.onclick = () => {
      const box = say.querySelector(`[data-player="${r.dataset.replay}"]`), w = found.ways[+r.dataset.replay], open = !!box.innerHTML;
      r.setAttribute('aria-expanded', String(!open)); if (open) { box.innerHTML = ''; return; }
      mountPlayer(box, { setup: w.setup, alg: w.alg, size: 200 }).play(); box.scrollIntoView({ block: 'nearest' });
    });
    say.querySelectorAll('[data-both]').forEach(x => x.onclick = () => openCompare(stage, `${stage.toUpperCase()} ${id} and ${x.dataset.both}`, [id, x.dataset.both]));
    appear(say); say.scrollIntoView({ block: 'nearest' });
  });
  appear(host); host.scrollIntoView({ block: 'nearest' });
}
