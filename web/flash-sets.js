// More sets of the 3x3 in the flash trainer: which cases there are to choose from, one pack or one part of it at a time.
import { api } from './core.js';
import { infoOf } from './sets-text.js';
import { openSetCase } from './sets.js';

const BIG = 100;                          // a larger pack is asked one part at a time, as its library is opened
let list = [], cases = {}, states = {};
/** `ids`: "coll" is a whole pack, "zbll.2" the third part of one. */
const at = set => { const [pack, n] = String(set).split('.'), p = list.find(x => x.id === pack); return { pack, p, part: n === undefined ? '' : p?.parts[+n]?.name || '' }; };
const large = p => p.count > BIG && p.parts.length > 1;

export const FLASH_SETS = {
  name: 'More sets of the 3x3', whole: false,
  /** The packs, for the first choice, and the parts of the one that is open, for the second. */
  packs: () => list.map(p => [large(p) ? `${p.id}.0` : p.id, infoOf(p.id).name]),
  packOf: set => { const { p } = at(set); return p && (large(p) ? `${p.id}.0` : p.id); },
  parts: set => { const { p } = at(set); return p && large(p) ? p.parts.map((x, i) => [`${p.id}.${i}`, `${x.name} (${x.count})`]).filter((x, i) => p.parts[i].count > 1) : []; },
  sets: () => list.flatMap(p => large(p) ? p.parts.map((x, i) => [`${p.id}.${i}`, `${infoOf(p.id).name}: ${x.name}`]) : [[p.id, infoOf(p.id).name]]),
  load: async set => {
    list = (await api('/api/sets/packs')).packs;           // each time: your own cases change
    const { pack, p, part } = at(set); if (!p) return;
    const [got, now] = await Promise.all([pack !== 'own' && cases[set] || api(`/api/sets/cases?pack=${encodeURIComponent(pack)}&group=${encodeURIComponent(part)}`).then(x => x.cases), api('/api/sets/states')]);
    cases[set] = got; states = now;
  },
  cases: set => cases[set] || [],
  status: (set, c) => states[c.id]?.status || 'unseen',
  /** The names are mostly numbers, so an answer shows the alg you use as well. */
  algOf: c => { const st = states[c.id], list = [...c.algs.map(a => a.alg), ...st?.custom_algs || []]; return list[st?.active_alg || 0] || list[0]; },
  open: (set, id) => { const { pack, part } = at(set); openSetCase(pack, part, id); },
};
