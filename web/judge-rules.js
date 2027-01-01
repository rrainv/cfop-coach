// Judging at a competition: what a finished cube is worth, and what to do when something happens. After the WCA Regulations of
// 2 January 2027, in our own words; the number of the rule stands with each. No page code; tests/test_judge.py runs it.

export const LIMIT = 45, ROUND = 10;
const near = a => ((a + 180) % 360 + 360) % 360 - 180;
/** Three layers of one direction, each turned by so many degrees. Two neighbours more than 45 degrees apart are one move (10e1, 10f1). */
export const movesLeft = ([a, b, c]) => [[a, b], [b, c]].filter(([x, y]) => Math.abs(near(x - y)) > LIMIT).length;
/** 10e2 to 10e4. */
export const worth = moves => moves === 0 ? 'ok' : moves === 1 ? '+2' : 'DNF';
export const SAY = { ok: 'No penalty', '+2': '+2 seconds', DNF: 'DNF' };

const pick = (xs, rnd) => xs[Math.floor(rnd() * xs.length)], sign = rnd => rnd() < .5 ? 1 : -1;
const small = rnd => Math.round(12 + rnd() * 24), big = rnd => Math.round(54 + rnd() * 28);      // nobody can tell 44 from 46 degrees by eye
/** The kinds of finished cubes, each with the answer worked out from the angles: {axis, angles, moves (turns done before), why}. */
const KINDS = {
  little: rnd => ({ angles: [0, 0, sign(rnd) * small(rnd)], why: 'The layer is less than 45 degrees off, so the cube counts as solved.' }),
  straight: () => ({ angles: [0, 0, 0], why: 'Every layer is in line, and every side has one colour.' }),
  both: rnd => ({ angles: [sign(rnd) * small(rnd), 0, sign(rnd) * small(rnd)], why: 'Two layers are off, but each by less than 45 degrees. Nothing is left to do.' }),
  far: rnd => ({ angles: [0, 0, sign(rnd) * big(rnd)], why: 'The layer is more than 45 degrees off. That is one move still to do.' }),
  quarter: rnd => ({ angles: [0, 0, sign(rnd) * 90], why: 'One turn is missing. It makes no difference whether the layer stands between two places or a whole turn away.' }),
  half: () => ({ angles: [0, 0, 180], why: 'A half turn is one move as well.' }),
  mixed: rnd => ({ angles: [sign(rnd) * small(rnd), 0, sign(rnd) * big(rnd)], why: 'Only one of the two layers is more than 45 degrees off, so one move is left.' }),
  two: rnd => ({ angles: [-big(rnd), 0, big(rnd)], why: 'Two layers are more than 45 degrees off. That is two moves, and more than one is a DNF.' }),
  slice: rnd => ({ angles: [0, sign(rnd) * big(rnd), 0], why: 'The middle layer is off against both of its neighbours. Each of them counts, so that is two moves.' }),
  turns: rnd => ({ angles: [0, 0, 0], turns: pick(["U R'", "R U", "F' U", "R F2"], rnd), why: 'Two turns on different sides are missing. More than one move is a DNF.' }),
};
export function cube(kind, rnd = Math.random) {
  const k = KINDS[kind](rnd), axis = kind === 'turns' ? 1 : pick([0, 1, 2], rnd), left = k.turns ? k.turns.split(' ').length : movesLeft(k.angles);
  return { kind, axis, ...k, left, right: worth(left), rule: '10e, 10f' };
}

/** [what happens, [answers, the right one first], why, rule] */
export const CASES = [
  ['The solve begins when your stopwatch shows exactly 15.00 seconds of inspection.', ['+2 seconds', 'No penalty', 'DNF'], 'The competitor has less than 15 seconds. From 15.00 it is +2.', 'A4d1'],
  ['The solve begins after 14.90 seconds of inspection.', ['No penalty', '+2 seconds', 'DNF'], 'Under 15 seconds all is well, however close it was.', 'A3a1'],
  ['The solve begins after 17.20 seconds of inspection.', ['DNF', '+2 seconds', '+4 seconds'], 'From 17.00 on the attempt does not count.', 'A4d2'],
  ['When do you call out during inspection?', ['At 8 and at 12 seconds', 'At 10 and at 15 seconds', 'Only at 15 seconds'], 'You say "8 seconds" and "12 seconds". These two calls are part of your job.', 'A3b3, A3b4'],
  ['The competitor starts the timer with the fingers of both hands. The thumbs are in the air.', ['+2 seconds', 'No penalty', 'DNF'], 'Since 2 January 2027 the fingers lie on the large pads and the thumbs on the small ones.', 'A4b'],
  ['One arm touches the cube while the competitor starts the timer.', ['+2 seconds', 'No penalty', 'DNF'], 'There may be no contact with the puzzle when the solve starts.', 'A4b1'],
  ['At the end of inspection the cube is put down with one edge on the timer.', ['+2 seconds', 'No penalty', 'DNF'], 'The puzzle has to lie on the mat and may not rest on the timer.', 'A3d'],
  ['During inspection the competitor turns the top by a quarter and turns it back.', ['DNF', '+2 seconds', 'No penalty'], 'No moves during inspection, not even ones that are undone.', 'A3c1'],
  ['The cover comes off and the top layer is a little out of line. The competitor straightens it before the solve.', ['No penalty', '+2 seconds', 'DNF'], 'Lining up the layers is allowed as long as it makes no move, that is, within 45 degrees.', 'A3c2'],
  ['A friend calls out "check the last pair" and the competitor asks back "which one?" during the solve.', ['DNF', '+2 seconds', 'No penalty'], 'During the attempt the competitor speaks only with the judge or the delegate. The delegate can let the result stand if it brought no advantage.', 'A5a'],
  ['The competitor stops the timer with one hand. The other still lies on the table.', ['+2 seconds', 'No penalty', 'DNF'], 'It takes both hands, flat on the pads, palms down.', 'A6d'],
  ['The competitor still holds the solved cube while the timer stops, and makes no turn after that.', ['+2 seconds', 'DNF', 'No penalty'], 'The cube has to be let go before the timer stops.', 'A6c'],
  ['The timer has stopped with the top 60 degrees off. The competitor pushes it into place before you have looked.', ['DNF', '+2 seconds', 'No penalty'], 'That is a move after the end of the solve.', 'A6e1'],
  ['The timer has stopped. The competitor lifts the cube to show it to you and turns nothing.', ['+2 seconds', 'DNF', 'No penalty'], 'Nobody touches the cube until you have judged it. A very short touch can be forgiven.', 'A6e2'],
  ['The cube lies there with one layer clearly off, and you are not sure how far. What do you do?', ['Leave it as it is and call the delegate', 'Turn it a little to find out', 'Ask the competitor to straighten it'], 'Nobody may touch it before the decision. The delegate decides.', 'A6g, A6h'],
  ['The timer stopped at 0.03 seconds, right after the start.', ['An extra attempt', 'DNF', 'The time counts'], 'Under 0.06 seconds the timer is to blame as a rule. If it was done on purpose, there is no new attempt.', 'A6b1'],
  ['The timer stopped at 4.20 seconds because a hand fell on it. The cube is not solved.', ['DNF', 'An extra attempt', '+2 seconds'], 'From 0.06 seconds on, stopping it is up to the competitor.', 'A6b2'],
  ['The timer shows 12.678. What do you write?', ['12.67', '12.68', '12.7'], 'Results have two decimals, and the third is cut off, not rounded. Writing all three is allowed too.', 'A7b2, 9f'],
  ['The timer shows 20.00. Inspection took 16 seconds, and at the end one layer is 60 degrees off. What is the result?', ['24.00', '22.00', 'DNF'], 'Two different penalties add up. You write 20.00 + 4 = 24.00.', 'A7b4'],
  ['The competitor resets the timer before you have written down the time. You still know it by heart.', ['DNF', 'You write it from memory', 'An extra attempt'], 'A time may not be written from memory or from a video.', 'A6f1'],
  ['An edge lies beside the cube when the timer stops. The rest is solved.', ['DNF', '+2 seconds', 'No penalty'], 'A loose piece with more than one colour means the cube is not solved.', '5b5d'],
  ['One centre cap has come off. The rest is solved.', ['No penalty', '+2 seconds', 'DNF'], 'One loose part with a single colour is forgiven.', '5b5b'],
  ['One corner is twisted in its place. The rest is solved.', ['DNF', '+2 seconds', 'No penalty'], 'A twisted corner is not solved. The competitor could have turned it back during the solve.', '5b5'],
  ['The time limit is 10 minutes, and the timer reaches it in the middle of the solve.', ['You stop the solve, and it is a DNF', 'The competitor may finish', '+2 seconds'], 'You end it at once. Only multi-blind is scored when time runs out.', 'A1a4'],
  ['You have written the result. Who signs, and in what order?', ['First you, then the competitor', 'First the competitor, then you', 'Only the competitor'], 'The competitor checks what you wrote and signed, and then signs as well. That ends the attempt.', 'A7b, A7c'],
];
const shuffle = (xs, rnd) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** One round of `part` 'cubes' or 'rules'. A question: { cube } or { text }, options, right, why, rule. */
export function deal(part, rnd = Math.random) {
  if (part === 'rules') return shuffle(CASES, rnd).slice(0, ROUND).map(([text, options, why, rule]) => ({ text, options: shuffle(options, rnd), right: options[0], why, rule }));
  return shuffle(Object.keys(KINDS), rnd).map(kind => { const c = cube(kind, rnd); return { cube: c, options: Object.values(SAY), right: SAY[c.right], why: c.why, rule: c.rule }; });
}
