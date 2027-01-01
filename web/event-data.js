// The cases of one event and what you know of them, for the events that keep to the common shape (one-handed, 2x2, 4x4 to 7x7, Pyraminx, Skewb, Megaminx, Square-1).
import { api, put } from './core.js';
import { dressed } from './schemes.js';
import { markOwn } from './own-goals.js';

export const KNOWN = ['comfortable', 'mastered'];
const FRESH = { status: 'unseen', comfort: 3, active_alg: 0, custom_algs: [], reps: 0 };
/** `stage` names the addresses: /api/<stage>/cases and /api/<stage>/states. */
export function dataOf(stage) {
  const D = {
    stage, cases: null, by: {}, states: {}, redraw: null, sets: null,             // `sets`: the list of sets, which grows by your own cases
    async load() {
      if (!D.cases) {
        const [lib, states] = await Promise.all([api(`/api/${stage}/cases`), api(`/api/${stage}/states`)]);
        lib.cases.forEach(c => c.like || dressed(stage, c, ['clue']));             // your own words stay as they are
        Object.assign(D, { cases: lib.cases, by: Object.fromEntries(lib.cases.map(c => [c.id, c])), states }); if (D.sets) markOwn(D.sets, D.cases);
      }
      return D;
    },
    /** After a change of your own cases. */
    async fresh() { D.cases = null; return D.load(); },
    async reload() { D.states = await api(`/api/${stage}/states`); },
    state: id => D.states[id] || FRESH,
    known: id => KNOWN.includes(D.state(id).status),
    async save(id, patch) { return D.states[id] = await put(`/api/state/${stage}/${id}`, patch); },
    /** Makes the alg at this place of the list the one you use. */
    use: (id, i) => D.save(id, { active_alg: i }),
    due: id => { const s = D.state(id); return !!s.due && s.status !== 'suspended' && s.status !== 'unseen' && new Date(s.due) <= new Date(); },
    /** Every alg of a case, your own last. */
    algs: c => [...c.algs, ...D.state(c.id).custom_algs.map((alg, i) => ({ alg, custom: true, turn: '', last: '', moves: 0, ...D.state(c.id).custom_info?.[i] }))],
    activeIndex: c => Math.min(D.state(c.id).active_alg, D.algs(c).length - 1),
    active: c => D.algs(c)[D.activeIndex(c)],
  };
  return D;
}
export const movesWord = n => `${n} move${n === 1 ? '' : 's'}`;

/** What to practise now, at most `n` of them: what is due, then what you are learning, then what you have not seen, each in the order of the list. */
export function whatsNext(D, list, n = 10) {
  const is = c => D.state(c.id).status;
  return [c => D.due(c.id), c => ['learning', 'shaky'].includes(is(c)), c => is(c) === 'unseen']
    .reduce((out, f) => [...out, ...list.filter(c => !out.includes(c) && f(c))], []).slice(0, n);
}
/** Whether a case is asked once more in this session: a missed one, and a new one that went well but not easily, when `left` others
 *  can come between. The second try of a new case is the short step its schedule asks for. */
export const oncemore = (rating, fresh, left) => rating === 1 || fresh && rating < 4 && left > 0;
/** A case for which that holds comes back after three others, or at the end of a shorter queue, at most twice in one session.
 *  Puts `item` into `queue` counting from `from`, the next one to be asked; `seen` counts the returns. True when it went in. */
export function comeAgain(queue, item, seen, key, from = 0, gap = 3) {
  if ((seen.get(key) || 0) >= 2) return false;
  seen.set(key, (seen.get(key) || 0) + 1);
  queue.splice(Math.min(from + gap, queue.length), 0, item);
  return true;
}
/** How far a case is on the way to known, or '' (app/queue.py `held` and `graduates`). */
export function heldText(st) {
  const n = st.telemetry?.held?.days?.length || 0;
  if (!n || !['learning', 'shaky'].includes(st.status)) return '';
  return n < 3 ? `Right on the first try on ${n} of the 3 days it needs to count as known.` : 'Right on the first try on three days. It counts as known once its reviews are a week apart.';
}
/** The middle one of the last ten times for doing the alg, or null before there are three. */
export function usualMs(st) {
  const t = (st.telemetry?.exec_ms || []).slice(-10).sort((a, b) => a - b), n = t.length;
  return n < 3 ? null : (t[(n - 1) >> 1] + t[n >> 1]) / 2;
}
/** The cases you know that take you longest for each move, slowest first: [id, ms]. Empty until five cases have a usual time. */
export function slowest(D, n = 8) {
  const all = D.cases.filter(c => D.state(c.id).status !== 'suspended').map(c => [c.id, usualMs(D.state(c.id)), Math.max(1, D.active(c).moves || D.active(c).alg.split(' ').length)]).filter(x => x[1]);
  return all.length < 5 ? [] : all.sort((a, b) => b[1] / b[2] - a[1] / a[2]).slice(0, Math.min(n, Math.ceil(all.length / 2))).map(x => [x[0], x[1]]);
}
/** When a case comes back, from the date the review gave it. */
export function comesBack(due, now = new Date()) {
  const d = new Date(due), mins = Math.round((d - now) / 60000), midnight = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), days = Math.round((midnight(d) - midnight(now)) / 86400000);
  if (mins <= 0) return 'now';
  if (mins < 60) return `in ${mins} minute${mins === 1 ? '' : 's'}`;
  return days === 0 ? 'later today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}
/** An alg as the player shows it: from the picture of the case, so with the turn before it and the one at the end. */
export const wholeAlg = a => [a.turn, a.alg, a.last].filter(Boolean).join(' ');
