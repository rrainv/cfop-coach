// Which part of its menu group a page belongs to, from what stands after its name: `lesson:oll` is Lessons.
import { S } from './core.js';

const first = (arg, other) => (arg || other).split(':')[0];
const eventSub = arg => { const t = first(arg, 'library'); return { case: 'library', lesson: 'lessons', example: 'lessons', checkup: 'lessons', stuck: 'lessons' }[t] || t; };
const BLD = { train: 'algs', timed: 'algs', moves: 'library', comm: 'library', lesson: 'course', example: 'course', checkup: 'course', stuck: 'course' };
export const bldSub = arg => { const t = first(arg || S.bldSub, 'library'); return BLD[t] || t; };
export const mbldSub = arg => { const t = first(arg || S.mbldSub, 'attempt'); return ['lesson', 'checkup', 'stuck'].includes(t) ? 'lessons' : ['attempt', 'lessons', 'plan', 'practice', 'results'].includes(t) ? t : 'attempt'; };
export const bigbldSub = arg => { const t = first(arg, 'library'), sub = { case: 'library', lesson: 'lessons', checkup: 'lessons', stuck: 'lessons', drill: 'practice' }[t] || t; return ['library', 'plan', 'lessons', 'practice', 'finder'].includes(sub) ? sub : 'library'; };
const bigBlindSub = arg => arg === 'levels' ? 'levels' : bigbldSub(arg);
export const fmcSub = (arg = '') => /^(attempt|result)/.test(arg) ? 'attempts' : arg.startsWith('practice') ? 'practice' : ['library', 'plan', 'levels', 'finder'].includes(arg) ? arg : 'lessons';
export const SUBS = { ...Object.fromEntries(['oh', 'two', 'four', 'five', 'six', 'seven', 'pyra', 'skewb', 'mega', 'sq', 'fto'].map(id => [id, eventSub])), bld: bldSub, mbld: mbldSub, fourbld: bigBlindSub, fivebld: bigBlindSub, fmc: fmcSub };
export { eventSub };
