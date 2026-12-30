// What the guides say and show. No page code here: tests/test_guides.py runs every claim on the simulator.
// A step has: t (title), p (text), and for the cube: setup, alg, note. `leaves` is what the alg must achieve.
// The first solve is a course of its own: route-text.js.
const undo = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const from = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
const solve = (scramble, steps) => { let so = scramble; return steps.map(s => { if (!s.alg) return s; const step = { ...s, setup: so }; so += ` ${s.alg}`; return step; }); };
/** The solve of the two pages at the end of the course: the scramble of the example solve with only R, U and L. */
export const SOLVE = "U L2 B2 R' F' B2 R' L' F' B2 U2 L2 D F2 L D R' U2 F' B2", SOLVE_CROSS = "D L' D' L' F' R'";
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
  { id: 'two-look', title: '2-look last layer', about: 'Ten algs for the top colour and six for the rest. They finish every cube.', steps: [] },
  { id: 'reading', title: 'Recognising every OLL', about: 'Two questions settle most lookalikes, from any angle. Then the shapes, one by one.', steps: [] },
  { id: 'reading-pll', title: 'Recognising PLL', about: 'Headlights, bars and blocks on the front and right sides narrow the 21 cases to a few.', steps: [] },
  { id: 'learn-alg', title: 'How to learn an alg', about: 'Cut it into triggers, repeat it slowly, then mix it with cases you know.', steps: [
    { t: 'Cut it into triggers', p: ["Read the alg and mark the groups your hands already do, such as R U R' U'.", "The T perm is three of them: R U R' U', then R' F R2 U' R', then U' R U R' F'.", 'Learn one group until it runs, then add the next. You remember three things, not fourteen letters.'], alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
    { t: 'Repeat it slowly', p: ['Do it slowly enough that you never stop inside a group.', 'Look at the cube after each group, not at the screen.', 'The T perm done twice leaves a solved cube solved, so you can repeat it without setting anything up.', 'Make it faster only when you can do it ten times without a mistake.'], alg: "R U R' U' R' F R2 U' R' U' R U R' F' R U R' U' R' F R2 U' R' U' R U R' F'", leaves: 'solved' },
    { t: 'Mix it with cases you know', p: ['An alg you only ever do on its own case feels known and is not.', 'Drill it together with two or three cases you already know, in random order, so that each time you have to see which one it is first.', 'When it comes out wrong, go back one step: slow, by groups.'] },
  ], doit: [['plan', 'Open the study plan', 'It gives you a few cases at a time and brings them back before you forget them.'], ['type', 'Type the alg', 'Say the alg for a case without the cube in your hands.']] },
  { id: 'whole-solve', title: 'One whole solve, start to finish', about: 'One scramble from inspection to the last turn: what your hands do and where your eyes are.', scramble: SOLVE, steps: [
    { t: 'Inspection', p: ['Hands: they do not turn.', 'Eyes: find the four white edges, plan the cross, then look for the blue and red pair. It will be on top when the cross is done.'] },
    ...solve(SOLVE, [
      { t: 'The cross, six moves', alg: SOLVE_CROSS, p: ['Hands: do the six moves without stopping, at a speed you can keep.', 'Eyes: not on the cross, you planned it. Find the blue and red corner at the top back left and its edge at the top front.'] },
      { t: 'Blue and red', alg: "L U L'", p: ['Hands: three moves into the back left slot.', 'Eyes: on the blue and orange pair. Its corner is stuck at the front left and its edge is on the left of the top, and this insert leaves both where they are.'] },
      { t: 'Blue and orange', alg: "L' U L R' U2 R", p: ["Hands: L' U L brings the corner out, then R' U2 R puts the pair in at the back right.", 'Eyes: on the green pieces while your right hand finishes.'] },
      { t: 'Green and orange', alg: "R U2 R'", p: ['Hands: into the front right slot.', 'Eyes: on the green and red pair, which this insert does not move.'] },
      { t: 'Green and red', alg: "L' U2 L", p: ['Hands: into the front left slot. The first two layers are done.', 'Eyes: move to the top as the last L goes in.'] },
      { t: 'The yellow top, OLL 46', alg: "U R' U' R' F R F' U R", p: ['Hands: U to set the case up, then the alg in one go. If you do not know this case yet, use your two looks here. Your last layer will then look different from the pictures.', 'Eyes: on the top until you know the case. During the last moves, move them to the front and right sides.'] },
      { t: 'The last layer, the Ra perm', alg: "U' R U' R' U' R U R D R' U' R D' R' U2 R'", p: ["Hands: U' to set the case up, then the alg.", 'Eyes: after the U\', the front shows a block on the left and the right side shows nothing. Near the end of the alg, look at the front colour.'] },
      { t: 'The last turn', alg: "U'", p: ["Hands: one U'.", 'Eyes: the front shows orange, and orange belongs on the right, so the turn is U\'.'] },
    ])] },
  { id: 'look-ahead', title: 'Looking ahead', about: 'Keep your eyes one step in front of your hands, at every join of the solve.', scramble: SOLVE, steps: [
    ...solve(`${SOLVE} ${SOLVE_CROSS}`, [
      { t: 'From the cross to the first pair', alg: "L U L'", p: ['During inspection, or during the last cross moves, find one pair.', 'Here it is blue and red: corner at the top back left, edge at the top front.', 'Start the insert the moment the cross is done.'] },
      { t: 'From pair to pair', alg: "L' U L R' U2 R", p: ['Turn slower than you can while you watch the next pair.', 'The insert before did not move this pair, so you can start it at once.', "While R' U2 R goes in, look for the green pieces."] },
      { t: 'Turning without looking at your hands', alg: "R U2 R'", p: ['An insert you know by feel needs no eyes.', 'Green and orange goes in here. Green and red does not move, so plan it now.'] },
      { t: 'From the last pair to OLL', alg: "L' U2 L", p: ['You know the last insert, so your eyes go to the top before it ends.', 'Read only the yellow: it tells you the case.'] },
      { t: 'From OLL to PLL', alg: "U R' U' R' F R F' U R", p: ['In the last moves of the OLL, look at the front and right sides.', 'Headlights, a bar or a block there already narrow down the PLL.'] },
      { t: 'The last turn', alg: "U' R U' R' U' R U R D R' U' R D' R' U2 R' U'", p: ['While the PLL ends, look at one side sticker and its centre.', 'That one look says whether the last turn is U, U2, U\' or nothing.'] },
    ])], doit: [['ahead:follow', 'Follow the next pair', 'Trains watching one pair while another goes in, without a cube.'], ['ahead:stays', 'What stays the same', 'Trains seeing which pair an insert leaves alone.']] },
];
// ---- F2L: rules and example solves (tests/test_f2l_guides.py recomputes all of it).
// `solves`: the pair that goes in, as its two colours. `open`: moves each open pair would take. `shows`: only a demonstration.
const TURN = { scramble: "B' R2 F L2 D2 B' R2 D U L2 F2 B D' R2 F2 B' D2 U' B D", cross: "D' F' D B L2" };
export const F2L_GUIDES = [
  { id: 'no-turns', title: 'Solving without turning the cube', about: 'One look at the edge tells you whether you need to turn the cube.', steps: [
    { t: 'Why it matters', p: 'When you turn the whole cube, every piece you had already spotted is somewhere else. You also pause to do it. So it is worth knowing when you can stay where you are.' },
    { t: 'All four slots are within reach', ...from("R U R' R' U' R L' U' L L U L'", { shows: 'four inserts' }), p: "R opens the front right slot, and R' the back right one. L' opens the front left slot, and L the back left one. Here is the plainest insert for each: front right, back right, front left, back left." },
    { t: 'The colour on top of the edge decides', ...from("R U R'", { solves: 'GO' }), p: 'Find the edge of your pair in the top layer and look at the sticker on top. If it has the colour of your front or back centre, R, L and U are enough, whichever slot it belongs to. If it has the colour of your left or right centre, they are never enough. For an edge down in a slot, the front or back centre colour has to be on its front or back side instead.' },
    { t: 'Wrong colour, front slot: use F', ...from("F' U' F", { solves: 'GO' }), p: "The front slots also open with F. For the front right slot that is F' to open and F to close, for the front left slot F and then F'. With F these pairs are about as short as the others: 6.8 moves on average instead of 6.7." },
    { t: 'Wrong colour, back slot: leave it for later', ...from("R2 F R F' R", { solves: 'BO' }), p: 'These are the awkward ones, because F does not reach the back. R, L and U never change which colour is on top, so it does not fix itself, but another pair with F in it can flip the edge on the way. If it is all you have left, look it up in the case finder. This is one of the short ones.' },
    { t: 'One turn changes every edge on top', setup: `${TURN.scramble} ${TURN.cross}`, alg: "y'", shows: 'three wrong edges become right', p: 'After a quarter turn of the whole cube, your front and back centres have the other two colours. Every edge on top that was wrong is now right, and every right one is wrong. So if most of them are wrong after the cross, turn the cube once, before the first pair, and then stay there. Here three pairs have their edge on top, and all three are wrong. The example solve with one turn starts from this position.' },
  ] },
  { id: 'next-pair', title: 'Choosing the next pair', about: 'What to look for first, with the average solution length for each. Counted over every position, in R, U, F and L moves.', steps: [
    { t: 'Both pieces on top', p: 'Start with pairs that have both pieces in the top layer. They take 7.1 moves on average, and you can see both pieces. With a piece stuck in another slot it is 7.6, and part of it is hidden.' },
    { t: 'White on a side, not on top', ...from("U R U' R'", { solves: 'GO' }), p: 'A corner with white on a side takes 6.8 moves on average, a corner with white on top 7.7. White on top first has to be turned to a side.' },
    { t: 'For a back slot, check the edge', p: 'With the front or back centre colour on top of the edge, a back slot takes 6.8 moves on average. With the other colour it is 8.1. For the front slots it makes almost no difference, because you can use F there.' },
    { t: 'Equally good? Take the back slot', p: 'What is left to find then belongs in front, where you can see the slots without tilting the cube.' },
    { t: 'Look for the pair your moves leave alone', ...from("R U2 R'", { solves: 'GO', setup: "L' U2 L R U2 R'" }), p: 'Some pairs are the same case before and after an insert. You can plan those while your hands are still busy. Here the green and orange pair goes in, and the green and red pair ends up exactly where it was. The drill What stays the same trains this.', drill: 'stays' },
    { t: 'Turn slower than you can', p: 'Watch the next pair, not the one you are solving. If you have to stop and search after every pair, slow your turning down until you no longer stop. The drill Follow the next pair trains this without a cube in your hands.', drill: 'follow' },
  ] },
  { id: 'solve-plain', title: 'Example solve: only R, U and L', about: 'Four pairs in 15 moves. Two of them can be planned one pair ahead.', scramble: "U L2 B2 R' F' B2 R' L' F' B2 U2 L2 D F2 L D R' U2 F' B2", steps: solve("U L2 B2 R' F' B2 R' L' F' B2 U2 L2 D F2 L D R' U2 F' B2", [
    { t: 'The cross', alg: "D L' D' L' F' R'", shows: 'cross', p: 'The cross takes 6 moves. After it, every edge you can use has its front or back colour where it should be, so R, U and L will do.' },
    { t: 'Blue and red', alg: "L U L'", solves: 'BR', open: { BR: 3, GO: 6, GR: 11, BO: 6 }, p: 'Both pieces are on top and it goes straight in. It is by far the shortest, and it fills the back left slot. The blue and orange pair does not change at all, so it can be your next one.' },
    { t: 'Blue and orange', alg: "L' U L R' U2 R", solves: 'BO', open: { GO: 6, GR: 8, BO: 6 }, p: 'As short as green and orange, but it goes in the back right slot, so it comes first. Its corner is stuck in the front left slot. The first three moves bring it out, the last three put the pair in. That also frees the green and orange edge, which was stuck in the back right slot.' },
    { t: 'Green and orange', alg: "R U2 R'", solves: 'GO', open: { GO: 3, GR: 3 }, p: 'Two pairs are left, and both are plain inserts. This one goes in the front right slot and leaves the green and red pair exactly where it is.' },
    { t: 'Green and red', alg: "L' U2 L", solves: 'GR', open: { GR: 3 }, p: 'You already knew this one was coming, so there is nothing to search for. It goes in the front left slot.' },
  ]) },
  { id: 'solve-f', title: 'Example solve: one insert with F', about: 'Four pairs in 13 moves. One edge has the wrong colour on top, and F takes care of it.', scramble: "U F B L' F2 R2 L2 D B' R D2 F L' U' D2 F2 B D F' B2", steps: solve("U F B L' F2 R2 L2 D B' R D2 F L' U' D2 F2 B D F' B2", [
    { t: 'The cross', alg: "D L' R F' L2 D", shows: 'cross', p: 'The cross takes 6 moves. After it, green and red is the only pair whose edge is the wrong way round.' },
    { t: 'Blue and red', alg: "L U2 L'", solves: 'BR', open: { BR: 3, GR: 7, BO: 8, GO: 4 }, p: 'The shortest one, and it goes in the back left slot. The blue and orange edge was stuck there, so it comes out as well.' },
    { t: 'Green and orange', alg: "U2 R U' R'", solves: 'GO', open: { GR: 8, BO: 8, GO: 4 }, p: 'The other two would take 8 moves each, so take this one, in the front right slot. It also moves the green and red pieces, and now they are 3 moves away.' },
    { t: 'Green and red', alg: "F U F'", solves: 'GR', open: { GR: 3, BO: 8 }, p: 'Red is on top of the edge, so R, L and U can not do it. It belongs in the front left slot, and F opens that one too. No cube turn.' },
    { t: 'Blue and orange', alg: "R' U' R", solves: 'BO', open: { BO: 3 }, p: 'It needed 8 moves before the last insert, and 3 now. It goes in the back right slot.' },
  ]) },
  { id: 'solve-turn', title: 'Example solve: one turn that pays off', about: 'Four pairs in 19 moves after one cube turn. Choosing the same way without the turn takes 31.', scramble: TURN.scramble, steps: solve(TURN.scramble, [
    { t: 'The cross', alg: TURN.cross, shows: 'cross', p: 'The cross takes 5 moves. Three pairs now have their edge in the top layer. Each of those edges shows orange or red on top while you hold green in front, so all three are wrong.' },
    { t: 'Turn the cube once', alg: "y'", shows: 'turn', p: 'Now red is in front and orange at the back, so all three are right. The fourth edge sits in a slot, was right before, and still is. From here on R, U and L are enough.' },
    { t: 'Blue and orange', alg: "L U' L'", solves: 'BO', open: { BO: 3, BR: 6, GO: 6, GR: 8 }, p: 'A plain insert. The way you hold the cube now, this pair belongs in the back left slot.' },
    { t: 'Green and orange', alg: "L' U' L R' U' R", solves: 'GO', open: { BR: 6, GO: 6, GR: 6 }, p: 'All three take 6 moves, so take the one for the back right slot. Its edge is stuck in the front left slot. The first three moves bring it out, the last three put the pair in.' },
    { t: 'Green and red', alg: "R U2 R'", solves: 'GR', open: { BR: 6, GR: 3 }, p: 'Another plain insert, into the front right slot.' },
    { t: 'Blue and red', alg: "L' U L U2 L' U L", solves: 'BR', open: { BR: 7 }, p: 'The last one takes 7 moves, in the front left slot. Nothing is left to choose.' },
  ]) },
];
/** First look of 2-look OLL: only the yellow edges count. */
export const FIRST_LOOK = [
  { id: 'line', name: 'Line', hold: 'left to right', oll: '45' },
  { id: 'ell', name: 'L', hold: 'as the picture shows it', oll: '44' },
  { id: 'dot', name: 'Dot', hold: 'any way round', oll: '2' },
];
/** Two ways to do the L of the first look: [alg of OLL 44, where the L lies, what is good about it]. */
export const ELL_WAYS = [
  ["F U R U' R' F'", 'Hold the L at the back left.', 'It begins and ends with F, like the alg for the line. In between, U and R change places.'],
  ["f R U R' U' f'", 'Hold the L at the front right.', 'The same moves as for the line, but the first and the last turn take two layers.'],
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
/** Recognising PLL: what the front and the right side of the top layer can show, and which cases show that. */
export const PLL_LOOKS = [
  ['headlights', 'Headlights', 'The two corners of a side match, and the edge between them does not.', "x R' U R' D2' R U' R' D2' R2' x' U"],
  ['bar', 'Bar', 'All three stickers of a side match.', "R' U' R U' R' U R U R2' F' R U R U' R' F U R y' y U'"],
  ['left block', 'Left block', 'The left corner and the edge match, reading the side as if it faced you.', "x R2' D2' R U R' D2' R U' R x'"],
  ['right block', 'Right block', 'The edge and the right corner match.', "R' U' R D' U R2' U R' U R U' R U' R2' D"],
];
export const PLL_TABLES = [
  ['A bar on one side', [['bar', 'left block', 'Ja'], ['left block', 'bar', 'Ja'], ['bar', 'right block', 'Jb'], ['right block', 'bar', 'Jb'], ['bar', 'headlights', 'Ua, Ub'], ['headlights', 'bar', 'Ua, Ub'], ['bar', 'nothing', 'F'], ['nothing', 'bar', 'F']]],
  ['Headlights on a side', [['headlights', 'headlights', 'H, Z, Ua, Ub'], ['headlights', 'left block', 'Ra, T'], ['headlights', 'right block', 'Aa, Ga'], ['headlights', 'nothing', 'Ab, Gb, Gc, Gd, Rb'],
    ['left block', 'headlights', 'Ab, Gc'], ['right block', 'headlights', 'Rb, T'], ['nothing', 'headlights', 'Aa, Ga, Gb, Gd, Ra']]],
  ['Blocks, or nothing', [['left block', 'left block', 'Ja, Nb'], ['right block', 'right block', 'Jb, Na'], ['left block', 'right block', 'Y'], ['right block', 'left block', 'Aa, Ab, V'],
    ['left block', 'nothing', 'Aa, Gd, Ra, T, V'], ['right block', 'nothing', 'Ga, Gb, Y'], ['nothing', 'left block', 'Gc, Gd, Y'], ['nothing', 'right block', 'Ab, Gb, Rb, T, V'],
    ['nothing', 'nothing', 'E, F, Ga, Gc, Ra, Rb, V, Y']]],
];
