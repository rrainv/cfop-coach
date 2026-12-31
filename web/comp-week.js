// The week of a competition: you choose the date and your events, and each day has its list. The plan is in comp-week-rules.js.
import { $, head, cancelTimers, esc } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { langNow } from './lang.js';
import { IDS, NAMES, weekPlan } from './comp-week-rules.js';

const read = key => { try { const v = JSON.parse(store.getItem(key)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const saved = () => { const v = read('compWeek'); return { date: typeof v.date === 'string' ? v.date : '', events: Array.isArray(v.events) ? v.events.filter(e => IDS.includes(e)) : [] }; };
// ticks belong to one date: another competition starts with none
const ticks = date => { const v = read('compWeekDone'); return new Set(v.date === date && Array.isArray(v.ids) ? v.ids : []); };
const title = left => left > 1 ? `${left} days before` : left === 1 ? '1 day before' : left === 0 ? 'Competition day' : 'The day after';
const written = day => new Date(day + 'T12:00:00').toLocaleDateString(langNow() === 'ru' ? 'ru-RU' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const WHY = { none: 'Choose the date of the competition.', empty: 'Tick the events you entered.', past: 'This competition is over. Choose the date of the next one.', ahead: 'The plan begins 7 days before the competition. Here it is already.', now: '' };

export function renderCompWeek() {
  cancelTimers();
  const now = saved();
  $('#view').innerHTML = `<div class="page">${head('Competition week', '<button id="cwBack" class="ghost">Competition round</button>')}
    <section class="panel cwform"><label>Date of the competition <input type="date" id="cwDate" value="${esc(now.date)}"></label>
      <fieldset><legend>Events you entered</legend>${IDS.map(id => `<label><input type="checkbox" value="${id}"${now.events.includes(id) ? ' checked' : ''}> <span>${NAMES[id]}</span></label>`).join('')}</fieldset>
      <p class="muted">Competitions differ in cutoffs, time limits, groups and schedule. For those, ask the organisers.</p></section>
    <div id="cwPlan"></div></div>`;
  const view = $('#view');
  let days = [], date = now.date;
  function draw() {
    const cfg = saved(), done = ticks(cfg.date), plan = weekPlan({ date: cfg.date, today: new Date().toLocaleDateString('en-CA'), events: cfg.events, ticked: done });
    days = plan.days; date = cfg.date;
    $('#cwPlan').innerHTML = `<p class="muted cwwhy">${WHY[plan.status]}</p>` + plan.days.map((d, i) => `<section class="gstep cwday${d.today ? ' cwtoday' : ''}"${d.today ? ' aria-current="date"' : ''}>
      <h2>${title(d.left)}</h2><p class="muted"><span data-raw>${written(d.date)}</span>${d.today ? ' <b>Today</b>' : ''}</p>
      ${d.tasks.map((t, j) => `<div class="cwtask"><label><input type="checkbox" data-tick="${t.id}"${done.has(t.id) ? ' checked' : ''}><span>${t.name ? `<b>${t.name}</b> ` : ''}<span>${t.text}</span>${t.list ? ` <span class="cwlist">${t.list.map(n => `<span>${n}</span>`).join('')}</span>` : ''}</span></label>${t.go ? `<button class="sm" data-cw="${i}.${j}">${t.go.label}</button>` : ''}</div>`).join('')}</section>`).join('');
  }
  $('#cwBack').onclick = () => switchTab('round');
  view.onchange = e => {
    if (e.target.dataset.tick) {
      const done = ticks(date); e.target.checked ? done.add(e.target.dataset.tick) : done.delete(e.target.dataset.tick);
      store.setItem('compWeekDone', JSON.stringify({ date, ids: [...done] }));
      return;
    }
    store.setItem('compWeek', JSON.stringify({ date: $('#cwDate').value, events: [...view.querySelectorAll('.cwform fieldset input:checked')].map(x => x.value) }));
    draw();
  };
  view.onclick = e => {
    const b = e.target.closest('[data-cw]'); if (!b) return;
    const [i, j] = b.dataset.cw.split('.'), go = days[i].tasks[j].go;
    if (go.event) store.setItem('roundCfg', JSON.stringify({ ...read('roundCfg'), event: go.event }));          // the round page opens on this event
    switchTab(go.tab, go.arg);
  };
  draw();
}
