// 4x4 and 5x5 blindfolded: the cases in your letters, what you know of them, and the marked net. The addresses are those of
// app/bigbld_api.py. Nothing here touches the page, so tests can run it in Node.
import { api, put } from './core.js';
import { esc } from './html.js';

export const EVENT = { fourbld: { n: 4, name: '4x4 blindfolded' }, fivebld: { n: 5, name: '5x5 blindfolded' } };
export const KNOWN = ['comfortable', 'mastered'];
export const PAGE = 100;                                            // never more rows than this on one page
export const ORBIT = { corner: ['corner', 'Corners'], midge: ['middle edge', 'Middle edges'], wing: ['wing', 'Wings'], x: ['x-centre', 'X-centres'], t: ['t-centre', 'T-centres'] };
const FRESH = { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [], reps: 0 };

export const BB = { setup: null, events: Object.fromEntries(Object.keys(EVENT).map(e => [e, { sets: [], cases: null, by: {}, states: {} }])), redraw: null };

export async function loadSetup(fresh = false) {
  if (!BB.setup || fresh) BB.setup = await api('/api/bigbld/setup');
  return BB.setup;
}
/** `fresh` reads it all again: letters or buffers may have changed. The states are read every time. */
export async function load(event, fresh = false) {
  const d = BB.events[event];
  const [lib, states] = await Promise.all([!d.cases || fresh ? api(`/api/${event}/cases`) : null, api(`/api/${event}/states`), loadSetup(fresh)]);
  if (lib) Object.assign(d, lib, { by: Object.fromEntries(lib.cases.map(c => [c.id, c])) });
  d.states = states;
  return d;
}
/** A case by its id, also one that is not in your list (the finder takes any buffer). */
export async function caseOf(event, id) {
  return BB.events[event].by[id] || await api(`/api/bigbld/case?id=${encodeURIComponent(id)}`);
}
export const state = (event, id) => BB.events[event].states[id] || FRESH;
export const known = (event, id) => KNOWN.includes(state(event, id).status);
export const isDue = (event, id) => { const s = state(event, id); return !!s.due && s.status !== 'suspended' && s.status !== 'unseen' && new Date(s.due) <= new Date(); };
export async function save(event, c, patch) { await put(`/api/state/${c.stage}/${c.id}`, patch); BB.events[event].states = await api(`/api/${event}/states`); }

/** Turns in the opposite order, each the other way. */
export const invert = alg => String(alg).split(' ').filter(Boolean).reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0, -1) : `${m}'`).join(' ');
/** Every alg of a case, your own last. Your own that do not suit the big cube (a 3x3 alg) are left out. */
export function algsOf(c, st) {
  const own = st.custom_algs.map((text, i) => ({ info: st.custom_info?.[i], text, i })).filter(x => x.info?.clean !== false)
    .map(({ info, text, i }) => { const alg = info?.alg || text; return { alg, text, notation: text === alg ? '' : text, setup: '', a: '', b: '', custom: true, length: alg.split(' ').length, key: c.own_from + i }; });
  return [...c.algs, ...own];
}
export const algsFor = (event, c) => algsOf(c, state(event, c.id));
export const activeIndex = (algs, key) => key ? Math.max(0, algs.findIndex(a => a.key === key)) : 0;
export const activeFor = (event, c) => { const a = algsFor(event, c); return a[activeIndex(a, state(event, c.id).active_alg)]; };
export const written = a => `<span class="alg">${esc(a.notation || a.alg)}</span>`;
export const movesWord = n => `${n} move${n === 1 ? '' : 's'}`;

export function fullName(c) {
  const what = ORBIT[c.orbit][0];
  if (c.id === 'cpar-4') return 'Odd corners';
  if (c.set === 'r2') return `${c.name}, wing (r2)`;
  if (c.set === 'parity') return `Last wing ${c.name}, parity`;
  if (c.set === 'turned') return `${c.id.startsWith('flip') ? 'Flip' : 'Twist'} ${c.places.join(' and ')}`;
  return `${c.name}, ${what}s`;
}
export const where = c => c.set === 'turned' ? c.places.join(' and ') : c.set === 'r2' || c.set === 'parity' ? c.places[0] || 'Two whole edges' : c.places.join(', then ');

// ---------- which rows ----------
export const isPairs = set => ['wing', 'x', 't', 'corner', 'edge'].includes(set);
/** The parts a set is shown in, so no page is long: the first letter of the pairs, flips and twists apart. */
export function partsOf(cases, set) {
  const mine = cases.filter(c => c.set === set);
  if (isPairs(set)) return [...new Set(mine.map(c => c.letters[0]))].sort();
  if (set === 'turned') return ['Flips', 'Twists'].filter(p => mine.some(c => inPart(c, p)));
  return [];
}
export const inPart = (c, part) => c.set === 'turned' ? c.id.startsWith(part === 'Flips' ? 'flip' : 'twist') : c.letters[0] === part;

/** 3 the letters themselves, 2 the first letter or a place, 1 part of the moves, 0 nothing. */
export function score(c, q, algs = c.algs) {
  const low = q.toLowerCase(), places = c.places.map(x => x.toLowerCase()), name = c.letters.join('').toLowerCase();
  if (name === low) return 3;
  const words = low.split(' ');
  if (words.every(w => places.includes(w))) return 2;
  if (words.length === 1 && q.length === 1 && name.startsWith(low)) return 2;
  return q.length > 2 && algs.some(a => ` ${a.alg} `.includes(` ${q} `) || a.notation.includes(q)) ? 1 : 0;
}
export const clean = q => String(q).replace(/[’`]/g, "'").replace(/[,+]/g, ' ').replace(/\s+/g, ' ').trim();
/** The cases to list. `f`: { set, part, q, status, kind }. A search looks in every set. */
export function shown(cases, f, stateFor, algs = c => c.algs) {
  const q = clean(f.q || ''), fits = c => (!f.status || stateFor(c.id).status === f.status) && (!f.kind || c.direct === (f.kind === 'direct'));
  if (!q) return cases.filter(c => c.set === f.set && (!f.part || inPart(c, f.part)) && fits(c));
  return cases.map((c, i) => [score(c, q, algs(c)), i, c]).filter(([n, , c]) => n && fits(c)).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[2]);
}

// ---------- the finder ----------
/** {sticker index: letter place} of one orbit on the n-cube. A wing answers to both its stickers, the others to one each. */
export function taps(places, orbit, n) {
  return new Map(places.flatMap(p => (orbit === 'wing' ? p.cells[n] : p.cells[n].slice(0, 1)).map(i => [i, p])));
}
/** Why these three cannot be a case, or ''. */
export function clash(picked, n) {
  const of = p => [...p.cells[n]].sort((a, b) => a - b).join();
  return new Set(picked.map(of)).size < picked.length ? 'Two of these are the same piece.' : '';
}
export const caseId = (orbit, picked) => `${orbit === 'midge' ? 'edge' : orbit}-${picked.map(p => p.speffz).join('')}`;

// ---------- the net ----------
const AT = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] }, SIDES = 'URFDLB';
/** All six sides unfolded. `marks`: {sticker index: {ring: 'on'|'to', text}}. `can`: stickers that can be tapped. */
export function markedNet(position, { width = 300, marks = {}, can = null, label = 'Unfolded cube' } = {}) {
  const n = Math.round(Math.sqrt(position.length / 6)), s = 10, face = n * s + 3;
  let cells = '', over = '';
  [...SIDES].forEach((side, f) => {
    for (let k = 0; k < n * n; k++) {
      const i = f * n * n + k, x = AT[side][0] * face + (k % n) * s, y = AT[side][1] * face + Math.floor(k / n) * s, c = position[i], m = marks[i];
      cells += `<rect x="${x}" y="${y}" width="${s - .8}" height="${s - .8}" rx="1.4" class="ncell${can?.has(i) ? ' can' : ''}" fill="var(--c-${c})"${can?.has(i) ? ` data-cell="${i}"` : ''}/>`;
      if (!m) continue;
      const ring = cls => `<rect class="nring ${cls}" x="${x + .4}" y="${y + .4}" width="${s - 1.6}" height="${s - 1.6}" rx="1.2"/>`;
      over += `${m.ring ? ring('halo') + ring(m.ring) : ''}${m.text ? `<text class="nlet${'BR'.includes(c) ? ' light' : ''}" x="${x + s / 2 - .4}" y="${y + s / 2 + 1.5}">${esc(m.text)}</text>` : ''}`;
    }
  });
  return `<svg width="${width}" viewBox="0 0 ${4 * face - 3} ${3 * face - 3}" role="img" aria-label="${esc(label)}">${cells}${over}</svg>`;
}
/** The stickers of a case, marked: the buffer with a full ring, the targets with a broken one. */
export function marksOf(c, setup, n) {
  const places = Object.fromEntries(setup.orbits[c.orbit].places.map(p => [p.speffz, p]));
  const out = {}, put = (x, ring) => places[x]?.cells[n]?.forEach((i, k) => { out[i] = { ring, text: k ? '' : places[x].letter }; });
  if (c.buffer) put(c.buffer, 'on');
  c.targets.forEach(x => put(x, 'to'));
  return out;
}
/** Greys out every sticker but those of the places of a case and, on the 5x5, the fixed centres. Takes the state before
 *  the alg: the alg's own moves bring the pieces home. */
export const only = cells => position => {
  const n = Math.round(Math.sqrt(position.length / 6)), mid = n % 2 ? (n * n - 1) / 2 : -1;
  return [...position].map((c, i) => cells.has(i) || i % (n * n) === mid ? c : 'X').join('');
};
export const cellsOf = (c, setup, n) => new Set([c.buffer, ...c.targets].filter(Boolean).flatMap(x => setup.orbits[c.orbit].places.find(p => p.speffz === x).cells[n] || []));

// ---------- the stages of the study plan ----------
const side = x => Math.floor((x.charCodeAt(0) - 65) / 4);
/** A centre pair with a target on the buffer's own side. It matters mostly at the end of a cycle, so it comes last. */
export const ownSide = c => (c.set === 'x' || c.set === 't') && c.targets.some(x => side(x) === side(c.buffer));

/** `cases`: those of the event, in your letters. Each stage: { id, name, about, n: the number of its lesson, cases: ids }. */
export function stagesOf(event, cases) {
  const out = [], ids = list => list.map(c => c.id), five = event === 'fivebld';
  const one = (id, name, about, n, list) => { if (list.length) out.push({ id, name, about, n, cases: ids(list) }); };
  const byLetter = (id, name, about, n, list) => [...new Set(list.map(c => c.letters[0]))].sort().forEach(x => one(`${id}-${x}`, `${name}: ${x} first`, about, n, list.filter(c => c.letters[0] === x)));
  const of = set => cases.filter(c => c.set === set), centres = (set, name, n, m) => {
    const other = of(set).filter(c => !ownSide(c));
    byLetter(`${set}-direct`, `${name} without setup`, 'Eight moves or so, and nothing to undo.', n, other.filter(c => c.direct));
    byLetter(`${set}-setup`, `${name} with setup`, 'A setup, a commutator, and the setup undone.', m, other.filter(c => !c.direct));
  };
  const parity = () => one('parity', 'Parity', 'For an odd number of letters.', five ? 7 : 12, of('parity'));
  const r2 = () => one('r2', 'r2 letters for wings', 'One wing at a time, so you can solve wings before you know any wing commutator.', five ? 1 : 5, of('r2'));
  if (five) {
    centres('t', 'T-centres', 4, 4);
    byLetter('edge', 'Middle edges', 'Your 3x3 pairs that leave the 5x5 alone. A pair you know from the 3x3 is already counted.', 5, of('edge'));
    parity(); r2(); centres('x', 'X-centres', 1, 1);
  } else {
    r2(); parity(); centres('x', 'X-centres', 10, 11);
  }
  byLetter('wing', 'Wing pairs', 'Two wing letters in one go, in place of two r2 letters.', five ? 1 : 14, of('wing'));
  byLetter('own', 'Centres on the buffer side', 'One target is on the side of the buffer. These come up mostly at the end of a cycle.', five ? 4 : 11, [...of('x'), ...of('t')].filter(ownSide));
  return out;
}
