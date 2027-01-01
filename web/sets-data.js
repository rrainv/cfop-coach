// The cases of the extra 3x3 sets, fetched one pack or part at a time, and how the app draws them.
import { api, post } from './core.js';
import { dataOf } from './event-data.js';
import { esc } from './html.js';
import { chunksHtml } from './cases.js';
import { mountPlayer } from './cube3d.js';
import { store } from './store.js';
import { topSvg, f2lCorner } from './svg.js';
import { topFirst, undone } from './reading.js';

export const SD = dataOf('sets');
// ---- COLL and ZBLL have an order of algs for each hand (pipeline/oh_sets.py)
export const handed = pack => ['coll', 'zbll'].includes(pack);
/** 'two', or the hand that holds the cube when you solve with one. */
export const handsNow = () => { const h = store.getItem('setsHands'); return h === 'left' || h === 'right' ? h : 'two'; };
export const setHands = h => store.setItem('setsHands', h);
export const handsHtml = () => `<div class="seg" role="group" aria-label="Which hands turn">${[['two', 'Two hands'], ['left', 'Left hand'], ['right', 'Right hand']].map(([v, l]) => `<button data-hands="${v}" class="${v === handsNow() ? 'on' : ''}" aria-pressed="${v === handsNow()}">${l}</button>`).join('')}</div>`;
const both = { algs: SD.algs, use: SD.use, activeIndex: SD.activeIndex }, one = c => c?.oh && handsNow() !== 'two';
const choice = id => `setsAlg:${id}:${handsNow()}`;                 // each hand keeps its own choice, by the moves
SD.algs = c => one(c) ? [...c.oh[handsNow()], ...both.algs(c).filter(a => a.custom)] : both.algs(c);
SD.activeIndex = c => one(c) ? Math.max(0, SD.algs(c).findIndex(a => a.alg === store.getItem(choice(c.id)))) : both.activeIndex(c);
SD.use = async (id, i) => one(SD.by[id]) ? store.setItem(choice(id), SD.algs(SD.by[id])[i].alg) : both.use(id, i);
const SLOT = ['wv', 'sv', 'cls', 'vls', 'hls', 'zbls', 'sbls'];
export const isSlot = pack => SLOT.includes(pack);
/** Seen from the front right corner: a last slot, or a case of your own whose first two layers are not done. */
export const fromCorner = c => c?.set === 'own' ? !c.flat : isSlot(c?.set);
const fetched = new Map();
let here = { pack: '', group: '' };
/** Which pack, or part of one, the pages are about. With `ids`, only those cases of it. */
export const choose = (pack, group = '', ids = null) => { here = { pack, group, ids }; SD.cases = null; };
export const current = () => here;
SD.load = async () => {
  const key = `${here.pack}|${here.group}`;
  if (!SD.cases) {
    const { pack, group, ids } = here;
    // a round of reviews may mix packs, written "cmll+eo4a": each is asked for its own cases
    const get = ids ? Promise.all(pack.split('+').map(p => post('/api/sets/cases', { pack: p, ids }))).then(all => ({ cases: all.flatMap(x => x.cases) })) : fetched.get(key) || api(`/api/sets/cases?pack=${encodeURIComponent(pack)}&group=${encodeURIComponent(group)}`);
    const [{ cases: list }, states] = await Promise.all([get, api('/api/sets/states')]);
    if (!ids && pack !== 'own') fetched.set(key, { cases: list });
    if (here.pack !== pack || here.group !== group || here.ids !== ids) return SD;      // another pack was opened meanwhile
    SD.cases = list; SD.states = states; list.forEach(c => { SD.by[c.id] = c; });
  }
  return SD;
};

// The back and left stickers of the top layer, folded out behind the cube.
const ALL_ROUND = { turn: 0, flaps: [2, 3].flatMap(face => [0, 1, 2].map(col => [face, col])) };
export const picOf = (c, size) => fromCorner(c) ? f2lCorner(c.pic.view, c.pic.full, ALL_ROUND, size) : topSvg(c.pic.view, c.pic.bl, size, 1);
/** For a quiz that turned the top by `t`. Where the words do not say how to hold the case, one turn of the top brings the alg and the picture together. */
const loose = c => !/^(Hold|Start)/.test(c.hold || '');
export const answerOf = D => ({ extra: (c, t) => loose(c) && typeof t !== 'object' ? `<p><b>${topFirst(undone(t), D.active(c).turn)}</b></p>` : '',
  alg: (c, t) => algHtml(loose(c) && typeof t !== 'object' ? { ...D.active(c), turn: '' } : D.active(c)) });
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top like this first">${esc(a.turn)}</span> ` : ''}${chunksHtml(a)}`;

/** The same stickers greyed as in the pictures (pipeline/sets.py), for the cube that moves. */
export const paintOf = pack => all => {
  if (!['coll', 'ollcp', 'cmll', 'eo4a', ...SLOT].includes(pack)) return all;
  if (pack === 'sbls') {                                  // the two blocks and the pair: red or orange, never yellow
    const colours = {}; all.forEach(s => { colours[s[0]] = (colours[s[0]] || '') + s[2]; });
    return all.map(s => /[RO]/.test(colours[s[0]]) && !colours[s[0]].includes('Y') ? s : [s[0], s[1], 'X']);
  }
  const last = new Set(all.filter(s => s[2] === 'Y' && s[0].filter(Boolean).length > 1).map(s => String(s[0])));
  return all.map(s => {
    const size = s[0].filter(Boolean).length;
    const block = s[0][0] !== 0 && s[0][1] <= 0;
    if (pack === 'zbls' && size === 3 && last.has(String(s[0]))) return [s[0], s[1], 'X'];     // the top corners do not count
    const says = pack === 'eo4a' ? size !== 2 || block || 'YW'.includes(s[2]) : pack === 'cmll' ? size === 3 || s[0][0] !== 0 && s[0][1] <= 0 : size < 2 || !last.has(String(s[0])) || s[2] === 'Y' || ['coll', 'ollcp'].includes(pack) && size === 3;
    return says ? s : [s[0], s[1], 'X'];
  });
};
export const player = (host, o) => mountPlayer(host, { ...o, paint: o.paint || paintOf(o.step || o.case?.set || here.pack) });
export const odds = c => c.odds ? `Comes up ${c.odds[0] === 1 ? 'once' : `${c.odds[0]} times`} in ${c.odds[1]} when you get to this step.` : '';
