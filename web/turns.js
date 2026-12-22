// Small rules with no page attached: top turns relative to a picture, and where a dragged case lands.
const TURNS = ['', 'U', 'U2', "U'"];
// the turn to make from the picture drawn for `shown`, before an alg that needs `wanted` after the setup
export const turnFrom = (shown, wanted) => TURNS[(TURNS.indexOf(wanted || '') - TURNS.indexOf(shown || '') + 4) % 4];
export const setupAt = (setup, turn) => turn ? `${setup} ${turn}` : setup;

// stages with `key` taken out and put into stage n at the row it was dropped on (`over`), or at the end.
// Dragged downwards within a stage it goes after that row, upwards before it.
export function dropCase(plan, key, n, over) {
  const stages = plan.map(s => ({ ...s, cases: [...s.cases] }));
  const from = stages.findIndex(s => s.cases.includes(key)), had = stages[from]?.cases.indexOf(key);
  const overAt = over ? stages[n].cases.indexOf(over) : -1;
  if (from >= 0) stages[from].cases.splice(had, 1);
  let at = over ? stages[n].cases.indexOf(over) : stages[n].cases.length;
  if (from === n && overAt > had) at++;
  stages[n].cases.splice(at, 0, key);
  return stages;
}
