// "When could you reach a time?" under the history on Statistics: the weekly medians of an event, carried forward with care.
import { S, api, toast } from './core.js';
import { plainTime, fmt } from './clock-text.js';
import { parseTime } from './solve-list.js';
import { store } from './store.js';
import { langNow } from './lang.js';
import { forecast } from './forecast-rules.js';

const later = days => new Date(Date.now() + days * 86400000).toLocaleDateString(langNow() === 'ru' ? 'ru-RU' : 'en-GB', { month: 'long', year: 'numeric' });
const date = days => `<b data-raw>${later(days)}</b>`;

/** The range in words: weeks when it is near, months within a year, else month and year. */
function when(from, to) {
  if (to <= 56) { const a = Math.max(1, Math.round(from / 7)), b = Math.max(1, Math.round(to / 7)); return a < b ? `You could get there in ${a} to ${b} weeks.` : `You could get there in about ${b} ${b === 1 ? 'week' : 'weeks'}.`; }
  if (to <= 365) { const a = Math.max(1, Math.round(from / 30.4)), b = Math.round(to / 30.4); return a < b ? `You could get there in ${a} to ${b} months.` : `You could get there in about ${b} months.`; }
  return later(from) === later(to) ? `You could get there around ${date(to)}.` : `You could get there between ${date(from)} and ${date(to)}.`;
}
function words(r) {
  if (r.kind === 'weeks') return `Not enough solves to tell yet: it needs 6 weeks with 5 solves or more, you have ${r.have}.`;
  if (r.kind === 'span') return 'Not enough to tell yet: your weeks with 5 solves or more have to lie at least 8 weeks apart, first to last.';
  if (r.kind === 'solves') return 'Not enough solves to tell yet: it needs 100 solves in weeks with 5 or more.';
  if (r.kind === 'old') return 'Your last solves are more than two months old. A week with 5 new ones, and this can tell again.';
  if (r.kind === 'reached') return `You are there already: your usual time lately is ${fmt(r.level)}.`;
  if (r.kind === 'flat') return 'Your times have not become faster lately, so the past gives no date.';
  if (r.kind === 'far') return 'That is too far off to tell.';
  if (r.kind === 'past') return 'That is further off than your past can tell.';
  if (r.kind === 'early') {
    const weeks = Math.max(1, Math.round(r.from / 7));
    const early = r.from <= 56 ? `in ${weeks} ${weeks === 1 ? 'week' : 'weeks'}` : r.from <= 365 ? `in ${Math.round(r.from / 30.4)} months` : null;
    return `${early ? `At the earliest ${early}.` : `At the earliest around ${date(r.from)}.`} It may well take longer.`;
  }
  return when(r.from, r.to);
}

let turn = 0;
export async function mountForecast(el, event) {
  const mine = ++turn, gen = S.gen, late = () => mine !== turn || gen !== S.gen || !el.isConnected;
  if (el.dataset.event !== event) { el.style.visibility = 'hidden'; el.dataset.event = event; }
  if (event === 'mbld' || event === 'fmc') { el.innerHTML = ''; return; }          // their times are not what you are after
  const { weeks } = await api('/api/solve-list/weeks?' + new URLSearchParams({ event }));
  if (late()) return;
  el.style.visibility = '';
  const key = `goalForecast:${event}`;
  let goal = +store.getItem(key) || 0;
  el.innerHTML = `<h3>When could you reach a time?</h3><div class="filters"><label>Goal time <input data-goal inputmode="decimal" style="width:84px" value="${goal ? plainTime(goal) : ''}"></label></div>
    <div class="panel forebox"><p data-answer aria-live="polite"></p><p class="muted">From your weekly medians of the last year, without the warm-up and competition rounds. It is a guess from the past and no promise.</p></div>`;
  const draw = () => { el.querySelector('[data-answer]').innerHTML = goal ? words(forecast(weeks, goal)) : 'Type the time you are after.'; };
  draw();
  el.querySelector('[data-goal]').onchange = e => {
    const ms = parseTime(e.target.value);
    if (!ms && e.target.value.trim()) { e.target.value = goal ? plainTime(goal) : ''; return toast('That is not a time. Use something like 14.52 or 1:02.30'); }
    goal = ms || 0; e.target.value = goal ? plainTime(goal) : '';
    goal ? store.setItem(key, String(goal)) : store.removeItem(key);
    draw();
  };
}
