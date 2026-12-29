// Megaminx: what each lesson says and shows. No page code here: tests/test_mega_lessons.py runs every example on the simulator.
import { undo } from './mega3d.js';

const back = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
// `cases`: a setup and moves, with `ends`: what is true afterwards. `held`: which colour is on top and which in front, when it is not grey and
// light green. `see`: the pieces that keep their colours, besides those between white and the strong colours. `list`: cases of the library shown below the text.
const WHITE = ['D', 'DB'], SLOT = ['F', 'DL'];               // white and green; the white side low between front and right
export const LESSONS = [
  { id: 'parts', level: 'Your first solve', title: 'What is on a Megaminx', about: 'Twelve sides, and the same kinds of pieces as a 3x3.', text: [
    'A Megaminx has twelve sides with five corners each. Every side has a centre that stays where it is, five edges and five corners. That makes 12 centres, 30 edges with two colours and 20 corners with three.',
    'Most of them have six strong colours and six light ones, and each strong colour lies across from its light one: green and light green, blue and light blue, red and orange, purple and pink, yellow and cream. White lies across from grey. If yours has other colours, only the names in this app are different.',
    'If you can solve a 3x3, you know most of what you need. Corners and edges go in with the same moves, there are just more of them. Only the last layer has algs of its own.'],
    cases: [{ t: 'One turn', p: 'A turn is a fifth of the way round. After five of them the side is back.', setup: '', alg: 'R R R R R', ends: 'solved' }] },
  { id: 'moves', level: 'Your first solve', title: 'How moves are written', about: 'The letters of a 3x3, with two new ones at the back.', text: [
    'Hold it with one side on top and one side in front of you. U is the top and F the front. R is the side to the right of the front, L the one to the left. The two sides behind them are BR, back right, and BL, back left.',
    "A letter means: turn this side a fifth of the way round, clockwise as you look straight at it. R' goes the other way. R2 is two fifths, and R2' is two fifths the other way. On a 3x3 those two would be the same. Here they are not, so look at the mark.",
    'The six lower sides seldom need a name. You turn the whole puzzle until the side you want is at the front or on the right.'],
    cases: [{ t: 'The six sides', p: 'Go through it with the button for one move, and do the same on your own.', setup: '', alg: "R R' L L' F F' BR BR' BL BL' U U'", ends: 'solved' },
      { t: "R2 and R2'", p: 'Two fifths there, and two fifths back.', setup: '', alg: "R2 R2'", ends: 'solved' }] },
  { id: 'scramble', level: 'Your first solve', title: 'How to scramble', about: 'Seven lines of large turns that need no names of sides.', text: [
    'Hold it with white on top and green in front. A scramble uses only two large turns and the top. For R++ you hold the left side still and turn all the rest two fifths, clockwise as seen from the right. For D++ you hold the top layer still and turn everything below it two fifths, clockwise as seen from below. R-- and D-- go the other way.',
    "Every line has ten large turns and ends with U or U', one fifth of the top. Seven lines make a scramble. The timer shows them the same way, with a picture to compare."],
    cases: [{ t: 'R++ and D++', p: 'Each large turn and its way back.', setup: '', alg: 'R++ R-- D++ D--', ends: 'solved', held: WHITE }] },
  { id: 'star', level: 'Your first solve', title: 'The star', about: 'Five white edges around the white centre.', text: [
    'It is the cross of a 3x3 with one more arm. Hold white on top. Every white edge has to lie next to the white centre, and its other colour has to match the centre of its side.',
    'Hold the side where the edge belongs in front. An edge that lies in that side with its other colour facing you goes up in one or two turns of it. When white faces you, it would arrive the wrong way round: bring it up and go on as in the second example.',
    'You can place the first edges in any order and turn the top to match them, as on a 3x3. Once this is easy, do it with white at the bottom, because then you already see the pieces for the next step.'],
    cases: [back('F2', { t: 'Straight up', p: 'Two turns of the front bring it into place.', ends: 'star', held: WHITE }),
      back("F U' R U", { t: 'The edge is in its place, but flipped', p: 'It goes to the right, the top makes room, and it comes back the other way round.', ends: 'star', held: WHITE })] },
  { id: 'layer', level: 'Your first solve', title: 'The first layer', about: 'Five pairs of a corner and an edge around the star.', text: [
    'Now the white corners go in, each together with the edge that belongs next to it. This is F2L of a 3x3: bring the two together, then put them in with three moves. There are five slots in place of four.',
    'Hold the puzzle so that the open slot is below the front and the right side, and white is the side under it. The top is then a side that you have not solved, so you can turn it as you like.',
    'If you do not know F2L yet, put the corner in first and the edge after it. It takes longer, and it works on every slot.'],
    cases: [back("R U R'", { t: 'They meet on the way in', p: 'The corner has white on the right. One turn of the top, and the edge comes along.', ends: 'pair', held: SLOT }),
      back("F' U' F", { t: 'The mirror image', p: 'White faces the front, and the front side lets the pair in.', ends: 'pair', held: SLOT })] },
  { id: 'middle', level: 'Your first solve', title: 'The part in the middle', about: 'The longest part of the solve, and it needs nothing new.', text: [
    'White is at the bottom now, and its layer is done. Below the grey layer ten corners and fifteen edges are left. Ten of the edges go in together with a corner, as pairs, and five go in alone.',
    'Take one light side at a time. Its lowest corner lies between two strong colours. Put in one of the two edges beside that corner first, alone, and then the corner together with the other edge. Go on with the light side next to it, and begin there with the edge that is next to the side you have just done.',
    'The other five pairs lie higher up, each between two light sides. As soon as the parts under such a slot are done, you can fill it.',
    'Work from the bottom to the top and leave the grey side for last. While a side next to your slot is still open, turn it freely. It is the space in which you put a pair together.',
    'At the end only slots right below the grey side are left. There the top is the only side that turns without breaking anything, and the next lesson is about those.'],
    cases: [back("R U R'", { t: 'First the edge alone', p: 'The place of the corner is still open, so three moves are enough. Pieces that do not matter yet have no colour here.', ends: 'seen', held: ['F', 'L'], see: ['DL L'] }),
      back("R U' R'", { t: 'Then the corner with the other edge', p: 'The same corner, seen from its other side. It goes in as a pair, and the first edge stays where it is.', ends: 'seen', held: ['BL', 'DBL'], see: ['DL L', 'DBL L', 'DBL DL L'] })] },
  { id: 'pairs', level: 'Your first solve', title: 'The last pairs', about: 'With grey on top there are 47 ways a pair can lie.', text: [
    'Hold grey on top and the open slot below the front and the right side. The corner has a third colour besides those two sides: the one of the side under the slot. The clues call it the lower colour. Where it faces tells you how the corner goes in.',
    'The moves are those of F2L on a 3x3, and what you know there works here. The top has five places in place of four, so some pairs need U2 where you are used to U.',
    'You can do all of them by thinking. The library is there to look up those that take you too long. These are the ones to start with.'],
    list: ['pair-1', 'pair-2', 'pair-3', 'pair-4', 'pair-5', 'pair-8'], link: ['practice:pair', 'Practise pairs'] },
  { id: 'four', level: 'Your first solve', title: 'The last layer in four steps', about: 'Edges up, corners up, edges home, corners home.', text: [
    'Only the grey side is left, with its five edges and five corners. First turn the edges grey side up, then the corners. After that the whole top is grey. Then the edges go to their sides, and last the corners to their places.',
    'There are 37 cases: 3, 16, 3 and 15. For your first solves you need far fewer, because a short alg done twice often does the job of a long one.',
    'An alg of an early step may move what a later step puts right. That is why these algs are short.'] },
  { id: 'edges-up', level: 'The last layer', title: 'Edges up', about: 'Three cases, and two algs that are each other in reverse.', text: [
    'Look at the five edges of the top. An even number of them is flipped: none, two or four. Once in sixteen solves they are all right.',
    'With two flipped, see whether they lie side by side or have one between them. The two algs for that are each other in reverse, so they feel alike. If you know the OLL algs for a line and an L on the 3x3, these are the ones.',
    'With four flipped, do one of the two and then look again. The alg for all four at once can wait.'], list: ['eo-1', 'eo-2', 'eo-3'], link: ['library:eo', 'See the three cases'] },
  { id: 'corners-up', level: 'The last layer', title: 'Corners up', about: 'Sixteen cases, sorted by how many corners are twisted.', text: [
    'Count the corners that are grey on top. Then look at the front: is there grey at one of its ends, or at both? With the clue in the library that tells the cases apart.',
    'Start with three twisted corners. The four cases are two algs and their mirror images, seven moves each, and you know them from the 3x3. Every other case can be done with two of these in a row.',
    'Then learn two twisted corners, after that four, and all five at the end.'], list: ['co-5', 'co-6', 'co-7', 'co-8'], link: ['library:co', 'See all sixteen'] },
  { id: 'edges-home', level: 'The last layer', title: 'Edges home', about: 'Turn the top until as many edges as possible fit.', text: [
    'Now the side colours count. Turn the top and compare the edges with the centres below them. Once in twelve solves all five fit at the same time, and this step is done.',
    'Otherwise you can always get at least one to fit. When two fit, see whether they are side by side or apart: that is the case. When it is never more than one, it is the third case, which is rarer.',
    'The first alg uses only R and U. If you know just that one, do it, turn the top, and look again.'], list: ['ep-1', 'ep-2', 'ep-3'], link: ['library:ep', 'See the three cases'] },
  { id: 'corners-home', level: 'The last layer', title: 'Corners home', about: 'Fifteen cases, and four of them are enough.', text: [
    'All that is left are the corners. When two of them are home, the other three go round. Those four cases come first, with algs of eleven moves.',
    'When only one is home, or none, you can do a three corner alg twice. The first one brings at least one corner home, so that the second one can finish.',
    'For all five corners there are two algs of 15 moves, and the others are longer. Learn them only when everything else is quick, and the four rare ones last: each of them comes up once in sixty solves.'], list: ['cp-1', 'cp-2', 'cp-3', 'cp-4'], link: ['library:cp', 'See all fifteen'] },
  { id: 'order', level: 'Getting faster', title: 'An order for the middle', about: 'Always know where the next piece belongs.', text: [
    'More than half of the time goes into the part between the first layer and the last one, and most of it is looking for pieces. An order that is always the same shortens the search.',
    'Go around in one direction. Finish the light side where you are, then the one beside it. The solved part stays on one side of your hands, and the open sides stay in view.',
    'Leave pieces that belong next to grey alone until the end. When you see one early, remember only that it is on top.',
    'Turn slowly enough that you find the next piece while your hands are still busy with this one. It is the same skill as on the 3x3, and here it counts more often.'] },
  { id: 'hands', level: 'Getting faster', title: 'Turning well', about: 'Less force, and two fifths in one push.', text: [
    'The sides are smaller and stand at other angles than on a cube. Hold it by the lower half and let the fingers do the work at the top.',
    "U2 and R2 come all the time. Practise doing them as one movement. An alg such as R U R' U R U2' R' then flows as it does on a 3x3.",
    'Some algs have a version that goes two fifths one way and one that goes two fifths the other way. Try both, and keep the one that fits your hands. In the library each case has more than one.'], link: ['practice:alg', 'Practise the algs'] },
  { id: 'next', level: 'Getting faster', title: 'What to learn next', about: 'Which cases save the most.', text: [
    'First all sixteen cases for the corners up, because you need that step in almost every solve. Then the corners home. That gives you a last layer with four looks and no repeats.',
    'After that, go through the pairs with a piece in the slot. They are the ones where the way you find by thinking is often much longer.',
    'Some cubers go on and turn edges and corners up in one alg, or bring them home in one. Those sets are far larger, and they are not in the app yet.'], link: ['plan', 'Open your plan'] },
];
