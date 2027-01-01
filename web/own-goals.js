// What an alg of a case you made has to leave done, for each puzzle (pipeline/own_cases.py and own_puzzles.py check it), and words and samples for the form.
/** For each event: [key, words, more about it, what to do in practice]. */
const SOLVED = ['solved', 'The whole puzzle', 'Only a turn of the top may be left.', 'One alg solves the puzzle.'];
const BIG = [SOLVED, ['top', 'The first layers and a yellow top', 'For algs like OLL parity.', 'Make the top yellow with one alg.'], ['edges', 'All centres and edges', 'For algs that join the last edges.', 'Finish the edges with one alg.'], ['centres', 'All centres', 'For algs that finish the last two centres.', 'Finish the centres with one alg.']];
export const GOALS_OF = {
  333: [['solved', 'The whole cube', 'Only a turn of the top may be left.'], ['top', 'The first two layers and a yellow top', 'For algs like OLL.'],
    ['f2l', 'The first two layers', 'For pairs.'],
    ['pair', 'The cross and the front right pair', 'The other pairs may still be open, or come apart.'], ['cmll', 'Both Roux blocks and the top corners', 'For algs like CMLL.'], ['blocks', 'Both Roux blocks', 'The top and the middle slice may be anything.']],
  two: [SOLVED, ['top', 'A white bottom and a yellow top', 'The sides of both layers may still be wrong.', 'Make the top yellow with one alg, and keep the bottom white.'], ['layer', 'The first layer', 'The top may be anything.', 'Finish the white layer with one alg.']],
  four: BIG, five: BIG, six: BIG, seven: BIG,
  pyra: [SOLVED, ['layer', 'The yellow layer', 'The top may be anything.', 'Finish the yellow layer with one alg.'], ['turn', 'Everything but the three bottom edges', 'For algs that turn the lower corners and keep the top.', 'Turn the lower corners right with one alg, and keep the top.']],
  skewb: [['solved', 'The whole puzzle', 'Every centre and every corner.', SOLVED[3]], ['corners', 'All eight corners', 'The centres may be anything.', 'Bring all eight corners right with one alg.']],
  mega: [SOLVED, ['top', 'Everything below, and a grey top', 'The pieces of the top may still trade places.', 'Turn the whole top grey side up with one alg.'], ['edges', 'Everything below, and five grey edges on top', 'The corners of the top may be anything.', 'Turn the five edges grey side up with one alg.'],
    ['below', 'Everything below the top', 'For pairs.', 'Finish everything below the top with one alg.']],
  sq: [SOLVED, ['corners', 'The corners of both layers', 'Each layer has its colour. Its edges may still trade places.', 'Bring the corners of both layers home with one alg.'], ['colours', 'Yellow on top, white at the bottom', 'The pieces of each layer may still trade places.', 'Bring all yellow pieces to the top with one alg.'],
    ['shape', 'Two square layers', 'Colours do not matter.', 'Make both layers square with one alg.']],
  fto: [SOLVED, ['below', 'Everything below the top', 'For the last bottom triple.', 'Finish everything below the top with one alg.'], ['centres', 'All centres', 'The top and the last bottom triple may be anything.', 'Finish the last centres with one alg.']],
};
export const taskOf = (event, c) => GOALS_OF[event].find(g => g[0] === c.goal)?.[3] || '';
/** Algs for the empty fields of the form: one, and a few lines for several at once. */
const SAMPLE = { 333: "R U R' U R U2 R'", two: "R U R' U R U2 R'", four: "2R2 U2 2R2 Uw2 2R2 Uw2", five: "Rw U2 Rw'", six: "3Rw U2 3Rw'", seven: "3Rw U2 3Rw'", pyra: "R' L R L' U L' U' L", skewb: "R' L R L'", mega: "R U R' U R U2' R'", sq: '1,0 / -1,-1 / 0,1', fto: "R U R' U'" };
export const sampleOf = event => SAMPLE[event];
export const linesSample = event => event === '333' ? "Front pair:\nThree move: U R U' R'\nThree move: R' F R F'" : `My group:\nFirst case: ${SAMPLE[event]}`;
/** Your own cases as one more set at the end of a library, for as long as there are any. */
export const OWN_SET = ['own', 'Your own cases', 'Cases you made yourself.'];
export function markOwn(sets, cases) {
  const at = sets.findIndex(s => s[0] === 'own'), some = cases.some(c => c.set === 'own');
  if (some && at < 0) sets.push(OWN_SET); else if (!some && at >= 0) sets.splice(at, 1);
}
/** The same for the choices of a quiz. One case alone is no question. */
export const quizGroup = D => { const list = D.cases.filter(c => c.set === 'own'); return list.length > 1 ? [['own', OWN_SET[1], list]] : []; };
/** The set of the library a case is drawn like. */
export const likeOf = c => c.like || c.set;
