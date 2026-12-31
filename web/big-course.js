// The 4x4 to 7x7: the rounds of every lesson, the check-up and "Stuck?". One course for each cube, drawn by course.js.
// The words are in big-course-text.js.
import { LESSONS } from './big-text.js';
import { LIB } from './big-lib.js';
import { renderTask } from './big-tasks.js';
import { linksOf, slipSum, standsStill, watchOf } from './course-rules.js';
import { ASK, DO, KEYS, stuckOf } from './big-course-text.js';

const own = { bar: { need: 3, of: 4, check: 1 } };                   // on your own cube
const sets = (...names) => c => names.includes(c.set);
const ids = (...names) => c => names.includes(c.id);
const long = c => c.algs[0].alg.split(' ').length > 3;               // long enough to stop in the middle
const pic = (which, ask) => ['read', which, ask ? { ask } : {}];
const algOf = which => pic(which, 'Which alg solves it?');                  // last centres and last edges are chosen by their alg

const MOVES = {
  four: ['R', "R'", 'Rw', "Rw'", '2R', "2R'", '3Rw', "3Rw'", 'U', 'Uw', "Uw'", '2U', 'F', 'Fw', '2F'],
  five: ['R', 'Rw', "Rw'", '2R', "2R'", '3Rw', "3Rw'", 'M', "M'", 'U', 'Uw', "Uw'", '2U', 'F', 'Fw'],
};

/** The rounds, one function for each cube. `task(kind)`: a task of the Practice page, `say(text, how)`: on your own cube. */
const ROUNDS = {
  four: (task, say) => ({
    pieces: { do: ['ask', ASK.four.pieces] },
    moves: { do: ['move', MOVES.four] },
    plan: { do: ['ask', ASK.four.plan] },
    centres: { do: [task('first'), task('two')] },
    'last-centres': { do: [algOf('centres'), ['next', c => c.set === 'centres' && long(c)]] },
    edges: { do: [task('edge'), ['ask', ASK.four.edges]] },
    'last-edges': { do: [['ask', ASK.four.lastEdges], algOf('edges'), ['next', 'edges']] },
    three: { do: [task('parity'), ['ask', ASK.four.three]] },
    'oll-parity': { do: [task('parity'), say(DO.oll, { scramble: sets('oll') })] },
    'pll-parity': { do: [task('parity'), say(DO.pll, { scramble: c => c.set === 'pll' && c.group === 'Only edges' })] },
    yau: { do: ['ask', ASK.four.yau] },
    'yau-cross': { do: [task('two'), say(DO.cross, { scramble: true, clock: true })], ...own },
    'yau-centres': { do: [['ask', ASK.four.yauCentres], say(DO.centres, { scramble: true })] },
    'yau-last': { do: [['ask', ASK.four.yauLast], say(DO.crossLast, { scramble: true })] },
    'yau-edges': { do: [task('edge'), say(DO.edges, { scramble: true, clock: true })] },
    'yau-end': { do: [['ask', ASK.four.yauEnd], say(DO.pll, { scramble: c => c.set === 'pll' && c.group === 'Only edges' })] },
    why: { do: ['ask', ASK.four.why] },
    'full-parity': { do: [pic('pll'), ['next', 'pll']] },
    'parity-side': { do: [pic('ollp', 'You do the parity alg from here. Which OLL comes after it?'), ['ask', ASK.four.side]] },
    look: { do: [['ask', ASK.four.look], say(DO.whole, { scramble: true, clock: true })] },
    others: { do: ['ask', ASK.four.others] },
  }),
  five: (task, say) => ({
    pieces: { do: ['ask', ASK.five.pieces] },
    moves: { do: ['move', MOVES.five] },
    centres: { do: [task('first'), task('two')] },
    'one-bar': { do: [task('first'), say(DO.oneBar, { scramble: true })] },
    'next-centres': { do: [['ask', ASK.five.centresTwo], ['do', 'Make white and yellow, and then two centres that lie next to each other. Stop there and check the order of the colours.', { scramble: true }]] },
    'last-centres': { do: [algOf(ids('centres-3', 'centres-7', 'centres-13')), say(DO.centreCase, { scramble: ids('centres-3', 'centres-7', 'centres-13') })] },
    edges: { do: [task('edge'), ['ask', ASK.five.edges]] },
    'edges-rest': { do: [task('last'), task('edge')] },
    'last-edges': { do: [algOf(ids('edges-1', 'edges-2', 'edges-4')), algOf('edges'), ['next', 'edges']] },
    parity: { do: [['ask', ASK.five.parity], say(DO.twoEdges, { scramble: ids('edges-6', 'edges-1') })] },
    three: { do: [['ask', ASK.five.three], say(DO.solve5, { scramble: true, clock: true })] },
    yau: { do: [['ask', ASK.five.yau], task('two')] },
    freeslice: { do: [['ask', ASK.five.freeslice], say(DO.freeslice, { scramble: true })] },
    'all-centres': { do: [algOf('centres'), ['next', ids('centres-1', 'centres-2')]] },
    'all-edges': { do: [algOf('edges'), ['next', ids('edges-3', 'edges-8', 'edges-9')], say(DO.twoEdges, { scramble: sets('edges') })] },
    look: { do: [['ask', ASK.five.look], say(DO.whole, { scramble: true, clock: true })] },
  }),
  six: (task, say) => ({
    pieces: { do: ['ask', ASK.six.pieces] },
    centres: { do: [['ask', ASK.six.centres], task('first'), ['ask', ASK.six.order]] },
    'last-centres': { do: [algOf(['centres:One to swap', 'centres:Two to swap']), ['next', 'centres:One to swap'], say(DO.cases6, { scramble: 'centres:One to swap' })] },
    edges: { do: [['ask', ASK.six.edges], algOf('edges'), task('edge')] },
    'last-four': { do: [['ask', ASK.six.lastFour], task('last')] },
    parity: { do: [task('parity'), say(DO.parity6, { scramble: sets('oll', 'pll') })] },
    look: { do: [['ask', ASK.six.look], say(DO.centresAlone, { scramble: true, clock: true })] },
  }),
  seven: (task, say) => ({
    pieces: { do: ['ask', ASK.seven.pieces] },
    centres: { do: [['ask', ASK.seven.centres], task('first')] },
    'last-centres': { do: [algOf(ids('centres-3', 'centres-7', 'centres-13')), say(DO.cases7, { scramble: ids('centres-3', 'centres-7', 'centres-13') })] },
    edges: { do: [['ask', ASK.seven.edges], algOf(c => /wings/.test(c.id)), task('edge')] },
    'last-four': { do: [['ask', ASK.seven.lastFour], task('last')] },
    look: { do: [['ask', ASK.seven.look], say(DO.centresAlone, { scramble: true, clock: true })] },
  }),
};

const CHECK = {
  four: ['centres', 'last-centres', 'edges', 'oll-parity', 'last-edges'],
  five: ['moves', 'centres', 'edges', 'last-centres', 'last-edges'],
  six: ['centres', 'last-centres', 'edges', 'last-four', 'parity'],
  seven: ['centres', 'last-centres', 'edges', 'last-four'],
};
const WATCH = {
  four: ['centres', 'edges', 'oll-parity', 'last-centres'],
  five: ['centres', 'edges', 'last-edges'],
  six: ['centres', 'edges'],
  seven: ['centres', 'edges'],
};

const make = event => {
  const lessons = LESSONS[event], { lesson, page } = linksOf(event, lessons), name = { four: '4x4', five: '5x5', six: '6x6', seven: '7x7' }[event];
  const task = kind => ['task', kind, (host, mode) => renderTask(host, event, mode)];
  const say = (text, how) => ['do', text, how];
  const share = (d, id) => d.share(id) ?? 1;
  return { event, name, lessons, p: LIB[event], scramble: name, hold: 'White on top, green in front.', keys: KEYS[event], rounds: ROUNDS[event](task, say), check: CHECK[event],
    stuck: stuckOf(event, { lesson, page, share, slips: slipSum, standsStill }),
    watch: watchOf(Object.fromEntries(WATCH[event].map(id => [id, lessons.find(l => l.id === id).title]))) };
};
const kept = {};
export const courseOf = event => kept[event] ||= make(event);
