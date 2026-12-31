// Look-ahead drills for F2L: follow the next pair, see what your moves leave alone, find the easiest pair.
// The positions and the right answers come from app/lookahead.py, which works them out on the simulator.
import { $, esc, api, post, S, startTimer, cancelTimers, onViewKey, head, toast } from './core.js';
import { store } from './store.js';
import { chunksHtml, applyFocus, SLOTS } from './cases.js';
import { PAIR } from './f2l-places.js';
import { mountPlayer } from './cube3d.js';
import { appear } from './motion.js';

const COLOUR = { G: 'green', O: 'orange', B: 'blue', R: 'red' }, SPEEDS = [['900', 'Slow'], ['420', 'Normal'], ['190', 'Fast']];
const DRILLS = {
  follow: ['Follow the next pair', 'One pair goes in while you watch the next one. Then the cube is covered, and you say where the corner and the edge ended up.'],
  stays: ['What stays the same', 'You see the moves for one pair. Before they are done, say which of the other pairs will still be the same case afterwards. Those are safe to plan ahead.'],
  easiest: ['Find the easiest pair', 'Look around the cube and pick the pair with the shortest solution. It is always at least 2 moves shorter than the others.'],
};
const HARDER = {                                       // said after a round with fewer than seven in ten right
  follow: 'Play the moves on Slow next round, and keep your eyes on one of the two pieces until you have it.',
  stays: 'Next round, check one pair at a time: do the moves turn a face that its corner or edge is on?',
  easiest: 'Next round, look for pairs that already touch in the right way, then for pieces that are both on top.',
};
const secs = ms => `${(ms / 1000).toFixed(1)} s`;
const slotName = s => SLOTS.find(([k]) => k === s)[1].toLowerCase();
const sw = c => `<i class="sw" style="background:var(--c-${c})"></i>`;
const pairName = s => `${COLOUR[PAIR[s][0]]} and ${COLOUR[PAIR[s][1]]}`;
export const pairHtml = s => `<span class="pairtag">${sw(PAIR[s][0])}${sw(PAIR[s][1])}</span> ${pairName(s)}`;
const count = a => a.split(' ').length;
const speedNow = () => SPEEDS.some(([v]) => v === store.getItem('lookSpeed')) ? store.getItem('lookSpeed') : '420';
const speedHtml = () => `<div class="seg" id="aspeed" aria-label="Speed">${SPEEDS.map(([v, t]) => `<button data-v="${v}" class="${v === speedNow() ? 'on' : ''}">${t}</button>`).join('')}</div>`;

export async function renderLookahead(modeHtml, wireMode, redraw) {
  const gen = S.gen, seen = await api('/api/f2l/lookahead');
  if (gen !== S.gen || S.tab !== 'f2l') return;
  const record = r => r.tries ? `${r.right} of your last ${r.tries} right${r.ms ? `, usually ${secs(r.ms)}` : ''}` : 'Not tried yet';
  $('#view').innerHTML = `<div class="page" id="ahead"><div class="head"><h1>F2L</h1><div class="grow"></div>${modeHtml()}</div>
    <p>Three drills for finding your next pair sooner. Ten positions each, and no cube in your hands.</p>
    ${Object.entries(DRILLS).map(([d, [name, what]]) => `<div class="session-item ahead"><div><b>${name}</b><p>${what}</p><span class="muted">${record(seen[d])}</span></div><div class="grow"></div><button data-go="${d}">Start</button></div>`).join('')}</div>`;
  wireMode(redraw);
  $('#ahead').addEventListener('click', e => { const d = e.target.dataset.go; if (d) start(d, redraw).catch(() => toast('The drill could not be loaded')); });
}

export async function start(drill, leave) {
  const gen = S.gen, log = [], [deal, seen] = await Promise.all([api(`/api/f2l/lookahead/${drill}`), api('/api/f2l/lookahead').catch(() => ({}))]);
  const before = seen[drill];
  if (gen !== S.gen) return;
  const out = () => { cancelTimers(); leave(); };
  const step = () => {
    cancelTimers();
    if (log.length === deal.length) return finish();
    const r = deal[log.length];
    $('#view').innerHTML = `<div class="drill ahead"><div class="muted">${DRILLS[drill][0]}. ${log.length + 1} of ${deal.length}</div>
      <div id="acube"></div><div class="row acam"><button class="sm flip" id="aback">See the back</button><span class="muted">or drag the cube</span></div>
      <div id="ask"></div><div class="dbar" id="abar"><button class="ghost dend" id="aquit">Stop</button></div><div id="ares" class="panel" hidden></div></div>`;
    $('#aquit').onclick = out;
    ROUND[drill](r, { done, step, keys, cube: alg => cubeFor(r.setup, alg) });
    $('#main').scrollTop = 0;
  };
  const cubeFor = (setup, alg) => {
    const cube = mountPlayer($('#acube'), { setup, alg, size: 260, bare: true });
    let back = false;
    $('#aback').onclick = e => { back = !back; cube.look(back); e.currentTarget.textContent = back ? 'See the front' : 'See the back'; };
    return cube;
  };
  const done = (ok, ms, html) => {                        // the answer: say it, save it, and wait
    log.push({ ok, ms });
    post('/api/f2l/lookahead', { drill, ok, ms }).catch(() => toast('That answer could not be saved'));
    const box = $('#ares'); box.hidden = false;
    box.innerHTML = `<b class="${ok ? 'good' : 'bad'}">${ok ? 'Right' : 'Not this time'}</b>${html}`; $('#abar').insertAdjacentHTML('afterbegin', '<button class="primary" id="anext">Next <kbd>Space</kbd></button>');
    applyFocus(box); appear(box); $('#anext').onclick = step; box.scrollIntoView({ block: 'nearest' });
  };
  const keys = fn => onViewKey(e => {
    if (e.key === 'Escape') { e.preventDefault(); return out(); }
    if (e.repeat || (e.key === ' ' && e.target.closest?.('button') && !$('#anext'))) return;
    if (e.key === ' ' && $('#anext')) { e.preventDefault(); return step(); }
    fn(e);
  });
  const finish = () => {
    const good = log.filter(x => x.ok).map(x => x.ms).sort((a, b) => a - b), mid = good.length >> 1;
    const usual = good.length ? (good.length % 2 ? good[mid] : (good[mid - 1] + good[mid]) / 2) : 0;
    $('#view').innerHTML = `<div class="page">${head('Round done')}<p>${DRILLS[drill][0]}: ${good.length} of ${log.length} right${good.length ? `, usually in ${secs(usual)}` : ''}.</p>
      ${before?.tries ? `<p class="muted">Before this round: ${before.right} of your last ${before.tries} right${before.ms ? `, usually in ${secs(before.ms)}` : ''}.</p>` : ''}
      ${log.length && good.length * 10 < log.length * 7 ? `<p>${HARDER[drill]}</p>` : ''}
      <p class="row"><button class="primary" id="again">Another round <kbd>Space</kbd></button><button id="aquit">All drills</button></p></div>`;
    const again = () => start(drill, leave).catch(() => toast('The drill could not be loaded'));
    $('#again').onclick = again; $('#aquit').onclick = out;
    onViewKey(e => { if (e.key === 'Escape') { e.preventDefault(); out(); } else if (e.key === ' ' && !e.repeat) { e.preventDefault(); again(); } });
  };
  step();
}

// ---- the top of the cube as buttons, for pointing at a corner and an edge
const CELLS = ['UBL', 'UB', 'UBR', 'UL', '', 'UR', 'UFL', 'UF', 'UFR'];
const WHERE = { UBL: 'back left', UB: 'back', UBR: 'back right', UL: 'left', UR: 'right', UFL: 'front left', UF: 'front', UFR: 'front right' };
const topHtml = () => `<div class="topmap"><span>Back</span><div>${CELLS.map(c => c ? `<button data-cell="${c}" aria-label="${c.length === 3 ? 'Corner' : 'Edge'}, ${WHERE[c]}" aria-pressed="false"></button>` : '<i></i>').join('')}</div><span>Front</span></div>`;

const ROUND = {
  follow(r, { done, keys, cube }) {
    const view = cube(r.first.alg), pick = {}; let state = 'look', clock = null, ended = 0;
    $('#ask').innerHTML = `<p>The ${pairHtml(r.first.slot)} pair goes in. Follow the <b>${pairHtml(r.next.slot)}</b> pair.</p>
      <div>${chunksHtml(r.first)}</div><div class="row go"><button class="primary" id="aplay">Play the moves <kbd>Space</kbd></button>${speedHtml()}</div>`;
    applyFocus($('#ask'));
    $('#aspeed').onclick = e => { const v = e.target.dataset.v; if (!v) return; store.setItem('lookSpeed', v); $('#aspeed').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); };
    const play = () => { if (state !== 'look') return; state = 'moving'; $('#aplay').disabled = true; view.play(speedNow(), covered); };
    const covered = () => {
      state = 'ask'; view.cover(true); ended = performance.now();
      $('#ask').innerHTML = `<p>Where are the corner and the edge of the <b>${pairHtml(r.next.slot)}</b> pair now? Click both.</p>${topHtml()}`;
      $('#ask .topmap').onclick = e => {
        const c = e.target.dataset.cell; if (!c || state !== 'ask') return;
        pick[c.length === 3 ? 'corner' : 'edge'] = c;
        $('#ask').querySelectorAll('[data-cell]').forEach(b => { const on = Object.values(pick).includes(b.dataset.cell); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        if (pick.corner && pick.edge) answer();
      };
    };
    const answer = () => {
      state = 'done'; view.cover(false);
      const right = [r.next.corner, r.next.edge], ok = pick.corner === r.next.corner && pick.edge === r.next.edge;
      $('#ask').querySelectorAll('[data-cell]').forEach(b => { b.disabled = true; b.classList.toggle('yes', right.includes(b.dataset.cell)); b.classList.toggle('no', b.classList.contains('on') && !right.includes(b.dataset.cell)); });
      done(ok, performance.now() - ended, `<p>Corner: ${WHERE[r.next.corner]}. Edge: ${WHERE[r.next.edge]}.</p><div><span class="muted">It goes in with</span> ${chunksHtml(r.next)}</div>`);
    };
    $('#aplay').onclick = play;
    keys(e => { if (e.key === ' ') { e.preventDefault(); play(); } });
  },

  stays(r, { done, keys, cube }) {
    const view = cube(r.first.alg), timer = performance.now(), on = new Set(); let over = false;
    $('#ask').innerHTML = `<p>These moves solve the ${pairHtml(r.first.slot)} pair:</p><div class="abig">${chunksHtml(r.first)}</div>
      <p>Which pairs will still be the same case? A turn of the top does not count.</p>
      <div class="rate quiz still" id="apick">${r.pairs.map((p, i) => `<button data-slot="${p.slot}" aria-pressed="false"><kbd>${i + 1}</kbd> ${pairHtml(p.slot)}</button>`).join('')}</div>
      <p><button class="primary" id="acheck" disabled>Check <kbd>Space</kbd></button></p>`;
    applyFocus($('#ask'));
    const flip = slot => {
      if (over || !slot) return;
      if (!on.delete(slot)) on.add(slot);
      $('#apick').querySelectorAll('button').forEach(b => { b.classList.toggle('on', on.has(b.dataset.slot)); b.setAttribute('aria-pressed', String(on.has(b.dataset.slot))); });
      $('#acheck').disabled = !on.size;
    };
    const check = () => {
      if (over || !on.size) return; over = true;
      const ok = r.pairs.every(p => p.stays === on.has(p.slot)), list = want => r.pairs.filter(p => p.stays === want).map(p => pairName(p.slot)).join(', ');
      $('#apick').querySelectorAll('button').forEach(b => { const p = r.pairs.find(x => x.slot === b.dataset.slot); b.disabled = true; b.classList.toggle('yes', p.stays); b.classList.toggle('no', !p.stays && on.has(p.slot)); });
      $('#acheck').hidden = true;
      done(ok, performance.now() - timer, `<p>Stays the same: ${list(true)}.<br>Changes: ${list(false)}.</p><button class="sm" id="ashow">Watch the moves</button>`);
      $('#ashow').onclick = () => { view.restart(); view.play(speedNow()); $('#acube').scrollIntoView({ block: 'nearest' }); };
    };
    $('#apick').onclick = e => flip(e.target.closest('button')?.dataset.slot);
    $('#acheck').onclick = check;
    keys(e => { if (e.key === ' ') { e.preventDefault(); check(); } else { const i = '123'.indexOf(e.key); if (i >= 0) flip(r.pairs[i]?.slot); } });
  },

  easiest(r, { done, keys, cube }) {
    cube(r.pairs.find(p => p.slot === r.best).alg); let over = false;
    $('#ask').innerHTML = `<div class="clock aclock" id="aclock">0.00</div><p>Which pair is the easiest?</p>
      <div class="rate quiz still" id="apick">${r.pairs.map((p, i) => `<button data-slot="${p.slot}"><kbd>${i + 1}</kbd> ${pairHtml(p.slot)}</button>`).join('')}</div>`;
    const timer = startTimer($('#aclock'));
    const answer = slot => {
      if (over || !slot) return; over = true;
      const ms = timer.stop();
      $('#apick').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('yes', b.dataset.slot === r.best); b.classList.toggle('no', b.dataset.slot === slot && slot !== r.best); });
      done(slot === r.best, ms, `<table class="table"><tr><th>Pair</th><th>Moves</th><th>Solution</th></tr>${[...r.pairs].sort((a, b) => a.moves - b.moves).map(p => `<tr><td>${pairHtml(p.slot)}</td><td>${count(p.alg)}</td><td>${chunksHtml(p)}</td></tr>`).join('')}</table>`);
    };
    $('#apick').onclick = e => answer(e.target.closest('button')?.dataset.slot);
    keys(e => { const i = '1234'.indexOf(e.key); if (i >= 0) answer(r.pairs[i]?.slot); });
  },
};
