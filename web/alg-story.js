// What a 3x3 alg does to the cube, worked out by turning it: which finished pieces travel, from which move to which, and which
// pieces of the last layer change places. No page code: tests/test_alg_story.py runs it over every alg of the library.
import { apply, parse, solved, turn } from './cube3d.js';
import { esc } from './html.js';

const SIDE = { G: 'front', B: 'back', O: 'right', R: 'left' }, ORDER = ['front', 'back', 'right', 'left'];
const words = colours => [...colours].filter(c => SIDE[c]).map(c => SIDE[c]).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join(' ');
const rotation = t => 'xyz'.includes(t[0]);

const middles = stickers => stickers.filter(([p]) => p.filter(Boolean).length === 1);
/** Every piece by its colours: where each of its stickers looks, told by the colour that belongs on that side (`sides`: six centres). */
function places(stickers, sides = middles(stickers)) {
  const centre = {}, pieces = {};
  for (const [, n, c] of sides) centre[n] = c;
  for (const [p, n, c] of stickers) if (p.filter(Boolean).length > 1) (pieces[p] ||= []).push([c, centre[n]]);
  const out = {};
  for (const list of Object.values(pieces)) out[list.map(x => x[0]).sort().join('')] = list.sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => x[1]).join('');
  return out;
}
const home = id => id;                                        // a piece is at home when each sticker looks to the side of its colour
/** The pair of opposite sides a move turns round, named by the colours there, so a turned cube changes nothing. */
function axisOf(sides, t) {
  const i = 'RLrlMx'.includes(t[0]) ? 0 : 'UDudEy'.includes(t[0]) ? 1 : 2;
  return sides.filter(([p]) => p[i]).map(s => s[2]).sort().join('');
}

/** The stretches in which a part, a pair or an edge, is not whole at its place: { from, to, far }, moves counted from 0. `far` says that
 *  layers of more than one direction moved it. The back right pair in R U R' only goes out and back with one layer. */
function trips(states, axes, ids) {
  const out = [], away = s => ids.some(id => s[id] !== home(id)); let now = null, used;
  for (let i = 1; i < states.length; i++) {
    if (!now && away(states[i])) { now = { from: i - 1 }; used = new Set(); }
    if (!now) continue;
    if (ids.some(id => states[i][id] !== states[i - 1][id])) used.add(axes[i - 1]);
    if (!away(states[i])) { out.push({ ...now, to: i - 1, far: used.size > 1 }); now = null; }
  }
  return out;
}
const PAIRS = [['GO', 'GOW'], ['GR', 'GRW'], ['BR', 'BRW'], ['BO', 'BOW']], CROSS = ['GW', 'OW', 'BW', 'RW'];
const HUE = { G: 'green', B: 'blue', O: 'orange', R: 'red' };

/** { moves, parts: [{ name, kind, trips }], rows, still }: every finished pair and cross edge with all the times it is away. `rows` are
 *  the parts that travel, `still` the names of the pairs that do not. `setup` brings the case. When the alg turns the whole cube, the
 *  parts have the names of their colours, because their sides change. */
export function story(setup, alg) {
  const first = apply(solved(), setup || ''), moves = parse(alg), turned = moves.some(rotation);
  /** `hands`: the sides stay where you hold them, so r lifts the front right pair. Otherwise they go with the centres. */
  const follow = hands => {
    let cube = first, sides = middles(cube); const states = [places(cube)], axes = [];
    for (const m of moves) {
      axes.push(rotation(m) ? '' : axisOf(sides, m)); cube = turn(cube, m);
      sides = !hands ? middles(cube) : rotation(m) ? turn(sides, m) : sides; states.push(places(cube, sides));
    }
    return { states, axes };
  };
  const whole = s => [...PAIRS.flat(), ...CROSS].every(id => s[0][id] !== home(id) || s.at(-1)[id] === home(id));
  let { states, axes } = follow(true); if (!whole(states)) ({ states, axes } = follow(false));       // an alg that ends with the cube held another way
  const say = id => turned ? [...id].filter(c => HUE[c]).map(c => HUE[c]).join(' and ') : words(id);
  const part = (ids, kind) => ({ name: `${say(ids[0])} ${kind}`, kind, trips: trips(states, axes, ids) });
  const whole0 = ids => ids.every(id => states[0][id] === home(id));           // not the pair this case is about, and not a slot still empty
  const parts = [...PAIRS.filter(whole0).map(ids => part(ids, 'pair')), ...CROSS.filter(id => whole0([id])).map(id => part([id], 'cross edge'))];
  const far = p => p.trips.some(t => t.far);
  return { moves, parts, rows: parts.filter(far), still: parts.filter(p => p.kind === 'pair' && !far(p)).map(p => p.name.replace(/ pair$/, '')), start: states[0], end: states.at(-1) };
}

/** Where the pieces of the last layer go, as rings of places: { corners: [[from, to, ...]], edges }. The last turn of the top that is
 *  still missing after the alg does not count, so a finished cube has none. */
export function rings(setup, alg) {
  const place = s => [...s].filter(c => c !== 'Y').sort().join('');
  let best = null;
  const before = apply(solved(), setup), after = apply(before, alg), a = places(before);
  const y = middles(after).find(s => s[2] === 'Y')[0], top = y[1] ? 'DU'[(y[1] + 1) / 2] : y[0] ? 'LR'[(y[0] + 1) / 2] : 'BF'[(y[2] + 1) / 2];    // some algs end with the cube tilted
  for (const u of ['', top, `${top}'`, `${top}2`]) {
    const b = places(u ? turn(after, u) : after), done = {};
    for (const kind of [3, 2]) {
      const to = {}; for (const id of Object.keys(a)) if (id.length === kind && id.includes('Y')) to[place(a[id])] = place(b[id]);
      const seen = new Set(), list = [];
      for (const p of Object.keys(to)) { const ring = []; for (let q = p; !seen.has(q); q = to[q]) { seen.add(q); ring.push(q); } if (ring.length > 1) list.push(ring); }
      done[kind] = list;
    }
    // the fewest pieces, and of two that are equal the one people know: short rings, and edges sooner than corners (G perms, the H perm)
    const all = [...done[3], ...done[2]], cost = [all.flat().length, Math.max(0, ...all.map(x => x.length)), done[3].flat().length];
    const by = best ? cost.findIndex((x, i) => x !== best.cost[i]) : 0;
    if (!best || by >= 0 && cost[by] < best.cost[by]) best = { cost, corners: done[3].map(r => r.map(words)), edges: done[2].map(r => r.map(words)) };
  }
  return best;
}
/** The rings in a sentence for each kind of piece. */
export function ringText({ corners, edges }) {
  const say = (list, one) => {
    const rest = list.map(r => r.length === 2 ? `${r[0]} and ${r[1]} change places` : `${[...r, r[0]].join(' to ')}`);
    return list.length ? `${one}: ${rest.join('; ')}.` : '';
  };
  return [say(corners, 'Corners'), say(edges, 'Edges')].filter(Boolean);
}

const cap = s => s[0].toUpperCase() + s.slice(1), all = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
/** "What the alg does" in the case panel: the moves in a row, and under them a line for each finished part that leaves its place. */
export function storyHtml(stage, setup, alg) {
  const { moves, rows, still } = story(setup, alg), n = moves.length, ends = stage === 'pll' ? ringText(rings(setup, alg)) : [];
  const line = r => { const say = r.trips.map(t => `from move ${t.from + 1}, ${moves[t.from]}, to move ${t.to + 1}, ${moves[t.to]}`).join(' and ');
    return `<span class="sname">${esc(cap(r.name))}</span><span class="sbars" role="img" aria-label="Away ${esc(say)}">${r.trips.map(t => `<i style="grid-column:${t.from + 1}/${t.to + 2}"></i>`).join('')}</span>`; };
  return `${ends.length ? `<p>${ends.map(esc).join('<br>')}</p>` : ''}
    ${rows.length ? `<p class="muted">A bar shows when a finished part is away from its place. Where it ends, the part is back.</p><div class="story" style="--n:${n}"><span></span><span class="smoves alg">${moves.map(m => `<b>${esc(m)}</b>`).join('')}</span>${rows.map(line).join('')}</div>`
      : `<p>No ${stage === 'f2l' ? 'other ' : ''}finished pair or cross edge goes further than out and back with a single layer.</p>`}
    ${rows.length && still.length ? `<p class="muted">${still.length > 1 ? 'These pairs stay' : 'This pair stays'}, or go out and back with a single layer: ${esc(all(still))}.</p>` : ''}`;
}
