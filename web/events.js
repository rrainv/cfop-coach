// Where you start in each event. Your answer picks the lesson that comes next and marks what you know. If you gave only an
// average, the lesson follows from that.
import { esc, post, toast } from './core.js';
import { store } from './store.js';
import { levelFor } from './level-text.js';
import { guideRow } from './event-names.js';

// [id, what you say, what follows, the lesson that comes next, sets or cases marked as known]
export const STARTS = {
  oh: { name: 'One-handed', q: 'How far are you with one hand?', levels: [
    ['new', 'I have never tried it', 'You start with the first lesson.', 'hand', []],
    ['slow', 'I can finish a solve', 'You go on with what makes an alg easy for one hand.', 'sides', []],
    ['algs', 'I use my two-handed algs with one hand', 'You go on with which of them to keep.', 'keep', []]] },
  two: { name: '2x2', q: 'How far are you with the 2x2?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'cube', []],
    ['layers', 'I solve it layer by layer', 'You go on with Ortega, which needs 12 cases.', 'face', []],
    ['ortega', 'I use Ortega', 'Its 12 cases are marked as known, and CLL comes next.', 'cll', ['ortega']],
    ['cll', 'I know CLL', 'Ortega and CLL are marked as known, and EG-1 comes next.', 'eg', ['ortega', 'cll']],
    ['eg1', 'I know CLL and EG-1', 'All of them are marked as known, and EG-2 comes next.', 'eg', ['ortega', 'cll', 'eg1']]] },
  four: { name: '4x4', q: 'How far are you with the 4x4?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'pieces', []],
    ['reduce', 'I solve it with centres, edges and a 3x3 at the end', 'You go on with Yau, step by step.', 'yau', []],
    ['parity', 'I know an alg for both parities', 'The first of each is marked as known, and you go on with Yau.', 'yau', ['oll-front', 'pll-opposite-edges']],
    ['yau', 'I use Yau or a method like it', 'The first parities are marked as known, and you go on with the deeper lessons.', 'why', ['oll-front', 'pll-opposite-edges']]] },
  five: { name: '5x5', q: 'How far are you with the 5x5?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'pieces', []],
    ['reduce', 'I solve it with centres, edges and a 3x3 at the end', 'You go on with Yau and sliding.', 'yau', []],
    ['edges', 'I also know some algs for the last two edges', 'The parity and the two easy cases are marked as known.', 'freeslice', ['edges-1', 'edges-2', 'edges-6']]] },
  six: { name: '6x6', q: 'How far are you with the 6x6?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson. It helps to know the 4x4 and the 5x5.', 'pieces', []],
    ['reduce', 'I can solve it', 'You go on with the last two centres.', 'last-centres', []]] },
  seven: { name: '7x7', q: 'How far are you with the 7x7?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson. It helps to know the 5x5 and the 6x6.', 'pieces', []],
    ['reduce', 'I can solve it', 'You go on with the last two centres.', 'last-centres', []]] },
  pyra: { name: 'Pyraminx', q: 'How far are you with the Pyraminx?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'pieces', []],
    ['layers', 'I solve it with a layer first, and one alg for the rest', 'You go on with the five cases of the last three edges.', 'five', ['insert']],
    ['l3e', 'I know the five cases of the last three edges', 'They are marked as known, and the V comes next.', 'v', ['insert', 'l3e']],
    ['l4e', 'I know the last four edges (L4E)', 'All of them are marked as known, and you go on with planning.', 'look', ['insert', 'l3e', 'l4e']],
    ['top', 'I begin with the top', 'Its 15 cases are marked as known, and the V comes next.', 'v', ['turn', 'base']]] },
  skewb: { name: 'Skewb', q: 'How far are you with the Skewb?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'pieces', []],
    ['trigger', 'I solve it with a layer and sledgehammers', 'You go on with short layers, then the centres in one alg.', 'any', []],
    ['centres', 'I know an alg for every centre case', 'The corners and centres are marked as known, and all at once comes next.', 'all', ['corners', 'centres']],
    ['all', 'I solve everything after the layer in one alg', 'All cases are marked as known, and you go on with planning.', 'look', ['corners', 'centres', 'all']]] },
  sq: { name: 'Square-1', q: 'How far are you with the Square-1?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'pieces', []],
    ['some', 'I can solve it with a few algs', 'Eight algs for the steps after the shape are marked as known, and you go on with more shapes.', 'shapes-more', ['co-1', 'co-2', 'eo-1', 'eo-2', 'cp-2', 'ep-9', 'ep-10', 'par-3']],
    ['four', 'I know corners up, edges up and the corner places', 'Those 22 cases are marked as known, and you go on with the edge places.', 'edge-places', ['co', 'eo', 'cp']]] },
  mega: { name: 'Megaminx', q: 'How far are you with the Megaminx?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'parts', []],
    ['some', 'I can solve it with a few algs', 'You go on with the last layer, one step at a time.', 'edges-up', []],
    ['four', 'I know the last layer in four looks', 'Its 37 cases are marked as known, and you go on with the pairs and the order.', 'order', ['eo', 'co', 'ep', 'cp']]] },
  fto: { name: 'FTO', q: 'How far are you with the FTO?', levels: [
    ['new', 'I cannot solve it on my own yet', 'You start with the first lesson.', 'parts', []],
    ['slow', 'I can solve it slowly', 'You go on with which half of a centre to build first.', 'order', []],
    ['last', "I know Bencisco's last layer", 'The inserts and the top triples are marked as known, and you go on with planning ahead.', 'ahead', ['insert', 'triple']]] },
  bld: { name: 'Blindfolded', q: 'How far are you with blindfolded solving?', levels: [
    ['new', 'I have never tried it', 'You start with the first lesson.', 'swap', []],
    ['trace', 'I can trace a cube, but not remember it', 'You go on with memorising.', 'words', []],
    ['op', 'I have solved a cube blindfolded', 'Your single letters are marked as known, and faster edges come next.', 'm2', ['letters']],
    ['comm', 'I use M2, or already some commutators', 'Your single letters are marked as known, and you go on with flips, twists and commutators.', 'turned-algs', ['letters']]] },
  mbld: { name: 'Multi-blind', q: 'How far are you with multi-blind?', levels: [
    ['new', 'I have never tried it', 'You start with the first lesson.', 'ready', []],
    ['some', 'I have solved two or more cubes in one attempt', 'You go on with reviewing.', 'review', []]] },
  fmc: { name: 'Fewest moves', q: 'How far are you with fewest moves?', levels: [
    ['new', 'I have never tried it', 'You start with the first lesson.', 'rules', []],
    ['some', 'I have done a few attempts', 'You go on with building blocks.', 'blocks', []],
    ['insert', 'I use insertions', 'You go on with the other direction of a scramble.', 'inverse', []]] },
};
export const startOf = event => store.getItem(`start:${event}`) || '';
export const averageOf = event => store.getItem(`avg:${event}`) || '';
// the lesson that fits each level of the ladder, for people who only gave an average
const BY_LEVEL = { oh: ['hand', 'sides', 'pairs', 'keep', 'look'], two: ['cube', 'face', 'look', 'cll', 'eg'], four: ['pieces', 'last-centres', 'yau', 'yau-edges', 'full-parity'], five: ['pieces', 'last-centres', 'yau', 'freeslice', 'look'], six: ['pieces', 'last-centres', 'edges', 'look', 'look'], seven: ['pieces', 'last-centres', 'edges', 'look', 'look'], pyra: ['pieces', 'five', 'four', 'look', 'one'], skewb: ['pieces', 'any', 'centres', 'all', 'one'], mega: ['parts', 'edges-up', 'corners-up', 'order', 'next'], sq: ['pieces', 'corner-places', 'shapes-more', 'look', 'next'], fto: ['parts', 'first-triples', 'order', 'ahead', 'triangles'], bld: ['swap', 'words', 'm2', 'comm-idea', 'three-find'], fmc: ['rules', 'blocks', 'skeleton', 'inverse', 'dr'] };
const levelOf = event => STARTS[event]?.levels.find(l => l[0] === startOf(event));
/** Nothing said and no lesson opened yet: the timer shows where you start. Kept from then on, so a better average never skips a lesson. */
export async function beginFromTimer(event, opened) {
  if (!BY_LEVEL[event] || opened.length || levelOf(event) || averageOf(event)) return;
  const found = await import('./levels.js').then(m => m.measured(event)).catch(() => null), id = found?.v && BY_LEVEL[event][levelFor(event, String(found.v))];
  if (id) store.setItem(`begin:${event}`, id);
}
const begun = event => store.getItem(`begin:${event}`) || '';
/** The lesson to go on with: the first one you have not opened, counted from where you said you are. */
export function nextLesson(event, lessons, opened) {
  const id = STARTS[event] && (levelOf(event)?.[3] || BY_LEVEL[event]?.[levelFor(event, averageOf(event))] || begun(event)), from = Math.max(0, lessons.findIndex(l => l.id === id));
  return lessons.slice(from).find(l => !opened(l.id));
}
export async function setStart(event, id) {
  const l = STARTS[event].levels.find(x => x[0] === id);
  if (l[4].length && event === 'bld') {
    const { bldData, SB } = await import('./bld-data.js'); await bldData(true);
    SB.states = await post('/api/bld/known', { ids: SB.cases.filter(c => l[4].includes(c.set)).map(c => c.id) });
  } else if (l[4].length) {
    const D = event === 'oh' ? (await import('./oh-data.js')).OH : event === 'pyra' ? (await import('./pyra-data.js')).SP : event === 'skewb' ? (await import('./skewb-data.js')).SK : event === 'mega' ? (await import('./mega-data.js')).MG : event === 'sq' ? (await import('./sq-data.js')).SQ : event === 'fto' ? (await import('./fto-data.js')).FT : ['four', 'five', 'six', 'seven'].includes(event) ? (await import('./big-data.js')).BIG[event].D : (await import('./two-data.js')).S2; await D.load();
    D.states = await post(`/api/${event}/known`, { ids: D.cases.filter(c => l[4].includes(c.set) || l[4].includes(c.id)).map(c => c.id) });
  }
  store.setItem(`start:${event}`, id);
}
export const choicesHtml = event => `<div class="choices">${STARTS[event].levels.map(([id, t, then]) => `<button class="choice${startOf(event) === id ? ' on' : ''}" data-start-at="${id}"><b>${esc(t)}</b><span class="muted">${esc(then)}</span></button>`).join('')}</div>`;
/** One quiet line on a lesson list that opens the question. `done` redraws the page. */
export function mountStart(host, event, done) {
  const said = levelOf(event);
  if (!STARTS[event]) { host.innerHTML = event === 'roux' ? '' : guideRow(event); return; }
  host.innerHTML = `<details class="startat"><summary class="muted">${said ? `You said: ${esc(said[1])}. Change it` : begun(event) && !averageOf(event) ? 'Your times in the Timer chose where you start. Change it' : 'Not new to this? Choose where you start'}</summary>${choicesHtml(event)}</details>${guideRow(event)}`;
  host.onclick = async e => {
    const b = e.target.closest('[data-start-at]'); if (!b) return;
    e.stopPropagation(); host.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try { await setStart(event, b.dataset.startAt); } catch (err) { toast(`That did not work: ${err.message}`); }
    done();
  };
}
