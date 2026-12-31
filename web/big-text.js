// The 4x4 to 7x7: what each lesson says and shows. No page code here: tests/test_big_web.py runs every example on the simulator.
import { undo } from './big3d.js';

const from = (alg, rest = {}) => ({ setup: undo(alg), alg, ends: 'solved', ...rest });          // ends on a solved cube
const chain = (scramble, steps) => i => ({ setup: ['z2', scramble, ...steps.slice(0, i)].filter(Boolean).join(' '), alg: steps[i] });

/** One 4x4 scramble, solved the Yau way from start to finish. */
export const YAU = { scramble: "Rw2 L R2 F' L D2 U2 Fw2 F2 B U' B2 F D U F U' B2 Fw2 Uw R U F' R Rw' Fw2 U' R' Rw2 L2 D' B2 L' U D2 Fw F R U' R", steps: [
  "Bw Rw Lw D2 Lw' Uw2 D Bw' D2 Bw z'", "B' Rw U'", "B Rw' B'", "F2 D' Rw' F L2", "U' Rw U 3Rw U Rw", "U Rw U' 3Rw U' Rw'", "Rw2 3Rw U Rw2 U' Rw2 3Rw2 U' Rw2",
  "3Rw2 U Rw' 3Rw U' R U Rw U' z'", "Uw' B U' B' F U' F' Uw", "Uw' F' U' F Uw", "B U B' Uw' R' U2 R Uw",
  "L' U' L R' U2 R U B' U B F' U2 F U' L U' L' F U F' B' U' B U B' U2 B", "U' R' U2 F R U R' U' F2 U2 F R", '2R2 U2 2R2 Uw2 2R2 Uw2', "U' R' U2 R U2 R' F R U R' U' R' F' R2"] };
/** One 5x5 scramble, taken apart into centres and edges. */
export const REDUCE = { scramble: "Bw Lw2 U Lw' D' Bw' L B U Lw2 Dw2 Rw2 R B2 L2 Fw2 Rw Dw' Rw' Uw' B2 F' Fw2 Dw U2 D' R D Lw2 U2 Dw' F' B Lw' D' Fw Bw L2 Rw' Lw' Uw R' Lw2 D' Rw2 Fw' Lw Bw2 U Dw' F Fw Rw' B' Rw' R Bw2 D2 R' B'", steps: [
  'Rw2', "Uw Rw'", "U' Uw' L2 Uw Fw", "z2 Rw U Rw'", "Fw' U Fw", "F Rw U Fw' L Fw Rw'", "z' Rw2", "U Rw' B' Rw'", "B Lw' D2 Lw' D Lw2", "Rw2 F' Rw2", "Lw' D' Rw' D2 Rw D' Lw", "x 3Lw' U2 3Lw F U' 3Lw' U2 3Lw 3Rw U 3Rw'",
  "Uw L' U' L Uw' Uw R' D2 R Uw' Dw' L' U2 L Dw", "Uw2 L U2 L' Uw2 R U Uw2 B' U' B Uw2 Dw L U2 L' Dw' F Uw' F' D F Uw", "Dw' L' D' L Dw Dw2 F D' F' Dw2 R Uw F' U2 F Uw' B Dw B U B' Dw'", "R2 F' Lw U' R' U R' F R F' Lw'"] };
const yau = chain(YAU.scramble, YAU.steps), red = chain(REDUCE.scramble, REDUCE.steps);
// The first edge step of the 5x5 example, one round at a time, and the second bar of its white centre, one move at a time.
export const ROUNDS = ["Uw L' U' L Uw'", "Uw R' D2 R Uw'", "Dw' L' U2 L Dw"], BAR = ["U' Uw'", 'L2', 'Uw', 'Fw'];
const after = (step, parts) => i => ({ setup: [red(step).setup, ...parts.slice(0, i)].join(' '), alg: parts[i] });
const round5 = after(12, ROUNDS), bar = after(2, BAR);
// Two rounds on a 6x6 and a 7x7: the inner layer on its own, then the outer ones. The position is made for the lesson.
export const SIX_ROUNDS = ["3U L' U' L 3U'", "Uw L' U' L Uw'"];

// From four open edges to none, on a 6x6 and a 7x7. Made for the lessons; the last step is a case of the library.
export const LAST_SIX = ["Uw' R U R' Uw", "Uw F U' F' Uw'", "F 3L' U2 3L' U2 F2 3L' F2 3R U2 3R' U2 3L2"], LAST_SEVEN = ["Uw' R U R' Uw", "3Uw F U' F' 3Uw'", "F' 3Lw U' R' U R' F R F' 3Lw'"];
// The last two edges when one alg is not enough: the inner pieces, then the outer ones.
export const TWO_SIX = ["3Uw' R F' U R' F 3Uw", "R U' F Rw' U' R' U R' F R F' Rw"], TWO_SEVEN = ["3Rw' U' R' U R' F R F' 3Rw", "Lw U' R' U R' F R F' Lw'"];
const chainOf = (steps, i) => ({ setup: [undo(steps.join(' ')), ...steps.slice(0, i)].join(' '), alg: steps[i] });

const START = 'Your first solve', YAU_ = 'Faster with Yau', DEEP = 'Further in', FAST = 'Getting faster';
// `cases`: moves on a cube, with `ends`: what is true afterwards, `show`: which colours to show. `list`: the cases of the app shown below the text.
const FOUR = [
  { id: 'pieces', level: START, title: 'Corners, edges and centres', about: 'What a 4x4 is made of, and why no centre stays put.', text: [
    'A 4x4 has 56 pieces that you can see: 8 corners, 24 edge pieces and 24 centre pieces. The corners are those of a 3x3. The rest is new.',
    'An edge is made of two pieces with the same two colours. In a scramble they lie apart, and you have to bring them together again. The two are not the same piece twice: each has its own half of the edge, and it never fits into the other half.',
    'A centre is made of four pieces with one colour each. None of them is fixed, so a centre does not tell you which colour its side will have. You have to know where the colours belong: white is across from yellow, green from blue, red from orange. With white on top and green in front, red is on the right. The pictures here have yellow on top and green in front, so orange is on the right.',
    'There are more than 7 followed by 45 zeros positions. You will only ever need a handful of ideas, and most of them come from the 3x3.'],
    cases: [{ t: 'An inner layer', p: 'Two layers turn together, four times. Watch the centres on the way: half of each one travels along.', setup: '', alg: 'Rw Rw Rw Rw', ends: 'solved' }],
    slips: ['Your cube has other colours across from each other: some cubes use another colour scheme. Go by your own cube, and keep that order in mind.'] },
  { id: 'moves', level: START, title: 'How moves are written', about: 'A small w turns two layers. A number in front says which one.', text: [
    'R, U, F, L, D and B are the outer layers, as on a 3x3. A mark means the other direction, a 2 means a half turn.',
    'With a small w behind it, two layers turn together: Rw is R and the layer next to it. Many people write a small r for the same thing, and you may type it that way here.',
    'A number in front without a w is a single layer: 2R is the second layer from the right, alone. A number together with a w says how many layers move: 3Rw takes three. On a 4x4 that is everything except the left side, so 3Rw feels like turning the whole cube while you hold on to the left.',
    'The letters x, y and z turn the whole cube, just as on a 3x3. Official scrambles use only outer turns and wide turns.'],
    cases: [{ t: 'Outer, wide, inner', p: 'Go through it one move at a time, and do the same on your own cube.', setup: '', alg: "R R' Rw Rw' 2R 2R' 3Rw 3Rw'", ends: 'solved' }, { t: 'The same on top', p: 'Uw takes two layers from the top, 2U only the second.', setup: '', alg: "U U' Uw Uw' 2U 2U'", ends: 'solved' }],
    slips: ['Your cube looks different from the screen: Rw takes two layers, 2R only the second one. Do the move backwards and try again.'] },
  { id: 'plan', level: START, title: 'Turn it into a 3x3', about: 'Centres first, then edges, then a cube you know.', text: [
    'The usual way to solve a 4x4 is called reduction. First you finish all six centres. Then you join the 24 edge pieces into 12 edges. Now every centre is one block and every edge is one block, and with outer turns alone the cube behaves like a 3x3.',
    'So the last part of the solve is one you know already: cross, pairs, last layer. Two things can happen there that a 3x3 never does. They are called parities, and each has one alg. You look them up at first, and that is fine.',
    'Every step has to keep what came before. That is the whole difficulty, and it has one answer: open the finished part, do your work, and close it again.'],
    cases: [{ t: 'Open, work, close', p: 'A wide turn opens the centres, three outer turns do something, and the wide turn back closes them. Three edges come together.', ...from("Uw L' U' L Uw'", { show: 'edges' }) }],
    slips: ['A centre is split after your moves: a wide turn was not taken back. Turn it back before you move anything else.'] },
  { id: 'centres', level: START, title: 'The first centres', about: 'Two pieces make a bar, two bars make a centre.', text: [
    'Take one colour, for example white. Bring two white pieces next to each other: that is a bar. Make a second bar. Then bring the two bars side by side, and the centre is done.',
    'To join two bars, one of them has to lie in the way of a wide turn and the other one beside its goal. A bar that lies across is turned upright first, with an outer turn of its side.',
    'After white comes yellow, on the side across from it. White has to stay whole now. When a wide turn takes half of it away, turn the yellow side aside and undo the wide turn. That is the pattern from the last lesson again.',
    'With white and yellow done, hold white on the left and yellow on the right. From here on, turns of the top and wide turns of the right side leave both alone. Build the next two centres that way.'],
    cases: [
      { t: 'Two bars meet', p: 'One yellow bar is on top, the other one is in front. Turn the top bar so that it is upright on the left, and bring the other one up beside it.', ...from('U Rw', { show: 'centres' }) },
      { t: 'The second centre, with the first one below', p: 'The wide turn brings a bar up and opens the white side. Turn the finished half out of the way, and the turn back closes white.', ...from("Rw U2 Rw'", { show: 'centres' }) },
      { t: 'A single piece', p: 'One piece is missing on top, and it is in front at the top right. The same three moves, with a quarter turn in the middle.', ...from("Rw U' Rw'", { show: 'centres' }) }],
    tail: ['Watch the order of the other four centres. With white on the left, go round from the top to the front, the bottom and the back: red, green, orange, blue. You may start at any of the four, but the order stays. If two centres are in the wrong place, the cube cannot be finished, and you notice it only at the very end.'],
    slips: ['A finished centre is split: a wide turn was not turned back. Undo your last moves until it is whole.', 'The bar goes in the wrong way: turn its side once more before the wide turn, so that the bar stands the same way as the one it joins.'],
    doit: [['practice:first', 'Practise the first centre', 'Finish one centre from a scramble. The page counts your moves.'], ['practice:two', 'Practise two centres', 'Then finish two centres across from each other.']] },
  { id: 'last-centres', level: START, title: 'The last two centres', about: 'Seven cases, and one idea behind all of them.', text: [
    'Four centres are done, and two are left next to each other. Hold them on top and in front. Now count the pieces on each side that belong to the other one. There are only seven different pictures.',
    'The two short cases do most of the work. Three moves swap one piece for one piece, or a bar for a bar. Every other case is two of these in a row, once on the left and once on the right.',
    'So you do not need algs to begin with. Swap whatever you can with three moves, turn the sides, and look again. The cases below only save you a second look.'],
    list: c => c.set === 'centres',
    slips: ['Three moves leave the same picture: turn the top or the front first, so that other pieces are in the column that moves.', 'No case matches your picture: tap it into the case finder.'],
    doit: [['practice:alg', 'Practise the cases', 'Each case comes up on screen, and you do its moves.'], ['solver', 'Open the case finder', 'Tap in your own two centres to find their case.']] },
  { id: 'edges', level: START, title: 'Joining edges', about: 'Slide, swap in a new edge, slide back.', text: [
    'All centres are done. Now one round joins a pair of edge pieces:',
    ['Find two pieces of the same edge.', 'Hold one in front on the left and the other in front on the right, at different heights.', 'Turn a wide layer of the top, so that one comes next to the other.', 'Put the joined edge on top and an unfinished one in its place: L\' U\' L on the left, or R U R\' on the right.', 'Slide back with the same wide layer, the other way.'],
    'The last step repairs the centres. The swap comes first, because sliding back at once would take the edge apart again.',
    'If the two pieces are at the same height, one of the edges is the wrong way round. Flip the right one with R F\' U R\' F, and they are at different heights.',
    'Go on until two edges are left. Keep the finished ones on top and at the bottom, and unfinished ones in the four upright places.'],
    cases: [
      { t: 'One round on the left', p: 'The slide joins an edge on the left. It goes up, another one comes down, and the slide back can join two more.', ...from("Uw L' U' L Uw'", { show: 'edges' }) },
      { t: 'One round on the right', p: 'The mirror image. Use whichever side has the finished edge.', ...from("Uw' R U R' Uw", { show: 'edges' }) },
      { t: 'Flip the right edge', p: 'Only outer sides move, and the front right edge comes back the other way round. Other edges change places, but none comes apart.', setup: '', alg: "R F' U R' F", ends: 'edges', show: 'edges' }],
    tail: ['It does not matter which edge you join first. Look at the piece in front of you, and search for its partner. That is quicker than looking for a certain colour.'],
    slips: ['The centres are broken after the round: the slide back is missing or went the wrong way. Uw goes back with Uw\', Uw\' with Uw.', 'The new edge came apart again: you slid back before swapping it out. Join it once more and swap first.'],
    doit: [['practice:edge', 'Practise joining edges', 'Join at least one more edge piece and keep the centres whole.']] },
  { id: 'last-edges', level: START, title: 'The last two edges', about: 'There is no unfinished edge left to swap in.', text: [
    'With two edges left, hold them in front, one on the left and one on the right. If their matching pieces are at the same height, slide, flip the right edge, and slide back. That is one alg of seven moves.',
    'If the matching pieces are at different heights, flip the right edge first. Then it is the case from before.'],
    list: c => c.set === 'edges',
    slips: ["The pieces are still apart after the alg: they sat at different heights. Flip the right edge with R F' U R' F, then do the same alg again."],
    doit: [['practice:alg', 'Practise the cases', 'Do the two cases until the flip is automatic.']] },
  { id: 'three', level: START, title: 'Now it is a 3x3', about: 'Outer turns only, and one look at the last layer.', text: [
    'Every centre is one colour and every edge is whole. From now on use only outer turns, and solve it as you solve a 3x3. Wide moves in your 3x3 algs would take the edges apart. An Rw of a 3x3 is 3Rw here, and an M is both inner layers together.',
    'You come to the last layer, and in one solve out of four everything goes on as usual. In the others you meet one parity or both. The next two lessons are about them.',
    'If your cross is done and an edge of the first two layers sits the wrong way round, that is no parity. Only the last layer can show one.'],
    cases: [{ t: 'An M on a 4x4', p: 'Both inner layers move, and no edge comes apart.', setup: '', alg: "M U2 M' U2", ends: 'edges' }],
    slips: ['An edge came apart in the 3x3 part: a wide turn or a single inner layer moved only half of it. Join it again with a round, then go on with outer turns.'],
    doit: [['practice:parity', 'Practise: parity or not', 'Say for each position whether a 3x3 could show it.']] },
  { id: 'oll-parity', level: START, title: 'One edge is flipped', about: 'The first parity, called OLL parity.', text: [
    'Count the edges on top that show yellow. On a 3x3 there are none, two or four of them. If you see three, one edge is flipped. If you see one, three are. No OLL can fix either.',
    'One alg is enough. Hold a flipped edge in front, any one of them, whatever the corners do. The alg below turns it over and leaves the first two layers as they are. Then the top looks like a normal OLL, and you go on.',
    'It is long, but nearly all of it is wide turns of the right side and half turns of the top. Only one x and one wide turn on the left are different. Learn it in groups of four moves and say the directions to yourself.'],
    list: c => c.id === 'oll-front',
    tail: ['Many people know another version that ends differently for the corners. If you already have one, keep it. Your own algs can be added in the library, and the app checks them.'],
    slips: ['Parts of the cube are broken after the alg: one turn was an outer turn where it should be wide, or the other way round. Join the broken edges again and redo the 3x3 part.'],
    doit: [['library:oll', 'Open OLL parity', 'Watch the alg turn by turn, then do it until you no longer need the screen.']] },
  { id: 'pll-parity', level: START, title: 'Two edges are swapped', about: 'The second parity, called PLL parity.', text: [
    'The top is yellow, and the case is none of the 21 you know. Often it is easy to see: the corners are solved and just two edges have to change places. A 3x3 can never look like that.',
    'The alg below swaps the front edge with the back one. It uses only half turns, so it is the easiest one to remember on the whole cube.',
    'If the corners are not solved, or the two edges are next to each other, do the same alg anyway. It takes the parity away, and what is left is a PLL that you know.'],
    list: c => c.id === 'pll-opposite-edges',
    tail: ['How do you notice it in time? Look for the bars and blocks you use for PLL. If a side pair and two corners seem to fit no name, check the edges alone: two of them changed places, and the corners are solved or go round as usual.'],
    slips: ['Centres are broken after the alg: a 2R2 was turned as Rw2, two layers for one. Every turn here is a half turn, so do your turns again from the last back to the first. Then start over.'],
    doit: [['practice:parity', 'Practise: parity or not', 'Say for each position whether a 3x3 could show it.']] },

  { id: 'yau', level: YAU_, title: 'The idea of Yau', about: 'Do most of the cross while the centres are still open.', text: [
    'With reduction you finish everything, and only then look for the cross. Yau changes the order. You join three edges of the cross early, when most of the cube is still free, and carry them along on the left.',
    'The order is this. First two centres across from each other. Then three cross edges. Then the other four centres. Then the last cross edge. Then the other eight edges. Then a 3x3 on which the cross is already done.',
    'It saves you the search for the cross, and it makes the edges easier: with four of them finished there are fewer places to look. Nearly everybody who is fast on a 4x4 solves it like this or with a relative of it.',
    'The next five lessons show one single solve from start to finish. Scramble your own cube with it, white on top and green in front, and follow along. The cube on the screen shows every turn.'],
    cases: [{ t: 'The scramble of the example', p: 'Play it, or step through it with your own cube in hand. Hold white on top and green in front.', setup: 'z2', alg: YAU.scramble, ends: 'any' }] },
  { id: 'yau-cross', level: YAU_, title: 'Two centres and three edges', about: 'White on the left, and three white edges around it.', text: [
    'Begin with white and yellow, across from each other. If you like another colour for your cross, begin with that one. Then hold the cube so that white is on the left.',
    'Now join a white edge and put it on the left side. All six sides may turn, and so may the wide layers on the right, because white and yellow stay whole when Rw moves. So most edges need only a few moves.',
    'The edges have to be in the right order around white, compared with each other. Going around from the top to the front it is orange, blue, red, green, or any turn of that. The other centres do not exist yet, so nothing else matters.'],
    cases: [
      { t: 'White and yellow', p: 'Two centres in ten moves. The last turn, z\', takes white to the left.', ...yau(0), ends: 'two', show: 'centres' },
      { t: 'The orange edge', p: 'Rw joins its two pieces, and U\' lays it on the left side at the top.', ...yau(1), ends: 'cross1', show: 'white' },
      { t: 'The green edge', p: 'The back side is turned aside, Rw\' joins the pieces, and the back side brings the edge to its place beside orange.', ...yau(2), ends: 'cross2', show: 'white' },
      { t: 'The blue edge', p: 'It goes in on the other side of orange. L2 then turns the gap to the top. That is where red will go.', ...yau(3), ends: 'cross3', show: 'white' }],
    doit: [['practice:two', 'Practise two centres', 'Finish white and yellow from a scramble.']] },
  { id: 'yau-centres', level: YAU_, title: 'The other four centres', about: 'Only the top and the right side move.', text: [
    'White is on the left with three edges, and the gap is on top. This is why the gap matters: you may turn the top as you like, since no cross edge is there. The rest you do with Rw and 3Rw.',
    '3Rw turns everything except the left side. Use it to look for pieces at the bottom and at the back without letting go of the cross, and think of it as rolling the cube against your left hand.',
    'Build a centre from two bars, then the one next to it. Red and orange across from each other are fine too. Leave two centres for the end, and use the cases of the last two centres when they lie next to each other.',
    'The order counts here. Compare with your cross edges: they already tell you which colour comes after which.'],
    cases: [
      { t: 'Red', p: 'Two bars, joined with six moves. Red ends at the back.', ...yau(4), ends: 'centre3', show: 'centres' },
      { t: 'Orange', p: 'Also six moves. Red comes back whole and is at the bottom afterwards, with orange across from it on top.', ...yau(5), ends: 'centre4', show: 'centres' },
      { t: 'Green and blue together', p: 'They lie across from each other, in front and at the back. Two rounds with Rw2 bring the bars home, and every centre is done.', ...yau(6), ends: 'centres', show: 'centres' }] },
  { id: 'yau-last', level: YAU_, title: 'The last cross edge', about: 'Join it, put it into the gap, and turn the cross down.', text: [
    'The gap is on top on the left. Look for the two pieces of the last white edge. They are somewhere on the top or on the right half, because the left side is full.',
    'The pattern is the one you know: a wide turn opens the centres, the right side and the top join the edge and move it out of the way, and the wide turn back closes the centres.',
    'Before the edge goes in, the red centre has to be on top, beside the gap. Use 3Rw for that. Then turn the whole cube so that white is at the bottom. The cross is done, and it matches every centre.'],
    cases: [{ t: 'The red edge', p: 'Rw\' and the Rw near the end belong together. Between them the edge is joined. U\' puts it into the gap, and z\' takes white to the bottom.', ...yau(7), ends: 'cross', show: 'white' }] },
  { id: 'yau-edges', level: YAU_, title: 'Eight edges: three, two, three', about: 'One slide can finish three edges.', text: [
    'Eight edges are left, four on top and four upright. Slide once with Uw or Uw\'. If you prepared it well, an edge is joined. Swap it for an unfinished one, but choose that one so that something new joins as well. Then slide back, and one or two more come together.',
    'The usual count is three edges, then two, then three. That makes eight with three slides and three slides back. The cross stays at the bottom the whole time, so do not turn the bottom layer.',
    'In the beginning take what you see: one or two edges each time are fine. The way to three is to look at the piece above or below the one you are about to join. Its partner is the edge you want to bring in.',
    'At the end two edges can be left. They are the two cases you know, and the cross does not mind them.'],
    cases: [
      { t: 'The first three', p: 'Slide, one swap at the back, one swap in front, slide back.', ...yau(8), ends: 'edges7', show: 'edges' },
      { t: 'The next two', p: 'A single swap in front between the two slides.', ...yau(9), ends: 'edges9', show: 'edges' },
      { t: 'The last three', p: 'Three outer turns bring the right edge into place first. Then slide, one swap, slide back, and everything is joined.', ...yau(10), ends: 'reduced', show: 'edges' }],
    doit: [['practice:edge', 'Practise joining edges', 'Join edges and keep the centres whole.']] },
  { id: 'yau-end', level: YAU_, title: 'The end of the solve', about: 'Four pairs and the last layer, here with a parity.', text: [
    'It took 72 moves to get here, and the cross is already done. So you begin with the first pair at once. While your hands join the last edges, your eyes can look for it.',
    'This solve has no OLL parity: no edge on top shows yellow, and none is an even number. But then the top is yellow, and no PLL fits.'],
    cases: [
      { t: 'Four pairs', p: 'The same moves as on a 3x3, with outer turns only.', ...yau(11), ends: 'f2l' },
      { t: 'The OLL', p: 'The app calls it Bunny. This version has no slices and no wide moves, so it works on every cube.', ...yau(12), ends: 'top' },
      { t: 'PLL parity', p: 'Front and back edge change places. Now it is a PLL that exists.', ...yau(13), ends: 'top' },
      { t: 'The PLL', p: 'An Rb, and the cube is solved.', ...yau(14), ends: 'solved' }],
    tail: ['Someone who knows the 22 cases of PLL parity does the last two steps as one. That is for later: it saves a few seconds in one solve out of two.'] },

  { id: 'why', level: DEEP, title: 'Why parity exists', about: 'A quarter turn of an inner layer changes something you cannot see.', text: [
    'Turn a single inner layer by a quarter. Four edge pieces go round in a circle. That is an odd number of swaps. No outer turn can change whether that number is even or odd for the 24 edge pieces, because an outer turn moves two such circles at once.',
    'A scramble with an odd number needs one more quarter turn of an inner layer. While you do the centres and edges you cannot know it. When every edge is joined, it shows up as a single flipped edge, and that is the OLL parity. It happens in half of all solves.',
    'The PLL parity is something else. On a 3x3, the swaps of the corners and the swaps of the edges are always both even or both odd. On a 4x4 a whole edge is two pieces, so swapping two whole edges is two swaps of pieces, and that is even. So the corners and the whole edges do not have to agree. This also happens in half of all solves.',
    'Put together, a quarter of your solves have none, a quarter have both, and half have one of the two. Neither is your fault, and neither can be seen in a normal solve before the end.'],
    cases: [
      { t: 'OLL parity', p: 'Count the quarter turns of the inner layer on the right and on the left. There are nine wide quarter turns, an odd number.', setup: undo("Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'"), alg: "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'", ends: 'solved' },
      { t: 'PLL parity', p: 'Only half turns. The number of swaps stays even, and still two whole edges have changed places.', ...from('2R2 U2 2R2 Uw2 2R2 Uw2') }] },
  { id: 'full-parity', level: DEEP, title: 'PLL parity in one alg', about: '22 cases, and most are a PLL you know with a tail.', text: [
    'After every PLL parity comes a second alg, unless you know the case. There are 22 of them: five with solved corners, twelve with two corners to swap side by side, and five with two corners to swap across. The library sorts them for you.',
    'Read them like a PLL: look at two sides, find the headlights, bars and blocks. The test in the practice section shows them from every side.',
    'Many algs are a PLL you know with the parity alg at the end, and between them a move or two is saved. So look at the end first: often you only learn where the two parts meet.',
    'They come up in half of all solves, and each single one is rare. Do not begin here before your centres and edges run well.'],
    list: c => c.group === 'Only edges',
    doit: [['plan', 'Open your plan', 'The cases come in small groups.']] },
  { id: 'parity-side', level: DEEP, title: 'The best side for the parity alg', about: 'No new alg, and a shorter OLL after it.', text: [
    'The parity alg turns over the edge in front. It does so with any edge, flipped or not, and it changes corners as well. So you can start it from four sides, and each side leaves another OLL. You choose the one you like best.',
    ['One yellow edge on top, so three are flipped: always start with a flipped edge in front. Three sides are left to choose from.',
      'Three yellow edges, so one is flipped: with the flipped edge in front, all four edges are yellow afterwards, and one of the seven crosses is left. This is all you need if you do the OLL in two looks. That is the best side in 16 of the 27 cases.',
      'In the other 11 a yellow edge in front leaves an OLL that is quicker to turn. Learn these last.'],
    'All the best sides together lead to 26 different OLLs, so the rest pays once you know the full OLL. With the best side it has nine moves on average, and with just any side eleven. In one case nothing is left at all: it is the first one below.',
    'All this belongs to the parity alg Rw U2 x Rw U2 Rw U2 Rw\' U2 Lw U2 Rw\' U2 Rw U2 Rw\' U2 Rw\'. With another one, other cases can come out.'],
    list: c => ['ollp-03fe00', 'ollp-09fa02', 'ollp-07ac09', 'ollp-07a524'].includes(c.id),
    tail: ['The PLL parity works the same way. Every other case in the library says from which side the alg for opposite edges leaves the easiest PLL.'],
    slips: ['Another OLL came out than the library says: the top was turned differently when you began, or your parity alg is another one.'],
    doit: [['library:ollp', 'See the 54 cases', 'Open one to see what each of the four sides leaves.'], ['practice:name', 'Which OLL comes next', 'Choose the group "Parity and OLL".']] },
  { id: 'look', level: DEEP, title: 'Where the time goes', about: 'Turn slower, stop less.', text: [
    'On a 4x4 a lot of the time is spent looking. So the biggest step forward is to find pieces while your hands are busy.',
    'In the centres, decide on the next bar before you close the last one. In the edges, follow the piece that goes to the back: when you swap an edge in, you have just seen both sides of the one that leaves.',
    'Use your inspection for the first two centres and, if you can, for the first white edge. In the example two centres took ten moves, and you can learn to plan them the way you plan a cross.',
    'If the cube catches, a slower and more exact turn is faster in the end.'],
    link: ['timer/4x4', 'Open the timer'] },
  { id: 'others', level: DEEP, title: 'Other ways', about: 'Reduction, Yau, Hoya and what they share.', text: [
    'Yau is not the only fast method. Hoya begins with four centres, then does the cross with the last two centres still open, and finishes those afterwards. The cross is easier to see there, since it lies at the bottom from the start. The last two centres are a little less free.',
    'With plain reduction you do all centres and then all edges. It is a good way to learn, and on a 6x6 and a 7x7 its ideas come back. On a 4x4 it costs you the time for the cross.',
    'If you are happy with Yau, stay with it. The difference between the methods is small next to the difference between looking and knowing.'],
    doit: [['library', 'Open the library', 'All cases of the 4x4 are there.']] },
];

const FIVE = [
  { id: 'pieces', level: START, title: 'What is new', about: 'The middle is back, and each edge has three pieces.', text: [
    'A 5x5 has 98 pieces that you can see. The 8 corners and the 12 middle edge pieces behave like those of a 3x3. The piece in the middle of each centre is fixed, so every side has its colour from the start.',
    'An edge is made of a middle piece and one piece on each side of it. Those outer ones behave like the edge pieces of a 4x4: they have a left and a right half, and never change over.',
    'A centre has nine pieces: the fixed one, four beside it and four in the corners. A piece from a corner always stays a corner piece, and one from beside the middle always stays beside the middle.',
    'If you can solve a 4x4, you know nearly everything already. Two things are easier here: the colours cannot get into the wrong order, and there is no PLL parity.'],
    cases: [{ t: 'The middle stays', p: 'Two layers turn four times. Watch the piece in the middle of each centre: it does not move.', setup: '', alg: 'Rw Rw Rw Rw', ends: 'solved' }],
    link: ['four/lesson:pieces', '4x4: the pieces'],
    slips: ['The middle piece of a side is not the colour you expect: it never moves, so turn the whole cube until it sits where your scramble hold puts it.'] },
  { id: 'moves', level: START, title: 'How moves are written', about: 'Two layers, three layers, and one in the middle.', text: [
    'Rw takes two layers, 3Rw takes three. A number without a w is a single layer: 2R is the second one, 3R the one in the middle. M, E and S are the middle layers, as on a 3x3.',
    'M goes in the direction of L. So M and 3L are the same turn, and 3R is the opposite one.',
    'You will use Rw, Uw and Lw nearly all the time, and 3Rw mainly for centres.'],
    cases: [{ t: 'Layer by layer', p: 'One move at a time, on your cube as well.', setup: '', alg: "R R' Rw Rw' 3Rw 3Rw' 2R 2R' M 3R", ends: 'solved' }],
    link: ['four/lesson:moves', '4x4: how moves are written'],
    slips: ['Your cube differs after a middle turn: M goes like L, and 3R goes like R. They are opposite.'] },
  { id: 'centres', level: START, title: 'Centres in bars', about: 'A line through the middle, then a bar on each side.', text: [
    'Begin with white. First make a line: the fixed white piece with a white one on both sides. Then build a bar of three, a corner piece, a middle piece and a corner piece, and bring it in beside the line. Then the bar on the other side.',
    'Yellow comes next, across from white. It goes the same way, and white is opened and closed on the way. Then hold both on the left and on the right, and build the third and the fourth centre with turns of the top, the front, the bottom and the back, and with Rw and Lw.',
    'Here is one scramble in full. Hold white on top and green in front to scramble your own cube.'],
    cases: [
      { t: 'The scramble', p: 'Sixty moves. Step through it with your cube, or let it play.', setup: 'z2', alg: REDUCE.scramble, ends: 'any' },
      { t: 'White: the line', p: 'One half turn brings two white pieces to the top at once.', ...red(0), ends: 'any', show: 'centres' },
      { t: 'White: the first bar', p: 'Uw completes a bar at the side, and Rw\' takes it to the top.', ...red(1), ends: 'any', show: 'centres' },
      { t: 'White: the second bar', p: 'The bar is made on the left and comes up with Fw. The first centre is done after eight moves.', ...red(2), ends: 'has W', show: 'centres' },
      { t: 'Yellow: the line', p: 'White goes to the bottom. Rw opens it, Rw\' closes it.', ...red(3), ends: 'has W', show: 'centres' },
      { t: 'Yellow: the first bar', p: 'The same pattern with the front layers.', ...red(4), ends: 'has W', show: 'centres' },
      { t: 'Yellow: the second bar', p: 'One Rw is open around another Fw. Both close in the end, and two centres are done.', ...red(5), ends: 'has WY', show: 'centres' }],
    link: ['four/lesson:centres', '4x4: the first centres'],
    slips: ['White is split after a yellow bar: a wide turn was not taken back. Undo until white is whole, then turn the yellow side aside before the way back.'],
    doit: [['practice:first', 'Practise the first centre', 'Finish one centre from a scramble.'], ['practice:two', 'Practise two centres', 'Then finish two centres across from each other.']] },
  { id: 'one-bar', level: START, title: 'One bar, turn by turn', about: 'The last white bar, and why each piece moves where it does.', text: [
    'This is the second bar of white from the last lesson. A line and a bar are done, so three white pieces are still loose: two corner pieces and the middle piece between them.',
    ['Turn the finished part to one side of the top, so that you know which side is free.', 'Collect the loose pieces on one side face.', 'Make them a bar there.', 'Turn the bar up into the free side.']],
    cases: [
      { t: 'Make room', p: 'U\' Uw\' turns the two finished lines to the left half of the top. Two white pieces are now on the left side, one above the other, and the third is in the upper layer in front.', ...bar(0), ends: 'any', show: 'centres' },
      { t: 'Move the two', p: 'They have to leave a free place for the third. L2 takes them to the front edge of the left side, in the two lower places.', ...bar(1), ends: 'any', show: 'centres' },
      { t: 'Add the third', p: 'Uw carries the piece from the front into the free place above the two. That is a bar of three.', ...bar(2), ends: 'any', show: 'centres' },
      { t: 'Bring it up', p: 'Fw tips the bar into the free row of the top. The white centre is done.', ...bar(3), ends: 'has W', show: 'centres' }],
    link: ['four/lesson:centres', '4x4: the first centres'],
    slips: ['The bar breaks when it comes up: the last turn took one layer only. Fw takes two.'],
    doit: [['practice:first', 'Practise the first centre', 'Make each bar on a side face first, then bring it up.']] },
  { id: 'next-centres', level: START, title: 'Centres three and four', about: 'White and yellow at the sides, and free turns between them.', text: [
    'With white and yellow on the right and on the left, the wide turns Rw and Lw can no longer hurt them. So these two centres need less care than the second one.',
    'Choose two that lie next to each other. Then the last two are neighbours as well, and that is what the cases of the next lesson need.',
    'We go on with the solve from the last lesson.'],
    cases: [
      { t: 'Orange: the line', p: 'z\' takes yellow to the left and white to the right. Then one half turn makes the line on top.', ...red(6), ends: 'has WY', show: 'centres' },
      { t: 'Orange: the first bar', p: 'The top turns, and two wide turns with the back between them bring the bar in.', ...red(7), ends: 'has WY', show: 'centres' },
      { t: 'Orange: the second bar', p: 'The bar is put together at the bottom, then Lw2 brings it up.', ...red(8), ends: 'has WYO', show: 'centres' },
      { t: 'Blue: the first bar', p: 'The line at the back is there already, by luck. One bar joins it from the front.', ...red(9), ends: 'has WYO', show: 'centres' },
      { t: 'Blue: the second bar', p: 'Orange opens and closes on the way. Four centres are done, and red and green are left.', ...red(10), ends: 'has WYOB', show: 'centres' },
      { t: 'Red and green', p: 'The last two together, in small steps: every wide turn is taken back after the top or the front has moved.', ...red(11), ends: 'centres', show: 'centres' }],
    link: ['four/lesson:centres', '4x4: the first centres'],
    slips: ['A centre does not go where the middle piece of its side says: the middle piece is always right. Build the colour around it.'],
    doit: [['practice:first', 'Practise a centre', 'Finish one centre from a scramble.']] },
  { id: 'last-centres', level: START, title: 'The last two centres', about: 'In, turn, out. Three moves fix the most common mistakes.', text: [
    'Hold the two centres on top and in front. The basic move is Rw, a turn of the top, Rw\'. Whatever is in the right column in front changes places with something on top.',
    'First bring the pieces that are wrong into that column, by turning the front. Then turn the top so that the pieces you want are where the column will pass. The three cases below are this one idea.',
    'If only single pieces are wrong, use the longer cases, or do two trips. The case finder tells you the case for any picture you tap in.'],
    list: c => c.set === 'centres' && ['centres-3', 'centres-7', 'centres-13'].includes(c.id), link: ['four/lesson:last-centres', '4x4: the last two centres'],
    slips: ['More pieces are wrong than before: the column was not turned back. Do Rw and Rw\' as a pair.'],
    doit: [['solver', 'Open the case finder', 'Tap in your two centres to find their case.']] },
  { id: 'edges', level: START, title: 'Joining edges', about: 'Three rounds, one at a time, and why each edge was chosen.', text: [
    'An edge is whole when both outer pieces match the middle one. The outer pieces are called wings. A round is the one of the 4x4: slide, swap, slide back.',
    ['Pick a middle piece and find a wing that matches it.', 'Hold them in two of the four upright edges, front left, front right, back left or back right, so that a slide brings them together: Uw moves the upper wings, Dw the lower ones.', 'Before the swap, look at the wing that the slide took away. The edge to swap in has the middle piece that matches it.', 'Swap with three outer turns, then slide back.'],
    'It is fine if a round joins only one wing. The other comes later. The three rounds below begin the solve from the centre lessons.'],
    cases: [
      { t: 'Round 1: a wing to the front left', p: 'The front left has a white and blue middle. A white and blue wing lies at the top of the front right, so Uw brings it across. The slide takes the green and yellow wing away from the front left. So the green and yellow middle from the top goes in, and Uw\' brings that wing back to it.', ...round5(0), ends: 'any', show: 'edges' },
      { t: 'Round 2: a wing to the back', p: 'The back right has a red and yellow middle and one wing. The second wing is on the left of the bottom. R\' D2 R puts it on the front right, at the top, and Uw\' carries it to the back right. The first edge is whole. This time the slide joins nothing: it is there for the way back.', ...round5(1), ends: 'edges1', show: 'edges' },
      { t: 'Round 3: the wing comes home', p: 'The front left has a white and blue wing at the bottom, under another middle. The top right has a white and blue middle with one wing. Dw\' slides the loose wing away, L\' U2 L puts that edge at the front left, and Dw brings the wing back under it. Two edges are whole.', ...round5(2), ends: 'edges2', show: 'edges' }],
    link: ['four/lesson:edges', '4x4: joining edges'],
    slips: ['The centres are broken after a round: the slide back used another layer. Uw goes back with Uw\', Dw\' with Dw.', 'A round joined nothing: the slide took the wing the wrong way. Look at which wing moves before you turn.'],
    doit: [['practice:edge', 'Practise joining edges', 'Join at least one more wing and keep the centres whole.']] },
  { id: 'edges-rest', level: START, title: 'The rest of the edges', about: 'The same rounds, up to the last two.', text: [
    'The solve goes on. Ten edges need eleven rounds in all, and you have seen three.',
    'After each slide, look at the edge you are about to swap in. Choose one whose partner lies beside the slide, so that the slide back joins it.',
    'Sometimes an outer turn comes first, to bring an edge into an upright place. If a wing is the wrong way round, flip its edge with R F\' U R\' F, as on the 4x4.'],
    cases: [
      { t: 'More rounds', p: 'Step through them one turn at a time and name the edge that each slide is for. Five edges are whole at the end.', ...red(13), ends: 'edges5', show: 'edges' },
      { t: 'Up to ten', p: 'Now the half joined edges pay off, and most rounds finish one or two.', ...red(14), ends: 'edges10', show: 'edges' },
      { t: 'The last two', p: 'Two turns bring them to the top, in front and at the back. The rest is one of the cases of the next lesson. Then the cube is a 3x3.', ...red(15), ends: 'reduced', show: 'edges' }],
    link: ['four/lesson:edges', '4x4: joining edges'],
    slips: ['A finished edge came apart: it stood in an upright place when you slid. Keep finished edges on top and at the bottom.'],
    doit: [['practice:edge', 'Practise joining edges', 'Before each slide, name the edge you will swap in.'], ['practice:last', 'Practise the last four edges', 'Bring four open edges down to two.']] },
  { id: 'last-edges', level: START, title: 'The last two edges', about: 'Hold them on top, in front and at the back.', text: [
    'When ten edges are done there is nothing left to swap in. Bring the two open ones to the top, one in front and one at the back. Look at the four outer pieces, and compare each with the middle piece beside it.',
    'Two cases share the same seven moves in the middle, and only the wide turns around them differ. Learn those first. They are below, together with the shortest one.',
    'All 13 are in the library. Four of the 23 ways the last two edges can lie look like none of the pictures. Then turn one edge over with outer turns first. The case finder tells you how. If only one single edge is flipped, that is the parity, and it has its own lesson.'],
    list: c => ['edges-1', 'edges-2', 'edges-4'].includes(c.id), link: ['four/lesson:last-edges', '4x4: the last two edges'],
    slips: ['No picture matches: turn one of the two edges over with outer turns, then look again.'],
    doit: [['practice:alg', 'Practise the cases', 'Do each alg until you know it without the screen.'], ['solver', 'Open the case finder', 'Tap in your own two edges.']] },
  { id: 'parity', level: START, title: 'The only parity', about: 'Both outer pieces of one edge are the wrong way round.', text: [
    'Everything is joined but one edge: its middle piece is right, and the two beside it show the other colour. This is the OLL parity of the 4x4, seen earlier. An odd number of quarter turns of the second layer is missing.',
    'You do it before the 3x3 part begins, so it cannot surprise you later. Hold the edge on top, in front.',
    'There is no PLL parity on a 5x5. The middle pieces are those of a real 3x3, and the rest follows them.'],
    list: c => c.id === 'edges-6', tail: ['It comes up in half of all solves, sometimes hidden in another case of the last two edges. The algs of the library take care of it.'],
    link: ['four/lesson:oll-parity', '4x4: one edge flipped'],
    slips: ['Centres are broken after the alg: a wide turn and a single layer were mixed up. Build the centres and join the edges again.'],
    doit: [['library:edges', 'Open the last two edges', 'The parity case is among them.']] },
  { id: 'three', level: START, title: 'The 3x3 at the end', about: 'Nothing new, only a bigger cube in your hands.', text: [
    'Solve it like a 3x3, with outer turns. There is no parity left, so the last layer is one of the OLL and PLL cases you know.',
    'Turn a little slower than on a 3x3. A layer that stands a bit crooked blocks more here, and an edge that comes apart costs you more than the time you win.'],
    link: ['timer/5x5', 'Open the timer'],
    slips: ['One edge looks flipped on the last layer: its wings do not match its middle piece. It was never joined, so run the parity alg on it.'] },

  { id: 'yau', level: FAST, title: 'Yau on a 5x5', about: 'The cross early, as on the 4x4.', text: [
    'The order from the 4x4 works here too. Two centres across from each other, three cross edges on the left, the other four centres, the last cross edge, and then the other eight edges with the cross at the bottom.',
    'The early edges cost more here, since each has three pieces. Join the middle piece and one outer piece first, then add the other. Rw and Lw both keep the centres on the left and on the right whole.',
    'While you build the four centres, only the top, Rw, 3Rw and the layers between may turn. The left side with your cross edges stays as it is, and the gap is on top.',
    'Most fast solvers use this on the 5x5. If it feels slow at first, use plain reduction until your centres run well. The order of the steps is quick to change later.'],
    cases: [{ t: 'The last cross edge', p: 'The pattern for the end of the cross: a wide turn, the right side out of the way, and the wide turn back. Here it joins three edges at once.', ...from("Rw U' R U Rw'", { show: 'edges' }) }], link: ['four/lesson:yau', 'See a whole Yau solve on the 4x4'] },
  { id: 'freeslice', level: FAST, title: 'Sliding without going back', about: 'Leave the centres open until many edges are done.', text: [
    'You do not have to close the centres after each edge. Leave the slide open, join an edge, swap it for an unfinished one, slide on in either direction, and join the next. The centres are put right once at the end. This is called free slicing.',
    'It saves many of the wide turns. The price is that you see less: the centres no longer help you to tell the sides apart, so you go by the pieces alone.',
    'Use it for the first five or six edges. After that there are fewer places for new ones, and normal rounds are safer.'],
    cases: [{ t: 'Two edges, one slide open', p: 'Slide, swap on the left, slide twice as far, swap on the right, and close.', ...from("Uw L' U' L Uw2 R U R' Uw", { show: 'edges' }) }],
    link: ['four/lesson:edges', '4x4: joining edges'] },
  { id: 'all-centres', level: FAST, title: 'Centre cases worth knowing', about: 'Single pieces need longer algs.', text: [
    'A bar for a bar takes three moves, and you hardly have to think. Most of the time goes into the last one or two pieces. There are two cases with a single piece on each side, one for the corner pieces and one for those beside the middle.',
    'Learn those two first. They are below. The others are combinations: two trips with a turn of the top between them.',
    'Better still, avoid them. If you look for the last bar as a whole, you rarely end with single pieces.'],
    list: c => ['centres-1', 'centres-2'].includes(c.id), link: ['four/lesson:last-centres', '4x4: the last two centres'],
    doit: [['library:centres', 'Open all centre cases', 'Learn the two single piece cases first.']] },
  { id: 'all-edges', level: FAST, title: 'All cases of the last two edges', about: '13 cases, and fewer ideas than that.', text: [
    'Look at the front edge first. Does the left piece match the middle? Does the right one? Is a piece from the other edge there? Then look at the back in the same way. These few questions name nearly every case. For the few that look like no picture, use the case finder.',
    'You will notice pairs: many cases have a mirror image, and its alg is the same with left and right exchanged. So there is much less to learn than the number says.',
    'Without the alg you can always go on in two steps. So take your time, and learn them in the order of your plan.'],
    list: c => c.set === 'edges' && ['edges-3', 'edges-8', 'edges-9'].includes(c.id), link: ['four/lesson:last-edges', '4x4: the last two edges'],
    doit: [['plan', 'Open your plan', 'The cases come in the order to learn them.']] },
  { id: 'look', level: FAST, title: 'Where the time goes', about: 'Find out which part takes you longest.', text: [
    'For most people the centres take longest at first, and later the edges. Time each part once on its own. It tells you what to practise.',
    'In the centres, look for whole bars and not for single pieces. When you place one bar, your eyes should already be on the next side.',
    'In the edges, decide while you swap: which piece will be beside the slide next, and where is its partner? Turning steadily without stops is worth more than fast turns with pauses.',
    'In inspection, plan the line and the first bar of white. Better solvers plan the whole first centre.'],
    link: ['four/lesson:look', '4x4: where the time goes'],
    doit: [['practice', 'Practise', 'Time your centres and your edges apart.']] },
];

const SIX = [
  { id: 'pieces', level: START, title: 'What is new', about: 'More of the same, and one new kind of piece.', text: [
    'A 6x6 has 152 pieces that you can see. No centre is fixed, as on the 4x4, so you have to know the order of the colours. Every centre has 16 pieces, and every edge has four.',
    'New are the centre pieces that lie neither in a corner nor in the middle. They come in two kinds, left ones and right ones, and a left one can never take the place of a right one. That is why a piece sometimes seems to fit and does not.',
    'An edge has two outer pieces and two inner ones. The outer ones stay outer, and the inner ones stay inner.',
    'You need no new idea: centres, edges, 3x3. Both parities of the 4x4 are back.'],
    cases: [{ t: 'Two and three layers', p: 'Rw takes two layers, 3Rw takes three, which is half of the cube.', setup: '', alg: "Rw Rw' 3Rw 3Rw' 2R 2R' 3R 3R'", ends: 'solved' }],
    link: ['four/lesson:pieces', '4x4: the pieces'],
    slips: ['A piece will not fit a place that looks right: it is of the other kind, left or right. Look for its mirror twin.'] },
  { id: 'centres', level: START, title: 'Four bars for a centre', about: 'The two in the middle first.', text: [
    'A centre is four bars of four pieces. Build the two bars in the middle first and join them. They form a block of two by four. Then add the outer bars, one on each side.',
    'An outer bar has a corner piece at each end, and between them one left and one right piece. If two pieces refuse to fit together, you probably have two of the same kind.',
    'The order is that of the 4x4: white, yellow across from it, then the other four with white and yellow at the sides. 3Rw brings in the bars near the middle, Rw the outer ones.',
    'Compare the colours before you begin the third and the fourth centre. With white on the left, go round from the top to the front, the bottom and the back: red, green, orange, blue. You may start at any of the four, but the order stays.'],
    cases: [
      { t: 'The inner bars', p: 'Three layers go in, the top turns, and they come out again. Half a centre goes from one side to the other.', ...from("3Rw U2 3Rw'", { show: 'centres' }) },
      { t: 'An outer bar', p: 'The same with two layers. Only the outer bar changes over.', ...from("Rw U2 Rw'", { show: 'centres' }) }],
    link: ['five/lesson:one-bar', '5x5: one bar, turn by turn'],
    slips: ['Two bars refuse to make a centre: one of the pieces is of the wrong kind, left or right. Swap it with its twin.'],
    doit: [['practice:first', 'Practise the first centre', 'Finish one centre from a scramble.']] },
  { id: 'last-centres', level: START, title: 'The last two centres', about: 'Full bars first, then single pieces.', text: [
    'Swap full bars as long as you can. What is left are one to four single pieces on each side, and for these the library has 32 cases with the names of SpeedCubeDB.',
    'You need two of them in the beginning: one swaps a single inner piece, one a single outer piece. Everything else is a mix, and doing two short ones is fine.',
    'Tap your centres into the case finder if you are lost. It shows the case, or the full bars you should swap first.'],
    list: c => c.group === 'One to swap', link: ['four/lesson:last-centres', '4x4: the last two centres'],
    slips: ['No case matches: swap the full bars first, then look again or use the case finder.'],
    doit: [['solver', 'Open the case finder', 'Tap in your two centres.']] },
  { id: 'edges', level: START, title: 'Four pieces for an edge', about: 'Two slides, one for the outer pieces and one for the inner ones.', text: [
    'The first two pictures are one position made for this lesson. Each round is chosen the same way: see what the front left lacks and slide it over, with 3U for an inner piece and with Uw for an outer one. The slide takes a piece away from the front left, so swap in the edge it belongs to: the slide back gives it back.',
    'Join the inner two first, or an inner with an outer one, and collect the rest in later rounds. The round is the one you know: slide, swap, slide back. Now you can slide with Uw for the outer pieces, or with 3Uw for both at once.',
    'On the way, treat an edge with three matching pieces as nearly done, and look for the fourth.',
    'With two edges left, hold them in front and at the back of the top. If outer or inner pieces of one edge are flipped, the cases below join it.',
    'With one such edge you cannot see which two pieces are the flipped ones, because there is no middle piece to compare them with. Either alg joins the edge. If you turned the other pair, the whole edge is flipped, and that is the OLL parity at the end.'],
    cases: [
      { t: 'Round 1: an inner piece', p: 'The front left is yellow and green except one inner piece, second from the top. The missing piece is at the front right at the same height. 3U moves that layer alone and takes it across. It takes a yellow and orange piece away, so the edge with two yellow and orange pieces comes in from the top, and 3U\' gives it the third.', ...from(SIX_ROUNDS[0], { setup: undo(SIX_ROUNDS.join(' ')), ends: 'edges9', show: 'edges' }) },
      { t: 'Round 2: an outer piece', p: 'Now only outer pieces are wrong. The front left wants its top piece, and the front right has it, so Uw slides it over. That takes the green and red piece away to the back. So the green and red edge comes in from the top, and Uw\' brings the piece back as its fourth. All edges are whole.', ...from(SIX_ROUNDS[1], { show: 'edges' }) },
      { t: 'Three layers at once', p: 'The inner and the outer pieces travel together, so three edges can be finished in one round.', ...from("3Uw L' U' L 3Uw'", { show: 'edges' }) }],
    list: c => c.set === 'edges', link: ['four/lesson:edges', '4x4: joining edges'],
    slips: ['The centres are broken after a round: the slide back used another layer. 3U goes back with 3U\', Uw with Uw\'.'],
    doit: [['practice:edge', 'Practise joining edges', 'Join at least one more piece and keep the centres whole.']] },
  { id: 'last-four', level: START, title: 'The last four edges', about: 'From four open edges to two, then one alg.', text: [
    'With eight edges finished, stop collecting piece by piece. Only four edges are open, so you can look at all of them before you turn.',
    ['Bring the open edges where you see them: two upright in front, left and right, and two on top.',
      'Take the upright edge that lacks the fewest pieces, and find what it lacks.',
      'The missing piece is in the other upright edge, at the same height as the gap: slide it over. The edge is whole, and an open edge from the top goes in for it before you slide back.',
      "The missing piece is at another height: turn the front right edge over with R F' U R' F. Its gap is now at the other end.",
      "The missing piece is in an edge on top: slide first, swap that edge in, and the slide back brings the piece. R U R' and F' U' F put an edge in opposite ways up, so choose the one that brings the piece to the right height.",
      'Do this until two edges are open. Two or three rounds are usually enough.'],
    'The last two take one alg or two. Look at the two inner pieces of each edge first. If they do not agree, hold the edges in front, left and right, and use the 4x4 algs for the last two edges with 3Uw in place of Uw. Now read the inner pair as one middle piece. The edge looks like one of a 5x5, and the 5x5 algs finish it: hold the edges on top, in front and at the back. Two layers stay two, and three layers become four.',
    'If only one edge is left, some of its pieces are flipped, and the lesson before this one has the algs.'],
    cases: [
      { t: 'Round 1: the piece is beside it', p: "Four edges are open, and you see all of them. The green and orange edge at the front right lacks its top piece. That piece is at the top of the front left, so Uw' takes it across. The whole edge goes up, and the edge with three green and white pieces comes down for it. Nine edges are whole.", ...chainOf(LAST_SIX, 0), ends: 'edges9', show: 'edges' },
      { t: 'Round 2: the piece is on top', p: "The green and white edge at the front right lacks its top piece. That piece is in the edge at the top front. So Uw slides first, F U' F' puts that edge in on the left, and Uw' brings the piece across. Ten edges are whole.", ...chainOf(LAST_SIX, 1), ends: 'edges10', show: 'edges' },
      { t: 'The last two', p: 'F turns the front one up. Now one edge is in front and one at the back, and each has one piece of the other. The library has this one: the case One piece each. Most endings take the two steps below.', ...chainOf(LAST_SIX, 2), ends: 'solved', show: 'edges' },
      { t: 'Another ending: the inner pieces', p: "Only the front left and the front right edge are open here. This is the 4x4 case At the same height, with three layers for two. After it the two inner pieces of each edge agree, but the outer ones do not yet.", ...chainOf(TWO_SIX, 0), ends: 'any', show: 'edges' },
      { t: 'Then the outer pieces', p: "R U' F brings both edges to the top, in front and at the back. With the inner pair as the middle piece, this is Edges 1 of the 5x5, and its alg stays as it is.", ...chainOf(TWO_SIX, 1), ends: 'solved', show: 'edges' }],
    list: c => c.id === 'edges-one-piece-each', link: ['five/lesson:last-edges', '5x5: the last two edges'],
    slips: ['A finished edge came apart: it stood upright when you slid, and the slide back did not undo the slide. Finished edges may stand upright at the back, as long as you swap only in front and slide back with the same layers.'],
    doit: [['practice:last', 'Practise the last four edges', 'Bring four open edges down to two.']] },
  { id: 'parity', level: START, title: 'The parities at the end', about: 'The 4x4 algs with one layer more.', text: [
    'The 3x3 part can end with the same two surprises as on a 4x4. One flipped edge is the OLL parity. Two edges that changed places are the PLL parity.',
    'The algs are the same ones, with three layers wherever the 4x4 has two. Rw becomes 3Rw. Where the 4x4 turns a single inner layer, two inner layers turn here. That is written with two moves: 3Rw2 R2 turns three layers and then takes the outer one back.',
    'If only the outer or only the inner pieces of an edge are flipped, you are still in the edges, and the lesson about four pieces for an edge has the alg.'],
    list: c => c.id === 'oll-front' || c.id === 'pll-opposite-edges', link: ['four/lesson:oll-parity', '4x4: one edge flipped'],
    slips: ['The centres are broken after a parity alg: a turn moved two layers where the 6x6 wants three. Build them again, then redo the alg slowly.'],
    doit: [['practice:parity', 'Practise: parity or not', 'Say for each position whether a 3x3 could show it.']] },
  { id: 'look', level: FAST, title: 'Faster on a big cube', about: 'The centres decide.', text: [
    'The centres are the longest part of a 6x6 solve. So practise them alone: scramble, do the six centres, scramble again.',
    'Learn to see bars and halves of bars at a glance. While you add one bar, find the pieces for the next. A steady speed without stops is the goal.',
    'Yau works here as well, with three cross edges after the first two centres. Many fast solvers use it. Others do all the centres first, because the cross edges are long to build. Try both when your centres run well.'],
    link: ['four/lesson:yau', '4x4: the idea of Yau'] },
];

const SEVEN = [
  { id: 'pieces', level: START, title: 'What is new', about: 'A 5x5 with one layer more on each side.', text: [
    'A 7x7 has 218 pieces that you can see. The middle of each centre is fixed again, so the colours cannot get into the wrong order. A centre has 25 pieces, and an edge has five.',
    'As on the 6x6 there are left and right pieces in the centres. As on the 5x5 there is a middle edge piece, and no parity in the 3x3 part.',
    'It is the largest cube that is solved in competitions. It is long, but nothing on it is harder than on the 5x5 and the 6x6.'],
    cases: [{ t: 'Two, three and the middle', p: 'Rw takes two layers, 3Rw three. M is only the layer in the middle.', setup: '', alg: "Rw Rw' 3Rw 3Rw' M M'", ends: 'solved' }],
    link: ['five/lesson:pieces', '5x5: what is new'],
    slips: ['A centre piece will not fit a place that looks right: left and right pieces cannot take each other\'s place. Look for its mirror twin.'] },
  { id: 'centres', level: START, title: 'Five bars for a centre', about: 'From the middle to the outside.', text: [
    'Make the line through the fixed piece first: five pieces. Then a bar on each side of it, and at last the two outer bars. The line needs M or two wide turns, the inner bars 3Rw, and the outer bars Rw.',
    'Collect two bars at once if you can. An inner and an outer bar next to each other are a block of two by five, and 3Rw takes both in with a single trip.',
    'Then the order is the usual one: white, yellow, and four centres with these two at the sides.'],
    cases: [
      { t: 'Two bars in one trip', p: '3Rw carries the outer and the inner bar together.', ...from("3Rw U2 3Rw'", { show: 'centres' }) },
      { t: 'Only the outer bar', p: 'Two layers, and the inner bar stays.', ...from("Rw U2 Rw'", { show: 'centres' }) },
      { t: 'Only the inner bar', p: 'The third layer alone, there and back.', ...from("3R U2 3R'", { show: 'centres' }) }],
    link: ['five/lesson:one-bar', '5x5: one bar, turn by turn'],
    slips: ['A finished centre is split: a wide or middle turn was not turned back. Undo until it is whole.'],
    doit: [['practice:first', 'Practise the first centre', 'Finish one centre from a scramble.']] },
  { id: 'last-centres', level: START, title: 'The last two centres', about: 'The cases of the 5x5, with blocks for pieces.', text: [
    'Think of the centre as a 5x5 centre: the four pieces in a corner are one block, and the two pieces between the corners are another one. If your blocks are whole, the 5x5 cases work with 3Rw in place of Rw.',
    'If the blocks are not whole, use smaller trips: Rw for the outer part, a single 3R for the inner one. Go from the big to the small.'],
    list: c => ['centres-3', 'centres-7', 'centres-13'].includes(c.id), link: ['five/lesson:last-centres', '5x5: the last two centres'],
    slips: ['A 5x5 case breaks your blocks: the blocks were not whole. Use smaller trips for the pieces that are loose.'],
    doit: [['solver', 'Open the case finder', 'Tap in your two centres.']] },
  { id: 'edges', level: START, title: 'Five pieces for an edge', about: 'The middle piece leads.', text: [
    'The first two pictures are one position made for this lesson. Each round is chosen the same way: see what the front left lacks and slide it over, with 3U for an inner piece and with Uw for an outer one. The slide takes a wing away from the front left, so swap in the edge it belongs to: the slide back gives it back.',
    'The middle piece tells you the edge, and four more belong to it: an inner and an outer one on each side. Slide with 3Uw when both on one side are together, with Uw when only the outer one is missing.',
    'It pays to collect the two on one side first, then add them with a single slide. For the first half of the edges it is fine to leave the centres open, as in the 5x5 lesson about sliding.',
    'The last two edges have the 13 cases of the 5x5 with three layers for two. If only one layer is flipped, there is an alg for each layer. They are below.'],
    cases: [
      { t: 'Round 1: the inner wing', p: 'The front left is yellow and green except one wing beside the outer one, second from the top. The missing wing is at the front right at the same height, so 3U takes it across. It takes a yellow and orange wing away, so the yellow and orange edge comes in from the top: it has its middle and two wings, and 3U\' gives it the third.', ...from(SIX_ROUNDS[0], { setup: undo(SIX_ROUNDS.join(' ')), ends: 'edges9', show: 'edges' }) },
      { t: 'Round 2: the outer wing', p: 'Only outer wings are wrong now. The front left wants its top piece, and the front right has it, so Uw slides it over. That takes the green and red wing away to the back. So the green and red edge comes in from the top, and Uw\' brings the wing back as its last one. All edges are whole.', ...from(SIX_ROUNDS[1], { show: 'edges' }) },
      { t: 'Inner and outer together', p: 'Three layers slide, three outer turns swap, and three layers go back.', ...from("3Uw L' U' L 3Uw'", { show: 'edges' }) }],
    list: c => /wings/.test(c.id), link: ['five/lesson:freeslice', '5x5: sliding without going back'],
    slips: ['An edge is whole except one layer: only one layer is flipped. Use the alg for that layer.'],
    doit: [['practice:edge', 'Practise joining edges', 'Join at least one more piece and keep the centres whole.']] },
  { id: 'last-four', level: START, title: 'The last four edges', about: 'From four open edges to two, then one alg.', text: [
    'With eight edges finished, stop collecting piece by piece. Only four edges are open, so you can look at all of them before you turn.',
    ['Bring the open edges where you see them: two upright in front, left and right, and two on top.',
      'Take the upright edge that lacks the fewest pieces, and find what it lacks.',
      'The missing piece is in the other upright edge, at the same height as the gap: slide it over. The edge is whole, and an open edge from the top goes in for it before you slide back.',
      "The missing piece is at another height: turn the front right edge over with R F' U R' F. Its gap is now at the other end.",
      "The missing piece is in an edge on top: slide first, swap that edge in, and the slide back brings the piece. R U R' and F' U' F put an edge in opposite ways up, so choose the one that brings the piece to the right height.",
      'Do this until two edges are open. Two or three rounds are usually enough.'],
    'The last two take one alg or two. Hold them on top, one in front and one at the back, and look only at the three middle pieces of each edge. If they do not agree, they are a case of the 5x5: use its alg with three layers for two. Then the three middle pieces count as one, and the outer pieces are a 5x5 case again, now with two layers. Where the 5x5 alg turns three layers, turn five.',
    'If only one edge is left, some of its pieces are flipped, and the lesson before this one has an alg for each layer.'],
    cases: [
      { t: 'Round 1: the piece is beside it', p: "Four edges are open, and you see all of them. The red and green edge at the front right lacks its top piece. That piece is at the top of the front left, so Uw' takes it across. The whole edge goes up, and the open edge on the right of the top comes down for it. Nine edges are whole.", ...chainOf(LAST_SEVEN, 0), ends: 'edges9', show: 'edges' },
      { t: 'Round 2: two pieces at once', p: "Now the front left has two green and white pieces, its upper two. The other three are together at the top front. 3Uw slides both layers away, F U' F' puts the edge with the three in, and 3Uw' brings the two back. Ten edges are whole.", ...chainOf(LAST_SEVEN, 1), ends: 'edges10', show: 'edges' },
      { t: 'The last two', p: "F' turns the front one up. One edge is in front and one at the back. Inner and outer pieces agree on each side, so one alg is enough: the case Edges 2.", ...chainOf(LAST_SEVEN, 2), ends: 'solved', show: 'edges' },
      { t: 'Another ending: the middle three', p: 'Here one alg is not enough. The three middle pieces of the two edges are the case Edges 1 of the 5x5, done with three layers. After it they agree, and only outer pieces are wrong.', ...chainOf(TWO_SEVEN, 0), ends: 'any', show: 'edges' },
      { t: 'Then the outer pieces', p: 'With the middle three as one piece, this is Edges 2 of the 5x5, with two layers.', ...chainOf(TWO_SEVEN, 1), ends: 'solved', show: 'edges' }],
    list: c => c.id === 'edges-2', link: ['five/lesson:last-edges', '5x5: the last two edges'],
    slips: ['A finished edge came apart: it stood upright when you slid, and the slide back did not undo the slide. Finished edges may stand upright at the back, as long as you swap only in front and slide back with the same layers.'],
    doit: [['practice:last', 'Practise the last four edges', 'Bring four open edges down to two.']] },
  { id: 'look', level: FAST, title: 'Keep it steady', about: 'A solve of several minutes needs a rhythm.', text: [
    'The centres are by far the longest part. Divide them in your head: two centres, four centres, all six. Compare these times from week to week. They tell you more than the time of the whole solve.',
    'A 7x7 is heavy, and a hurried turn locks up. Turn at the speed at which you can still look ahead.',
    'After the centres breathe once and look for edges with three matching pieces. In a long solve a quick look like this pays for itself.'],
    link: ['timer/7x7', 'Open the timer'] },
];

export const LESSONS = { four: FOUR, five: FIVE, six: SIX, seven: SEVEN };
