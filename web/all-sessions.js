// Statistics over every session of an event: a line for each session or month, and how many solves were under a time you choose.
import { S, api, esc, toast } from './core.js';
import { fmt, plainTime, single } from './clock-text.js';
import { parseTime, sessionLabel } from './solve-list.js';
import { store } from './store.js';

const month = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(store.getItem('lang') === 'ru' ? 'ru-RU' : 'en-GB', { month: 'long', year: 'numeric' }); };
/** A time to start with: the whole second just under the average, so that some solves are under it and some are not. */
export const firstLimit = mean => mean ? Math.max(1000, Math.floor(mean / 1000) * 1000) : 15000;
export const share = (n, all) => all ? `${n} <span class="muted">${Math.round(100 * n / all)}%</span>` : '0';

let turn = 0;
export async function mountAcross(el, event, choose) {
  const mine0 = ++turn, late = () => mine0 !== turn || gen !== S.gen || !el.isConnected;
  if (el.dataset.event !== event) { el.style.visibility = 'hidden'; el.dataset.event = event; }       // the table of the last event keeps its place, but nobody reads it as this one
  const gen = S.gen, key = `under:${event}`, ask = under => api('/api/solve-list/across?' + new URLSearchParams({ event, ...under && { under } }));
  let by = store.getItem('acrossBy') === 'month' ? 'month' : 'session', under = +store.getItem(key) || 0, r = await ask(under), asked = 0;
  if (!under) { under = firstLimit(r.all.mean); if (r.all.count) r = await ask(under); }
  if (late()) return;
  el.style.visibility = '';
  if (event === 'mbld' || !r.all.count) { el.innerHTML = ''; return; }
  el.innerHTML = `<h3>All sessions together</h3><div class="filters"><div class="seg" role="group" aria-label="One line for each"><button data-by="session">By session</button><button data-by="month">By month</button></div>
    <label>How many under <input data-under inputmode="decimal" style="width:84px" value="${plainTime(under)}"></label></div><div class="scrollx" data-table></div>`;
  const draw = () => {
    el.querySelectorAll('[data-by]').forEach(b => { b.classList.toggle('on', b.dataset.by === by); b.setAttribute('aria-pressed', String(b.dataset.by === by)); });
    const rows = by === 'month' ? r.months : r.sessions, line = (x, name) => `<td>${name}</td><td>${x.count}</td><td>${x.dnf}</td><td>${single(x.best)}</td><td>${fmt(x.mean)}</td><td>${fmt(x.best_ao5)}</td><td>${fmt(x.best_ao12)}</td><td>${share(x.under, x.count)}</td>`;
    el.querySelector('[data-table]').innerHTML = `<table class="table across"><tr><th>${by === 'month' ? 'Month' : 'Session'}</th><th>Solves</th><th>DNF</th><th>Best</th><th>Mean</th><th>Best ao5</th><th>Best ao12</th><th>Under ${plainTime(under)}</th></tr>
      ${rows.map((x, i) => `<tr>${line(x, by === 'month' ? esc(month(x.name)) : `<button class="ghost sm" data-go="${i}">${esc(sessionLabel(x.name))}</button>`)}</tr>`).join('')}<tr class="all">${line(r.all, 'All together')}</tr></table>`;
  };
  draw();
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.by) { by = b.dataset.by; store.setItem('acrossBy', by); draw(); } else if (b.dataset.go) choose(r.sessions[+b.dataset.go].name);
  };
  el.querySelector('[data-under]').onchange = async e => {
    const ms = parseTime(e.target.value), mine = ++asked;
    if (!ms) { e.target.value = plainTime(under); return toast('That is not a time. Use something like 14.52 or 1:02.30'); }
    const got = await ask(ms).catch(err => (toast(err.message), null)); if (!got || mine !== asked || late()) return;
    r = got; under = ms; e.target.value = plainTime(ms); store.setItem(key, String(ms)); draw();
  };
}
