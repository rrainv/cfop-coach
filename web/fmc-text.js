// Fewest moves: what each lesson says and shows. No page code here: tests/test_fmc.py runs every example on the simulator.
export const SCRAMBLE = "R' U' F L2 D' U' B2 R2 U' B2 U F L2 R' B' L' R2 D L F2 D' B' R' U' F";
export const STEPS = ["D' R B'", "R' U' R F'", "R' U2 R", "U' R U2 R' U' R U R'"];
export const INSERT = { alg: "D R' U' R D' R' U R", after: 3, gives: "D' R B' D R' U' R D' F' R' U2 R U' R U2 R' U' R U R'" };
export const MODERN = "R' U' F B L2 F' L2 U2 R2 B L2 B2 U2 R' B' R F2 R' D' L' R' B2 U F' R' U' F";
export const CHAIN = ['U F R2 B', "D2 R2 D L D' B2 U L", 'L2 F2 U F2 U', 'R2 B2 U2 F2 L2 B2 L2'];
const upTo = n => STEPS.slice(0, n).join(' '), chainTo = n => CHAIN.slice(0, n).join(' ');
const step = n => ({ setup: `${SCRAMBLE} ${upTo(n)}`.trim(), alg: STEPS[n] });
const link = n => ({ setup: `${MODERN} ${chainTo(n)}`.trim(), alg: CHAIN[n] });

// `cases`: a scrambled cube and moves, with `ends`: what is true afterwards (checked by the tests).
export const LESSONS = [
  { id: 'rules', level: 'Start here', title: 'How it works', about: 'One scramble, one hour, and the shortest solution you can find.', text: [
    'You get a scramble on paper and have 60 minutes. You may use up to three cubes, pens, paper and stickers, but no notes you brought along. At the end you hand in one solution, written out from start to finish. Only its length counts.',
    'Every turn of a side counts as one move: U, U\' and U2 are all one. Wide turns such as Rw also count as one. Turning the whole cube with x, y or z costs nothing. Middle layer turns M, E and S are not allowed, so you write them as two turns.',
    'The solution has to solve the scramble exactly as written. One wrong letter and the attempt does not count, so keep the last five minutes for writing it out and checking it on a cube you have just scrambled again.',
    'Your solution has to be your own. You can not take the scramble backwards, or any part of it, and you may be asked to explain your moves.'],
    note: 'These are the WCA rules in short, as of April 2026. Read the regulations themselves before a competition.' },
  { id: 'first', level: 'Start here', title: 'Your first solution', about: 'Solve it the way you know, write down every move, and then look for what cancels.', text: [
    'Take an attempt without the clock. Solve the cube slowly, step by step, and write one line per step. Any method will do. If you use CFOP, you will probably end somewhere between 45 and 65 moves. That is a real result, and the next ones will be shorter.',
    'Slow down at each step instead of taking the first thing you see. Look at all four pairs and all their empty places. Try two or three crosses before you choose one. You have an hour, and nobody is timing your turns.',
    'Then read what you wrote across the lines. When one line ends with the same side the next one begins with, the turns merge. This is called a cancellation, and it is free.'],
    cases: [
      { t: 'Two turns become one', p: "The first pair ends with R' and the next one begins with R. Both disappear, and U next to U2 becomes U'. Six moves turn into three.", setup: "R U R'", alg: "R U' R'", ends: 'solved' },
      { t: 'Turns of opposite sides can swap', p: "R and L do not touch each other. So in R L R the two R turns meet, and it is R2 L.", setup: "L' R2", alg: 'R L R', ends: 'solved' }] },
  { id: 'blocks', level: 'Getting shorter', title: 'Building blocks', about: 'A cross makes no use of the corners around it. A block does.', text: [
    'A cross with four pairs takes about 30 moves, because every pair has to go around the finished ones. Blocks save most of that. You begin with a 2x2x2: one corner with its three edges. Then you make it longer, to a 2x2x3. After that only two sides are still free, and it is easy to see what you can turn.',
    'Most scrambles have a 2x2x2 in five moves or fewer. Look for a corner and an edge that are next to each other already, and ask which turn brings the third piece along. There are eight corners to start from, so do not marry the first one.',
    'You do not have to look at one colour only. The best block can be anywhere, and you can hold the cube any way you like while you search.',
    'The example below goes smoothly from start to finish because we picked the scramble for it. Yours will need more tries.'],
    cases: [
      { t: 'A 2x2x2 in three moves', p: 'One corner and its three edges, at the bottom, back and left.', ...step(0), ends: '2x2x2 block' },
      { t: 'Longer, to a 2x2x3', p: 'Four more moves add the corner and the two edges next to it. Watch the block leave its place and come back.', ...step(1), ends: '2x2x3 block' },
      { t: 'All but one layer and one pair', p: 'Three moves put in the next pair. Ten moves so far, and most of the cube is done.', ...step(2), ends: 'Everything but one layer and one pair' }] },
  { id: 'skeleton', level: 'Getting shorter', title: 'Stop before the end', about: 'The last few pieces are the expensive ones. Leave three corners and come back to them.', text: [
    'An OLL and a PLL cost about 20 moves for a handful of pieces. In fewest moves you nearly never do that. You look for a way to finish everything except three corners. Such an unfinished solution is called a skeleton.',
    'From a 2x2x3, or from all but one layer and one pair, try many short ways to go on: put the last pair in differently, or use an alg that also turns the edges. Write down what is left after each. Three corners that have to change places is what you want. Then add up: a skeleton of 20 moves with three corners left usually ends at about 25 or 26.',
    'Keep more than one. A skeleton that is one move longer can turn out better, because you do not know yet what the last step will cost.'],
    cases: [{ t: 'The pair goes in, and only three corners are left', p: 'Eighteen moves altogether, and all edges are done. Two corners on top and the one below them still have to change places.', ...step(3), ends: 'three corners' }] },
  { id: 'insertions', level: 'Getting shorter', title: 'Insertions', about: 'Three corners can be solved at any point of your solution. Find the point where it is nearly free.', text: [
    "Three corners take eight moves with a commutator: do A, do B, undo A, undo B. For example, R' U' R brings one corner into another layer, D turns that layer, then you undo the one and the other. Everything else comes back, and three corners have changed places. You can also begin with the D, as in the example.",
    'You do not have to do it at the end. Go through your skeleton move by move. At every point, the same three corners sit somewhere else, and so a different commutator solves them. At some point its first or last moves turn the same sides as the moves around it, and they cancel.',
    'By hand: put stickers with 1, 2 and 3 on the three corners so that 1 has to go to 2, 2 to 3 and 3 to 1. Scramble the cube, do your skeleton one move at a time, and at each stop look for a commutator for these stickers.',
    'Five corners in one cycle need two insertions: the first leaves three. Three edges work the same way. Two swapped pieces or two twisted corners cost much more, so look for another skeleton then.'],
    cases: [
      { t: 'The commutator on its own', p: 'Eight moves, and only three corners change.', setup: '', alg: INSERT.alg, ends: 'three corners' },
      { t: 'In the right place it costs two', p: `After the first three moves, six of its eight moves cancel with the skeleton. 18 moves become 20, and the cube is solved.`, setup: SCRAMBLE, alg: INSERT.gives, ends: 'solved' }],
    tail: 'After an attempt the app goes through all places in your skeleton and shows you the best insertions. Look for them yourself first.' },
  { id: 'inverse', level: 'Going further', title: 'The other direction', about: 'Every scramble gives you two cubes to work with.', text: [
    'Write the scramble backwards, with every turn the other way round. That is the inverse scramble. If some moves solve it, then the same moves backwards solve the original. So whenever nothing good shows up, scramble it the other way and look again. It is a completely different picture.',
    'The better trick is to switch in the middle. Moves you find on the inverse scramble are written in brackets. To go back to the normal side, you first undo the bracket moves, then do the scramble, then your normal moves. To go to the inverse side, it is the other way round: first undo the normal moves, then do the inverse scramble, then the bracket moves.',
    'At the end you write the normal moves first, and after them the bracket moves backwards. Cubers call this NISS. You can switch as often as you like.',
    "Try it by hand with a tiny scramble: R U F. On the normal side, F' takes off the last turn. Then go to the inverse side: do F, then the inverse scramble F' U' R', and you see that R U solves it. So you have F' (R U). Write F' first, and then R U backwards: F' U' R'."],
    cases: [{ t: "R U F, solved with F' (R U)", p: 'Written out, it is just three normal moves.', setup: 'R U F', alg: "F' U' R'", ends: 'solved' }],
    tail: 'In your draft in the app, write moves for the inverse side in brackets. The app keeps the two sides apart and writes out the solution for you.' },
  { id: 'eo', level: 'Going further', title: 'Turning all edges the right way', about: 'The first step of the method most experts use now.', text: [
    'Choose two opposite sides, for example front and back. An edge is good if you can solve it without a quarter turn of these two sides, and bad if you can not. When all 12 are good, you never need F or B quarter turns again. F2 and B2 are still fine. This is called edge orientation, or EO.',
    'You can see it without trying. Hold white on top and green in front. For an edge in the top or bottom layer look at the sticker on top or underneath. For the four in the middle layer look at the sticker in front or at the back. If it is red or orange, the edge is bad. If it is green or blue, look at its other sticker: white or yellow there means bad too. All other edges are good.',
    'The number of bad edges is always even. A quarter turn of F or B changes the four edges on that side: good ones turn bad and bad ones good. So with four bad edges, you bring all four to the front, and one turn of F fixes them. With two, you first bring one of them together with three good ones, and then you have four.',
    'There are three pairs of sides and two directions, so six ways to start. In our own count over random scrambles, the best of the six took three or four moves most of the time. Write down several. The next step decides which one was good.'],
    cases: [{ t: 'Six bad edges, four moves', p: 'U and F change the count from six to four. R2 gathers those four at the back, and B fixes them all.', ...link(0), ends: 'EO' }] },
  { id: 'dr', level: 'Going further', title: 'From EO to the end', about: 'Every step makes the cube simpler and leaves you fewer turns.', text: [
    'Domino reduction, or DR, comes next. All corners show white or yellow on the top and bottom, and the four edges without white or yellow are in the middle layer. From then on U and D turn freely, and the other four sides only by half turns. It behaves like a cube with two layers.',
    'To get there, look at the four middle edges and at the twisted corners together. Bring them to a position you know, where few moves solve both. Experts learn many of these positions. Start with the simplest: no corner wrong, or four corners and two edges that one quarter turn of R or L puts right.',
    'After that, make it solvable with half turns alone. Every side then shows only its own colour and the opposite one. That is a good sign but not a proof, because the corners can still be wrong. The app tells you when it is really true.',
    'The rest is half turns. If they get long, leave three pieces and insert them, just as before. In our count over random scrambles, a computer that goes through these steps needed 22 moves on average. People who are very good at this get to the low twenties.'],
    cases: [
      { t: 'Domino reduction', p: 'It starts from the EO in the last lesson. White and yellow end up on top and bottom.', ...link(1), ends: 'DR' },
      { t: 'Down to half turns', p: 'Only quarter turns of the top are used here.', ...link(2), ends: 'half turns' },
      { t: 'The finish', p: 'Seven half turns, and it is solved. L2 meets the L before it, so 24 moves written down are 23.', ...link(3), ends: 'solved' }] },
  { id: 'hour', level: 'Going further', title: 'Planning your hour', about: 'What to do when, and when to stop looking.', text: [
    'First 5 minutes: only look. Check the scramble on two cubes and see that they match. Write the inverse scramble down as well.',
    'Up to minute 25: collect starts, on both sides. Write each one down with its number of moves, even the ones you do not like. A start you did not write down is a start you find twice.',
    'Up to minute 45: take the two or three best ones further, until you have a skeleton. Once you have any complete solution, write it out clearly. Now you can not come away with nothing.',
    'Up to minute 55: insertions, first into the best skeleton, then into the second.',
    'The last 5 minutes: write the solution out in one line, scramble a cube fresh from the paper, and do exactly what you wrote. If it does not work and there is no time to find out why, hand in the longer one that does.',
    'Afterwards, look at what you missed. One short block or one better insertion that you understand is worth more than another attempt.'] },
];
