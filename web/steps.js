// The steps a solve can be timed in, and how step times are shown. The names match app/steps.py (tests/test_steps.py checks it).
import { esc } from './html.js';

export const STEPS = {
  halves: { label: 'First two layers, last layer', names: ['Cross and F2L', 'Last layer'] },
  cfop: { label: 'Cross, F2L, OLL, PLL', names: ['Cross', 'F2L', 'OLL', 'PLL'] },
  pairs: { label: 'Cross, every pair, OLL, PLL', names: ['Cross', '1st pair', '2nd pair', '3rd pair', '4th pair', 'OLL', 'PLL'] },
};
const SKIP = 300;                                        // as in app/steps.py
const sec = ms => (ms / 1000).toFixed(2);

/** The steps side by side: done ones with their time, the running one marked. `usual` adds the difference to your usual time. */
export function stripHtml(names, times, { now = -1, usual = null } = {}) {
  return `<div class="steps" style="--n:${names.length}">${names.map((name, i) => {
    const t = times[i], skipped = t != null && t < SKIP, d = t != null && !skipped && usual?.[i] ? t - usual[i] : null;
    return `<div class="${i === now ? 'now' : t == null ? 'todo' : ''}"><span>${esc(name)}</span><b>${t == null ? '' : skipped ? 'skip' : sec(t)}</b>${usual ? `<i>${d == null ? '' : `${d < 0 ? '−' : '+'}${sec(Math.abs(d))}`}</i>` : ''}</div>`; }).join('')}</div>`;
}

// ---- in the statistics
const PRACTISE = { Cross: ['cross', 'Cross trainer'], F2L: ['ahead', 'Look-ahead drills'], OLL: ['oll', 'OLL cases'], PLL: ['pll', 'PLL cases'] };
const bar = (r, most) => `<span class="sbar" title="Usually ${sec(r.usual)} s, one in four takes ${sec(r.slow)} s or more"><i style="width:${100 * r.usual / most}%"></i><u style="width:${100 * (r.slow - r.usual) / most}%"></u></span>`;
function table(rows, whole) {
  const most = Math.max(...rows.map(r => r.slow || 0)) || 1, skips = rows.some(r => r.skips), change = rows.some(r => r.change != null);
  return `<div class="wide"><table class="table steptable"><tr><th>Step</th><th></th><th>Usual</th><th>Slow</th><th>Best</th>${whole ? '<th>Share</th>' : ''}${change ? '<th>Change</th>' : ''}${skips ? '<th>Skipped</th>' : ''}</tr>
    ${rows.map(r => `<tr><td>${esc(r.name)}</td><td class="grow">${r.n ? bar(r, most) : ''}</td>${[r.usual, r.slow, r.best].map(v => `<td>${v == null ? '' : sec(v)}</td>`).join('')}${whole ? `<td>${Math.round(100 * r.share)}%</td>` : ''}${change ? `<td>${r.change == null ? '' : `${r.change < 0 ? '−' : '+'}${sec(Math.abs(r.change))}`}</td>` : ''}${skips ? `<td>${r.skips || ''}</td>` : ''}</tr>`).join('')}</table></div>`;
}
export function stepsHtml(a) {
  if (!a.count) return `<h3>Where your time goes</h3><p class="muted">Time your solves in steps, and this shows how long the cross, F2L, OLL and PLL take you. Turn it on under Steps in the timer.</p><p><button data-steps-on>Open the timer</button></p>`;
  const v = a.steps.find(s => s.name === a.varies), go = v && PRACTISE[v.name];
  return `<h3>Where your time goes</h3><p class="muted">From your last ${a.count} ${a.count === 1 ? 'solve' : 'solves'} with step times in this session. Solid is your usual time. The lighter part ends at Slow: one solve in four takes that long or longer.${a.steps.some(s => s.change != null) ? ' Change compares your last 12 solves with the 12 before.' : ''}</p>
    ${table(a.steps, true)}
    ${v ? `<p>${esc(v.name)} costs you the most when it goes slowly: ${sec(v.slow - v.usual)} s more than usual.${go ? ` <button class="sm" data-practise="${go[0]}">${go[1]}</button>` : ''}</p>` : ''}
    ${a.pairs.length ? `<h4>Pair by pair</h4>${table(a.pairs, false)}` : ''}
    <p class="muted">Your best steps together make ${sec(a.best_total)} s.</p>`;
}
