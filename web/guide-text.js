// What the guides say and show. No page code here: tests/test_guides.py runs every claim on the simulator.
// A step has: t (title), p (text), and for the cube: setup, alg, note. `leaves` is what the alg must achieve.
export const CROSS = "F R U R' U' F'", SUNE = "R U R' U R U2 R'", TPERM = "R U R' U' R' F R2 U' R' U' R U R' F'", EDGES = "R U' R U R U R U' R' U' R2";
export const INSERT = "R U R' U'", TO_RIGHT = "U R U' R' U' F' U F", TO_LEFT = "U' L' U L U F U' F'";

export const GUIDES = [
  { id: 'moves', title: 'How moves are written', about: 'Letters, and what your hands do. Five minutes.', steps: [
    { t: 'A letter turns one side', p: 'R is the right side, a quarter turn clockwise as if you were looking straight at it. Press Play, and drag the cube to look around it.', alg: 'R' },
    { t: 'A mark turns it back', p: "R' (say \"R prime\") is the same side the other way. After R and R' you are where you started.", alg: "R R'" },
    { t: 'A 2 turns it twice', p: 'R2 is a half turn. The direction makes no difference.', alg: 'R2' },
    { t: 'The other sides', p: 'U is up, F is front, L is left, D is down and B is back. Clockwise always means as seen from outside that side, which is why L goes the opposite way to R.', alg: 'U F L D B' },
    { t: 'Small letters take two layers', p: 'r is the right side together with the middle. Algs for OLL use this a lot.', alg: "r U r'" },
    { t: 'M is only the middle', p: 'M turns the layer between left and right, in the direction L goes.', alg: "M' U2 M" },
    { t: 'x, y and z turn the whole cube', p: 'Nothing gets mixed; you just hold it differently.', alg: "x x' y y'" },
    { t: 'Your first trigger', p: "R U R' U' is the most useful four moves in cubing. Do it six times on a solved cube and it is solved again. Do it until you no longer think about the letters.", alg: "R U R' U' R U R' U' R U R' U' R U R' U' R U R' U' R U R' U'", leaves: 'solved' },
  ] },
  { id: 'first-solve', title: 'Your first solve', about: 'The whole cube with four algs for the top. Everything here is part of the fast method too.', steps: [
    { t: '1. A white cross', p: 'Hold yellow on top. Bring the four white edges up around the yellow centre, so it looks like a daisy. If a petal is in the way, turn the top first. Then take one petal at a time: turn the top until its side colour matches the centre below it, and turn that side twice.', setup: 'F2 R2 B2 L2', alg: 'L2 B2 R2 F2', note: 'From the daisy to the cross, with all petals already matched', leaves: 'solved' },
    { t: '2. The white corners', p: "Keep yellow on top. Find a white corner in the top layer and turn the top until it sits above the place it belongs, between its two side colours. Hold that place at the front right and repeat R U R' U' until the corner is in, with white underneath. It takes at most five times. A corner stuck below in the wrong place comes out with the same four moves.", setup: "U R U' R' U R U' R' U R U' R'", alg: "R U R' U' R U R' U' R U R' U'", note: 'This corner needs it three times', leaves: 'solved' },
    { t: '3. The middle edges, to the right', p: 'Find an edge on top without yellow. Turn the top until its side colour matches the centre in front of you. If its other colour, the one on top, belongs on the right, do this.', setup: "F' U' F U R U R' U'", alg: TO_RIGHT, leaves: 'solved' },
    { t: '4. The middle edges, to the left', p: 'The mirror image, for an edge that belongs on the left. If an edge is stuck in the middle layer, put any other edge in its place and it comes out.', setup: "F U F' U' L' U' L U", alg: TO_LEFT, leaves: 'solved' },
    { t: '5. A yellow cross on top', p: 'Look only at the yellow edges on top. A line: hold it left to right and do this once. An L: hold it at the back and left; the first time makes a line, so do it again. Only a dot: do it once and you get an L.', setup: "F U R U' R' F'", alg: CROSS, note: 'From a line', leaves: 'solved' },
    { t: '6. The whole top yellow', p: 'This is the Sune. Count the yellow corners on top. One: hold it at the front left. None: hold the cube so the front left corner shows yellow on the left side. Two: so it shows yellow on the front side. Do the Sune, count again, and repeat. It takes at most three.', setup: "R U2 R' U' R U' R'", alg: SUNE, note: 'With one yellow corner, at the front left', leaves: 'top' },
    { t: '7. The last corners', p: 'Look along the sides for two corners of the same colour. Hold that side on the left and do this. If no side has them, do it once from anywhere and look again. This one is called the T perm.', setup: "F R U' R' U R U R2 F' R U R U' R'", alg: TPERM, leaves: 'solved' },
    { t: '8. The last edges', p: 'If one side is finished, hold it at the back. If none is, start from anywhere. Do this, turn the top to line things up, and repeat until the cube is solved.', setup: "R2 U R U R' U' R' U' R' U R'", alg: EDGES, leaves: 'solved' },
    { t: 'What to do next', p: 'Solve it this way until you no longer need this page. Then learn the 2-look guide: it replaces the repeating in steps 5 to 8 with one alg each, and you already know four of them.' },
  ] },
  { id: 'two-look', title: '2-look last layer', about: 'Ten algs for the top colour and six for the rest. They finish every cube.', steps: [] },
  { id: 'reading', title: 'Recognising every OLL', about: 'Two questions settle most lookalikes, from any angle. Then the shapes, one by one.', steps: [] },
];
/** First look of 2-look OLL: only the yellow edges count. */
export const FIRST_LOOK = [
  { id: 'line', name: 'Line', hold: 'left to right', oll: '45' },
  { id: 'ell', name: 'L', hold: 'as the picture shows it', oll: '44' },
  { id: 'dot', name: 'Dot', hold: 'any way round', oll: '2' },
];
/** Pictures for the recognition lesson: [OLL, clockwise U turns from the start of its first alg, name, what you see]. */
export const LOPSIDED = [
  ['33', 0, 'OLL 33', 'A block in front, so lopsided.'], ['45', 0, 'OLL 45', 'A middle tile in front, so balanced.'],
  ['32', 0, 'OLL 32', 'A corner tile in front, so lopsided.'], ['44', 2, 'OLL 44', 'A full bar on the right, so balanced.'],
];
export const LEANING = [
  ['3', 1, 'OLL 3', 'Both blocks sit on the right half, so it leans right.'], ['4', 0, 'OLL 4', 'Both blocks sit on the left half, so it leans left.'],
  ['27', 0, 'OLL 27, the Sune', 'Both tiles sit at the right end, so it leans right.'], ['26', 0, 'OLL 26, the Anti-Sune', 'Both tiles sit at the left end, so it leans left.'],
];
