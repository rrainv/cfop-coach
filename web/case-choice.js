// Which case comes next when cases are practised at random: how often each one comes, and which ones take part. Pure functions,
// used by the timer, the recognition quiz and the practice pages.
export const OFTEN = [['real', 'As often as in a solve'], ['equal', 'All equally often'], ['once', 'Each one once, then again']];
export const often = v => OFTEN.some(x => x[0] === v) ? v : 'real';

/** The next case and what is left of the round. `list`: [{ id, weight }], `left`: the ids a round of "each one once" still has. */
export function nextCase(list, { how = 'real', left = [], last = null } = {}, rnd = Math.random) {
  if (!list.length) return { id: null, left: [] };
  const other = l => { const free = l.filter(x => x.id !== last); return free.length ? free : l; };
  if (how === 'once') {
    const still = list.filter(x => left.includes(x.id)), round = still.length ? still : list, from = other(round), id = from[Math.floor(rnd() * from.length)].id;
    return { id, left: round.filter(x => x.id !== id).map(x => x.id) };
  }
  if (how === 'equal') { const from = other(list); return { id: from[Math.floor(rnd() * from.length)].id, left: [] }; }
  const sum = list.reduce((s, x) => s + (x.weight || 1), 0); let at = rnd() * sum;           // real odds: the same case may well come twice
  for (const x of list) if ((at -= x.weight || 1) < 0) return { id: x.id, left: [] };
  return { id: list.at(-1).id, left: [] };
}
/** When nothing is due and you have not chosen another way: mostly what you have started, those you are still learning more often, and now
 *  and then the next new case of `order`. New ones come quicker while you are learning fewer than three.
 *  `list`: [{ id, status }] without the one just done, `order`: ids of the study plan, `passed`: new ones you skipped. null when nothing is left. */
export function onward(list, { order = [], passed = new Set() } = {}, rnd = Math.random) {
  const open = list.filter(x => x.status !== 'suspended'), begun = open.filter(x => x.status !== 'unseen'), learning = begun.filter(x => ['learning', 'shaky'].includes(x.status));
  if (open.some(x => x.status === 'unseen') && !open.some(x => x.status === 'unseen' && !passed.has(x.id))) passed.clear();          // every new one skipped: the round starts again
  const at = new Map(order.map((id, i) => [String(id), i])), place = x => at.get(String(x.id)) ?? order.length;
  const unseen = open.filter(x => x.status === 'unseen'), fresh = unseen.filter(x => !passed.has(x.id)).sort((a, b) => place(a) - place(b))[0];
  if (fresh && (!begun.length || rnd() < (learning.length < 3 ? 1 / 3 : 1 / 8))) return fresh.id;
  const many = begun.flatMap(x => learning.includes(x) ? [x, x, x] : [x]);
  return many.length ? many[Math.floor(rnd() * many.length)].id : null;
}
/** The next case of a set: one that is due, or `onward`. The case just done comes again only where there is no other. `due` and `status` take an id. */
export function comesNext(list, { due, status, last = null, order = [], passed }, rnd = Math.random) {
  const free = list.filter(c => c !== last), waiting = free.filter(c => due(c.id));
  if (waiting.length) return waiting[Math.floor(rnd() * waiting.length)];
  const id = onward(free.map(c => ({ id: c.id, status: status(c.id) })), { order, passed }, rnd);
  return free.find(c => c.id === id) || free[0] || list[0];
}
/** For a quiz that asks at random: what you missed is asked again after `others` other cases. `next(list, last)` gives a case, `judged(case, ok)` takes the answer. */
export function comeback(others = 3, rnd = Math.random) {
  const missed = new Map();                                                // case: how many others still come first
  return {
    next(list, last = null) {
      const free = list.filter(x => x !== last), calm = free.filter(x => !missed.has(x));
      const back = free.find(x => missed.get(x) <= 0), from = calm.length ? calm : free.length ? free : list, x = back ?? from[Math.floor(rnd() * from.length)];
      missed.delete(x); missed.forEach((n, y) => missed.set(y, n - 1));
      return x;
    },
    judged(x, ok) { if (ok) missed.delete(x); else missed.set(x, others); },
  };
}
/** What was kept for a list of cases: { ids: the ones that take part or null for all, how, left }. */
export function choiceOf(store, key) {
  let x = {}; try { x = JSON.parse(store.getItem(`cases:${key}`) || '{}') || {}; } catch { /* nothing usable */ }
  return { ids: Array.isArray(x.ids) && x.ids.length ? x.ids.map(String) : null, how: often(x.how), left: Array.isArray(x.left) ? x.left.map(String) : [] };
}
export const keepChoice = (store, key, x) => store.setItem(`cases:${key}`, JSON.stringify(x));
const partOf = (c, all) => { const mine = c.ids ? all.filter(x => c.ids.includes(x.id)) : all; return mine.length ? mine : all; };
/** The next of the chosen cases. A round counts a case only when it was solved (`solved` below), not when it was shown. */
export function take(store, key, all, last = null, rnd = Math.random) {
  const c = choiceOf(store, key), list = partOf(c, all);
  return { ...nextCase(list, { ...c, last }, rnd), of: list.length, how: c.how };
}
/** Takes a solved case out of the round. */
export function solved(store, key, all, id) {
  const c = choiceOf(store, key); if (c.how !== 'once') return;
  const list = partOf(c, all), still = list.filter(x => c.left.includes(x.id)), left = (still.length ? still : list).map(x => x.id);
  if (left.includes(String(id))) keepChoice(store, key, { ...c, left: left.filter(x => x !== String(id)) });
}
