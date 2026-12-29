// Square-1: what each lesson says and shows. No page code here: tests/test_sq_lessons.py runs every example on the simulator.
import { undo } from './sq3d.js';

const back = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
// `cases`: a setup and moves, with `ends`: what is true afterwards, a step that is done or 'solved'. `step`: what the picture leaves grey.
// `list`: cases of the library shown below the text.
export const LESSONS = [
  { id: 'pieces', level: 'Your first solve', title: 'What is on a Square-1', about: 'Wide corners, narrow edges, and a middle in two parts.', text: [
    'A Square-1 has a top layer, a bottom layer and a thin middle. Each of the two layers has four corners and four edges when it is solved. The middle is only two parts.',
    'Seen from above, a corner is twice as wide as an edge. A layer is a full circle of twelve small steps: an edge takes one of them and a corner two. That is why the pieces can change places in ways a cube does not know, and why the puzzle loses its shape.',
    'A layer can hold as few as two corners, with eight edges, or as many as six, with no edge at all. Twelve steps are always full.',
    'In this app yellow is on top, white below, and red in front. Hold it so that, in front, the narrow part of the middle is on the left. If yours has other colours, only the names here are different.'],
    cases: [{ t: 'One slice', p: 'The right half turns over once. The layers are no longer square. A second slice brings everything back.', setup: '', alg: '/ /', ends: 'solved' }] },
  { id: 'moves', level: 'Your first solve', title: 'How moves are written', about: 'Two numbers for the layers, and a stroke for the slice.', text: [
    'Moves are written as two numbers with a comma, such as 3,0. The first number is for the top, the second for the bottom. Each counts small steps, twelve to a full turn, so 3 is a quarter turn.',
    'A number above zero turns the layer clockwise as you look straight at it: the top as seen from above, the bottom as seen from below. A minus sign turns it the other way.',
    'The stroke / is the slice. The whole right half goes around by half a turn, with its part of the top, the middle and the bottom. There is no other move.'],
    cases: [{ t: 'The top', p: 'A quarter turn there and back, then one small step there and back.', setup: '', alg: '3,0 -3,0 1,0 -1,0', ends: 'solved' },
      { t: 'The bottom', p: 'The same below. Drag the puzzle to look at it from there.', setup: '', alg: '0,3 0,-3 0,1 0,-1', ends: 'solved' }] },
  { id: 'cut', level: 'Your first solve', title: 'When you can slice', about: 'No corner may lie across the cut.', text: [
    'The cut runs through the whole puzzle, from just left of the middle of the front to just right of the middle of the back. A slice is possible only when it runs between two pieces, in front and at the back, in both layers.',
    'When a corner lies across it, turn that layer a little until the cut is free. Never use force: if the slice does not move, a corner is in the way.',
    'From a solved puzzle 1,0 and 0,-1 leave the cut free, and 0,0 does too. That is why so many algs begin with 1,0 or 0,-1. The pictures show the cut as a white line, or a black one in the light theme.'],
    cases: [{ t: 'One step first', p: 'The top moves one step and the cut is still free. Then the slice, and the same way back.', setup: '', alg: '1,0 / / -1,0', ends: 'solved' }] },
  { id: 'steps', level: 'Your first solve', title: 'The way through a solve', about: 'Shape, corners, edges, and then the places.', text: [
    'First you make both layers square again, without looking at colours. This step is called cube shape.',
    'Then the corners go to their layer, yellow on top and white below, and after them the edges. Now the top is all yellow and the bottom all white.',
    'Last come the places: first the corners of both layers, then the edges. In half of all solves an odd number of trades is left at the end. That is parity, and it has algs of its own.',
    'For all steps after the shape, eight algs are enough at the beginning. You do some of them more than once and look again in between. In your study plan they are the stage Eight algs for the whole solve. At the very end the middle may need one short alg more.'],
    link: ['plan', 'Open your plan'] },
  { id: 'shape', level: 'Your first solve', title: 'Back to a square', about: 'Learn it from the end: which shapes are one slice away, then two, then three.', text: [
    'Look only at corners and edges. The top and the bottom together have one of 170 pairs of shapes, and one of those is square on both layers.',
    'Learn it from the end. Only one pair is a single slice away: a kite on both layers. Three pairs need two slices, and thirteen need three. That makes seventeen cases, and everything else turns into one of them on the way.',
    'At first, look up your shape in the case finder and follow the alg one slice at a time. Look at both layers after each slice. Soon you will see the last three slices without help.',
    'None of the pairs needs more than seven slices, and most need five or fewer.'],
    cases: [back('/ -3,-3 /', { t: 'From a barrel on both layers', p: 'One slice makes two kites, both layers turn by a quarter, and the last slice makes the squares.', step: 'cs', ends: 'cs' })],
    list: ['cs-1', 'cs-2', 'cs-3', 'cs-4'], link: ['solver', 'Open the case finder'] },
  { id: 'corners', level: 'Your first solve', title: 'Corners up', about: 'Yellow corners to the top, white ones to the bottom.', text: [
    'Both layers are square now. Look for the white corners in the top. As many yellow ones are in the bottom, and they have to change places.',
    'There are seven cases, and none needs more than three slices. The edges get mixed on the way, which does not matter yet.',
    'With two of them you can do the rest: the one with two neighbours on both layers, which is a single slice, and the one with a single corner. Every other case is then two algs long, if you hold it the right way. The case finder has one alg for each, of three slices or fewer.'], list: ['co-1', 'co-2'], link: ['practice:corners', 'Practise the corners'] },
  { id: 'edges', level: 'Your first solve', title: 'Edges up', about: 'The same for the edges, without breaking the corners.', text: [
    'Now look at the edges that are in the wrong layer. Again there are seven cases, and the corners stay in their layers.',
    'Start with two edges across from each other, which takes two slices, and with two neighbours, which takes four. These two do the cases where both layers look like the picture. For any other case use the case finder: each has one alg of five slices or fewer.'], list: ['eo-1', 'eo-2'], link: ['practice:edges', 'Practise the edges'] },
  { id: 'corner-places', level: 'Your first solve', title: 'Corner places', about: 'One alg is enough, twice at most.', text: [
    'From here on the side colours count. Look at one layer and compare the two corners at the ends of each side. If they show the same colour on all four sides, the corners of this layer are done.',
    'If they match on one side only, two neighbours have to trade places. This is called Adj. If they match on no side, two corners across from each other have to trade. This is called Opp.',
    'The case Adj on both layers comes up in almost half of all solves, and it has a short alg. For it, hold the matching corners at the back on both layers.',
    'In every other case, hold a matching pair on the left or on the right, and a layer without exactly one matching side any way you like. Do the alg once. Now it is Adj on both layers: bring both matching pairs to the back and do it again.'], list: ['cp-2'], link: ['library:cp', 'See all eight'] },
  { id: 'edge-places', level: 'Your first solve', title: 'Edge places', about: 'Two short algs that together solve every case without parity.', text: [
    'Only the edges are left. Turn each layer until its corners fit the side they belong to, and see which edges are home.',
    'Opp means that two edges across from each other trade places, and Adj that two neighbours do. O is a circle of all four, W a circle that jumps across. The other names are those of a 3x3: Ua, Ub, H and Z.',
    'Learn Opp on both layers, with three slices, and Adj on both layers, with four. One after the other, with the layers turned in between, they solve every case without parity in four algs or fewer. To know which one and how to hold it, give your edges to the case finder. It names one alg for your case.',
    'The library has all 49 cases. When you know these two, learn the cases with only one layer to solve.'], list: ['ep-9', 'ep-10'], link: ['solver', 'Open the case finder'] },
  { id: 'parity', level: 'Your first solve', title: 'Parity', about: 'It comes in half of all solves, and one alg is enough.', text: [
    'Count what has to change places. When one layer needs an odd number of trades and the other an even one, no alg of the last lesson can finish. The simplest sign: two edges of one layer trade places, and everything else is home.',
    'The scramble and the way you take to the square decide it together. From the same scramble one way can end with parity and another without. Once both layers are square, none of the algs before this lesson changes it. You only see it at the end.',
    'One alg is enough at first: it trades two edges across from each other in the top and leaves the rest. It has ten slices. Afterwards the edges have an even number of trades left, and you go on as before.'], list: ['par-3'], link: ['library:par', 'See the parity algs'] },
  { id: 'middle', level: 'Your first solve', title: 'The middle', about: 'Three quick slices when it is turned over at the end.', text: [
    'Every slice turns one part of the middle over. After an even number it fits again, after an odd number it does not. The library says at each alg whether it turns the middle over.',
    'When everything else is solved and only the middle is wrong, do the alg below. It turns the top by half a turn each time, so it is quick.',
    'Leave it for the end. Any alg before that may put it right for free.'],
    cases: [{ t: 'Turn the middle over', p: 'Three slices, with half a turn of the top in between.', setup: '/ 6,0 / 6,0 / 6,0', alg: '/ 6,0 / 6,0 / 6,0', ends: 'solved' }] },
  { id: 'shapes-more', level: 'Getting faster', title: 'More shapes', about: 'See the whole way to the square before you start.', text: [
    'You have time to look before a solve. Use it to plan the whole way to the square, so that you can already look for the corners while you do it.',
    'Learn the shapes by the number of slices. Those with four turn into one of the seventeen you know after one slice, so what is new in each of them is one slice and one turn.',
    'Learn a shape together with its counterpart, where top and bottom have changed places. The alg is the same with the two numbers of each turn exchanged.',
    'Names help you to remember them: kite, barrel, shield, scallop, muffin, fists and paws. For layers with two or three corners the numbers say how many edges lie between them.'],
    list: ['cs-5', 'cs-6', 'cs-8', 'cs-9'], link: ['library:cs', 'See the shapes'] },
  { id: 'look', level: 'Getting faster', title: 'Fewer looks', about: 'Which cases save the most.', text: [
    'The other cases for corners up and edges up come first. They are short, and you meet one of them in about six of seven solves. After that, the corner places.',
    'For the edge places, start with the cases that come up most. Adj on both layers is one of them, and so are the cases with a three cycle on both layers. Each comes up sixteen times in 288 solves without parity.',
    'Turn a layer so that a case lies as in the picture while you do the last slice of the step before. The turn is part of it anyway.'], list: ['ep-34', 'ep-35'], link: ['practice:name', 'Name the cases'] },
  { id: 'hands', level: 'Getting faster', title: 'Turning well', about: 'A light grip, and slices up and down in turn.', text: [
    'Hold the left half with your left hand and let the right hand do the slices. A slice is half a turn either way, so go up with one and down with the next. Your wrist then never has to go around.',
    'Turn the layers with the index fingers while the hand is on its way. Small steps such as 1,0 and 0,-1 are the hardest to hit, because the next slice is blocked when they are a little off. Do them slowly at first.',
    'Pairs of numbers such as 3,3 or 1,1 turn both layers at the same time. Practise them as one movement.'], link: ['practice:alg', 'Practise the algs'] },
  { id: 'next', level: 'Getting faster', title: 'What to learn next', about: 'Parity before the first slice.', text: [
    'First all the short steps in one alg each, then the edge places. The shapes can grow beside them, a few at a time.',
    'The fastest cubers see during the inspection whether there will be parity, and choose the way to the square so that none is left. That needs a second alg for every shape and a way to count trades, and it is not in the app yet.'], link: ['plan', 'Open your plan'] },
];
