// What the Timer page adds around the clock: chosen averages, the goal of the session, the large timer, your own scrambles.
import { api, put, toast } from './core.js';
import { ask, blocked } from './dialog.js';
import { store } from './store.js';
import { fmt } from './timer.js';
import { needed } from './solve-stats.js';
import { parseTime, goalText } from './solve-list.js';
import { chooseMat } from './mat-input.js';
import { askOwn, dropList, inUse, rewind } from './own-scrambles.js';

// [key in the statistics, solves it needs]
export const AVERAGES = [['mo3', 3], ['ao5', 5], ['ao12', 12], ['ao25', 25], ['ao50', 50], ['ao100', 100], ['ao1000', 1000], ['mean', 1]];
const USUAL = ['ao5', 'ao12', 'ao100', 'mean'];
export const chosen = () => { const s = store.getItem('timerAvg'); return s === null ? USUAL : s.split(',').filter(k => AVERAGES.some(([n]) => n === k)); };

/** The bar under the clock. An average there are enough solves for and no value is a DNF. */
export function barHtml(s, names = chosen()) {
  if (!s?.count) return '';
  const items = [['best', s.best], ...AVERAGES.filter(([k, n]) => names.includes(k) && s.count >= n).map(([k]) => [k, s[k]])];
  return items.filter(([k, v]) => v != null || (k !== 'best' && k !== 'mean'))
    .map(([k, v]) => `<span><b>${k}</b> ${v == null ? 'DNF' : fmt(v)}</span>`).join('') + `<span class="muted">${s.count} ${s.count === 1 ? 'solve' : 'solves'}</span>`;
}

/** What the next solve has to be for the ao5 to read under the goal. `times`: oldest first, null for DNF. */
export function neededText(times, goal) {
  const r = needed(times, 5, goal - 5.01);                 // under the goal as written, to the hundredth
  if (!r) return '';
  if (r.kind === 'any') return 'The next ao5 is under the goal whatever the next solve is.';
  if (r.kind === 'none') return 'The next ao5 cannot be under the goal.';
  return `For an ao5 under the goal, the next solve has to be ${fmt(r.ms)} or faster.`;
}

export function timerMore(event, session) {
  let root = null, timer = null, dead = false, asked = 0;
  const $ = s => root.querySelector(s);
  rewind(event);                                     // before the timer mounts: it takes its first scramble at once

  async function listed(r, times) {
    if (!root || dead) return;
    $('#tStats').innerHTML = barHtml(r.stats);
    const n = ++asked;
    const x = await api('/api/solve-list?' + new URLSearchParams({ event, session, size: 1 })).catch(() => null);
    if (!x || dead || n !== asked) return;
    const goal = x.info.goal_ms;
    $('#tGoal').textContent = goal ? `${goalText(x.under_goal, x.total, goal, fmt)} ${neededText(times, goal)}`.trim() : '';
    $('#tGoalSet').textContent = goal ? 'Change goal' : 'Set a goal time';
  }
  async function setGoal() {
    const v = await ask({ title: 'Goal time for this session', body: 'Seconds, or m:ss.cc. 0 removes the goal.', input: '' });
    if (v === null || dead) return;
    const off = /^0+([.,]0*)?$/.test(v), ms = off ? null : parseTime(v);
    if (!off && ms === null) return toast('That is not a time. Use something like 14.52 or 1:02.30');
    await put('/api/solve-list/info', { event, session, goal_ms: ms }); await timer.refresh();
  }
  async function setAverages() {
    const now = chosen();
    const answer = ask({ title: 'Averages under the clock', body: AVERAGES.map(([k]) => `<label style="display:inline-block;margin:4px 14px 4px 0"><input type="checkbox" data-avg="${k}" ${now.includes(k) ? 'checked' : ''}> ${k}</label>`).join(''),
      actions: [{ label: 'Save', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
    const boxes = [...document.querySelectorAll('dialog.ask [data-avg]')];
    if (!await answer || dead) return;
    store.setItem('timerAvg', boxes.filter(b => b.checked).map(b => b.dataset.avg).join(','));
    await timer.refresh();
  }
  const large = on => {
    $('.timer').classList[on ? 'add' : 'remove']('big');
    $('#tBig').setAttribute('aria-pressed', String(on));
  };
  const isLarge = () => $('.timer').classList.contains('big');
  const fresh = () => { if (timer.state() === 'idle' || timer.state() === 'inspecting') $('#tNew').onclick(); };
  const escape = e => {
    if (e.key !== 'Escape' || e.defaultPrevented || blocked() || !isLarge() || ['running', 'inspecting'].includes(timer.state())) return;
    e.preventDefault(); large(false);
  };

  return {
    opts: { listed },
    attach(mount, mounted) {
      root = mount; timer = mounted.timer;
      $('.scr-nav').insertAdjacentHTML('beforeend', '<button class="ghost sm" id="tOwn">Your scrambles</button><button class="ghost sm" id="tBig" aria-pressed="false" title="Only the scramble, the clock and the averages (L)">Large timer</button><button class="ghost sm" id="tMatSet" title="Start and stop with a Stackmat">Stackmat</button>');
      $('#tStats').insertAdjacentHTML('afterend', '<div class="tgoal muted" id="tGoal" aria-live="polite"></div><div class="row center tset"><button class="ghost sm" id="tGoalSet">Set a goal time</button><button class="ghost sm" id="tAvgSet">Averages</button></div>');
      $('.timer').insertAdjacentHTML('beforeend', '<button class="ghost sm" id="tLeave">Leave large timer (Esc)</button>');
      $('#tBig').onclick = () => large(!isLarge()); $('#tLeave').onclick = () => large(false);
      $('#tGoalSet').onclick = setGoal; $('#tAvgSet').onclick = setAverages;
      $('#tMatSet').onclick = async () => { if (!['idle', 'inspecting'].includes(timer.state())) return; timer.mat.pause(); await chooseMat(); if (!dead) timer.mat.open(); };
      $('#tOwn').onclick = async () => { if (await askOwn(event) && !dead) fresh(); };
      $('#tExtra').onclick = e => { if (e.target.dataset?.ownStop === undefined || !inUse(event)) return; dropList(event); fresh(); };
      document.addEventListener('keydown', escape);
      return { ...mounted, destroy() { dead = true; document.removeEventListener('keydown', escape); mounted.destroy(); } };
    },
  };
}
