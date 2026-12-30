// The first guide of every other event: what Atlas says, shows and asks. No page code here: tests/test_event_guides.py runs every
// step on the simulators. No alg is written down in this file. The moves come from the lessons of the event.
import { LESSONS as TWO, SOLVE as TWO_SOLVE } from './two-text.js';
import { LESSONS as PYRA, SCRAMBLE as PYRA_MIXED, WAYS as PYRA_WAYS } from './pyra-text.js';
import { LESSONS as SKEWB, SCRAMBLE as SKEWB_MIXED, LAYER } from './skewb-text.js';
import { LESSONS as SQ } from './sq-text.js';
import { LESSONS as MEGA } from './mega-text.js';
import { LESSONS as FTO } from './fto-text.js';
import { LESSONS as BIG } from './big-text.js';
import { LESSONS as BIGBLD } from './bigbld-text.js';
import { LESSONS as OH } from './oh-text.js';
import { LESSONS as FMC } from './fmc-text.js';
import { fromWca } from './skewb3d.js';

const example = (lessons, id, n = 0) => { const { setup = '', alg, show, see, back, held, step } = lessons.find(l => l.id === id).cases[n]; return { setup, alg, show, see, back, held, step }; };
const ways = (list, n) => list.slice(0, n).join(' ');
const hello = (title, say) => ({ id: 'hello', pose: 'speak', big: true, title, say, next: 'Start' });
const end = (title, say) => ({ id: 'end', pose: 'done', big: true, title, say });
const watch = (id, title, say, moves) => ({ id, pose: 'look', title, say, watch: moves });
const go = (id, title, say, done, keys, moves) => ({ id, pose: 'turn', title, say, done, keys, turn: moves });
/** `options`: words, and why it is not that one. The right one has no reason. */
const ask = (id, title, say, done, options, more = {}) => ({ id, pose: 'think', title, say, done, ask: options, ...more });

const TOGETHER = 'You turn it here on the screen, and I tell you what to look for. You can stop at any time, and I keep your place.';
// held so that the side of the first step is the white one
const twoAt = n => ({ setup: `z2 z ${TWO_SOLVE.scramble} ${ways(TWO_SOLVE.steps, n)}`, alg: TWO_SOLVE.steps[n], two: true });
const pyraAt = n => ({ setup: `${PYRA_MIXED} ${ways(PYRA_WAYS.layer, n)}`, alg: PYRA_WAYS.layer[n] });
// the Skewb solve of the lessons, with the turns of the whole puzzle taken out of the moves you do
const HOLD = ["y2 x'", 'z', "y' x'", 'z2'], TRIGGER = 'S';
const skewbAt = n => ({ setup: `${fromWca(SKEWB_MIXED)} z2 ${n ? LAYER : ''} ${HOLD.slice(0, n).join(` ${TRIGGER} `)}`, alg: n ? TRIGGER : LAYER });

export const EVENT_GUIDES = {
  two: [
    hello('Eight corners', `A 2x2 is a 3x3 without edges and without centres. Only eight corners are left. We solve one together. ${TOGETHER}`),
    watch('sides', 'Three sides are enough', 'You need only the right side, the top and the front. Turning the left side is the same as turning the right side and then the whole cube.', { setup: '', alg: "R U F F' U' R'", two: true }),
    go('side', 'One white side', 'White comes first. The four white corners have to come together on one side. Here three moves are enough. Which colours lie next to each other does not matter yet.', 'The white side is finished. It is on the right now, so I turn the whole cube and it goes to the bottom.', 'FRU', twoAt(0)),
    go('top', 'Yellow on top', 'White is at the bottom. Turn the top once, then do the seven moves called the Anti-Sune.', 'The whole top is yellow. Nothing on the bottom has changed its colour.', 'FRU', twoAt(2)),
    go('both', 'The colours around', 'Now only the side colours are wrong. Three half turns put both layers right at once, and a turn of the top lines them up.', 'Every side has one colour. The cube is solved.', 'FRU', twoAt(3)),
    end('That was a 2x2.', 'One side, then the top, then the colours around. This short way is called Ortega. The lessons begin with a slower way that needs only two algs, and come to this one later.'),
  ],
  pyra: [
    hello('Easier than it looks', `On a Pyraminx the corners never leave their places. They only turn. So there are just six edges that have to find their way. ${TOGETHER}`),
    go('tips', 'The tips first', 'The small tips turn on their own. Turn each one until it matches the corner under it. Nothing you do later will spoil them.', 'All tips fit. On a mixed Pyraminx you do this first or last, as you like.', 'ulrb', example(PYRA, 'pieces')),
    watch('letters', 'A letter is a corner', 'U is the corner at the top, L the left one, R the right one and B the one at the back. A letter turns that corner with the edges around it, like a clock when you look straight at the corner.', example(PYRA, 'moves')),
    go('v', 'Yellow looks down', 'This one is mixed. Two of the yellow corners look down already, and one yellow edge is in. Three moves bring the last corner and the second edge.', 'Only one edge of the yellow side is missing now, the one in front.', 'ULRB', pyraAt(0)),
    go('edge', 'The last yellow edge', 'The yellow and green edge is at the top, on the right. One turn of the top brings it to the left, with green in front. Then three moves put it in: open, bring it over, close.', 'The yellow side is finished, and the colours above it fit.', 'ULRB', pyraAt(1)),
    go('last', 'Three edges at once', 'Three edges are left. In front and on the right, the top corner already has an edge of its own colour beside it. For this picture there is one alg of six moves.', 'Solved. All of it took less than fifteen moves.', 'ULRB', pyraAt(2)),
    end('That was a Pyraminx.', 'Tips, one side, then the last three edges. The lessons show the same way slowly, with a single alg for the end.'),
  ],
  skewb: [
    hello('It turns around its corners', `A Skewb looks like a cube, but every turn takes half of it along, around one corner. So the centres travel too. ${TOGETHER}`),
    watch('turn', 'One turn', 'The corner in the middle of the turn stays and only spins. Three turns bring everything back.', example(SKEWB, 'pieces')),
    go('layer', 'The white side', 'White goes to the bottom. Here four turns bring its four corners together. A big letter is a corner at the top, a small letter the corner below it. R and r are at the back right, B and b at the back left.', 'The white side is finished, and the colours around it fit in pairs.', ['R', 'B', 'r', 'b'], skewbAt(0)),
    go('one', 'Four moves for the rest', 'I tipped it, so white is at the back. Two yellow stickers look at you, across from each other. Now the only alg you need: L is the upper left corner in front, F the upper right one.', 'I turn it a little now. Then two yellow stickers are on the left, one above the other.', ['L', 'F', 'R', 'B'], skewbAt(1)),
    go('two', 'The same four moves', 'You see it from the left now, with the two yellow stickers. Do the same four moves again.', 'All eight corners are right. Only centres are wrong now.', ['L', 'F', 'R', 'B'], { ...skewbAt(2), left: true }),
    go('three', 'The centres', 'I hold it so that the centre in front belongs on top. The same four moves once more.', 'It looks worse, and that is as it should be. This is half of the step.', ['L', 'F', 'R', 'B'], skewbAt(3)),
    go('four', 'And a last time', 'I turned it around by half. The four moves again, and three centres go home.', 'Solved, with one alg of four moves.', ['L', 'F', 'R', 'B'], skewbAt(4)),
    end('That was a Skewb.', 'A side, then the corners, then the centres. What you still have to learn is how to hold it before the four moves. The lessons show that step by step.'),
  ],
  sq: [
    hello('It loses its shape', 'A Square-1 has only two kinds of moves: you turn the top or the bottom, or you turn the right half over. That is enough to take away its shape. We look at how it moves, and then make it square again.'),
    go('slice', 'The slice', 'The stroke stands for the slice: the right half turns over. Do it twice and see what happens in between.', 'After one slice the layers were not square any more. The second brought everything back.', [['/']], example(SQ, 'pieces')),
    go('numbers', 'Two numbers', 'The other moves are two numbers. The first is for the top, the second for the bottom. Each counts small steps, and three of them are a quarter turn. Below zero it goes the other way.', 'There and back, once a quarter turn and once a single step.', [['1,0', '-1,0'], ['3,0', '-3,0'], ['0,1', '0,-1']], example(SQ, 'moves')),
    go('stuck', 'When it is stuck', 'Now a wide corner of the top lies across the cut. Try the slice first: it does not move. Then turn the top one step, 1,0, and slice twice.', 'The cut has to run between two pieces, in front and at the back. If a slice does not move, never use force.', [['/'], ['1,0', '-1,0'], ['0,1', '0,-1']], { setup: '-1,0', alg: example(SQ, 'cut').alg.split(' ').slice(0, 3).join(' ') }),
    go('square', 'Square again', 'Both layers have lost their shape here. One slice, then both layers a quarter turn back, then the last slice.', 'Both layers are square again. In a solve this is the first step, before you look at any colour.', [['/'], ['3,3', '-3,-3'], ['1,0', '-1,0']], example(SQ, 'shape')),
    go('middle', 'The middle', 'The middle has only two parts, and each slice turns one of them over. If it is wrong at the very end, this puts it right. 6,0 is half a turn of the top, so press 3,0 twice.', 'The middle fits again.', [['/'], ['3,0', '-3,0']], example(SQ, 'middle')),
    end('Now you know how it moves.', 'A solve goes like this: make it square, sort the corners, sort the edges, then put everything in its place. For the steps after the shape eight algs are enough at first. The lessons show them one by one.'),
  ],
  mega: [
    hello('A 3x3 with more sides', 'A Megaminx has twelve sides, but the same pieces as a 3x3: centres that stay, edges with two colours and corners with three. If you can solve a 3x3, most of the work is known to you already.'),
    go('fifth', 'A turn is a fifth', 'Each side has five corners, so a turn is a fifth of the way round. Turn the right side until it is back.', 'Five turns, and it is back.', ['F', 'U', 'R', 'L'], example(MEGA, 'parts')),
    go('two', 'Two fifths', "R2 means two fifths one way, R2' two fifths the other way. On a 3x3 both would be the same. Here they are not.", 'Two there and two back.', ['F', 'U', 'R', 'L'], example(MEGA, 'moves', 1)),
    go('star', 'The star', 'The first step is a star: five white edges around the white centre. It is the cross with one more arm. One edge is still missing. Two turns of the front bring it up.', 'It lies next to white, and its other colour matches the centre of its side.', ['F', 'U', 'R', 'L'], example(MEGA, 'star')),
    go('flip', 'The wrong way round', 'This edge is in its place, but flipped. It goes out to the right, the top makes room, and it comes back the other way round.', 'The star is finished again.', ['F', 'U', 'R', 'L'], example(MEGA, 'star', 1)),
    go('pair', 'A corner and its edge', 'Then the corners go in, each together with its edge. These three moves may be known to you from the 3x3.', 'Both are in. There are more places to fill than on a 3x3, but they fill in the same way.', ['F', 'U', 'R', 'L'], example(MEGA, 'layer')),
    end('The rest is patience.', 'Star, first layer, the sides above it, then the last layer. Only the last layer has algs of its own. The lessons go through all of it.'),
  ],
  fto: [
    hello('Eight triangles', 'The FTO has eight faces, and each of them is a triangle. A turn is a third of the way round. No sticker stays in its place, so we do not build colours side by side. We build blocks.'),
    go('third', 'Three turns', 'Hold it with a corner towards you. U is the face on top, R the one on the right, F the one below and L the one on the left. Turn R until it is back.', 'Three turns, and it is back.', ['U', 'R', 'F', 'L'], example(FTO, 'parts')),
    go('whole', 'Turns that break nothing', 'In a solve you build two kinds of blocks: centres, and corners with two triangles. U, F and the two faces at the back, BR and BL, only carry these blocks around. Do these four turns.', 'It looks mixed, but every block is still in one piece.', ['U', 'F', 'BR', 'BL', 'R', 'L'], example(FTO, 'blocks')),
    go('in', 'In, over, out', 'Turns of R, L, B and D break blocks, and they build them too. Here one corner with its two triangles comes to its place at the bottom left: open, bring it in, close.', 'The corner is home, and the orange centre behind it stayed whole.', ['U', 'R', 'F', 'L'], example(FTO, 'first-triples')),
    go('corners', 'Four moves for the end', 'These four moves take three corners round and move no edge. Some algs for the end of a solve have them inside.', 'Three corners went home.', ['U', 'R', 'F', 'L'], example(FTO, 'three-corner')),
    end('Now you know what to look for.', 'First the centres and the corners at the bottom, then the three corners at the top. The lessons build one block after the other.'),
  ],
  big: [
    hello('Turn it into a 3x3', 'A 4x4 is solved in three parts. First the centres, then the edges, and then it is a 3x3 with thick pieces. The cubes above it work in the same way, with more of everything. You try the moves here on a 4x4.'),
    go('wide', 'Two layers at once', 'Rw turns the right side together with the layer next to it. Do it four times and watch the centres.', 'Half of each centre travels along. On a 4x4 no centre stays in its place.', ['R', 'U', 'F', 'Rw', 'Uw'], example(BIG.four, 'pieces')),
    go('bars', 'Two bars make a centre', 'Two pieces of one colour side by side are a bar. Turn the yellow bar on top until it stands upright, then bring the other one up beside it.', 'Two bars, one centre.', ['R', 'U', 'F', 'Rw', 'Uw'], example(BIG.four, 'centres')),
    go('open', 'Open, turn, close', 'White below is finished and has to stay. The wide turn opens it and brings a yellow bar up. Turn the top out of the way, then close white again.', 'Yellow is finished, and white is whole again. This is the most important idea on big cubes.', ['R', 'U', 'F', 'Rw', 'Uw'], example(BIG.four, 'centres', 1)),
    go('edges', 'Joining edges', 'An edge has two pieces, and they have to find each other. Slide with a wide turn, swap the joined edge for another one, and slide back.', 'The centres are whole again, and more edges are joined than before.', ['R', 'U', 'L', 'Rw', 'Uw'], example(BIG.four, 'edges')),
    end('The rest you know.', 'With the centres and edges joined you turn only the outer sides and solve it like a 3x3. On a 4x4 two positions can come up that a 3x3 never has. They are called parity, and each has one alg. The lessons show when.'),
  ],
  oh: [
    hello('The same cube, one hand', 'You need no new method. One hand holds the cube and turns it at the same time. So what matters is which sides that hand can turn.'),
    ask('sides', 'Which sides are easy?', 'The cube lies in your left hand, with the left side in your palm. Which two sides are free to turn?', 'Yes, the right side and the top. In the right hand it is the left side and the top.', [['The right side and the top'], ['The left side and the bottom', 'The left side lies in your palm, so it is the hardest one to turn.'], ['The front and the back', 'These two need another finger or a new grip. The free sides are the ones your palm and thumb do not hold.']]),
    go('sune', 'Only two sides', 'So algs that use only these two sides are the best ones for one hand. This one is called Sune. It uses R and U and nothing else.', 'Seven moves without a new grip. In the library the algs that are easy for one hand come first.', 'FRULDB', example(OH, 'sides')),
    { id: 'try', pose: 'turn', title: 'Now on your own cube', say: "Take a solved cube in the hand you want to use. Do R U R' U' six times, slowly, with that hand alone. If it is the right hand, use the left side and the top instead: L' U' L U. After six rounds the cube is solved again. Put it down when your hand gets tired.", watch: example(OH, 'hand') },
    ask('rules', 'What is allowed?', 'You solve with your left hand at a competition. When may your right hand touch the cube?', 'Right. While you look at the cube before the solve, both hands are allowed.', [['Before the solve starts'], ['When a piece pops out', 'You repair the cube with the solving hand only.'], ['To put it right on the table', 'From the start of the solve on, only one hand may touch it. The cube may touch the table, though.']]),
    end('That is all you need to start.', 'Do a few slow solves without a clock. The lessons then show which of your algs you can keep, and which ones are worth changing.'),
  ],
  bld: [
    hello('You look first', 'Nobody solves a cube by feel. You look at it, remember where each piece has to go, and then close your eyes and send them there one after the other. It is much more a memory game than a turning game.'),
    { id: 'follow', pose: 'think', title: 'Follow the pieces', trace: true, say: 'You see the last layer from above, and three edges are wrong. We begin with the edge on the right. The bar beside it shows its colour. The corners are home, so they tell you which side that colour belongs to. Where does this edge have to go?' },
    ask('letters', 'Why letters?', 'Each place on the cube gets a letter. So the way you just followed becomes a short row of letters. Two letters make a picture: B and R could be a bear. Which is easier to remember?', 'Yes. Pictures stay, especially strange ones. That is how people remember whole cubes.', [['Two or three pictures'], ['Every move of the solve', 'That would be a hundred moves or more. The letters say only where pieces go, and your hands know the moves for each letter.'], ['The colours of all pieces', 'There are 20 pieces and 48 stickers around the centres. One letter for each piece you send is far less.']]),
    end('The rest is practice.', 'You follow the pieces, turn them into letters, turn the letters into pictures, and then do the same few moves for every letter. You do not need to solve fast. You need to be able to solve a 3x3 and have a little patience.'),
  ],
  bigbld: [
    hello('For people who do it on a 3x3', 'This is for you if you can already solve a 3x3 blindfolded. You keep the letters and the pictures. What is new are the centres, because their pieces travel. They are solved with short moves called commutators.'),
    go('part', 'Change one piece', 'Three moves of inner layers. Look only at the top while you do them.', 'On top only one piece is different. Other sides have changed too, but if you take the three moves back, all of that is repaired.', ['U', '2R', '2U'], example(BIGBLD.fourbld, 'commutator', 0)),
    go('whole', 'In, turn, out, turn back', 'So you turn the top, change one piece, turn the top back, and change that one piece back. Three pieces have gone round, and nothing else.', 'Eight moves for two letters. About half of the pairs of centres work like this one.', ['U', '2R', '2U'], example(BIGBLD.fourbld, 'commutator', 1)),
    end('One kind of piece at a time.', 'A 4x4 is about 50 letters. Practise the centres alone, then the edges alone, and put them together much later. The lessons go in this order.'),
  ],
  mbld: [
    hello('Several cubes, one blindfold', 'You memorise two or more cubes, put the blindfold on, and solve all of them. Nothing new is turned. What is new is keeping the cubes apart in your head. Start when you solve a single cube more often than not.'),
    ask('review', 'The order', 'You have memorised cube 1 and then cube 2. What comes next?', 'Yes. The first cube has had the most time to fade. Then the second once more, and only then the blindfold.', [['Go through cube 1 again'], ['The blindfold', 'By now the first cube has begun to fade. One more look costs seconds, a lost cube costs the attempt.'], ['Go through cube 2 again', 'You have just seen that one. The other one is older and needs it first.']]),
    ask('points', 'The points', 'You try three cubes and solve two of them. How many points is that?', 'One. Solved cubes count for you, the others against you. So it is better to try few cubes and solve them all.', [['One'], ['Two', 'The cube you missed counts against you: two minus one.'], ['Three', 'Only solved cubes give points, and the one you missed takes one away.']]),
    end('Begin with two.', 'Both have to be solved for the attempt to count. The practice page starts with only the letters of two cubes, without turning anything.'),
  ],
  fmc: [
    hello('One hour, one solution', 'Here nobody looks at your speed. You get one scramble and an hour, and you write down the shortest solution you can find. You may start with the way you solve now, and then make it shorter.'),
    ask('merge', 'Turns that meet', "You wrote R U R' for one pair and R U2 R' for the next. In the middle R' meets R, and the two undo each other. What is left?", "Yes. R' and R are gone, and U with U2 is U'. Six moves have become three. This is called a cancellation, and it is free.", [["R U' R'"], ["R U R'", "U and U2 are three quarter turns together. That is the same as one turn the other way: U'."], ["R U2 R'", "The U of the first pair is still there. Together with U2 it makes three quarter turns, which is U'."]], { equal: "R U R' R U2 R'" }),
    ask('sides', 'Sides that do not touch', 'R and L lie across from each other, so it does not matter which one you turn first. What is R L R?', 'Yes. The two turns of R meet, because L can wait.', [['R2 L'], ['L', 'That would mean the two turns of R undo each other. They go the same way, so they add up.'], ['R L2', 'L is turned once. It is R that comes twice.']], { equal: FMC.find(l => l.id === 'first').cases[1].alg }),
    go('check', 'Now on the cube', 'These three moves solve what the two pairs left. In fewest moves you check every line like this before you hand it in.', 'Three moves in place of six.', 'FRULDB', example(FMC, 'first')),
    end('Take your time.', 'Do your first attempt without a clock. Write one line for each step, then look where a line ends with the same side as the next one begins with. The lessons show how to find shorter ways.'),
  ],
};

// ---------- following pieces, for the blindfolded guide ----------
const PLACES = ['back', 'right', 'front', 'left'];
/** The top edges of a PLL picture with its corners solved: for each place, the place its piece belongs to. */
export function pathOf(view, bl) {
  const edge = { front: view[10], right: view[19], back: bl[1], left: bl[4] }, side = { front: view[9], right: view[18], back: bl[0], left: bl[3] };
  return Object.fromEntries(PLACES.map(p => [p, PLACES.find(q => side[q] === edge[p])]));
}
/** The steps of the way that begins at `from`: [place, where its piece belongs], until it comes back. */
export function follow(path, from) { const out = []; let at = from; do { out.push([at, path[at]]); at = path[at]; } while (at !== from); return out; }
