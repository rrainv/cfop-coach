// The order in which the quick check shows the cases.
/** 2-look first, then the rest shape by shape. After three misses in a row the rest of that shape is left out. */
export function checkOrder(presets) {
  const pick = id => presets.find(p => p.id === id).cases, seen = new Set();
  return [pick('oll-2look'), pick('pll-2look'), ...['pll-j', 'pll-r', 'pll-a', 'pll-n', 'pll-g', 'pll-full'].map(pick), ...presets.filter(p => p.kind === 'shape').map(p => p.cases)]
    .map(group => group.filter(k => !seen.has(k) && seen.add(k))).filter(g => g.length);
}
