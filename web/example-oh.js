// Two whole solves with one hand, the cube in the left hand. Each shows one good principle, and the habit it replaces on the same cube.
// Hold yellow on top and green in front to scramble. tests/test_examples_oh.py plays every step and every habit.
// The steps and habits are written as in example-text.js. The OLL and PLL algs are the first ones of the one-handed library.
const solve = (scramble, steps) => { let so = scramble; return steps.map(s => { const step = { ...s, setup: so }; so += ` ${s.alg}`; return step; }); };
const ex = (id, title, about, rule, scramble, steps) => ({ id, event: 'oh', title, about, rule, scramble, steps: solve(scramble, steps) });

export const SOLVES = [
  ex('exo-turn', 'Bring the slot to R', 'A first solve in the left hand, with no new method. A slot behind the palm comes over to the right.', 'R and U are the easy turns. Turn the whole cube so that they can do the work.', "U' F' R' U2 D' L B R2 F' U2 D' L R B2 F U2 D' B' L2 U", [
    { t: 'The white cross', alg: "R D' R' D2 R'", shows: 'cross', p: 'White goes to the bottom. This cross turns only the right side and the bottom. Plan all of it before the first turn.' },
    { t: 'Green and orange', alg: "R U' R'", solves: 'GO', p: 'Both pieces are on top, near the front. The slot is at the front right, the best place for the left hand.' },
    { t: 'Blue and orange', alg: "U2 R' U' R U R' U2 R", solves: 'BO', p: 'Both pieces are on top. The slot is at the back right, and R and U reach it as well.' },
    { t: 'Blue and red', alg: "y R' U2 R U R' U2 R", solves: 'BR', p: 'This pair belongs at the back left, behind the palm. One turn of the cube brings that slot to the back right.' },
    { t: 'Green and red', alg: "y2 U' R U R' U R U' R'", solves: 'GR', p: 'The last slot is at the back left again. Turn the cube halfway round, and it is at the front right.',
      habit: { over: 1, alg: "U' L U L' U L U' L'", p: 'Leaving the cube still and using L in place of R. No move is saved, and every second turn is now the side your palm holds.' } },
    { t: 'Yellow on top', alg: "U' R' U' R' F R F' U R", shows: 'oll', p: 'A yellow line from left to right, and two yellow corners at the back. This is OLL 46.' },
    { t: 'The last layer', alg: "U R U' R U R U R U' R' U' R2", shows: 'solved', p: 'The left side is all one colour, a full bar, and three edges go round. This is the Ua perm, with R and U only.' },
  ]),
  ex('exo-left', 'Left slots first', 'For a faster solver with the cube in the left hand. The pairs behind the palm go in early, and the solve ends on the right.', 'Fill the left slots while the right ones are still empty. Then the last two pairs need only R and U.', "F2 B D U' R D' L' R' D2 U' R L F' U2 B2 R' U2 F' D2 L", [
    { t: 'The white cross', alg: "R2 U R2 F2 D' R", shows: 'cross', p: 'The left side and the back are never turned. Look for a pair on the left before you start.' },
    { t: 'Blue and red', alg: "y R' U' R U2 R' U' R", solves: 'BR', p: 'The edge already sits in its slot at the back left, and the corner is on top. Turn the cube so that the slot is at the back right.',
      habit: { over: 4, alg: "U' R2 U' R2 U2 R U' R2 U R U2 R' U R U' R' L2 U' L U2 L' U' L2 U2 L' U2 L U L' U' L", p: 'Filling the two right slots first, because they need only R and U. Then both left slots remain, and they are filled with L, the side your palm holds.' } },
    { t: 'Green and red', alg: "y' R F2 R F2 R'", solves: 'GR', p: 'First turn the cube back to how you began. The edge is then stuck in the back right slot. The right side and the front take both pieces to the front left.' },
    { t: 'Blue and orange', alg: "U2 R2 U' R' U R2", solves: 'BO', p: 'Both pieces are on top, and the slot is at the back right. From here the cube is not turned again.' },
    { t: 'Green and orange', alg: "U2 R U2 R' U R U' R'", solves: 'GO', p: 'Both pieces are on top. The last slot is at the front right, so R and U are all it takes.' },
    { t: 'Yellow on top', alg: "R2 D' R U2 R' D R U2 R", shows: 'oll', p: 'The yellow cross is there, with two yellow corners at the front. At the back, two yellow stickers look like headlights. This is OLL 23.' },
    { t: 'The last layer', alg: "R2 U2 R U2 R2 U2 R2 U2 R U2 R2 U", shows: 'solved', p: 'Every side shows headlights with the opposite colour between them. This is the H perm, with R and U only.' },
  ]),
];
