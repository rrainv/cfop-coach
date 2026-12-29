// FTO: what each lesson says and shows. The method is Bencisco, by Ben Streeter; the words are this app's own.
// No page code here: tests/test_fto_lessons.py runs every example on the simulator.
import { undo } from './fto3d.js';

const back = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
// `cases`: a setup and moves, with `ends`: what is true afterwards.
//   'solved'  the puzzle is solved
//   'whole'   every block of `blocks` is in one piece afterwards
//   'built'   the blocks of `blocks` agree with each other afterwards and `fresh` of them was apart before
//   'home'    the blocks of `keep` stay where they are and those of `blocks` are where they belong afterwards
//   'split'   the blocks of `blocks` are in pieces afterwards
//   'three'   three corners move and no edge does
//   'formed'  every top corner has its two triangles afterwards, and before not all did
// `see`: the blocks whose pieces keep their colours. `back`: the picture starts behind, where the orange face is, or with 'right' where the grey one is.
// Block names are those of fto-rules.js. `set`: the cases of the library shown below the text.
const BOTTOM = ['cBL', 'cBR', 'cU', 'cF', 't1', 't2'];
export const LESSONS = [
  { id: 'parts', level: 'Your first solve', title: 'What is on an FTO', about: 'Eight faces, and three kinds of pieces.', text: [
    'The FTO has eight triangle faces. Each face shows nine stickers: three corner tips, three in the middle of the sides, and three small triangles.',
    'There are 6 corners with four colours each, 12 edges with two, and 24 small triangles with one. The triangles come in two groups that never mix. One group belongs to the faces U, F, BR and BL, the other to R, L, B and D.',
    'No sticker stays put. A face turn moves far more than its own face, so look before and after every turn until you know where things go.'],
    cases: [{ t: 'One turn', p: 'A turn is a third of the way round. After three of them everything is back.', setup: '', alg: 'R R R', ends: 'solved' }] },
  { id: 'moves', level: 'Your first solve', title: 'Holding it and reading moves', about: 'One corner towards you, eight letters and a prime.', text: [
    'Hold it with one corner pointing straight at you. The four faces around that corner are U on top, R on the right, F at the bottom and L on the left. Behind them are B (behind U), BR (behind R), D (behind F) and BL (behind L).',
    'The colours in this app: U white, R red, F green, L purple, B blue, BR grey, D yellow, BL orange. Your puzzle may differ. Then go by where a face is, not by its colour.',
    "A letter means: turn that face a third of the way round, clockwise as you look straight at it. A prime, as in R', goes the other way. There are no double turns, because two turns one way are one turn the other way.",
    'There are no letters here for turning the whole puzzle. When you need another view, the lessons say so in words.'],
    cases: [{ t: 'A turn and its undo', p: 'R and then R prime. One R alone moves 27 stickers, on seven faces.', setup: '', alg: "R R'", ends: 'solved' }] },
  { id: 'blocks', level: 'Your first solve', title: 'Centres and triples', about: 'The two kinds of block the whole method is made of.', text: [
    'A centre is the three edges and three triangles of one face: U, F, BR or BL. There are four centres, and their colours are white, green, grey and orange.',
    'A triple is one corner with its two triangles of R, L, B and D, which sit on opposite sides of it. There are six triples, one for each corner.',
    'Turns of U, F, BR and BL never take a centre or a triple apart. They only carry whole blocks around, so you can use them freely to line things up. Turns of R, L, B and D are the ones that take blocks apart, and the ones that build them.'],
    cases: [{ t: 'Turns that keep blocks whole', p: 'Every centre and every triple stays in one piece.', setup: '', alg: "U F' BR BL'", ends: 'whole', blocks: ['cU', 'cF', 'cBR', 'cBL', 't1', 't2', 't3', 'u1', 'u2', 'u3'] },
      { t: 'A turn that takes blocks apart', p: 'One R breaks three of the centres and three of the triples.', setup: '', alg: 'R', ends: 'split', blocks: ['cU', 'cF', 'cBR', 'u1', 'u2', 't3'] }] },
  { id: 'scramble', level: 'Your first solve', title: 'How to scramble', about: 'White on top, green below it, then letter by letter.', text: [
    'Hold the FTO with a corner towards you, the white face on top and the green face below it. Then do the moves of the scramble one by one.',
    'The scrambles in this app are 30 random moves, with no face twice in a row. The timer shows a picture, so you can check that yours looks the same.'],
    cases: [{ t: 'Eight moves and back', p: 'Eight moves, then the same eight undone in reverse order.', setup: '', alg: "R U' BL D F' B L' BR BR' L B' F D' BL' U R'", ends: 'solved' }] },
  { id: 'first-centre', level: 'Your first solve', title: 'The first centre', about: 'The orange centre, in two halves.', text: [
    'Build the orange centre first, on BL at the back on the left. It has six pieces: three edges and three triangles. Drag the picture to look around.',
    'Do it in two halves. First join the edge that is orange and yellow with two orange triangles, one on each side of it. Then add the other two edges and the last triangle.',
    'A centre is built well when the other colour of each edge sits in the right order. Orange and yellow borders D, orange and blue borders B, orange and purple borders L.',
    'The common shape of the moves is: one turn to bring a piece within reach, one to put it in, and the first turn undone.'],
    cases: [back("B R B'", { t: 'The first half', p: "The yellow edge and two orange triangles come together. The rest is dimmed.", ends: 'whole', blocks: ['half'], see: ['cBL'], back: true }),
      back("B' R B", { t: 'The second half', p: 'The half you have stays together, and the other three pieces join it.', ends: 'built', blocks: ['cBL'], fresh: 'cBL', keep: ['half'], see: ['cBL'], back: true })] },
  { id: 'first-triples', level: 'Your first solve', title: 'The first two triples', about: 'Two bottom corners next to the orange centre.', text: [
    'Next come two of the three bottom triples: the one at the bottom left (green, purple, yellow and orange) and the one at the back (blue, grey, orange and yellow). Each is a corner with two triangles.',
    'First put the corner and its triangles together, wherever that is easy. Then carry the finished triple to its corner with turns of U, F, BR and BL, which keep it whole.',
    'The centre you built must still be there afterwards. A short run that goes in, swaps and comes out again does that: a turn, a second turn, and the first one undone.'],
    cases: [back("F R F'", { t: 'The bottom left triple', p: 'The orange centre stays, and the triple comes to its corner.', ends: 'home', blocks: ['t1'], keep: ['cBL'], see: ['cBL', 't1'] }),
      back("R BR R'", { t: 'The back triple', p: 'Now both the centre and the first triple stay.', ends: 'home', blocks: ['t2'], keep: ['cBL', 't1'], see: ['cBL', 't1', 't2'], back: true })] },
  { id: 'centres', level: 'Your first solve', title: 'The other centres', about: 'One half at a time, keeping what is done.', text: [
    'Now the grey centre, on BR at the back on the right. It is built like the first one, but the orange centre and the two triples must survive it. Work one half at a time.',
    'The white and green centres are last, and they can be done together. By then only the top and the last bottom triple are open. Both may still be mixed, so there is little room but nothing there to protect.',
    "For those, move three edges at once, or make two triangles trade places. The shape is the same as before: a turn of BL brings a finished block out of the way, a turn of F or U carries the centre round, and BL' brings the finished pieces back."],
    cases: [back("R' U R", { t: 'The grey centre', p: 'The orange centre and both triples stay.', ends: 'home', blocks: ['cBR'], keep: ['cBL', 't1', 't2'], see: ['cBL', 'cBR', 't1', 't2'], back: 'right' }),
      back("BL F BL'", { t: 'Three edges of the green centre', p: 'BL brings a top triple to the place of the bottom left one. F carries the green centre round. BL prime brings the finished pieces back. Only the three edges of the green centre change there.', ends: 'home', blocks: ['cF'], keep: ['cBL', 'cBR', 'cU', 't1', 't2'], see: ['cF', 'cBL', 't1'] })], link: ['library:centre3', 'See the cases of the last centres'] },
  { id: 'last-bottom', level: 'Your first solve', title: 'The last bottom triple', about: 'Join it, then put it into the slot.', text: [
    'One bottom corner is left, at the bottom right. Its place is called the slot, and its triple is the last thing below the top.',
    'First look for the corner and its two triangles. When all three are already together on top, one short insert puts them in. When one triangle is still apart, join it on the way in.',
    'Turn U first if the triple is not where the insert expects it. The library shows each case with its own insert.',
    "If neither triangle is on the corner, get one on first. Two positions are easy, both with the corner in the slot the right way round, its R sticker on R. With an R triangle under the corner on D, do R U F' U' F R'. With the D triangle on the L face beside the back left corner, do F B' BR' F' BR B. Either way the corner comes up with that triangle on it, and you have a join case.",
    "In other positions, F' U F U' and turns of U move the pieces about until you see something you know. The app has no short rule for every one of them yet.",
    "One position has no join case: the corner has its R triangle on it, and the D triangle is down at the slot. Turn U until that corner is at the front, do F' U F U', and turn U back. That leaves a join case."],
    cases: [{ t: 'Get a first triangle on', p: 'Neither triangle is on the corner, and an R triangle lies under it on D. Six moves bring the corner up with that triangle on it.', setup: "U' BR U' BR' U' R' F' U F U' R R F' U F U' R'", alg: "R U F' U' F R'", ends: 'first' },
      back("F' U F U'", { t: 'A finished triple goes in', p: 'The triple is together on top. Four moves put it into the slot.', ends: 'home', blocks: ['t3'], keep: BOTTOM }),
      back("R U F' U' F R'", { t: 'Join and put in', p: 'One triangle is still apart. Six moves join it and put the triple in.', ends: 'home', blocks: ['t3'], keep: BOTTOM })],
    set: 'insert', link: ['library:join', 'See the join cases'] },
  { id: 'three-corner', level: 'Your first solve', title: 'A short move without edges', about: "R L R' L' moves three corners and no edge at all.", text: [
    "R and L touch only at the front corner. Because of that, R L R' L' moves few pieces: three corners and some triangles, and no edge. Your centres' edges cannot be hurt by it.",
    "It does take all four centres apart, though: their triangles move. So it is not used on its own. Some algs of the last layer have R L R' L' inside them, with other moves around it that bring the centre triangles back.",
    'The corners that move are the front one, the back left one and the bottom right one. Do it on a solved puzzle and follow each corner with your eyes.'],
    cases: [back("R L R' L'", { t: 'Three corners, no edge', p: 'Watch which corners move.', ends: 'three' })] },
  { id: 'pair', level: 'Your first solve', title: 'The last three corners', about: 'The corners first, then their triangles.', text: [
    'Only the top is left: three corners and six triangles of R, L and B. You want each corner to end up with its own two triangles beside it. A triangle is right when it has the colour of the corner sticker on the same face.',
    'Moving the triangles to their corners by hand takes long algs. This way is surer: first the corners, then the triangles. From any position it takes two algs at most.',
    'First the corners. Do not look at the triangles yet. A corner is home when its colours match the edges beside it. If one is not, open the case finder, choose Triples are formed and give the colours of the corners only. It names a triple case and any turn of U. That alg carries each corner with whatever is beside it, and leaves everything below the top alone.',
    'Then the triangles. The corners are home now. If some triangles still show the wrong colour, open the case finder, choose Only triangles are wrong, give the six colours and do the alg it shows. That finishes the solve.'],
    cases: [{ t: 'First, the corners', p: 'Each corner goes home with what is beside it. Some triangles are still wrong afterwards.', setup: `${undo("F R F' U L F' L' F U' R'")} ${undo("BL U F U' F' BL'")}`, alg: "BL U F U' F' BL'", ends: 'corners' },
      back("F R F' U L F' L' F U' R'", { t: 'Then, the triangles', p: 'The finder names this case from the six colours. Three triangles change places and every corner stays.', ends: 'solved' })], link: ['solver', 'Open the case finder'] },
  { id: 'finish', level: 'Your first solve', title: 'Three top triples home', about: 'A handful of cases, and the solve is over.', text: [
    'When every top corner has its triangles, each top triple is one block. Turn U and see where the blocks want to go. There are only a few ways they can be wrong.',
    'Learn these two first: they move the three triples round, one each way. The others are in the library.'],
    cases: [back("BL U F U' F' BL'", { t: 'Round one way', p: 'The three top triples trade places in a ring.', ends: 'solved' }),
      back("BL F U F' U' BL'", { t: 'Round the other way', p: 'The same moves in another order.', ends: 'solved' })], set: 'triple', link: ['practice:alg', 'Practise the cases'] },
  { id: 'order', level: 'Getting faster', title: 'Which half first', about: 'Build where it is out of the way, and hide work at the back.', text: [
    'Start a centre with the half that borders D. It sits low and at the back, so turns of the top and front leave it alone while you find the other pieces.',
    'Count your moves. When a triple is already whole, do not take it apart to place it. One turn of U, F, BR or BL often carries it there.',
    'Pieces that lie at the back can be joined while your eyes are on the front. Leave them there and do not turn the puzzle for them.'],
    cases: [back('F', { t: 'A whole triple only needs carrying', p: 'The triple is finished but in the wrong place. One move of F brings it home, and the orange centre stays.', ends: 'home', blocks: ['t1'], keep: ['cBL'], see: ['cBL', 't1'], counts: 1 }),
      back("B' R B", { t: 'Finishing the second half', p: 'Three moves, all from the back and the right, with the first half left as it is.', ends: 'built', blocks: ['cBL'], fresh: 'cBL', keep: ['half'], see: ['cBL'], back: true, counts: 3 })] },
  { id: 'ahead', level: 'Getting faster', title: 'Planning and looking ahead', about: 'Plan the first centre in inspection, and watch the next block.', text: [
    'You have 15 seconds of inspection. Use them to find the orange and yellow edge and two orange triangles, and plan the first half through. When you can do that, plan the second half as well.',
    'While your hands finish a block, look for the pieces of the next one. Slow down enough that you never stop between blocks.'],
    cases: [back("B R B' B' R B", { t: 'A whole centre in one plan', p: 'Six moves, both halves. See it all before the first turn.', ends: 'built', blocks: ['cBL'], fresh: 'cBL', see: ['cBL'], back: true, counts: 6 })] },
  { id: 'triangles', level: 'Getting faster', title: 'When only triangles are left', about: 'Corners are home, and three triangles are not.', text: [
    'Sometimes the top corners are home and only some triangles show the wrong colour. When three are wrong, one alg fixes them.',
    'Look at the three wrong triangles: which faces they are on, and which colour each one has. The finder asks for the six triangle colours and names the case.',
    'Learn them after the triple cases. The larger set has two, four, five or six wrong triangles. A few of its algs are as short as these, most are longer, so it can wait until the rest is quick.'],
    cases: [back("F R F' U L F' L' F U' R'", { t: 'Three triangles', p: 'Every corner stays. Three triangles change places.', ends: 'solved' })], set: 'tri3', link: ['library:tri3', 'See all the cases'] },
];
