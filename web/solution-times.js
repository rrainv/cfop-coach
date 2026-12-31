// How fast you turned: the turns of a split solution against the time of the solve, and against its steps when they were timed. No page code.
import { fmt } from './clock-text.js';
import { STEPS } from './steps.js';

const FIRST = ['cross', 'pair'], LAST = ['oll', 'pll', 'last'];
// which parts of the split belong to each timed step
const PARTS = {
  halves: [FIRST, LAST], cfop: [['cross'], ['pair'], ['oll'], ['pll', 'last']],
  roux: [['fb'], ['sb'], ['corners'], ['edges']],
};

/** [{name, turns, ms}], the whole solve last. `x`: a solve of the timer. Steps are only given when the split has the same ones. */
export function stepTimes(r, x) {
  const all = { name: 'Whole solve', turns: r.turns, ms: x.time_ms }, kind = x.extra?.steps, times = x.splits || [], names = STEPS[kind]?.names;
  if (!names || times.length !== names.length || !r.steps || !!r.roux !== (kind === 'roux')) return [all];
  const sum = list => list.reduce((n, s) => n + s.turns, 0);
  let groups = PARTS[kind]?.map(kinds => r.steps.filter(s => kinds.includes(s.kind)));
  if (kind === 'pairs') {
    const pairs = r.steps.filter(s => s.kind === 'pair'), of = k => r.steps.filter(s => k.includes(s.kind));
    if (pairs.length !== 4) return [all];                          // two pairs at once, or one with the cross
    groups = [of(['cross']), ...pairs.map(p => [p]), of(['oll']), of(['pll', 'last'])];
  }
  return groups ? [...names.map((name, i) => ({ name, turns: sum(groups[i]), ms: times[i] })), all] : [all];
}
export const speed = ({ turns, ms }) => ms > 0 && turns ? (turns / (ms / 1000)).toFixed(2) : '';
export const timesHtml = rows => !rows.some(speed) ? '' : `<table class="table mys-times"><tr><th></th><th>Turns</th><th>Time</th><th>Turns a second</th></tr>${rows.map(x => `<tr><td>${x.name}</td><td>${x.turns}</td><td>${fmt(x.ms)}</td><td>${speed(x)}</td></tr>`).join('')}</table>`;
