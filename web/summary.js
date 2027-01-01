// A summary of your practice in plain sentences, on Statistics: for a coach, a friend or your own notebook. You see all of it before you copy it.
import { api, esc, S, toast } from './core.js';
import { fmt, single } from './clock-text.js';
import { EVENTS } from './solve-list.js';
import { EVENT } from './progress.js';
import { keyName } from './picker.js';
import { langNow } from './lang.js';
import { store } from './store.js';
import { sentences } from './summary-rules.js';

const day = iso => new Date(`${iso}T12:00`).toLocaleDateString(langNow() === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const NAMES = { ...EVENTS, fmc: 'Fewest moves', mbld: 'Multi-blind' };
const SPANS = [[1, '1 week'], [4, '4 weeks'], [12, '12 weeks']];

const WORDS = { fmt, single, timed: e => NAMES[e] || e, event: e => e === 'sets' ? 'more sets for the 3x3' : EVENT[e]?.name, key: keyName };

export async function mountSummary(host) {
  const gen = S.gen; let weeks = +store.getItem('summaryWeeks') || 4, asked = 0;
  if (!SPANS.some(([n]) => n === weeks)) weeks = 4;
  host.innerHTML = `<details class="fold"><summary><h3>A summary to copy</h3></summary><p class="muted">For a coach, a friend or your notebook. Nothing is sent: you copy the text and put it where you like.</p><p class="muted">Warm-up and competition rounds count towards the days and minutes, but not as solves.</p>
    <div class="row"><div class="seg" data-span>${SPANS.map(([n, name]) => `<button data-v="${n}">${name}</button>`).join('')}</div><button class="primary" data-copy disabled>Copy</button></div><div class="panel sumtext" aria-live="polite"></div></details>`;
  const box = host.querySelector('.sumtext'), copy = host.querySelector('[data-copy]');
  const draw = async () => {
    const mine = ++asked; copy.disabled = true;
    host.querySelectorAll('[data-v]').forEach(b => { const on = +b.dataset.v === weeks; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    try {
      const x = await api(`/api/summary?weeks=${weeks}`); if (gen !== S.gen || mine !== asked) return;
      box.innerHTML = `<p><b data-raw>${esc(day(x.first))} / ${esc(day(x.last))}</b></p>${sentences(x, WORDS).map(p => `<p>${p.map(s => `<span>${esc(s)}</span>`).join(' ')}</p>`).join('')}`;
      copy.disabled = false;
    } catch (e) { if (gen === S.gen && mine === asked) box.textContent = e.message; }
  };
  host.querySelector('[data-span]').onclick = e => { const v = +e.target.dataset.v; if (!v) return; weeks = v; store.setItem('summaryWeeks', String(v)); draw(); };
  copy.onclick = () => {
    const text = [...box.querySelectorAll('p')].map(p => p.textContent.trim()).join('\n');          // as you read it, so in your language
    (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => toast('Copied'), () => toast('Could not copy'));
  };
  host.querySelector('details').ontoggle = e => { if (e.target.open) draw(); };
}
