// Commutators as moves: writes the brackets out, and joins turns that melt together. No page code: tests/test_skills.py runs it.
const AXIS = { R: 0, L: 0, M: 0, r: 0, l: 0, x: 0, U: 1, D: 1, E: 1, u: 1, d: 1, y: 1, F: 2, B: 2, S: 2, f: 2, b: 2, z: 2 };
const undone = moves => [...moves].reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0, -1) : `${m}'`);
/** "[R: [U, R D R']]" as a list of moves, nothing joined yet. */
export function spread(text) {
  let i = 0; const s = text.replace(/[\u2019\u2018]/g, "'");
  const part = () => {                                          // moves and brackets up to a comma, a colon or the end of the bracket
    let out = [];
    while (i < s.length && !',:]'.includes(s[i])) {
      if (s[i] === '[') { i++; out = out.concat(bracket()); } else if (/\s/.test(s[i])) i++; else { const m = /^[^\s,:[\]]+/.exec(s.slice(i))[0]; out.push(m); i += m.length; }
    }
    return out;
  };
  const bracket = () => { const a = part(), sign = s[i++], b = part(); i++; return sign === ':' ? [...a, ...b, ...undone(a)] : [...a, ...b, ...undone(a), ...undone(b)]; };
  return part();
}
/** The same moves with turns of one side next to each other joined. Turns of one direction that do not disturb each other have a fixed order. */
export function tidy(moves) {
  const runs = [];
  for (const m of moves) {
    const [, side, end] = /^(.*?)(2'|2|')?$/.exec(m), n = end === "'" ? 3 : end ? 2 : 1, axis = AXIS[side] ?? side;
    let run = runs.at(-1); if (!run || run.axis !== axis) runs.push(run = { axis, by: {} });
    run.by[side] = ((run.by[side] || 0) + n) % 4; if (!run.by[side]) delete run.by[side];
    if (!Object.keys(run.by).length) runs.pop();
  }
  return runs.flatMap(r => Object.keys(r.by).sort().map(k => k + ['', '', '2', "'"][r.by[k]]));
}
