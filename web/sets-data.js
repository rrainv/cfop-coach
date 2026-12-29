// The cases of the extra 3x3 sets, fetched one pack or part at a time, and how the app draws them.
import { api, post } from './core.js';
import { dataOf } from './event-data.js';
import { esc } from './html.js';
import { chunksHtml } from './cases.js';
import { mountPlayer } from './cube3d.js';
import { topSvg, f2lCorner } from './svg.js';

export const SD = dataOf('sets');
const SLOT = ['wv', 'sv', 'cls', 'vls', 'zbls', 'sbls'];
export const isSlot = pack => SLOT.includes(pack);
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
    if (!ids) fetched.set(key, { cases: list });
    if (here.pack !== pack || here.group !== group || here.ids !== ids) return SD;      // another pack was opened meanwhile
    SD.cases = list; SD.states = states; list.forEach(c => { SD.by[c.id] = c; });
  }
  return SD;
};

// The back and left stickers of the top layer, folded out behind the cube.
const ALL_ROUND = { turn: 0, flaps: [2, 3].flatMap(face => [0, 1, 2].map(col => [face, col])) };
export const picOf = (c, size) => isSlot(c.set) ? f2lCorner(c.pic.view, c.pic.full, ALL_ROUND, size) : topSvg(c.pic.view, c.pic.bl, size, 1);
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
