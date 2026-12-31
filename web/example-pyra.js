// Two whole Pyraminx solves. Each shows one good principle, and the habit it replaces on the same puzzle.
// Hold yellow at the bottom and green in front to scramble. tests/test_examples_pyra.py plays every step, every habit and every claim.
// A step: t, alg, p. `habit` has p, alg and `over`: how many steps its moves replace. The page counts the moves, so no text gives them.
const solve = (scramble, steps) => { let so = scramble; return steps.map(s => { const step = { ...s, setup: so }; so += ` ${s.alg}`; return step; }); };
const ex = (id, title, about, rule, scramble, steps) => ({ id, event: 'pyra', title, about, rule, scramble, steps: solve(scramble, steps) });

export const SOLVES = [
  ex('exp-stuck', 'Let a stuck edge wait', 'A whole first solve. One edge sits in the wrong place, and you need not go and get it.', 'First put in the edge that is ready. The stuck one comes out on the way.', "U' B U L U R' B' R' U' B' U' l' b'", [
    { t: 'The tips', alg: 'l b', p: 'The left tip and the back tip do not match the corners under them. Turn each of the two until it does.' },
    { t: 'Three corners', alg: "L' R' B", p: 'The top corner has no yellow, so it stays at the top. Turn the left, the right and the back corner until each shows yellow at the bottom. The green and yellow edge in front is then already home.' },
    { t: 'The red edge first', alg: "y' L' U L", p: 'Turn the whole puzzle so that red is in front. At the bottom in front is the blue and yellow edge, with yellow facing you. It is stuck, because red belongs there. The red and yellow edge is at the top right, with red facing you, so it is ready. The left corner opens the way, and the edge goes in. The blue one comes up to the top.',
      habit: { over: 2, alg: "y' R U' R' y' U' L' U L y U L' U L", p: 'Taking the stuck edge out first. Those turns put no edge home, and both edges are still to do.' } },
    { t: 'The blue edge', alg: "y' R U' R'", p: 'Turn the whole puzzle so that blue is in front. The blue and yellow edge is at the top left, with blue facing you. This time the right corner opens the way. The yellow side is done.' },
    { t: 'The last three edges', alg: "y' R' U' L' U L R U", p: 'In front and on the left side there is a bar: the edge left of the top corner has the same colour as the corner. On the right side there is none. This case is called Lefty Bars. Turn the whole puzzle so that the side without a bar is on your left, and green is in front again. Do the one alg for the last three edges. Then one turn of the top corner finishes.' },
  ]),
  ex('exp-v', 'The V, and then one alg', 'A faster solve: the V, and then the last four edges in one alg.', 'Do not finish the layer. Its last edge goes in together with the three at the top.', "B L' R' B' U' L R' B' U L' R' l' u'", [
    { t: 'The tips', alg: 'u l', p: 'The top tip and the left tip do not match their corners. A tip can be turned at any time, so these two do not change your plan.' },
    { t: 'The V', alg: "U' B' L B'", p: 'Plan all of this before you start, and follow the green and yellow edge while you plan. It starts at the top left. It ends at the top right, with yellow facing you, and the open place is in front. The other two yellow edges are home at the back, and yellow is down on all three lower corners.' },
    { t: 'The last four edges', alg: "R' L R L' U", p: 'In front: yellow on the right, a red bar on the left and blue at the bottom. On the right side, a green bar at the far end. This is Sledge. The alg does not turn the top, so you know before you start that the top corner still needs its turn at the end.',
      habit: { over: 1, alg: "U R U' R' L R U R' U' L' U", p: 'Putting the last edge of the layer in by itself, and then solving the last three edges. That is a second alg and another stop to look, on a puzzle that one alg would have finished.' } },
  ]),
];
