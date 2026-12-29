// The steps a solve can be timed in, for every event, and how step times are shown. The names match app/steps.py (tests/test_steps.py checks it).
import { esc } from './html.js';

export const STEPS = {
  halves: { label: 'First two layers, last layer', names: ['Cross and F2L', 'Last layer'] },
  cfop: { label: 'Cross, F2L, OLL, PLL', names: ['Cross', 'F2L', 'OLL', 'PLL'] },
  pairs: { label: 'Cross, every pair, OLL, PLL', names: ['Cross', '1st pair', '2nd pair', '3rd pair', '4th pair', 'OLL', 'PLL'] },
  roux: { label: 'Roux: blocks, corners, edges', names: ['First block', 'Second block', 'Corners', 'Last six edges'] },
  yau: { label: 'Yau, every part', names: ['First two centres', 'Three cross edges', 'Last centres', 'Edges', 'Cross and F2L', 'OLL', 'PLL'] },
  big: { label: 'Centres in two parts, edges, 3x3', names: ['First two centres', 'Last four centres', 'Edges', '3x3'] },
  bigshort: { label: 'Centres, edges, 3x3', names: ['Centres', 'Edges', '3x3'] },
  two: { label: 'First side, rest', names: ['First side', 'Rest'] },
  pyra: { label: 'V or layer, last edges', names: ['V or layer', 'Last edges'] },
  skewb: { label: 'First layer, rest', names: ['First layer', 'Rest'] },
  mega: { label: 'Every part', names: ['Star', 'First layer', 'Middle', 'Last pairs', 'Last layer'] },
  megashort: { label: 'Star, pairs, last layer', names: ['Star', 'Pairs', 'Last layer'] },
  square1: { label: 'Shape, corners, edges, places', names: ['Shape', 'Corners up', 'Edges up', 'Places and parity'] },
  fto: { label: 'By the lessons', names: ['First centre', 'First triples', 'Other centres', 'Last bottom triple', 'Corners', 'Top triples'] },
  memo: { label: 'Memo, execution', names: ['Memo', 'Execution'] },
};
const CFOP = ['halves', 'cfop', 'pairs', 'roux'], BIGS = ['big', 'bigshort'];
/** The kinds each event can be timed in. Blindfolded always takes the memo as a step, so there is nothing to choose there. */
export const EVENT_STEPS = { '3x3': CFOP, '3x3-oh': CFOP, '4x4': ['yau', 'bigshort'], '5x5': BIGS, '6x6': BIGS, '7x7': BIGS,
  '2x2': ['two'], pyra: ['pyra'], skewb: ['skewb'], megaminx: ['mega', 'megashort'], square1: ['square1'], fto: ['fto'], '3bld': ['memo'], '4bld': ['memo'], '5bld': ['memo'] };
const BLIND = ['3bld', '4bld', '5bld'];

// The choice: 3x3 keeps its own per session, as before; every other event has one of its own.
const read = (store, key) => { try { return JSON.parse(store.getItem(key) || '{}'); } catch { return {}; } };
const chosen = (store, ev, session) => ev === '3x3' ? read(store, 'timerSteps')[session] : store.getItem(`steps:${ev}`);
/** What mountTimer takes as `steps`. */
export function timerSteps(store, ev, session) {
  if (BLIND.includes(ev)) return { names: STEPS.memo.names };
  const kind = chosen(store, ev, session);
  return EVENT_STEPS[ev]?.includes(kind) ? { kind, names: STEPS[kind].names } : null;
}
export function chooseSteps(store, ev, session, kind) {
  if (ev !== '3x3') return kind ? store.setItem(`steps:${ev}`, kind) : store.removeItem(`steps:${ev}`);
  const p = read(store, 'timerSteps'); if (kind) p[session] = kind; else delete p[session]; store.setItem('timerSteps', JSON.stringify(p));
}
export const stepSelect = (ev, now) => !EVENT_STEPS[ev] || BLIND.includes(ev) ? '' : `<label>Steps <select id="tsteps"><option value="">Off</option>${EVENT_STEPS[ev].map(k => `<option value="${k}" ${now === k ? 'selected' : ''}>${STEPS[k].label}</option>`).join('')}</select></label>`;
const SKIP = 300;                                        // as in app/steps.py
const sec = ms => (ms / 1000).toFixed(2);

/** The steps side by side: done ones with their time, the running one marked. `usual` adds the difference to your usual time. */
export function stripHtml(names, times, { now = -1, usual = null } = {}) {
  return `<div class="steps" style="--n:${names.length}">${names.map((name, i) => {
    const t = times[i], skipped = t != null && t < SKIP, d = t != null && !skipped && usual?.[i] ? t - usual[i] : null;
    return `<div class="${i === now ? 'now' : t == null ? 'todo' : ''}"><span>${esc(name)}</span><b>${t == null ? '' : skipped ? 'skip' : sec(t)}</b>${usual ? `<i>${d == null ? '' : `${d < 0 ? '−' : '+'}${sec(Math.abs(d))}`}</i>` : ''}</div>`; }).join('')}</div>`;
}

// ---- in the statistics
// Where each step is practised: [page, what to open there, the words on the button]. 'ahead' is the look-ahead drills of F2L.
const ROUX = { 'First block': ['roux', 'practice:fb', 'Build the first block'], 'Second block': ['roux', 'practice:sb', 'Build the second block'],
  Corners: ['sets', 'pack:cmll', 'Corner cases'], 'Last six edges': ['roux', 'practice:eo', 'Turn the edges'] };
const CROSS = { cfop: { Cross: ['cross', '', 'Cross trainer'], F2L: ['ahead', '', 'Look-ahead drills'], OLL: ['oll', '', 'OLL cases'], PLL: ['pll', '', 'PLL cases'] },
  halves: { 'Cross and F2L': ['ahead', '', 'Look-ahead drills'], 'Last layer': ['lessons', 'guide:two-look', '2-look last layer'] }, roux: ROUX };
const ONE = { cfop: { Cross: ['oh', 'lesson:cross', 'The cross lesson'], F2L: ['oh', 'practice:two', 'Pairs with two sides'], OLL: ['oh', 'plan', 'Study plan'], PLL: ['oh', 'lesson:pll', 'The PLL lesson'] },
  halves: { 'Cross and F2L': ['oh', 'practice:two', 'Pairs with two sides'], 'Last layer': ['oh', 'plan', 'Study plan'] }, roux: ROUX };
const BIG_PART = {
  four: { 'First two centres': ['practice:two', 'Practise two centres'], 'Three cross edges': ['lesson:yau-cross', 'The cross edge lesson'], 'Last centres': ['lesson:yau-centres', 'The centres lesson'],
    'Cross and F2L': ['lesson:yau-end', 'The end of the solve'], OLL: ['lesson:oll-parity', 'Flipped edge lesson'], PLL: ['lesson:pll-parity', 'Swapped edges lesson'],
    Centres: ['practice:two', 'Practise two centres'], Edges: ['practice:edge', 'Practise joining'], '3x3': ['lesson:three', 'The 3x3 lesson'] },
  five: { 'First two centres': ['practice:first', 'Practise the first centre'], 'Last four centres': ['lesson:next-centres', 'The centres lesson'], Centres: ['practice:first', 'Practise the first centre'],
    Edges: ['practice:edge', 'Practise joining'], '3x3': ['lesson:three', 'The 3x3 lesson'] },
  six: { 'First two centres': ['practice:first', 'Practise the first centre'], 'Last four centres': ['lesson:last-centres', 'The centres lesson'], Centres: ['practice:first', 'Practise the first centre'],
    Edges: ['practice:edge', 'Practise joining'], '3x3': ['lesson:parity', 'The parity lesson'] },
  seven: { 'First two centres': ['practice:first', 'Practise the first centre'], 'Last four centres': ['lesson:last-centres', 'The centres lesson'], Centres: ['practice:first', 'Practise the first centre'],
    Edges: ['practice:edge', 'Practise joining'], '3x3': ['ahead', '3x3 look-ahead drills'] },
};
const at = (page, parts) => Object.fromEntries(Object.entries(parts).map(([name, [arg, label]]) => [name, arg === 'ahead' ? ['ahead', '', label] : [page, arg, label]]));
const MEGA = { Star: ['lesson:star', 'The star lesson'], 'First layer': ['lesson:layer', 'The first layer lesson'], Middle: ['lesson:middle', 'The middle lesson'],
  'Last pairs': ['practice:pair', 'Solve a pair'], Pairs: ['practice:pair', 'Solve a pair'], 'Last layer': ['practice:name', 'Last layer cases'] };
const PLAIN = {
  '2x2': at('two', { 'First side': ['practice:side', 'Practise the first side'], Rest: ['practice:name', 'Which kind is it'] }),
  pyra: at('pyra', { 'V or layer': ['practice:v', 'Find a V'], 'Last edges': ['practice:alg', 'Practise the algs'] }),
  skewb: at('skewb', { 'First layer': ['practice:layer', 'Find a layer'], Rest: ['practice:alg', 'Practise the algs'] }),
  megaminx: at('mega', MEGA),
  square1: at('sq', { Shape: ['practice:shape', 'Solve a shape'], 'Corners up': ['practice:corners', 'Corners up'], 'Edges up': ['practice:edges', 'Edges up'], 'Places and parity': ['lesson:parity', 'The parity lesson'] }),
  fto: at('fto', { 'First centre': ['practice:centre', 'Build the first centre'], 'First triples': ['practice:triple', 'Build a triple'], 'Other centres': ['lesson:centres', 'The centres lesson'],
    'Last bottom triple': ['lesson:last-bottom', 'The bottom triple lesson'], Corners: ['lesson:pair', 'The corners lesson'], 'Top triples': ['practice:finish', 'Finish a centre'] }),
  '3bld': at('bld', { Memo: ['memo', 'Practise memorising'], Execution: ['train', 'Practise executing'] }),
  '4bld': at('fourbld', { Memo: ['practice:recall', 'Practise memorising'], Execution: ['practice:solve', 'Practise solving'] }),
  '5bld': at('fivebld', { Memo: ['practice:recall', 'Practise memorising'], Execution: ['practice:solve', 'Practise solving'] }),
};
const BIG_PAGE = { '4x4': 'four', '5x5': 'five', '6x6': 'six', '7x7': 'seven' };
/** {step name: [page, argument, button]} for an event and the kind of steps shown. */
export const practiseAt = (event, kind) => event === '3x3' || event === '3x3-oh' ? (event === '3x3' ? CROSS : ONE)[kind === 'pairs' ? 'cfop' : kind]
  : BIG_PAGE[event] ? at(BIG_PAGE[event], BIG_PART[BIG_PAGE[event]]) : PLAIN[event];
const bar = (r, most) => `<span class="sbar" title="Usually ${sec(r.usual)} s, one in four takes ${sec(r.slow)} s or more"><i style="width:${100 * r.usual / most}%"></i><u style="width:${100 * (r.slow - r.usual) / most}%"></u></span>`;
function table(rows, whole) {
  const most = Math.max(...rows.map(r => r.slow || 0)) || 1, skips = rows.some(r => r.skips), change = rows.some(r => r.change != null);
  return `<div class="wide"><table class="table steptable"><tr><th>Step</th><th></th><th>Usual</th><th>Slow</th><th>Best</th>${whole ? '<th>Share</th>' : ''}${change ? '<th>Change</th>' : ''}${skips ? '<th>Skipped</th>' : ''}</tr>
    ${rows.map(r => `<tr><td>${esc(r.name)}</td><td class="grow">${r.n ? bar(r, most) : ''}</td>${[r.usual, r.slow, r.best].map(v => `<td>${v == null ? '' : sec(v)}</td>`).join('')}${whole ? `<td>${Math.round(100 * r.share)}%</td>` : ''}${change ? `<td>${r.change == null ? '' : `${r.change < 0 ? '−' : '+'}${sec(Math.abs(r.change))}`}</td>` : ''}${skips ? `<td>${r.skips || ''}</td>` : ''}</tr>`).join('')}</table></div>`;
}
export function stepsHtml(a, event = '3x3') {
  if (!a.count) return `<h3>Where your time goes</h3><p class="muted">Time your solves in steps, and this shows how long ${event === '3x3' ? 'the cross, F2L, OLL and PLL take' : BLIND.includes(event) ? 'memorising and solving take' : 'each part of a solve takes'} you.${BLIND.includes(event) ? ' The timer takes both by itself.' : ' Turn it on under Steps in the timer.'}</p><p><button data-steps-on>Open the timer</button></p>`;
  const v = a.steps.find(s => s.name === a.varies), where = practiseAt(event, a.kind) || {};
  const button = name => { const w = where[name]; return w ? `<button class="sm" data-practise="${w[0]}|${w[1]}">${esc(w[2])}</button>` : ''; };
  return `<h3>Where your time goes</h3><p class="muted">From your last ${a.count} ${a.count === 1 ? 'solve' : 'solves'} with step times in this session. Solid is your usual time. The lighter part ends at Slow: one solve in four takes that long or longer.${a.steps.some(s => s.change != null) ? ' Change compares your last 12 solves with the 12 before.' : ''}${a.other ? ` ${a.other} ${a.other === 1 ? 'solve' : 'solves'} timed in other steps ${a.other === 1 ? 'is' : 'are'} not counted here.` : ''}</p>
    ${table(a.steps, true)}
    ${v ? `<p>${esc(v.name)} costs you the most when it goes slowly: ${sec(v.slow - v.usual)} s more than usual.</p>` : ''}
    <div class="stepgo">${a.steps.map(s => `<div><span>${esc(s.name)}</span>${button(s.name)}</div>`).join('')}</div>
    ${a.pairs.length ? `<h4>Pair by pair</h4>${table(a.pairs, false)}` : ''}
    <p class="muted">Your best steps together make ${sec(a.best_total)} s.</p>`;
}
