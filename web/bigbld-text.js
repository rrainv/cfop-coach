// 4x4 and 5x5 blindfolded: what each lesson says and shows. No page code here: tests/test_bigbld_lessons.py runs every
// example on the simulator and checks every number. Letters are the standard Speffz ones; the hold of every example is
// white on top and green in front, which is why each setup begins with z2.
import { undo } from './big3d.js';

/** An example that ends on a solved cube, seen with white on top. */
const from = (alg, rest = {}) => ({ setup: `z2 ${undo(alg)}`, alg, ends: 'solved', ...rest });

/** One 5x5 scramble with every odd count, solved orbit by orbit. The test rebuilds each part from the memo. */
export const WHOLE5 = {
  scramble: "U2 Lw' R2 B2 F2 Rw Dw Fw' F' U Uw F' Uw R2 Dw Rw2 Dw D2 L2 U L' B' F2 Rw2 Dw' Bw R L B F2 U' F L2 U Uw2 L2 Rw' Dw2 F' B Dw2 Bw2 F' U Lw Rw2 D' Fw' B2 Dw2 F2 Uw' Fw' Uw2 Fw Bw Rw Bw L2 B",
  memo: { x: 'MFJUQVKRLGSWNTAHXBIDOA', t: 'BIUJVQMWERXFKGPHLDSO', midge: 'LIPUXHOEWAT', corner: 'BPFCOUB', wing: 'SAHFUWBIGACNQRVXPDCELMJTE' },
  steps: [
    "R 2U2 R 2F' R' 2U2 R 2F R2 U2 2L2 U 2R U' 2L2 U 2R' U D' 2F2 D' 2R' D 2F2 D' 2R D2 U 2L U' 2R U 2L' U' 2R' L' 2F 2R' F' 2R 2F' 2R' F 2R L U' D2 2L' U 2F2 U' 2L U 2F2 D2 2F R2 2U 2R2 2U' R2 2U 2R2 2U' 2F' U' 2R 2D' 2R' U2 2R 2D 2R' U' 2B2 2R' F' 2R 2B2 2R' F 2R U' 2R 2U2 2R' U 2R 2U2 2R' U2 2R' 2D' 2R U2 2R' 2D 2R",
    "F 2R' F M F' 2R F M' F2 U' 2R U' M2 U 2R' U' M2 U2 M U' 2R2 U M' U' 2R2 U M2 2F R' 2F' M2 2F R 2F' U 2U 2L U' M U 2L' U' M' 2U' 2F D' M2 D 2F' D' M2 D 2F' L' 2F M' 2F' L 2F M L 2F L' E2 L 2F' L' E2 F' M F 2L F' M' F 2L' 2F R 2F M' 2F' R' 2F M 2F2",
    "L S2 L' F' L S2 L' F F D' S2 D F' D' S2 D R E' R D2 R' E R D2 R2 U2 R2 U M U' R2 U M' U M' D2 M U' M' D2 M U",
    "U2 R U L U' R' U L' U L U' R' U L' U' R U U' L' U' R2 U L U' R2 U2",
    "U R' U2 R F R U' R' U' R U R' F' R U R' U' R' F R F' R' U2 R U'",
    "2R U2 2R' D2 2R U2 2R' D2 L U 2R2 U' L2 U 2R2 U' L 2R2 F2 U 2F' U' F2 U 2F U' 2R2 F2 D 2B' D' F2 D 2B D' 2R U2 2R' D 2R U2 2R' D' D R D' 2R' D R' D' 2R F L2 F' 2R2 F L2 F' 2R2 L2 2F2 L F L' 2F2 L F' L R' 2R U' 2R' D' 2R U 2R' D R D' L2 D 2R' D' L2 D 2R F L' 2F' L F' L' 2F L R U 2R U' R2 U 2R' U' R",
    "U 2R D2 2R' 2L' U2 2L F2 2L' F2 2R2 U2 2R U2 2R' U2 F2 2R2 F2 2L D2 2R' U'",
  ],
};
const whole = i => ({ setup: ['z2', WHOLE5.scramble, ...WHOLE5.steps.slice(0, i)].join(' '), alg: WHOLE5.steps[i] });

const PIECES = 'The pieces', CENTRES = 'Centres', MIDGES = 'Middle edges', WINGS = 'Wings', FINISH = 'Finishing';

const FOUR = [
  { id: 'start', level: PIECES, title: 'Before you start', about: 'Which 3x3 skills this needs, and what is new.', text: [
    'This is for someone who solves the 3x3 blindfolded, with Old Pochmann or with M2. You should be able to memorise a whole scramble and finish it without looking at least some of the time. If that is not yet so, do the 3x3 lessons first.',
    'You keep the important ideas. A buffer, a letter for each target, pairs of letters as pictures, and a step for an odd number of letters. Your corner algs work here unchanged.',
    'What is new: the middle edges are gone, and instead there are 24 wings and 24 centre pieces. Centres need a new kind of alg, the commutator, and the lessons on centres come first, as centres are solved first. Wings are solved with a method close to M2.',
    'A scramble is about 50 letters. That is more than twice a 3x3, so expect slow first tries. Practise one kind of piece at a time before you put a whole cube together.'],
    link: ['fourbld/practice:trace', 'Try tracing one kind of piece'] },
  { id: 'kinds', level: PIECES, title: 'Three kinds of piece', about: 'Corners, wings and centres never mix.', text: [
    'A 4x4 has 8 corners, 24 wings and 24 centre pieces. A wing is one of the two pieces that make up an edge. A wing always goes to a wing place, a centre piece to a centre place, a corner to a corner place. So you can memorise and solve each kind on its own.',
    'Here the moves matter. R, U and F turn the outer layer. 2R turns only the second layer from the right, alone. Rw turns both right layers together. In this course, and in every alg of the app, 2R is written that way. Many solvers write a small r for 2R, but this app reads r as Rw, so type 2R.',
    'Nothing on a 4x4 is fixed, not even the colours of the sides. White is across from yellow, green from blue and red from orange. In the examples, and in the letters, white is on top and green in front.'],
    cases: [{ t: 'One inner layer', p: 'Four quarter turns of 2R bring everything back. On the way, wings and centres travel and the corners stay.', setup: 'z2', alg: '2R 2R 2R 2R', ends: 'solved' }] },
  { id: 'centre-letters', level: CENTRES, title: 'Letters for centres', about: 'Four places hold the same colour.', text: [
    'Each side has four centre pieces, one in each corner of the middle square. They are called x-centres. They get one letter each, clockwise from the top left as you look at the side. There are 24 letters, A to X, and the sides come in the same order as on the 3x3: top, left, front, right, back, bottom.',
    'Each of the six colours is on four pieces that look alike. So you cannot tell which white piece is which, and you do not need to. Any white piece fits any of the four white places.',
    'Your buffer is the centre at the front right of the top side, Ufr. Its standard letter is C.'],
    cases: [{ t: 'A centre cycle', p: 'Three centre pieces go round and nothing else moves. The colours show where each one went.', show: 'centres', ...from("U 2R 2U 2R' U' 2R 2U' 2R'") }] },
  { id: 'centre-trace', level: CENTRES, title: 'Tracing centres', about: 'Any free place of the colour is right.', text: [
    'Look at the colour in your buffer. Pick any place of that colour on the side of that colour where the piece there is wrong, and write its letter. Then look at the piece that sits there, and do the same with its colour.',
    'Often several places are right. The app accepts every one of them, so your memo and another memo can both be correct.',
    'When the buffer holds its own colour, the cycle is over. Start a new one on any place whose piece is wrong. Do not send the buffer colour home early if you have another choice, because that closes the cycle and costs you a break.',
    'A memo of centres is always made even. If you have an odd number of letters, add one that swaps two pieces of the same colour. Nobody can see it, so centres never give a parity.'],
    link: ['fourbld/practice:trace', 'Practise tracing centres'] },
  { id: 'hold', level: CENTRES, title: 'Choosing the hold', about: 'Save about four letters before you begin.', text: [
    'A 4x4 has no fixed centres, so you may turn the whole cube any of 24 ways before you begin. Whatever way you choose is the finished cube you solve towards: the white side is then on top, green in front and so on.',
    'The better choice is the hold with the fewest unsolved x-centres. Count the pieces that are already on a side of their own colour. On average the best of the 24 holds saves about four centre letters.',
    'Decide first, before you read the first letter. The clock is already running then, because blindfolded events have no inspection. All letters, wings and corners too, are then traced in that hold. In the practice page you can see the count for each hold.'],
    link: ['fourbld/practice:hold', 'Practise choosing the hold'] },
  { id: 'commutator', level: CENTRES, title: 'Your first centre commutator', about: 'In, turn, out, turn back.', text: [
    'A commutator is four parts: A, then B, then A undone, then B undone. It is written [A, B]. The trick is that one part changes only one piece on a side, and the other part turns that side. Either can come first. So the sequence moves three pieces and leaves the rest where it was.',
    'Think of it this way: one part brings a piece into the top side, the other turns the top to another place. Undoing the first takes a piece out again, and undoing the second turns the top back.',
    'The alg below is [U, 2R 2U 2R prime]: here the second part, 2R 2U 2R prime, is the one that changes a single piece on the top. It solves the three pieces C, E and B. Its memo is EB. About half of the centre pairs need 8 moves in this shape, and the first alg the app shows for any pair has at most 12.'],
    cases: [
      { t: 'The part that moves one top piece', p: 'Only one x-centre of the top changes. Other sides change too, and undoing it brings them back.', setup: 'z2', alg: "2R 2U 2R'", ends: 'any', show: 'centres' },
      { t: 'The whole commutator', p: 'Watch the top: one piece leaves, one arrives, and everything else is restored.', show: 'centres', ...from("U 2R 2U 2R' U' 2R 2U' 2R'") }],
    link: ['fourbld/library:x', 'Open the centre pairs'] },
  { id: 'centre-setups', level: CENTRES, title: 'Centre pairs with a setup', about: 'Bring the awkward pair into a shape you know.', text: [
    'Not every pair is a plain commutator. Then a short setup move brings the pieces to places where a plain one works. You do the setup, the commutator, and undo the setup. It is written [S: [A, B]].',
    'A setup may move anything it likes, because undoing it puts everything back. What it must not do is move the buffer away from the places the commutator uses.',
    'One setup turn is enough for most of the rest, and a few need two. The library shows the notation for each, so you learn the shape instead of the whole list of moves.'],
    cases: [{ t: 'A setup of one turn', p: 'One turn of U, then the commutator, then that turn undone. The commutator itself begins with U2, so the two melt into one turn, and you play U prime first. It solves the memo AF.', show: 'centres', ...from("U' 2R' 2U' 2R U2 2R' 2U 2R U'") }],
    link: ['fourbld/library:x', 'Open the centre pairs'] },
  { id: 'wing-letters', level: WINGS, title: 'Letters for wings', about: 'One letter for one wing.', text: [
    'On the 3x3 an edge has two letters, because it can sit two ways round. A wing can sit in each place only one way. It cannot be flipped in place. So one letter per wing is enough, and there are 24 letters for 24 wings.',
    'A wing has two stickers, and only one of them carries the letter. Look at one side of the cube and go round it clockwise. On each edge, the first wing you meet carries the letter of that side. The letters run A to X in the same order of sides as on the 3x3: top, left, front, right, back, bottom.',
    'Your buffer is the wing at the bottom of the front, just right of the middle. It is the wing DFr. Its standard letter is K and you read its front sticker, so the app writes its place as FDr, the side of the sticker first. You may set other letters and another buffer in the setup. The r2 moves in this course always use this one.'],
    cases: [{ t: 'The buffer and its partner', p: 'A half turn of 2R swaps the wing at DFr with the wing at UBr, which is Q. It moves other pieces too, so the example turns it twice. The next lessons deal with that.', setup: 'z2', alg: '2R2 2R2', ends: 'solved' }] },
  { id: 'wing-trace', level: WINGS, title: 'Tracing wings', about: 'Longer cycles, but no flips.', text: [
    'Trace wings like 3x3 edges. Look at the sticker on the buffer you use for letters. Its colour, together with the colour on the other side of the same wing, says where the piece belongs. Write the letter of that place, then look at the wing sitting there and go on.',
    'Two wings share the same two colours. They are not the same piece. In one of them the lettered sticker shows the first colour, in the other the second. So the colour of the lettered sticker always matters.',
    'When you meet the wing that belongs in the buffer, it gets no letter and the cycle ends. Then break into a new cycle on any unsolved wing. A scramble takes about 24 wing letters, against about 12 edge letters on a 3x3.'],
    cases: [{ t: 'Two letters, one cycle', p: 'The piece in the buffer belongs at B, and the piece at B belongs at J. The memo is BJ, and the alg that solves it moves three wings in a ring.', ...from("U 2R U' R U 2R' U' R'") }],
    link: ['fourbld/practice:trace', 'Practise tracing wings'] },
  { id: 'r2', level: WINGS, title: 'r2: one slice in place of M2', about: 'A setup, 2R2, the setup undone.', text: [
    'For wings the app uses r2. It is M2 moved to one slice. To shoot a letter you make a short setup that brings the target to the wing at UBr, turn 2R2, and undo the setup. The setup must leave the buffer where it is.',
    'For 17 of the 23 targets a setup like that exists. Q is just 2R2 on its own. 2R2 also moves centres and wings in its slice. After an even number of letters all of that is back, so two letters of r2 do exactly one ring of three wings.',
    'You need the letters in pairs anyway, and you never turn the slice back by hand. With an odd number of letters, the last one uses the parity alg instead. That is in the parity lesson.'],
    cases: [
      { t: 'The letter B', p: 'The setup is B prime R B, and it is undone after 2R2. Here the cube ends with the centres of the slice moved, which is expected after one letter.', setup: 'z2', alg: "B' R B 2R2 B' R' B", ends: 'any' },
      { t: 'B and D together', p: 'Two letters. Now the centres are back and only three wings have moved.', ...from("B' R B 2R2 B' R' B B L' B' 2R2 B L B'") }],
    link: ['fourbld/library:r2', 'See the r2 moves'] },
  { id: 'r2-slice', level: WINGS, title: 'r2 inside the slice', about: 'Six special letters, and two that trade.', text: [
    'Six targets have no setup: A, C, I, S, U and W. Two of them, C and W, lie in the right slice itself, and the other four lie in the left one. For these six the app gives a commutator followed by 2R2. The effect is the same as a setup: a swap with the buffer, plus the side effects of 2R2.',
    'C and W trade places on every second letter, just as UF and DB do in M2. If C is the second, fourth, sixth or any other even wing letter of the memo, do the moves of W. If W is, do the moves of C. All other letters keep their own moves.',
    'Count the letters you have already shot. The same letter can need either set of moves, depending on whether it is at an odd or an even place.'],
    cases: [{ t: 'B, then C', p: 'C is the second letter, so its moves are those of W.', ...from("B' R B 2R2 B' R' B U D R2 D' 2R D R2 D' 2R' U' 2R2") }],
    link: ['fourbld/library:r2', 'Open the six special letters'] },
  { id: 'parity', level: FINISH, title: 'Parity', about: 'Odd wings, odd corners, or both.', text: [
    'Letters come in pairs. If wings or corners give an odd number of letters, one letter is left over, and it needs its own alg. Wings and corners are counted apart, so there are four situations.',
    'Odd wings: a 15-turn alg swaps two wings and leaves everything else looking the same. A setup moves your buffer and last target into its place. Do it instead of the r2 letter, after all the pairs.',
    'Odd corners: you shoot the last letter with your Old Pochmann corner alg. It swaps two whole edges along the way. A six turn alg with a setup puts those two edges back, and you do it right after that last corner.',
    'If both are odd, you do both. There is no parity for centres, because two centres of one colour can always trade places.'],
    cases: [
      { t: 'The wing swap', p: 'The 15-turn alg on its own swaps the wings C and I.', ...from("2R' U2 2L F2 2L' F2 2R2 U2 2R U2 2R' U2 F2 2R2 F2") },
      { t: 'The corner parity alg', p: 'It puts back the two whole edges that the Old Pochmann corner alg leaves swapped. The first three turns are the setup and the last three undo it. The six between them are the alg.', ...from("L2 D F2 2R2 U2 2R2 Uw2 2R2 2U2 F2 D' L2") }] },
  { id: 'order', level: FINISH, title: 'The order', about: 'Centres first, wings second, corners last.', text: [
    'Solve in this order: all the centre pairs, then the wing letters, then the odd wing alg if there is one, then the corners, and last the corner parity alg if there is one.',
    'Centres come first for a reason. The centre commutators move only centres. But the parity algs move centres about on their own side. If you did them first, the centres you traced would no longer be where you remember them.',
    'Wings or corners can come first, because corner pairs and the corner parity alg leave the wings where they were. The app does the wings first. A single Old Pochmann corner alg also swaps two whole edges: a second one swaps them back, and an odd count is fixed by the corner parity alg.',
    'Memorise in whatever order you find easiest. Many people memorise what they solve first at the end, so that it is freshest: corners first, then wings, then centres, and then put on the blindfold and begin with the centres.'],
    link: ['fourbld/practice:full', 'Solve a whole cube'] },
  { id: 'wing-commutators', level: FINISH, title: 'Wing commutators', about: 'Two wing letters at once.', text: [
    'r2 is one letter at a time. A wing commutator solves two letters with one alg, and it moves nothing but the three wings. It needs no trade and no slice side effect.',
    'It has the same shape as the centre ones: in, turn, out, turn back. About half are 8 turns, and the others need a setup and are 9 to 12.',
    'Learn them a few at a time, those without a setup first. Until you know a pair, shoot it with two r2 letters, but count your r2 letters separately, because the trade of C and W only counts the letters you do with r2.'],
    cases: [
      { t: 'Without a setup', p: 'It solves the memo CJ.', ...from("2R U' R U 2R' U' R' U") },
      { t: 'With a setup', p: 'It solves the memo JV, with R as the setup turn.', ...from("R U 2R U' R U 2R' U' R2") }],
    link: ['fourbld/library:wing', 'Open the wing pairs'] },
];

const FIVE = [
  { id: 'from-four', level: PIECES, title: 'From the 4x4 to the 5x5', about: 'Most of it you know already.', text: [
    'A 5x5 has 8 corners, 12 middle edges, 24 wings, 24 x-centres and 24 t-centres. Six centre pieces never move: the one in the middle of each side.',
    'Corners, wings and x-centres behave as on the 4x4. Their letters, their buffers and the algs from the 4x4 work unchanged, because an alg of second-layer and outer turns does the same to them on both cubes.',
    'New are the t-centres and the middle edges. Middle edges need their own rule about M, and odd corners now always come together with odd middle edges. The wings are still odd or even on their own.'],
    cases: [{ t: 'The same alg on a 5x5', p: 'A 4x4 x-centre commutator, unchanged. It moves three x-centres and nothing else.', show: 'centres', n: 5, ...from("U 2R 2U 2R' U' 2R 2U' 2R'") }] },
  { id: 'hold', level: PIECES, title: 'The hold is fixed', about: 'The middle pieces decide it.', text: [
    'On a 4x4 you choose your hold. On a 5x5 the six middle pieces show which colour each side has, so there is one right hold: the one that matches your top and front colours.',
    'Scrambles for blindfolded end with a turn of the whole cube. Turn it back until the middle of the top and of the front have your colours. Then trace.',
    'So the hold is not something to train here. Practise turning the cube to your hold quickly and without a second look.'],
    cases: [{ t: 'The middles stay', p: 'Wide turns move two layers, and the middle piece of each side never leaves its place.', n: 5, setup: 'z2', alg: 'Rw Rw Rw Rw Uw Uw Uw Uw', ends: 'solved' }] },
  { id: 't-letters', level: CENTRES, title: 'T-centres and their letters', about: 'The pieces beside the middle of each side.', text: [
    'Between the middle piece and each edge of a side there is a t-centre. There are four on each side, 24 in all, and they are lettered clockwise from the top: top, right, bottom, left.',
    'Like x-centres, there are four of each colour. Your buffer is the t-centre at the front of the top side, Uf, with the standard letter C.'],
    cases: [{ t: 'Three t-centres', p: 'They go round in a ring. Nothing else moves.', show: 'centres', n: 5, ...from("M U' 2R U M' U' 2R' U") }] },
  { id: 't-trace', level: CENTRES, title: 'Tracing t-centres', about: 'The same rule as for x-centres.', text: [
    'Trace t-centres as you trace x-centres: look at the colour in the buffer, and send it to any place of that colour that holds a wrong piece. Break into a new cycle when the buffer holds its own colour, and make the number of letters even.',
    'x-centres and t-centres are two different orbits. A t-centre never lands in an x-centre place. So memorise them as two separate lists.'],
    link: ['fivebld/practice:trace', 'Practise tracing t-centres'] },
  { id: 't-commutators', level: CENTRES, title: 'T-centre commutators', about: 'Slices with M, E and S.', text: [
    'T-centre algs are commutators too, and they often use M, E or S, which on a 5x5 are the middle layer alone. All t-centre pairs need 8 to 10 turns.',
    'A pair with a setup uses the same trick as before: a setup turn, the commutator, the setup undone.'],
    cases: [
      { t: 'Without a setup', p: 'It solves the memo JQ.', show: 'centres', n: 5, ...from("M U' 2R U M' U' 2R' U") },
      { t: 'With a setup', p: 'It solves the memo IT.', show: 'centres', n: 5, ...from("U' 2R' U' M' U 2R U' M U2") }],
    link: ['fivebld/library:t', 'Open the t-centre pairs'] },
  { id: 'midges', level: MIDGES, title: 'Middle edges on a big cube', about: 'M is the middle layer only.', text: [
    'Middle edges are the edges of a 3x3, with the same letters and buffer as your 3x3 blindfolded ones. But on a big cube M means only the middle layer. So a 3x3 alg is fine here only if it changes nothing else you can see on the 5x5.',
    'The library holds the three-cycles that are clean. Use those for middle edges, two letters at a time.',
    'Your 3x3 habits are not safe here. The T perm that Old Pochmann uses moves whole edges, wings included. And shooting middle edges with M2, two letters at a time, leaves t-centres on the wrong sides for more than half of the pairs. After you have solved the centres that is a failed solve.',
    'Flips are also done from the library, as one alg for two pieces that are turned in place.'],
    cases: [{ t: 'Three middle edges', p: 'A clean three-cycle. It solves the memo AC.', n: 5, ...from("M2 U D2 M D2 M' U' M2") }],
    link: ['fivebld/library:edge', 'Open the middle edges'] },
  { id: 'parity', level: FINISH, title: 'Parity on the 5x5', about: 'Which kinds go together.', text: [
    'Corners and middle edges are odd or even together, always. So you never have one without the other. Wing parity is independent, and centres never have a parity.',
    'When corners and middle edges are odd, do all their pairs first. Then one alg swaps the last middle edge with its buffer and the last corner with its buffer. It is a swap alg with a setup, and the app gives it for your last two letters.',
    'That alg turns outer sides only, so it also carries the two wings beside each middle edge. Therefore it comes before the wings, and you trace the wings as they will be after it. The two wings beside your buffer edge have traded places with the two beside the last middle edge.',
    'Odd wings use the same 15-turn alg as on the 4x4, after the wing pairs.'],
    cases: [{ t: 'The last edge and corner', p: 'The alg for the middle edge D and the corner B. It swaps them with their buffers and takes the wings beside them along.', n: 5, ...from("U' B U B' R' U L' U2 R U' R' U2 R L U' B U' B' U") }],
    link: ['fivebld/library:parity', 'Open parity'] },
  { id: 'memo', level: FINISH, title: '85 letters', about: 'Places for the memo, and reviewing.', text: [
    'A 5x5 scramble takes about 85 letters. That is too much for one quick pass, so you need places. Pick a route you know well, such as rooms of a house, and put the picture for each pair at a place in order.',
    'Give each orbit its own stretch of the route. Then you know where each list begins, and a forgotten picture costs you a few letters, not the whole solve.',
    'Review each stretch once right after you place it, and once more before you put on the blindfold. Review more often the parts you memorised first, because they are the oldest.',
    'Practise memo and recall alone before you try the whole cube. Delayed recall, where you come back after another task, shows which pictures fade.'],
    link: ['fivebld/practice:memo', 'Practise the whole memo'] },
  { id: 'whole', level: FINISH, title: 'A whole solve', about: 'One scramble, orbit by orbit.', text: [
    'The order is: x-centres, t-centres, middle-edge pairs, corner pairs, the parity alg for the last middle edge and corner, wing pairs, and the odd wing alg. Centres come first, and the edge and corner pairs have to be done before the parity alg.',
    `Scramble with white on top and green in front: ${WHOLE5.scramble}. It has no turn of the whole cube at the end, so you keep that hold.`,
    `The memo for this scramble, in standard letters, is: x-centres ${WHOLE5.memo.x}; t-centres ${WHOLE5.memo.t}; middle edges ${WHOLE5.memo.midge}; corners ${WHOLE5.memo.corner}; wings ${WHOLE5.memo.wing}.`,
    'The middle edges and corners are both odd, so the last edge letter, T, and the last corner letter, B, go into the parity alg. The wings were traced as they are after it, and their number is odd too.'],
    cases: [
      { t: 'X-centres', p: '22 letters, eleven commutators.', n: 5, ...whole(0), ends: 'x' },
      { t: 'T-centres', p: '20 letters, ten commutators.', n: 5, ...whole(1), ends: 'x t' },
      { t: 'Middle edges', p: 'Five pairs, and the eleventh letter stays for later.', n: 5, ...whole(2), ends: 'x t' },
      { t: 'Corners', p: 'Three pairs, and the seventh letter stays for later.', n: 5, ...whole(3), ends: 'x t' },
      { t: 'Parity', p: 'The last middle edge and corner go in together. Now every corner and middle edge is solved.', n: 5, ...whole(4), ends: 'x t midge corner' },
      { t: 'Wings', p: 'Twelve pairs.', n: 5, ...whole(5), ends: 'x t midge corner' },
      { t: 'The last wing', p: 'The odd wing alg, and the cube is solved.', n: 5, ...whole(6), ends: 'solved' }],
    link: ['fivebld/practice:full', 'Solve a whole cube'] },
];

export const LESSONS = { fourbld: FOUR, fivebld: FIVE };
