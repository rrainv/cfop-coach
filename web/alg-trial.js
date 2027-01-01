// "Which alg is faster?": two to four algs of a case against each other in your own hands. They come in mixed order, the first round
// does not count, and a difference that could be luck is called one. Nothing here changes your reviews.
import { $, esc, S, startTimer, cancelTimers, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { fade } from './motion.js';
import { applyFocus } from './cases.js';
import { ROUNDS, MOST, dealRound, verdict, keepResult } from './trial-rules.js';

const secs = ms => `${(ms / 1000).toFixed(2)} s`;
const kept = () => { try { return JSON.parse(store.getItem('algTrials')) || {}; } catch { return {}; } };

/** The button in a case panel; nothing when there is only one alg. */
export const trialButton = algs => algs.length > 1 ? '<div class="row"><button id="mtrial" title="Do two to four of them on the clock, in mixed order">Which alg is faster for you?</button></div>' : '';

/** `o`: {key, title, algs: [{alg, html, moves, now, use()}], back: [button text, function]}. `now` marks the alg you use. */
export function startTrial(o) {
  const leave = () => { cancelTimers(); o.back[1](); };
  cancelTimers();
  let keys = {}, picked = [o.algs.findIndex(a => a.now), ...o.algs.keys()].filter((x, i, all) => x >= 0 && all.indexOf(x) === i).slice(0, 2);
  let times = [], wrong = [], round = 0, queue = [], last = -1;            // round 0 is the one that does not count
  const screen = (head, body, buttons) => {
    keys = {};
    $('#view').innerHTML = `<div class="drill"><div class="muted">${head}</div><div class="sbody">${body}</div><div class="dbar"><div class="row go">${buttons}</div><button class="ghost dend" id="quit">${esc(o.back[0])}</button></div></div>`;
    $('#quit').onclick = leave; applyFocus($('#view'));
  };
  const button = (sel, key, fn) => { keys[key] = fn; $(sel).onclick = e => { if (e.detail) e.currentTarget.blur(); fn(); }; };
  const title = `<h2 class="trialname">${esc(o.title)}</h2>`;

  function setup() {
    const before = kept()[o.key];
    screen('Which alg is faster for you?', `${title}<p>Choose two to four algs. Each comes up in mixed order, once in every round. A first round is for your hands and does not count, then ${ROUNDS} rounds do.</p>
      <div class="trialpick">${o.algs.map((a, i) => `<label class="panel"><input type="checkbox" data-pick="${i}" ${picked.includes(i) ? 'checked' : ''}><span>${a.html}<span class="muted">${a.now ? '<span>The one you use</span>, ' : ''}<span>${esc(a.moves)}</span></span></span></label>`).join('')}</div>
      <p class="muted">An alg that is new to you loses at first. Do it until you need not think about the moves, then compare.</p>
      ${before?.rows ? `<p class="muted"><span>Last time, ${esc(new Date(before.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }))}:</span> ${before.rows.map(r => `<span class="alg">${esc(r[0])}</span> <span>${secs(r[1])}</span>`).join(', ')}</p>` : ''}`,
    '<button class="primary" id="go">Begin <kbd>Space</kbd></button>');
    const boxes = [...document.querySelectorAll('[data-pick]')];
    const look = () => { $('#go').disabled = picked.length < 2; boxes.forEach(b => { b.disabled = !b.checked && picked.length >= MOST; }); };
    let byMouse = false; $('.trialpick').onpointerdown = () => { byMouse = true; };
    boxes.forEach(b => { b.onkeydown = () => { byMouse = false; }; b.onchange = () => { if (byMouse) b.blur(); picked = boxes.filter(x => x.checked).map(x => +x.dataset.pick); look(); }; }); look();
    button('#go', ' ', () => { if (picked.length < 2) return; times = picked.map(() => []); wrong = picked.map(() => 0); round = 0; queue = []; next(); });
  }

  const where = () => round ? `Round ${round} of ${Math.max(ROUNDS, Math.ceil(round / ROUNDS) * ROUNDS)}` : 'Warming up, this round does not count';
  function next() {
    if (!queue.length) {
      if (round && round % ROUNDS === 0 && times.every(t => t.length === round)) return result();
      if (round || times.warm) round++; else times.warm = true;
      queue = dealRound(picked.length, last);
    }
    const at = queue[0], a = o.algs[picked[at]];
    screen(where(), `${title}<div class="panel bigalg">${a.html}</div><div class="big" id="clock">0.00</div><p class="muted" id="hint">Any cube will do, solved or not: only the turns count. Read the alg, get your hands ready, then start.</p>`, '<button class="primary" id="go">Start <kbd>Space</kbd></button><button id="bad" disabled>It went wrong <kbd>X</kbd></button>');
    fade($('#view .bigalg'));
    button('#go', ' ', () => {
      const timer = startTimer($('#clock')), began = performance.now();
      $('#go').innerHTML = 'Done <kbd>Space</kbd>'; $('#hint').textContent = 'Stop the clock when the last turn is done.'; $('#bad').disabled = false;
      const end = ok => {
        const ms = timer.stop(); queue.shift(); last = at;
        if (S.cut > began) queue.push(at);                                    // the window was hidden in between: no time at all
        else if (!ok) { if (round) wrong[at]++; queue.push(at); } else if (round) times[at].push(ms);       // a failed try is done again at the end of the round
        next();
      };
      button('#go', ' ', () => end(true)); button('#bad', 'x', () => end(false));
    });
  }

  function result() {
    const v = verdict(times), best = o.algs[picked[v.order[0]]], second = v.order[1], gap = v.mid[second] - v.mid[v.order[0]];
    store.setItem('algTrials', JSON.stringify(keepResult(kept(), o.key, { ts: new Date().toISOString(), rows: v.order.map(i => [o.algs[picked[i]].alg, v.mid[i]]) })));
    const says = v.clear ? `<p><b>The first one is faster in your hands.</b> <span>It is ${secs(gap)} ahead, and it won at least ${v.won} of ${v.rounds} rounds against each other alg.${best.now ? ' You already use it.' : ''}</span></p>`
      : v.behind.length ? `<p><b>No clear winner yet.</b> <span>What is marked as slower lost to the first one too often for luck. The others are too close to tell: keep the one you like of them, or do ${ROUNDS} more rounds.</span></p>`
      : `<p><b>Too close to tell.</b> <span>The times differ by ${secs(gap)}, and that can be luck. Keep the one you like, or do ${ROUNDS} more rounds.</span></p>`;
    screen('Which alg is faster for you?', `${title}${says}<div class="trialres">${v.order.map(i => { const a = o.algs[picked[i]], t = times[i]; return `<div class="panel"><div>${a.html}<span class="muted">${a.now ? '<span>The one you use</span>, ' : ''}<span>${esc(a.moves)}</span></span></div>
        <div class="trialms"><b>${secs(v.mid[i])}</b><span class="muted">${secs(Math.min(...t))} to ${secs(Math.max(...t))}</span>${v.behind.includes(i) ? '<span class="muted">Slower than the first</span>' : ''}${wrong[i] ? `<span class="muted">Went wrong: ${wrong[i]}</span>` : ''}</div>${a.now ? '<span></span>' : `<button data-take="${picked[i]}">Use this one</button>`}</div>`; }).join('')}</div>
      <p class="muted">The time is the middle one of each alg. ${best.now ? '' : 'Your usual alg has had far more practice, so a new one that is close already may be the better choice. Compare again in a week.'}</p>`,
    `<button id="go">${ROUNDS} more rounds <kbd>Space</kbd></button>`);
    button('#go', ' ', () => next2());
    document.querySelectorAll('[data-take]').forEach(b => { b.onclick = async () => {
      b.disabled = true; const gen = S.gen;
      try { await o.algs[+b.dataset.take].use(); toast('This is your alg now'); if (gen === S.gen) leave(); } catch (e) { b.disabled = false; toast(e.message); }
    }; });
  }
  const next2 = () => { round++; queue = dealRound(picked.length, last); next(); };

  onViewKey(e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); return leave(); }
    const fn = keys[e.key.toLowerCase()];
    if (fn && !(e.key === ' ' && e.target.matches?.('input'))) { e.preventDefault(); if (!e.repeat) fn(); }
  });
  setup();
}
