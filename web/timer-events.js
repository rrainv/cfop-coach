// What the timer can time: the events, the cases of a step, and practice with only a part of the puzzle open. For each one where
// its scrambles come from.
import { $, S, api, esc, stateOf, toast } from './core.js';
import { store } from './store.js';
import { ask } from './dialog.js';
import { OFTEN, choiceOf, keepChoice, take, solved } from './case-choice.js';
import { diagram, activeAlg } from './cases.js';
import { randomState } from './scrambler.js';
import { topSvg } from './svg.js';
import { RELAY_EVENTS, READY, LEAST, MOST, readMix, cleanMix, mixName, mixOf, relayName, scrambleText, usualOf, ENOUGH } from './relay.js';
import { fmt } from './clock-text.js';

/** [value, words] in groups, for the list of events. */
export const GROUPS = [
  ['Events', [['3x3', '3x3 (full solve)'], ['3x3-oh', 'One-handed'], ['2x2', '2x2'], ['4x4', '4x4'], ['5x5', '5x5'], ['6x6', '6x6'], ['7x7', '7x7'], ['3bld', '3BLD (memo + exec)'], ['4bld', '4BLD (memo + exec)'], ['5bld', '5BLD (memo + exec)'],
    ['pyra', 'Pyraminx'], ['skewb', 'Skewb'], ['megaminx', 'Megaminx'], ['square1', 'Square-1'], ['fto', 'FTO']]],
  ['Cases', [['f2l', 'F2L (single pair)'], ['oll', 'OLL'], ['pll', 'PLL'], ['ll', 'OLL and PLL'], ['coll', 'COLL'], ['zbll', 'ZBLL'], ['hls', 'HLS'], ['cmll', 'CMLL'], ['own', 'Your own cases'], ['2x2-ortega', '2x2 Ortega'], ['2x2-cll', '2x2 CLL'], ['2x2-eg1', '2x2 EG-1'], ['2x2-eg2', '2x2 EG-2'], ['2x2-leg1', '2x2 LEG-1'], ['pyra-l4e', 'Pyraminx L4E'], ['square1-ori', 'Square-1 orientation'], ['square1-layer', 'Square-1 one layer']]],
  ['A part of the solve', [['easycross', 'Easy cross'], ['lsll', 'Last pair and last layer'], ['corners', 'Corners only'], ['edges', 'Edges only'], ['rug', 'Only R and U'], ['lse', 'Last six edges (Roux)'], ['4x4-edges', '4x4 with the centres done'], ['4x4-three', '4x4 from the 3x3 step on'], ['4x4-ll', '4x4 last layer']]],
  ['Several puzzles', [['relay', 'Relay']]]];
export const LABEL = Object.fromEntries(GROUPS.flatMap(g => g[1]));
export const optionsHtml = now => GROUPS.map(([name, list]) => `<optgroup label="${name}">${list.map(([k, v]) => `<option value="${k}" ${k === now ? 'selected' : ''}>${v}</option>`).join('')}</optgroup>`).join('');

// how the cube is held for the scramble, where it is not white on top
const YELLOW = ['oll', 'pll', 'll', 'f2l', 'coll', 'zbll', 'hls', 'cmll', 'own', 'lsll', 'rug', 'lse', '4x4-ll', '2x2-ortega', '2x2-cll', '2x2-eg1', '2x2-eg2', '2x2-leg1'];
export const isPart = ev => GROUPS[2][1].some(x => x[0] === ev);
const SAY = { easycross: 'White cross, on top while you scramble', lsll: 'Scramble with yellow on top and green in front. The cross and three pairs stay solved.', corners: 'The edges stay solved', edges: 'The corners stay solved',
  rug: 'Yellow on top, green in front. Solve it with R and U alone.', lse: 'Yellow on top, green in front. Solve it with M and U alone.', '4x4-edges': 'The centres stay solved', '4x4-three': 'Centres and edges are done. There may be parity.', '4x4-ll': 'Scramble with yellow on top and green in front. Only the last layer is open, and there may be parity.' };
export const heldTop = ev => YELLOW.includes(ev) ? 'Y' : 'W';

// ---------- cases ----------
export const three = stage => ({ all: () => S.data.stages[stage].map(c => ({ id: String(c.id), name: `${stage.toUpperCase()} ${c.id}${String(c.name) !== String(c.id) ? ` ${c.name}` : ''}`, group: c.group, weight: c.weight, pic: (px = 54) => diagram(stage, c, activeAlg(stage, c), px, '2d') })), status: id => stateOf(stage, id).status });
const kept = {};
/** The cases of another event or an extra set, asked for once. */
export const fetched = (url, stage, pick, look) => {
  const box = { list: null, states: {} };
  return { async load() { const [lib, states] = await Promise.all([box.list ? null : kept[url] ||= api(url).catch(e => { delete kept[url]; throw e; }), api(`/api/${stage}/states`)]); box.states = states; box.list ||= pick(lib.cases); if (look) box.draw = await look(); },
    all: () => box.list.map(c => ({ id: c.id, name: c.name, group: c.group, weight: (Array.isArray(c.odds) ? c.odds[0] : c.odds) || 1, pic: () => box.draw ? box.draw(c) : topSvg(c.pic.view, c.pic.bl, 54, 1) })), status: id => box.states[id]?.status || 'unseen' };
};
const extra = pack => fetched(`/api/sets/cases?pack=${pack}`, 'sets', l => l), two = set => fetched('/api/two/cases', 'two', l => l.filter(c => c.set === set), async () => { const m = await import('./two-data.js'); return c => m.picOf(c, 54, 'top'); });
const sq = set => fetched('/api/sq/cases', 'sq', l => l.filter(c => c.set === set), async () => { const m = await import('./sq-data.js'); return c => m.picOf(c, 54); });
// HLS starts with a pair still to put in, so it is drawn as its library draws it, from the front corner
const slot = pack => fetched(`/api/sets/cases?pack=${pack}`, 'sets', l => l, async () => { const m = await import('./sets-data.js'); return c => m.picOf(c, 54); });
/** The cases you made yourself. They change, so they are asked for each time. */
const ownCases = { list: [], states: {}, async load() {
  const [packs, m] = await Promise.all([api('/api/own-cases?event=333'), import('./sets-data.js')]); ownCases.draw = m.picOf;
  [ownCases.list, ownCases.states] = packs.length ? await Promise.all([api('/api/sets/cases?pack=own').then(x => x.cases), api('/api/sets/states')]) : [[], {}];
}, all: () => ownCases.list.map(c => ({ id: c.id, name: c.name, group: c.group, weight: 1, pic: (px = 54) => ownCases.draw(c, px) })), status: id => ownCases.states[id]?.status || 'unseen' };
/** For each choice of cases: [key, words, where the cases come from]. OLL and PLL together have two of them. */
export const CASES = { oll: [['oll', 'Cases', three('oll')]], pll: [['pll', 'Cases', three('pll')]], f2l: [['f2l', 'Cases', three('f2l')]], ll: [['ll-oll', 'OLL cases', three('oll')], ['ll-pll', 'PLL cases', three('pll')]],
  coll: [['coll', 'Cases', extra('coll')]], zbll: [['zbll', 'Cases', extra('zbll')]], hls: [['hls', 'Cases', slot('hls')]], cmll: [['cmll', 'Cases', extra('cmll')]], own: [['own', 'Cases', ownCases]],
  ...Object.fromEntries(['ortega', 'cll', 'eg1', 'eg2', 'leg1'].map(s => [`2x2-${s}`, [[`2x2-${s}`, 'Cases', two(s)]]])),
  'pyra-l4e': [['pyra-l4e', 'Cases', fetched('/api/pyra/cases', 'pyra', l => l.filter(c => c.set === 'l4e'), async () => { const m = await import('./pyra-data.js'); return c => m.picOf(c, 54, 'flat'); })]],
  'square1-ori': [['square1-ori', 'Cases', sq('ori')]], 'square1-layer': [['square1-layer', 'Cases', sq('layer')]] };
const last = {}, NO_ODDS = ['square1-layer', 'own'];              // sets without known odds: their cases come equally often
async function caseScramble(ev) {
  const got = [];
  for (const [key, , from] of CASES[ev]) { await from.load?.(); const all = from.all(); if (!all.length) throw new Error('You have not made a case yet. More sets has a button for it.'); const x = take(store, key, all, last[key]); last[key] = x.id; got.push({ ...x, name: all.find(c => c.id === x.id).name }); }
  const [a, b] = got, one = encodeURIComponent(a.id);
  const r = await api(ev === 'll' ? `/api/scramble?event=ll&oll=${one}&pll=${encodeURIComponent(b.id)}` : ['oll', 'pll', 'f2l'].includes(ev) ? `/api/scramble?event=${ev}&case=${one}` : `/api/${ev.startsWith('2x2') ? 'two' : ev.startsWith('pyra') ? 'pyra' : ev.startsWith('square1-') ? 'sq' : 'sets'}/drill?case=${one}`);
  const round = got.filter(x => x.how === 'once').map(x => `${x.of - x.left.length} of ${x.of}`).join(' and ');
  return { scramble: r.scramble, extra: ev === 'll' ? { case: null, oll: a.id, pll: b.id } : { case: a.id }, html: `<span class="pill">${got.map(x => esc(x.name)).join(' and ')}</span>${round ? ` <span class="pill">${round} in this round</span>` : ''}` };
}
/** A case was solved: the round of "each one once" goes on. A case solved again does not count twice. */
export function caseSolved(ev, extra) {
  (CASES[ev] || []).forEach(([key, , from], i) => { const id = ev === 'll' ? [extra.oll, extra.pll][i] : extra.case; if (id) solved(store, key, from.all(), id); });
}
const count = ([key, , from]) => { const c = choiceOf(store, key); return c.ids ? `${c.ids.length} chosen` : 'all'; };
/** The line under the clock with the cases that take part. */
export const casesLine = ev => ev === 'relay' ? relayLine() : CASES[ev] ? `<div class="row center tcases">${CASES[ev].map((x, i) => `<button class="sm" data-cases="${i}">${x[1]}: ${count(x)}</button>`).join('')}<label class="muted">They come <select data-often aria-label="How often a case comes">${OFTEN.filter(([v]) => v !== 'real' || !NO_ODDS.includes(ev)).map(([v, l]) => `<option value="${v}" ${choiceOf(store, CASES[ev][0][0]).how === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`
  : ev === 'easycross' ? `<div class="row center tcases"><label class="muted">At most <select data-easy>${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === easy() ? 'selected' : ''}>${n}</option>`).join('')}</select> moves for the cross</label></div>` : '';
const easy = () => Math.min(6, Math.max(1, +store.getItem('easyCross') || 4));

const LEARNING = ['learning', 'shaky'], KNOWN = ['comfortable', 'mastered'];
/** Asks which cases take part. True when that changed. */
export async function chooseCases([key, , from]) {
  const [, own] = await Promise.all([from.load?.(), import('./own-sets.js').then(m => m.setsFor(key)).catch(() => [])]);
  const all = from.all(), was = choiceOf(store, key), ids = await pickCases({ all, on: was.ids, status: from.status, own });
  if (!ids) return false;
  keepChoice(store, key, { ...was, ids: ids.length === all.length ? null : ids, left: [] });
  return true;
}
/** Asks for some of these cases: their ids in the order of the list, or null. `on`: the ones chosen now, null for all. `own`: your own sets, [{ name, ids }]. */
export async function pickCases({ all, on: chosen, status, own = [], title = 'Cases that take part', yes = 'Use these', none = false }) {
  const there = new Set(all.map(c => c.id)), known = (chosen || []).filter(id => there.has(id)), on = new Set(known.length || none ? known : there), groups = [...new Set(all.map(c => c.group))];
  const answer = ask({ title, body: `<div class="row cpick"><button type="button" data-set="all">All</button><button type="button" data-set="none">None</button><button type="button" data-set="learning">What you are learning</button><button type="button" data-set="known">What you know</button>${own.length ? `<select data-own aria-label="Your own sets"><option value="">Your own sets</option>${own.map((s, i) => `<option value="${i}" data-raw>${esc(s.name)}</option>`).join('')}</select>` : ''}<span class="muted" data-count></span></div>
      <div class="cgroups">${groups.map((g, i) => `<details data-g="${i}" ${groups.length < 4 ? 'open' : ''}><summary><input type="checkbox" data-group="${i}" aria-label="${esc(g)}"> <b>${esc(g)}</b> <span class="muted" data-part="${i}"></span></summary><div class="ctiles"></div></details>`).join('')}</div>`,
    actions: [{ label: yes, value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1), q = s => box.querySelector(s), of = i => all.filter(c => c.group === groups[i]);
  box.classList.add('wide');
  const draw = () => {
    q('[data-count]').textContent = `${on.size} of ${all.length}`; q('[data-i="0"]').disabled = !on.size;
    groups.forEach((g, i) => { const l = of(i), n = l.filter(c => on.has(c.id)).length, b = q(`[data-group="${i}"]`); b.checked = n === l.length; b.indeterminate = n > 0 && n < l.length; q(`[data-part="${i}"]`).textContent = `${n} of ${l.length}`; });
    box.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', String(on.has(b.dataset.c))));
  };
  const fill = d => { const host = d.querySelector('.ctiles'); if (d.open && !host.firstChild) { host.innerHTML = of(+d.dataset.g).map(c => `<button type="button" data-c="${esc(c.id)}" aria-pressed="false">${c.pic()}<span>${esc(c.name)}</span></button>`).join(''); draw(); } };
  box.querySelectorAll('details').forEach(d => { d.addEventListener('toggle', () => fill(d)); fill(d); });
  const flip = (id, to) => on[to ? 'add' : 'delete'](id);
  box.addEventListener('click', e => {
    const c = e.target.closest?.('[data-c]')?.dataset.c, set = e.target.dataset?.set, g = e.target.dataset?.group;
    if (c) flip(c, !on.has(c)); else if (g !== undefined) of(+g).forEach(x => flip(x.id, e.target.checked));
    else if (set) all.forEach(x => flip(x.id, set === 'all' || set !== 'none' && (set === 'known' ? KNOWN : LEARNING).includes(status(x.id))));
    else return;
    draw();
  });
  const mine = q('[data-own]'); if (mine) mine.onchange = () => { const s = own[mine.value]; if (s) { on.clear(); s.ids.filter(id => there.has(id)).forEach(id => on.add(id)); draw(); } };
  draw();
  if (!await answer || !on.size) return null;
  return all.filter(x => on.has(x.id)).map(x => x.id);
}
/** Makes the line under the clock work. `again` draws the page once more. */
export function wireCases(root, ev, again) {
  const line = root.querySelector('.tcases'); if (!line) return;
  if (ev === 'relay') return wireRelay(root, line, again);
  line.querySelectorAll('[data-cases]').forEach(b => { b.onclick = () => { b.blur(); chooseCases(CASES[ev][+b.dataset.cases]).then(yes => { if (yes && root.isConnected) again(); }, e => toast(e.message)); }; });
  const how = line.querySelector('[data-often]'); if (how) how.onchange = () => { CASES[ev].forEach(([key]) => keepChoice(store, key, { ...choiceOf(store, key), how: how.value, left: [] })); again(); };
  const n = line.querySelector('[data-easy]'); if (n) n.onchange = () => { store.setItem('easyCross', n.value); again(); };
}

// ---------- relays ----------
/** The mix of the timer. A session name that is a mix (chosen in the list, or left off) becomes it. */
export function relayMix(session) {
  const named = session && mixOf(session);
  if (named) store.setItem('relayMix', JSON.stringify(named));
  return named || readMix(store.getItem('relayMix'));
}
const relayLine = () => {
  const now = mixName(relayMix()), own = !READY.some(r => r[0] === now);
  return `<div class="row center tcases trelay"><label class="muted">Puzzles <select data-relay>${READY.map(([n]) => `<option value="${n}" ${n === now ? 'selected' : ''}>${n}</option>`).join('')}<option value="" ${own ? 'selected' : ''}>Your own</option></select></label><button class="sm" data-relay-own>Choose puzzles</button></div>`;
};
/** Ticks the puzzles of your own mix, in the order you tick them. The mix, or null. */
export async function chooseMix(was) {
  let ids = [...was];
  const answer = ask({ title: 'Your own relay', body: `<p>Tick the puzzles in the order you solve them.</p><div class="avgpick">${RELAY_EVENTS.map(([k, v]) => `<label><input type="checkbox" data-puzzle="${k}" ${ids.includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div><p class="relayorder" data-order></p>`,
    actions: [{ label: 'Use these', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1);
  const draw = () => {
    box.querySelector('[data-order]').textContent = ids.length < LEAST ? 'Tick at least 2 puzzles.' : ids.map(relayName).join(', ');
    box.querySelector('[data-i="0"]').disabled = !cleanMix(ids);
    box.querySelectorAll('[data-puzzle]').forEach(b => { b.disabled = !b.checked && ids.length >= MOST; });
  };
  box.addEventListener('change', e => { const k = e.target.dataset.puzzle; if (!k) return; ids = ids.filter(x => x !== k); if (e.target.checked) ids.push(k); draw(); });
  draw();
  return await answer ? cleanMix(ids) : null;
}
function wireRelay(root, line, again) {
  const select = line.querySelector('[data-relay]'), before = select.value;
  const use = ids => { store.setItem('relayMix', JSON.stringify(ids)); S.timerSession = { ...S.timerSession, relay: mixName(ids) }; again(); };
  const own = () => chooseMix(relayMix()).then(ids => { if (!root.isConnected) return; if (ids) use(ids); else select.value = before; }, e => toast(e.message));
  select.onchange = () => { select.blur(); const ready = READY.find(r => r[0] === select.value); if (ready) use([...ready[1]]); else own(); };
  line.querySelector('[data-relay-own]').onclick = e => { e.currentTarget.blur(); own(); };
}
async function relayScramble(who) {
  const ids = relayMix(), made = [];
  for (const id of ids) made.push(await officialScramble(id, who));
  const random = made.some((r, i) => !r.random_state && !r.random_moves && ['3x3', '3x3-oh', '3bld', '4x4'].includes(ids[i]));
  return { scramble: scrambleText(ids, made.map(r => r.scramble)), extra: { relay: ids }, html: random ? '<span class="pill">random moves</span>' : '' };
}
/** What the strip under the clock shows about a relay that is over: your usual times and a line about the whole. */
export async function relayResult(solve, session) {
  const r = await api(`/api/solves?event=relay&session=${encodeURIComponent(session)}&limit=1000`);
  const usual = usualOf(r.solves, solve.extra.relay, solve.id);
  let line = `Your usual times in this mix show here from ${ENOUGH} earlier relays on.`;
  if (usual) {
    line = `Your usual time in this mix is ${fmt(usual.total)}.`;
    const d = solve.time_ms + (solve.penalty === '+2' ? 2000 : 0) - usual.total;
    if (solve.penalty !== 'DNF') line += ` This one: ${d < 0 ? '−' : '+'}${fmt(Math.abs(d))}.`;
  }
  return { splits: solve.splits, usual: usual?.each, line };
}

// ---------- scrambles ----------
const plain = async ev => { const r = await api(`/api/scramble?event=${ev}`); return r; };
const TURNS = ['', 'y', 'y2', "y'"].flatMap(y => ['', 'x', 'x2', "x'", 'z', "z'"].map(x => `${x} ${y}`.trim()));
/** An official scramble of an event: a random position where competitions use one, written by the solvers in the background or on the
 *  server. When they cannot work, random moves, and `random_state` says so. */
export async function officialScramble(ev, who) {
  if (ev === '4x4' || ev === '4bld') {
    try { const s = await randomState('4x4', who); return { scramble: ev === '4bld' ? `${s} ${TURNS[Math.floor(Math.random() * 24)]}`.trim() : s, random_state: true }; } catch { return plain(ev); }
  }
  const r = await plain(ev);
  if (['3x3', '3x3-oh', '3bld'].includes(ev) && !r.random_state) {        // the tables of the server are still being made
    try {
      const held = ev === '3bld' ? r.scramble.split(' ').filter(m => m.includes('w')) : [], axis = m => 'UDRLFB'.indexOf(m[0]) >> 1;
      let made; do made = await randomState('3x3', who); while (held.length && axis(made.split(' ').at(-1)) === axis(held[0]));       // "R Rw" would be one turn
      return { ...r, scramble: [made, ...held].join(' '), random_state: true };
    } catch { /* random moves then */ }
  }
  return r;
}
/** What stands under the scramble while the first one is being made, so that the clock does not move when it comes. */
export const waitingHtml = ev => isPart(ev) ? `<span class="muted">${SAY[ev]}</span>` : CASES[ev] ? '<span class="pill" style="visibility:hidden">.</span>' : '';
/** The next scramble for the timer: { scramble, extra, html }. */
export async function timerScramble(ev, who) {
  if (ev === 'relay') return relayScramble(who);
  if (CASES[ev]) return caseScramble(ev);
  if (isPart(ev)) return { scramble: await randomState(ev === 'easycross' ? `easy:${easy()}` : ev, who), extra: ev === 'easycross' ? { easy: easy() } : {}, html: `<span class="muted">${SAY[ev]}</span>` };
  const r = await officialScramble(ev, who);
  return { scramble: r.scramble, extra: { case: null, oll: null, pll: null, random_state: r.random_state }, html: r.random_state || r.random_moves ? '' : '<span class="pill">random moves</span>' };
}
