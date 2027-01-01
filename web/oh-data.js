// The one-handed cases, the hand you use, and how the app draws them. Names, clues and pictures are those of the 3x3; only the algs differ.
import { mapText } from './lesson-parts.js';
import { dataOf } from './event-data.js';
import { caseOf, S } from './core.js';
import { esc } from './html.js';
import { store } from './store.js';
import { activeAlg, chunksHtml } from './cases.js';
import { mountPlayer } from './cube3d.js';
import { mirror, mirrorWords } from './oh-rules.js';
import { ollSvg, topSvg, ollCorner, pllCorner, f2lCorner } from './svg.js';

export const OH = dataOf('oh');
export const SETS = [['f2l', 'F2L', 'One pair, with the slot on the side that turns easily.'], ['oll', 'OLL', 'The top becomes yellow.'], ['pll', 'PLL', 'The last step.']];

// ---- the hand that holds the cube
export const handNow = () => store.getItem('ohHand') === 'right' ? 'right' : 'left';
/** Goes behind the name of a set: the exams of each hand are kept apart (app/exam_api.py). */
export const tail = () => `@${handNow()}`;
/** The side your fingers turn, and the one your palm holds. */
export const sideOf = (hand = handNow()) => hand === 'left' ? 'R' : 'L';
function take() {                                                         // every case as this hand holds it
  const hand = handNow(); OH.cases.forEach(c => { Object.assign(c, c[hand]); });
}
export function setHand(hand) { store.setItem('ohHand', hand); if (OH.cases) take(); }
export const handHtml = () => `<div class="seg ohhand" role="group" aria-label="The hand that holds the cube">${[['left', 'Left hand'], ['right', 'Right hand']].map(([v, l]) => `<button data-hand="${v}" class="${v === handNow() ? 'on' : ''}" aria-pressed="${v === handNow()}">${l}</button>`).join('')}</div>`;

const load = OH.load;
OH.load = async () => { const first = !OH.cases; await load(); if (first) take(); return OH; };
/** Only the algs of your hand. An alg of your own shows for the hands it works with. */
OH.algs = c => [...c.algs.filter(a => a.hand === handNow()),
  ...OH.state(c.id).custom_algs.map((alg, i) => ({ alg, custom: true, ...OH.state(c.id).custom_info?.[i]?.[handNow()] })).filter(a => 'turn' in a)];
/** Each hand keeps its own choice, by the moves, so it stays right when the list changes. */
const choice = id => `ohAlg:${id}:${handNow()}`;
OH.activeIndex = c => { const said = store.getItem(choice(c.id)); return Math.max(0, OH.algs(c).findIndex(a => a.alg === said)); };
OH.use = async (id, i) => { store.setItem(choice(id), OH.algs(OH.by[id])[i].alg); };

/** A lesson for the hand you use, words and examples. */
export const forHand = l => {
  if (handNow() === 'left') return l;
  const say = l.both ? x => x : mirrorWords;
  return { ...l, title: say(l.title), about: say(l.about), text: mapText(l.text, say), slips: l.slips?.map(say), doit: l.doit?.map(([to, words, what]) => [to, say(words), say(what)]), list: l.other || l.list, link: l.link && [l.link[0], say(l.link[1])],
    cases: l.cases?.map(c => c.fixed ? c : { ...c, t: say(c.t), p: say(c.p), setup: mirror(c.setup), alg: mirror(c.alg) }) };
};

// What a figure shows, mirrored: the places (at:UFR), the sides (layer:R) and the colours of a piece (GO) on the other side.
const paint = p => p.split('+').map(w => { const [kind, what] = w.split(':'); return /^(at|stk|layer)$/.test(kind) ? `${kind}:${what.replace(/[LR]/g, x => x === 'L' ? 'R' : 'L')}` : kind === 'pair' ? `pair:${swap(what)}` : /^[A-Z]+$/.test(w) ? swap(w) : w; }).join('+');
/** One entry of depth-oh-text.js, words and figures, for the other hand. */
export const mirrorDepth = x => typeof x === 'string' ? mirrorWords(x) : Array.isArray(x) ? x.map(mirrorDepth) : !x || typeof x !== 'object' || x.g ? x
  : Object.fromEntries([...Object.entries(x), ...('s' in x ? [['left', !x.left]] : [])].map(([k, v]) => [k, k === 's' ? mirror(v) : k === 'p' && 's' in x ? paint(v) : k === 'chips' ? v.map(mirror) : k === 'left' ? v : mirrorDepth(v)]));
/** The short versions, the reasons and the pictures for the hand you use. */
export const depthForHand = (all, lessons) => handNow() === 'left' ? all : Object.fromEntries(Object.entries(all).map(([id, d]) => [id, lessons.find(l => `oh:${l.id}` === id)?.both ? d : mirrorDepth(d)]));

// ---- which sides an alg turns
const KIND = { R: 'R', r: 'R', U: 'U' };
export function sidesOf(alg) {
  const own = handNow() === 'left' ? alg : mirror(alg);
  return new Set((own.match(/[A-Za-z]/g) || []).filter(x => !'xyz'.includes(x)).map(x => KIND[x] || x));
}
export const reach = c => { const a = OH.active(c), s = sidesOf(a.alg), more = [...s].filter(x => x !== 'R' && x !== 'U'); return more.length > 1 ? 'more' : 'one'; };
/** Whether one of the algs turns nothing but the two easy sides. */
export const hasTwo = c => OH.algs(c).some(a => a.alg.split(/\s+/).every(t => t[0] === sideOf() || t[0] === 'U'));
const bare = alg => { const t = alg.split(/\s+/).filter(Boolean); while (t[0]?.[0] === 'U') t.shift(); while (t.at(-1)?.[0] === 'U') t.pop(); return t.join(' '); };
/** The alg you use for this case with two hands. */
export const twoHanded = c => { const k = S.data && caseOf(c.set, c.ref); return k ? activeAlg(c.set, k, handNow() === 'left' ? 'FR' : 'FL')?.alg || '' : ''; };
export const same = (c, a) => bare(twoHanded(c)) === bare(a.alg);

// ---- drawing
const swap = s => s.replace(/[OR]/g, x => x === 'O' ? 'R' : 'O');
export function picOf(c, size, view = '3d') {
  const v = c.pic;
  if (c.set === 'oll') return view === '3d' ? ollCorner(v.mask, undefined, size) : ollSvg(v.mask, size);
  if (c.set === 'pll') return view === '3d' ? pllCorner(v.view, v.bl, undefined, size) : topSvg(v.view, v.bl, size, 1);
  const flip = handNow() === 'right', of = flip ? swap : s => s;           // the pair at the front left is the mirror image of one at the front right
  const pic = view === '3d' ? f2lCorner(of(v.view), of(v.sides), v.best, size) : topSvg(of(v.view), '      ', size, 3, of(v.sides));
  return flip ? `<span class="flipped">${pic.replace(/>([LR])<\/text>/g, (_, s) => `>${s === 'L' ? 'R' : 'L'}</text>`)}</span>` : pic;
}
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the top like this first">${esc(a.turn)}</span> ` : ''}${chunksHtml(a)}`;
/** Greys out what a step does not care about: the last layer during a pair, and everything but yellow during OLL. */
const PAINT = {
  f2l: all => { const last = new Set(all.filter(s => s[2] === 'Y' && s[0].filter(Boolean).length > 1).map(s => String(s[0]))); return all.map(s => last.has(String(s[0])) ? [s[0], s[1], 'X'] : s); },
  oll: all => { const last = new Set(all.filter(s => s[2] === 'Y').map(s => String(s[0]))); return all.map(s => s[2] !== 'Y' && last.has(String(s[0])) ? [s[0], s[1], 'X'] : s); } };
export const player = (host, o) => { const step = o.step || o.case?.set; return mountPlayer(host, { ...o, left: step === 'f2l' && handNow() === 'right', paint: PAINT[step] || (s => s) }); };
/** 1/54 as words. */
export const odds = c => c.prob ? `Once in ${Math.round(+c.prob.split('/')[1] / +c.prob.split('/')[0])} solves.` : '';
