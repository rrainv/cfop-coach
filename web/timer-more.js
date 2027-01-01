// What the Timer page adds around the clock: chosen averages, the goal of the session, the large timer, your own scrambles.
import { api, chooseSession, put, toast } from './core.js';
import { switchTab } from './app.js';
import { ask, blocked } from './dialog.js';
import { store } from './store.js';
import { fmt, plainTime, single, step } from './clock-text.js';
import { steady } from './steady.js';
import { arrange } from './timer-panels.js';
import { needed } from './solve-stats.js';
import { parseTime, goalText } from './solve-list.js';
import { BUILT_IN, MOST, keep, keyOf, nameOf, own } from './own-averages.js';
import { showLatest } from './average-sheet.js';
import { askOwn, dropList, inUse, rewind } from './own-scrambles.js';

// [key in the statistics, solves it needs]
export const AVERAGES = [...BUILT_IN, ['mean', 1], ['sd', 2]];
const USUAL = ['ao5', 'ao12', 'ao100', 'mean', 'sd'], NAMES = { sd: 'deviation' };
export const chosen = () => { const s = store.getItem('timerAvg'); return s === null ? USUAL : s.split(',').filter(k => AVERAGES.some(([n]) => n === k)); };

const alone = ['best', 'mean', 'sd'];                         // of the whole session, not of the latest solves

/** The averages beside the clock. One with enough solves and no value is a DNF. Every line is there from the start, so that the list under them stays still.
 *  `mine`: averages you made, {key: {n, now}}; one that is not worked out yet shows a line. */
export function barHtml(s, names = chosen(), mine = {}) {
  if (!s) return '';
  const items = [['best', s.best, 0], ...AVERAGES.filter(([k]) => names.includes(k)).map(([k, n]) => [k, s[k], n]), ...Object.entries(mine).map(([k, x]) => [k, x?.now, x?.n ?? Infinity])];
  return items.map(([k, v, n]) => {
    if (alone.includes(k)) return `<span${k === 'sd' ? ' title="How far your solves lie from their mean (standard deviation)"' : ''}><b>${NAMES[k] || k}</b> ${(k === 'best' ? single : fmt)(v)}</span>`;
    return `<span><button class="tavg" data-avg-of="${k}" title="Show its solves"><b>${nameOf(k)}</b> ${v == null && s.count >= n ? 'DNF' : fmt(v)}</button></span>`;
  }).join('') + `<span class="muted">${s.count} ${s.count === 1 ? 'solve' : 'solves'}</span>`;
}

/** What the next solve has to be for the ao5 to read under the goal. `times`: oldest first, null for DNF. */
export function neededText(times, goal) {
  const r = needed(times, 5, goal - step() / 2 - .01, step(), true);                 // under the goal as written
  if (!r) return '';
  if (r.kind === 'any') return 'The next ao5 is under the goal whatever the next solve is.';
  if (r.kind === 'none') return 'The next ao5 cannot be under the goal.';
  return `For an ao5 under the goal, the next solve has to be ${single(r.ms)} or faster.`;
}

export function timerMore(event, session) {
  let root = null, timer = null, dead = false, endArrange = null, asked = 0, holdGoal, mine = {};
  const $ = s => root.querySelector(s);
  rewind(event);                                     // before the timer mounts: it takes its first scramble at once

  async function listed(r, times) {
    if (!root || dead) return;
    const keys = own(), n = ++asked;
    mine = Object.fromEntries(keys.map(k => [k, mine[k]]));               // the values of before stay until the new ones are here
    const bar = () => { $('#tStats').innerHTML = barHtml(r.stats, chosen(), mine); };
    bar(); offerSolves(!r.stats.count);
    if (keys.length) api('/api/solve-list/averages?' + new URLSearchParams({ event, session, keys: keys.join(',') })).then(x => { if (!dead && n === asked) { mine = x; bar(); } }, () => {});
    const x = await api('/api/solve-list?' + new URLSearchParams({ event, session, size: 1 })).catch(() => null);
    if (!x || dead || n !== asked) return;
    const goal = x.info.goal_ms;
    $('#tGoal').textContent = goal ? `${goalText(x.under_goal, x.total, goal, plainTime)} ${neededText(times, goal)}`.trim() : '';
    holdGoal?.();
    $('#tGoalSet').textContent = goal ? 'Change goal' : 'Set a goal time';
  }
  /** For someone who comes from another timer. It stands below the numbers, so none of them moves when it goes. */
  function offerSolves(on) {
    if (on && !$('#tBring')) {
      $('#tNext').insertAdjacentHTML('afterend', '<div class="row center tset"><button class="ghost sm" id="tBring" title="From csTimer, Twisty Timer and others">Bring your solves</button></div>');
      $('#tBring').onclick = async () => { if (timer.state() !== 'idle') return; const { bringSolves, goOnAt } = await import('./bring-solves.js'); const got = await bringSolves(event); if (!got || dead) return; chooseSession(got.event, got.session); switchTab(...goOnAt(got)); };      // you go on where you left off there
    }
    if ($('#tBring')) $('#tBring').hidden = !on;
  }
  async function setGoal() {
    const v = await ask({ title: 'Goal time for this session', body: 'Seconds, or m:ss.cc. 0 removes the goal.', input: '' });
    if (v === null || dead) return;
    const off = /^0+([.,]0*)?$/.test(v), ms = off ? null : parseTime(v);
    if (!off && ms === null) return toast('That is not a time. Use something like 14.52 or 1:02.30');
    await put('/api/solve-list/info', { event, session, goal_ms: ms }); await timer.refresh();
  }
  async function setAverages() {
    const now = chosen(); let yours = own();
    const answer = ask({ title: 'Averages beside the clock', body: `<div class="avgpick">${AVERAGES.map(([k]) => `<label><input type="checkbox" data-avg="${k}" ${now.includes(k) ? 'checked' : ''}> ${NAMES[k] || k}</label>`).join('')}</div>
        <h4>Your own</h4><div class="avgown" data-own></div>
        <div class="row avgmake"><label>Solves <input type="number" min="2" max="10000" value="10" data-n></label>
          <label>Left out at each end <select data-out><option value="">5%, as usual</option>${[0, 1, 2, 3, 4, 5, 10, 20].map(n => `<option value="${n}">${n || 'None (a mean)'}</option>`).join('')}</select></label><button type="button" data-make>Add</button></div><p class="bad" data-why role="status"></p>`,
      actions: [{ label: 'Save', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
    const box = [...document.querySelectorAll('dialog.ask')].at(-1), boxes = [...box.querySelectorAll('[data-avg]')], q = s => box.querySelector(s);
    const draw = () => { q('[data-own]').innerHTML = yours.map(k => `<span class="pill">${nameOf(k)} <button type="button" class="ghost sm" data-drop="${k}" aria-label="Remove ${nameOf(k)}">Remove</button></span>`).join('') || '<span class="muted">None yet. A mean of 10 or an average of 200, for example.</span>'; };
    draw();
    q('[data-own]').onclick = e => { const k = e.target.dataset.drop; if (k) { yours = yours.filter(x => x !== k); draw(); } };
    q('[data-make]').onclick = () => {
      const k = keyOf(+q('[data-n]').value, q('[data-out]').value), there = boxes.find(b => b.dataset.avg === k);
      q('[data-why]').textContent = !k ? 'That leaves no solves to average. Take more solves, or leave out fewer.' : yours.length >= MOST ? 'There is room for twelve.' : '';
      if (!k || yours.length >= MOST) return;
      if (there) there.checked = true; else if (!yours.includes(k)) yours.push(k);
      draw();
    };
    if (!await answer || dead) return;
    keep(yours);
    store.setItem('timerAvg', boxes.filter(b => b.checked).map(b => b.dataset.avg).join(','));
    await timer.refresh();
  }
  const large = on => {
    $('.timer').classList[on ? 'add' : 'remove']('big');
    $('#tBig').setAttribute('aria-pressed', String(on)); timer.hold();
  };
  const isLarge = () => $('.timer').classList.contains('big');
  const fresh = () => { timer.unlock(); if (timer.state() === 'idle' || timer.state() === 'inspecting') $('#tNew').onclick(); };
  const escape = e => {
    if (e.key !== 'Escape' || e.defaultPrevented || blocked() || !isLarge() || ['running', 'inspecting'].includes(timer.state())) return;
    e.preventDefault(); large(false);
  };

  return {
    opts: { listed },
    attach(mount, mounted) {
      root = mount; timer = mounted.timer;
      $('.scr-nav').insertAdjacentHTML('beforeend', '<button class="ghost sm" id="tOwn">Your scrambles</button><button class="ghost sm" id="tPrint">Print scrambles</button><button class="ghost sm" id="tBig" aria-pressed="false" title="Only the scramble, the clock and the averages (L)">Large timer</button><button class="ghost sm" id="tArrange" title="Move the panels beside the clock, or put them away">Arrange</button>');
      if (event === 'relay') ['#tOwn', '#tPrint'].forEach(k => { $(k).hidden = true; });       // a relay has a scramble for every puzzle
      $('#tStats').insertAdjacentHTML('afterend', '<div class="tgoal muted" id="tGoal" aria-live="polite"></div><div class="row center tset"><button class="ghost sm" id="tGoalSet">Set a goal time</button><button class="ghost sm" id="tAvgSet">Averages</button></div>');
      holdGoal = steady($('#tGoal'));
      $('.timer').insertAdjacentHTML('beforeend', '<button class="ghost sm" id="tLeave">Leave large timer (Esc)</button>');
      $('#tBig').onclick = () => large(!isLarge()); $('#tLeave').onclick = () => large(false);
      $('#tGoalSet').onclick = setGoal; $('#tAvgSet').onclick = setAverages;
      $('#tStats').onclick = e => { const k = e.target.closest('[data-avg-of]')?.dataset.avgOf; if (k && !['running', 'inspecting', 'arming', 'ready'].includes(timer.state())) showLatest(event, session, k).catch(err => toast(err.message)); };
      $('#tOwn').onclick = async () => { if (await askOwn(event) && !dead) fresh(); };
      $('#tArrange').onclick = () => { if (timer.state() === 'idle') { timer.hold(); endArrange = arrange($('.timer'), l => timer.setTools(l), () => { endArrange = null; if (!dead) { timer.hold(); holdGoal?.(); $('#tArrange').focus(); } }); } };
      $('#tPrint').onclick = async e => { e.currentTarget.blur(); (await import('./scramble-sheet.js')).printScrambles(event).catch(err => toast(err.message)); };
      $('#tExtra').onclick = e => { if (e.target.dataset?.ownStop === undefined || !inUse(event)) return; dropList(event); fresh(); };
      document.addEventListener('keydown', escape);
      return { ...mounted, destroy() { dead = true; endArrange?.(); document.removeEventListener('keydown', escape); mounted.destroy(); } };
    },
  };
}
