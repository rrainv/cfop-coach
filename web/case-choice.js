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
/** What was kept for a list of cases: { ids: the ones that take part or null for all, how, left }. */
export function choiceOf(store, key) {
  let x = {}; try { x = JSON.parse(store.getItem(`cases:${key}`) || '{}') || {}; } catch { /* nothing usable */ }
  return { ids: Array.isArray(x.ids) && x.ids.length ? x.ids.map(String) : null, how: often(x.how), left: Array.isArray(x.left) ? x.left.map(String) : [] };
}
export const keepChoice = (store, key, x) => store.setItem(`cases:${key}`, JSON.stringify(x));
/** Takes the next case out of the ones chosen, and remembers the round. */
export function take(store, key, all, last = null, rnd = Math.random) {
  const c = choiceOf(store, key), mine = c.ids ? all.filter(x => c.ids.includes(x.id)) : all, list = mine.length ? mine : all, got = nextCase(list, { ...c, last }, rnd);
  if (c.how === 'once') keepChoice(store, key, { ...c, left: got.left });
  return { ...got, of: list.length, how: c.how };
}
