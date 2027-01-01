// Timed solves on the cube on the screen: the keys, what counts as a turn, and when it is solved. No page code.
import { solved, apply, turn, isSolved } from './cube3d.js';
import { moveOf } from './turner.js';

/** These solves are a session of their own, and count in nothing that says how fast you are with a real cube. */
export const SCREEN = 'on-screen cube';

/** Whether the 3x3 timer shows the cube on the screen. Choosing its session, from any page, means the same. */
export function screenAsked(S) {
  if (S.timerSession?.['3x3'] === SCREEN) { delete S.timerSession['3x3']; S.screen = true; }
  return !!S.screen;
}

const OTHER = { M: 'M', E: 'E', S: 'S', X: 'x', Y: 'y', Z: 'z' };
/** The move a key stands for: R L U D F B M E S turn that part, X Y Z the whole cube, with Shift the other way. */
export function keyMove(e) {
  const face = moveOf(e); if (face) return face;
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const typed = String(e.key || '').toUpperCase(), letter = /^[A-Z]$/.test(typed) ? typed : /^Key([A-Z])$/.exec(e.code || '')?.[1];
  return Object.hasOwn(OTHER, letter || '') ? OTHER[letter] + (e.shiftKey ? "'" : '') : null;
}
export const isRotation = m => /^[xyz]/.test(m);

/** A solve from `scramble`, written for white on top and green in front. turn(m) answers whether the cube is solved now, in any hold. */
export function createSolve(scramble) {
  let state = apply(solved(), `z2 ${scramble}`);             // the player holds yellow up
  const moves = [];
  return {
    turn(m) { state = turn(state, m); moves.push(m); return isSolved(state); },
    get state() { return state; }, get moves() { return moves; },
    get turns() { return moves.filter(m => !isRotation(m)).length; },
  };
}
/** The penalty for this many seconds of inspection, as the timer counts it. */
export const penaltyOf = seconds => seconds > 17 ? 'DNF' : seconds > 15 ? '+2' : '';
export const perSecond = (turns, ms) => ms > 0 ? (turns / ms * 1000).toFixed(2) : '0.00';
