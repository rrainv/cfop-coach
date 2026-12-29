// A goal with a date, compared with your own pace. It informs; it never nags and never changes the plan.
import { $, esc, api, S, stateOf, toast } from './core.js';
import { store } from './store.js';

const KNOWN = ['comfortable', 'mastered'];
const SETS = { 'pll': 'Full PLL', 'oll': 'Full OLL', 'both': 'Full OLL and PLL' };
const DAY = 864e5;
const left = set => ['oll', 'pll'].filter(p => set === 'both' || set === p).flatMap(p => S.data.stages[p].filter(c => !KNOWN.includes(stateOf(p, c.id).status))).length;
const num = n => n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n));

/** What the goal asks for, in one or two sentences. Kept apart from the page so it can be tested. */
export function goalText(remaining, days, pace) {
  if (!remaining) return 'You know every case in this goal.';
  if (days <= 0) return `The date has passed with ${remaining} ${remaining === 1 ? 'case' : 'cases'} left. Pick a new date whenever you like.`;
  const need = remaining / Math.max(days / 7, 1), have = pace?.per_week;
  const ask = `${remaining} ${remaining === 1 ? 'case' : 'cases'} left, about ${num(need)} a week.`;
  if (have == null) return `${ask} Your own pace shows here once you have learned a case or two in the app.`;
  const mine = `You have been learning ${num(have)} a week over the last ${pace.weeks === 1 ? 'week' : `${pace.weeks} weeks`}`;
  if (have >= need) return `${ask} ${mine}, so the date fits.`;
  if (!have) return `${ask} You have not learned a case in the app over the last ${pace.weeks === 1 ? 'week' : `${pace.weeks} weeks`}.`;
  const weeks = Math.ceil(remaining / have);
  return `${ask} ${mine}. At that pace it takes about ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.`;
}
export async function goalHtml() {
  const goal = JSON.parse(store.getItem('goal') || 'null');
  const form = `<select data-goalset aria-label="Goal">${Object.entries(SETS).map(([k, l]) => `<option value="${k}" ${goal?.set === k ? 'selected' : ''}>${l}</option>`).join('')}</select> by <input type="date" data-goaldate aria-label="Date" value="${esc(goal?.date || new Date(Date.now() + 90 * DAY).toISOString().slice(0, 10))}">`;
  if (!goal) return `<details class="goal"><summary class="muted">Set a goal</summary><p>${form} <button class="sm" data-goalsave>Set goal</button></p></details>`;
  const { pace } = await api('/api/progress'), days = Math.ceil((new Date(`${goal.date}T23:59:59`) - Date.now()) / DAY);
  return `<div class="panel goal"><b>${SETS[goal.set]} by ${new Date(`${goal.date}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</b>
    <p>${goalText(left(goal.set), days, pace)}</p><details><summary class="muted">Change</summary><p>${form} <button class="sm" data-goalsave>Save</button> <button class="sm ghost" data-goaldrop>Remove goal</button></p></details></div>`;
}
export function wireGoal(host) {
  const again = async () => { host.innerHTML = await goalHtml(); wireGoal(host); };
  $('[data-goalsave]', host).onclick = () => {
    const date = $('[data-goaldate]', host).value;
    if (!date) return toast('Pick a date first');
    store.setItem('goal', JSON.stringify({ set: $('[data-goalset]', host).value, date })); again();
  };
  const drop = $('[data-goaldrop]', host); if (drop) drop.onclick = () => { store.removeItem('goal'); again(); };
}
