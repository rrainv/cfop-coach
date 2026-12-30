// The practice page of 4x4 and 5x5 blindfolded, with one orbit solved blind and the timed full solve. A full solve is
// saved in the timer event 4bld or 5bld with the memo and execution times as its two splits.
import { $, esc, api, post, head, cancelTimers, onViewKey } from './core.js';
import { store } from './store.js';
import { ORBIT, loadSetup } from './bigbld-data.js';
import { clockFor, leaveClock } from './bld-recall.js';
import { SIZE, NAME, alive, fail, netHtml, scrambleHtml, deal, holdOf, setHold, onlyOrbit, ringsOf, orbitSeg, savedOrbit, orbitCells, mountTrace } from './bigbld-trace.js';
import { mountHold, mountMemo, mountRecallLater, solutionHtml, memoHtml, fillMemo, holdSelect, seconds } from './bigbld-memo.js';

export const TIMER = { fourbld: '4bld', fivebld: '5bld' };
export const modesOf = event => MODES.filter(([k]) => k !== 'hold' || SIZE[event] === 4);
const MODES = [['trace', 'Trace one orbit'], ['hold', 'Choose the hold'], ['memo', 'Whole memo'], ['recall', 'Recall after a pause'], ['solve', 'One orbit blind'], ['full', 'Full solve']];

/** `event`: fourbld or fivebld. `mode`: one of MODES, or the one used last. */
export async function renderPractice(event, mode) {
  cancelTimers(); leaveClock(); $('#view').onclick = $('#view').onkeydown = null; $('#main') && ($('#main').scrollTop = 0);
  const modes = modesOf(event), saved = store.getItem(`${event}Mode`);
  const at = [mode, saved, 'trace'].find(m => modes.some(([k]) => k === m));
  store.setItem(`${event}Mode`, at);
  $('#view').innerHTML = `<div class="page bbp">${head(`${NAME[event]} practice`)}<div class="seg wrapseg" id="bbmode">${modes.map(([k, l]) => `<button data-v="${k}" class="${k === at ? 'on' : ''}">${l}</button>`).join('')}</div><div id="bbp"><p class="muted center">Loading…</p></div></div>`;
  $('#bbmode').onclick = e => { const v = e.target.dataset.v; if (v && v !== at) renderPractice(event, v); };
  const box = $('#bbp'), live = alive(box);
  let setup;
  try { setup = await loadSetup(true); } catch (e) { if (live()) fail(box, e, () => renderPractice(event, at)); return; }
  if (!live()) return;
  return { trace: mountTrace, hold: mountHold, memo: mountMemo, recall: mountRecallLater, solve: mountOne, full: mountFull }[at](box, { event, setup });
}

// ---------- one orbit, blind ----------
async function mountOne(el, { event, setup }) {
  leaveClock();
  const live = alive(el), n = SIZE[event], orbit = savedOrbit(event, setup), turn = holdOf(event), again = () => mountOne(el, { event, setup }), q = s => el.querySelector(s);
  const seg = () => { q('[data-orbits]').onclick = e => { const v = e.target.dataset.v; if (v && v !== orbit) { store.setItem(`bbOrbit${event}`, v); again(); } }; };
  el.innerHTML = `<div class="center">${orbitSeg(event, orbit, setup)}<p class="muted">Preparing a scramble…</p></div>`; seg();
  // With odd middle edges and corners the 5x5 needs the parity alg, which moves both, so one orbit alone takes an even scramble.
  let scramble, memo;
  try { ({ scramble, memo } = await deal(event, turn, n === 5 && ['midge', 'corner', 'wing'].includes(orbit) ? m => !m.parity.midge : null)); } catch (e) { if (live()) fail(el, e, again); return; }
  if (!live()) return;
  const what = ORBIT[orbit][1].toLowerCase(), o = memo.orbits[orbit];
  const frame = html => { el.innerHTML = `<div class="center">${orbitSeg(event, orbit, setup)}${scrambleHtml(event, setup, scramble, turn)}</div><div class="panel center recall">${html}</div>`; seg(); };
  const look = () => {
    frame(`<div class="rclock">0.00</div><div data-net></div><p><label class="muted"><input type="checkbox" data-lab> Letters on every ${ORBIT[orbit][0]}</label></p><p><button class="primary" data-go>I have it (Space)</button></p>`);
    const lab = q('[data-lab]'); lab.checked = store.getItem('bbLabels') !== '0';
    const paint = () => { q('[data-net]').innerHTML = netHtml(onlyOrbit(memo.state, setup, orbit, n), ringsOf(setup, n, orbit, [], lab.checked)); };
    lab.onchange = () => { store.setItem('bbLabels', lab.checked ? '1' : '0'); lab.blur(); paint(); };
    paint();
    q('[data-go]').onclick = clockFor(q('.rclock'), solve);
  };
  const solve = looked => {
    frame(`<div class="rclock">0.00</div><p>Blindfold on. Solve only the ${what}.</p><p><button class="primary" data-go>Done (Space)</button></p>`);
    q('[data-go]').onclick = clockFor(q('.rclock'), used => check(looked, used));
  };
  const check = (looked, used) => {
    onViewKey(() => {});
    const home = orbitCells(setup, orbit, n), after = [...memo.state].map((c, i) => home.has(i) ? memo.want[i] : c).join('');
    frame(`<p>Open your eyes. Your cube should look like this: the ${what} are home, and the other pieces are where the scramble left them.</p><div data-net>${netHtml(after)}</div>
      <p class="muted">Algs for turned pieces and parity may move centres about on their own side. Those still count.</p>
      <p>Memorised in ${seconds(looked)}, solved in ${seconds(used)}.</p><p class="row center"><button class="primary" data-yes>Solved</button><button data-no>Not solved</button></p><div data-more></div>`);
    const end = ok => {
      q('[data-yes]').disabled = q('[data-no]').disabled = true;
      q('[data-more]').innerHTML = `<p class="${ok ? 'good' : ''}">${ok ? 'Solved.' : 'Not this time. Compare your letters and moves with these.'}</p>${memoHtml(memo, [orbit])}<div data-moves><p class="muted">Loading the moves…</p></div><p><button class="primary" data-new>New scramble</button></p>`;
      fillMemo(q('[data-more]'), memo);
      q('[data-new]').onclick = again;
      solutionHtml(memo, orbit).then(h => { if (live() && q('[data-moves]')) q('[data-moves]').innerHTML = h; });
    };
    q('[data-yes]').onclick = () => end(true); q('[data-no]').onclick = () => end(false);
  };
  frame(`<p>${o.letters.length + o.turned.length ? `Memorise only the ${what}, then solve them without looking.` : `The ${what} are already solved in this scramble.`}</p><p class="row center"><button class="primary" data-start>Start memorising</button><button class="ghost" data-new>New scramble</button></p>`);
  q('[data-start]').onclick = e => { e.target.blur(); look(); }; q('[data-new]').onclick = again;
}

// ---------- the full solve ----------
/** The last five attempts, with how many worked and the best, and the mean of the last three when none of those failed. */
export function lastFive(solves) {
  const five = solves.slice(0, 5), three = five.slice(0, 3), value = s => s.penalty === 'DNF' ? Infinity : s.time_ms + (s.penalty === '+2' ? 2000 : 0);
  if (!five.length) return '<p class="muted">No full solve saved yet.</p>';
  const best = Math.min(...five.map(value)), worked = five.filter(s => s.penalty !== 'DNF').length, mean = three.length === 3 && three.every(s => s.penalty !== 'DNF') ? three.reduce((a, s) => a + value(s), 0) / 3 : null;
  const row = s => `<li><b>${s.penalty === 'DNF' ? 'DNF' : seconds(value(s))}</b> <span class="muted">memo ${seconds(s.splits?.[0] || 0)}, execution ${seconds(s.splits?.[1] || 0)}</span></li>`;
  return `<ul class="bbsteps">${five.map(row).join('')}</ul><p>Best of ${five.length === 5 ? '5' : `${five.length} so far`}: <b>${best === Infinity ? 'DNF' : seconds(best)}</b>. Worked: ${worked} of ${five.length}${mean === null ? '' : `. Mean of the last 3: ${seconds(mean)}`}</p>`;
}

async function mountFull(el, { event, setup }, scrambled = null) {
  leaveClock();
  const live = alive(el), n = SIZE[event], turn = holdOf(event), again = () => mountFull(el, { event, setup }), q = s => el.querySelector(s), timer = TIMER[event];
  el.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let scramble, memo, solves;
  try {
    if (scrambled) { scramble = scrambled; memo = await api(`/api/${event}/memo?${new URLSearchParams({ scramble, turn })}`); } else ({ scramble, memo } = await deal(event, turn));
    solves = (await api(`/api/solves?event=${timer}&session=main&limit=5`)).solves;
  } catch (e) { if (live()) fail(el, e, again); return; }
  if (!live()) return;
  const frame = html => { el.innerHTML = `<div class="center">${scrambleHtml(event, setup, scramble, turn)}<div data-hold></div></div><div class="panel center recall">${html}</div>`; };
  const look = () => {
    frame(`<div class="rclock">0.00</div><div data-net></div><div class="seg" data-show></div><p><button class="primary" data-go>Blindfold on (Space)</button></p>`);
    let orbit = '';
    const paint = () => {
      q('[data-net]').innerHTML = netHtml(memo.state, orbit ? ringsOf(setup, n, orbit, [], true) : {});
      q('[data-show]').innerHTML = `<button data-v="" class="${orbit ? '' : 'on'}">No marks</button>${Object.keys(memo.orbits).map(o => `<button data-v="${o}" class="${o === orbit ? 'on' : ''}">${ORBIT[o][1]}</button>`).join('')}`;
    };
    q('[data-show]').onclick = e => { const v = e.target.dataset.v; if (v !== undefined) { orbit = v; paint(); } };
    paint();
    q('[data-go]').onclick = clockFor(q('.rclock'), execute);
  };
  const execute = memoMs => {
    frame(`<div class="rclock">0.00</div><p>Solve the cube without looking.</p><p><button class="primary" data-go>Done (Space)</button></p>`);
    q('[data-go]').onclick = clockFor(q('.rclock'), execMs => ask(memoMs, execMs));
  };
  const ask = (memoMs, execMs) => {
    onViewKey(() => {});
    frame(`<p>Open your eyes. Is it solved?</p><p class="row center"><button class="primary" data-yes>Solved</button><button data-no>Not solved (DNF)</button></p><p class="muted">Memorised in ${seconds(memoMs)}, solved in ${seconds(execMs)}.</p><p class="bad" data-err></p>`);
    const save = async ok => {
      q('[data-yes]').disabled = q('[data-no]').disabled = true;
      try {
        await post('/api/solves', { event: timer, session: 'main', scramble, time_ms: Math.round(memoMs + execMs), penalty: ok ? '' : 'DNF', splits: [Math.round(memoMs), Math.round(execMs)], extra: { turn } });
        const got = (await api(`/api/solves?event=${timer}&session=main&limit=5`)).solves;
        if (live()) done(ok, got);
      } catch (e) { if (live()) { q('[data-yes]').disabled = q('[data-no]').disabled = false; q('[data-err]').textContent = `Not saved: ${e.message}`; } }
    };
    q('[data-yes]').onclick = () => save(true); q('[data-no]').onclick = () => save(false);
  };
  const done = (ok, got) => {
    frame(`<p class="${ok ? 'good' : ''}">${ok ? 'Solved and saved.' : 'Saved as DNF.'}</p>${lastFive(got)}<p class="row center"><button class="primary" data-new>New scramble</button><button data-moves>One memo and its moves</button></p><div data-more></div>`);
    q('[data-new]').onclick = again;
    q('[data-moves]').onclick = async () => {
      const more = q('[data-more]');
      more.innerHTML = `${memoHtml(memo)}<div data-list><p class="muted">Loading the moves…</p></div>`;
      fillMemo(more, memo);
      const html = await solutionHtml(memo);
      if (live() && more.isConnected) more.querySelector('[data-list]').innerHTML = html;
    };
  };
  frame(`<p>Scramble your cube. The clock starts when you do.</p><p class="row center"><button class="primary" data-start>Start memorising</button><button class="ghost" data-new>New scramble</button></p>${lastFive(solves)}`);
  if (n === 4) holdSelect(q('[data-hold]'), scramble, turn, v => { setHold(v); mountFull(el, { event, setup }, scramble); });
  q('[data-start]').onclick = e => { e.target.blur(); look(); }; q('[data-new]').onclick = again;
}
