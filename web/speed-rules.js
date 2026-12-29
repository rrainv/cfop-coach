// The rules of a speed round, without page code, so tests/test_speed_round.py can run them.
import { middle } from './coach-notes.js';

export const SLOW_TRIES = 2, FAST_TRIES = 5, OWN_TRIES = 4, OTHERS = 3;
const TIMED = 10, ENOUGH_DRILLS = 5, ENOUGH_WORKED = 2;
const usualTurn = state => (state?.telemetry?.exec_ms || []).slice(-TIMED);

/** Up to three other cases of the stage that you know, the slowest to turn first. Cases still being learned only fill the gap. */
export function pickOthers(stage, id, ids, states) {
  const speed = x => { const t = usualTurn(states[`${stage}:${x}`]); return t.length ? middle(t) : -1; };       // untimed ones last
  const having = wanted => ids.map(String).filter(x => x !== String(id) && wanted.includes(states[`${stage}:${x}`]?.status))
    .sort((a, b) => speed(b) - speed(a));
  return [...having(['comfortable', 'mastered']), ...having(['learning', 'shaky'])].slice(0, OTHERS);
}

/** The timed part: the case four times and each of the others once, shuffled. It never opens with the case itself. */
export function dealSpeed(id, others, rnd = Math.random) {
  const all = [...Array(OWN_TRIES).fill(String(id)), ...others.map(String)];
  for (;;) {
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    if (!others.length || all[0] !== String(id)) return [...all];
  }
}

/** What the tries of the case itself showed. `tries` = [{ok, ms}], `drills` = the turning times of normal drills. */
export function speedSummary(tries, drills = []) {
  const good = tries.filter(t => t.ok), recent = drills.slice(-TIMED);
  return {
    tries: tries.length, worked: good.length, wrong: tries.length - good.length,
    ms: good.length >= ENOUGH_WORKED ? Math.round(middle(good.map(t => t.ms))) : null,
    usual: recent.length >= ENOUGH_DRILLS ? middle(recent) : null,
  };
}
