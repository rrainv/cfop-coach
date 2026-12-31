// Two whole 2x2 solves. Each shows one good principle, and the habit it replaces on the same cube.
// Hold yellow on top and green in front to scramble. tests/test_examples_two.py plays every step and every habit.
// A step: t, alg, p. `habit` has p, alg and `over`: how many steps its moves replace. The page counts the moves, so no text gives them.
const solve = (scramble, steps) => { let so = scramble; return steps.map(s => { const step = { ...s, setup: so }; so += ` ${s.alg}`; return step; }); };
const ex = (id, title, about, rule, scramble, steps) => ({ id, event: 'two', title, about, rule, scramble, steps: solve(scramble, steps) });

export const SOLVES = [
  ex('ex2-colour', 'Start with the quickest side', 'A whole Ortega solve: one side, the top, then both layers. The first side does not have to be white.', 'Look at every colour before you choose the side.', "R U R2 U F U2 R2 F' R' U F2", [
    { t: 'The yellow side', alg: "U' R' x2", p: 'Two yellow stickers are already side by side on top, at the back. Turn the top, then the right side, and the whole top is yellow. Turn the cube over, so that yellow is at the bottom.',
      habit: { over: 3, alg: "U2 R2 U R' U2 F R' F' R U R U' R' U2 R2 U' F2 U2 R2 U' F2 U", p: 'Starting with white every time. The white side takes twice as many turns as the yellow one, and then the top and both layers still have to be done.' } },
    { t: 'The top: U', alg: "U2 F R U R' U' F'", p: 'White belongs on top now. Turn the top twice, so that the two white corners on top are at the right. The front then shows no white: this is the U.' },
    { t: 'Both layers', alg: "R U' R F2 R' U R' U", p: 'The front has two green stickers next to each other in the upper row: a bar. The lower layer has no bar on any side. The bar is already on top and in front, so start the alg at once. Turn the top at the end.' },
  ]),
  ex('ex2-bar', 'A side is enough', 'A whole EG-1 solve: one side, then one alg. The corners of the side do not all have to match.', 'Do not spend turns on matching the side. Read where its bar is.', "R2 F' R' F2 R2 F' R U R U' F'", [
    { t: 'The white side', alg: "R2 F'", p: "R2 brings two white corners together at the back of the bottom, and their blue sides match. F' brings the other two. The side is short enough to plan in inspection, together with the bar it leaves at the back.",
      habit: { over: 2, alg: "R U2 F2 R' F U R2 F' U' R2 F' R2 U F R2 U'", p: "Building a whole white layer, with every neighbour matching, so that a CLL alg fits. The layer takes much longer to build than the side, and there is still an alg to do after it." } },
    { t: 'The rest: Pi 4', alg: "U F' R U' R' U F' U2 F' U", p: 'The lower row has a bar at the back only, so this is EG-1. Turn the top until the front shows one yellow sticker, at the right end. Then the right side has two equal colours in the upper row. One alg solves both layers, and a turn of the top finishes.' },
  ]),
];
