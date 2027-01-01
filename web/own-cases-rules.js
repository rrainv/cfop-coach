// Reading many cases from lines of text. No page and no server here, so it can be tested alone.
/** "name: alg" on each line; "group:" alone begins a group. Gives { cases: [{ name, group, algs }], odd: [numbers of lines that are neither] }. */
export function readMany(text) {
  const cases = new Map(), odd = []; let group = '';
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim(); if (!line) return;
    const at = line.search(/[:\t]/), name = at < 0 ? '' : line.slice(0, at).trim(), alg = at < 0 ? '' : line.slice(at + 1).trim();
    if (!name) return odd.push(i + 1);
    if (!alg) { group = name; return; }
    const key = `${group}\n${name}`; if (!cases.has(key)) cases.set(key, { name, group, algs: [] });
    cases.get(key).algs.push(alg);
  });
  return { cases: [...cases.values()], odd };
}
/** The other way round: cases as lines, to be corrected. */
export const linesOf = cases => { let group = ''; return cases.flatMap(c => { const head = c.group && c.group !== group ? [`${group = c.group}:`] : []; return [...head, ...(c.algs || []).map(a => `${c.name}: ${a}`)]; }).join('\n'); };
