// The practice calendar on Statistics: a month, Monday first, each day shaded by how long you practised.
import { S, api, toast } from './core.js';
import { langNow, t } from './lang.js';

const locale = () => langNow() === 'ru' ? 'ru-RU' : 'en-GB';
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** The grey step of a day: 0 for none, then under 10, 30 and 60 minutes, and an hour or more. */
export const step = d => !d ? 0 : d.minutes < 10 ? 1 : d.minutes < 30 ? 2 : d.minutes < 60 ? 3 : 4;
export const shift = (month, by) => { const [y, m] = month.split('-').map(Number), d = new Date(y, m - 1 + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
/** The 42 cells of a month: the day's number, or null before and after it. */
export function cells(month) {
  const [y, m] = month.split('-').map(Number), before = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  return Array.from({ length: 42 }, (_, i) => i >= before && i < before + days ? i - before + 1 : null);
}
const parts = d => !d ? ['nothing practised'] : [count(d.minutes, 'minute', 'minutes'), ...d.solves ? [count(d.solves, 'solve', 'solves')] : [],
  ...d.reviews ? [count(d.reviews, 'review', 'reviews')] : [], ...d.exercises ? [count(d.exercises, 'exercise', 'exercises')] : []];

export async function mountCalendar(el) {
  const gen = S.gen, now = new Date(), thisMonth = shift(`${now.getFullYear()}-${now.getMonth() + 1}`, 0);
  const named = (month, day, how) => new Date(+month.slice(0, 4), +month.slice(5) - 1, day).toLocaleDateString(locale(), how);
  el.innerHTML = `<h3>Practice calendar</h3><div class="pcal"><div class="pcalhead"><button data-by="-1" aria-label="Previous month">‹</button><b data-raw data-title></b><button data-by="1" aria-label="Next month">›</button></div>
    <div class="pcalgrid">${[1, 2, 3, 4, 5, 6, 7].map(d => `<span class="muted" data-raw>${new Date(2024, 0, d).toLocaleDateString(locale(), { weekday: 'short' })}</span>`).join('')}${'<button></button>'.repeat(42)}</div>
    <p data-line aria-live="polite"></p><p class="muted" data-sum></p></div>`;
  const grid = [...el.querySelectorAll('.pcalgrid button')], line = el.querySelector('[data-line]');
  let shown = thisMonth, asked = 0, data = null, days = {};
  const arrows = () => {
    el.querySelector('[data-by="-1"]').disabled = !data?.first || shown <= data.first;
    el.querySelector('[data-by="1"]').disabled = shown >= thisMonth;
  };
  const tell = day => {
    grid.forEach(b => { if (b.dataset.day) b.setAttribute('aria-pressed', String(+b.dataset.day === day)); });
    line.innerHTML = `<b data-raw>${named(shown, day, { day: 'numeric', month: 'long' })}</b>: ${parts(days[day]).map(p => `<span>${p}</span>`).join(', ')}`;
  };
  const draw = async month => {
    const mine = ++asked;
    let got;
    try { got = await api('/api/calendar?month=' + month); } catch (e) { return mine === asked && gen === S.gen ? toast(e.message) : undefined; }
    if (mine !== asked || gen !== S.gen || !el.isConnected) return;
    shown = month; data = got; days = Object.fromEntries(got.days.map(d => [+d.day.slice(8), d]));
    el.querySelector('[data-title]').textContent = named(month, 1, { month: 'long', year: 'numeric' });
    cells(month).forEach((day, i) => {
      const b = grid[i], d = day && days[day];
      b.className = `s${step(d)}`; b.disabled = !day; b.style.visibility = day ? '' : 'hidden';
      b.dataset.day = day || '';
      b.innerHTML = day ? `<i data-raw>${day}</i><em data-raw>${d ? d.minutes || '<1' : ''}</em>` : '';
      if (day) { b.setAttribute('aria-label', `${named(month, day, { day: 'numeric', month: 'long' })}: ${parts(d).map(t).join(', ')}`); b.setAttribute('aria-pressed', 'false'); }
    });
    line.innerHTML = '<span class="muted">Press a day to see what you did.</span>';
    el.querySelector('[data-sum]').innerHTML = `<span>${count(got.days_practised, 'day practised', 'days practised')}</span>, <span>${count(got.total_minutes, 'minute', 'minutes')}</span>`;
    arrows();
  };
  el.querySelector('.pcal').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.by) draw(shift(shown, +b.dataset.by)); else if (b.dataset.day) tell(+b.dataset.day);
  };
  arrows();
  await draw(shown);
}
