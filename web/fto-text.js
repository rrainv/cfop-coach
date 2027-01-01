// FTO: what each lesson says and shows. The method is Bencisco, by Ben Streeter; the words are this app's own.
// No page code here: tests/test_fto_lessons.py runs every example on the simulator.
import { undo } from './fto3d.js';
import { dressed } from './schemes.js';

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
export const LESSONS = dressed('fto', [
  { id: 'parts', level: 'Your first solve', title: 'What is on an FTO', about: 'You can name the three kinds of pieces.', text: [
    'The FTO has eight triangle faces. Each face shows nine stickers: three corner tips, three in the middle of the sides, and three small triangles.',
    'There are 6 corners with four colours each, 12 edges with two, and 24 small triangles with one. The triangles come in two groups that never mix. One group belongs to the faces U, F, BR and BL, the other to R, L, B and D.',
    'No sticker stays put. A face turn moves far more than its own face, so look before and after every turn until you know where things go.'],
    cases: [{ t: 'One turn', p: 'A turn is a third of the way round. After three of them everything is back.', setup: '', alg: 'R R R', ends: 'solved' }],
    slips: ['The puzzle does not look like the picture at the end. A turn went the wrong way. Turn the same face on until it matches.'],
    doit: [['library:insert', 'Look at the library', 'Find the faces and the three kinds of pieces in the pictures.']] },
  { id: 'moves', level: 'Your first solve', title: 'Holding it and reading moves', about: 'You can hold the puzzle and read a move.', text: [
    'Hold it with one corner pointing straight at you. The four faces around that corner are U on top, R on the right, F at the bottom and L on the left. Behind them are B (behind U), BR (behind R), D (behind F) and BL (behind L).',
    'The colours in this app: U white, R red, F green, L purple, B blue, BR grey, D yellow, BL orange. If yours has another colour at BR, look in Settings, under Appearance. Other puzzles may differ. Then go by where a face is, not by its colour.',
    "A letter means: turn that face a third of the way round, clockwise as you look straight at it. A prime, as in R', goes the other way. There are no double turns, because two turns one way are one turn the other way.",
    'There are no letters here for turning the whole puzzle. When you need another view, the lessons say so in words.'],
    cases: [{ t: 'A turn and its undo', p: 'R and then R prime. One R alone moves 27 stickers, on seven faces.', setup: '', alg: "R R'", ends: 'solved' }],
    slips: ['You turned the wrong way. Look straight at the face you turn, not from the front, and then read clockwise.'],
    doit: [['practice:centre', 'Try the first exercise', 'Type a few moves and check them. The buttons show a short way.']] },
  { id: 'blocks', level: 'Your first solve', title: 'Centres and triples', about: 'You know the two kinds of block the method is made of.', text: [
    'A centre is the three edges and three triangles of one face: U, F, BR or BL. There are four centres, and their colours are white, green, grey and orange.',
    'A triple is one corner with its two triangles of R, L, B and D, which sit on opposite sides of it. There are six triples, one for each corner.',
    'Turns of U, F, BR and BL never take a centre or a triple apart. They only carry whole blocks around, so you can use them freely to line things up. Turns of R, L, B and D are the ones that take blocks apart, and the ones that build them.'],
    cases: [{ t: 'Turns that keep blocks whole', p: 'Every centre and every triple stays in one piece.', setup: '', alg: "U F' BR BL'", ends: 'whole', blocks: ['cU', 'cF', 'cBR', 'cBL', 't1', 't2', 't3', 'u1', 'u2', 'u3'] },
      { t: 'A turn that takes blocks apart', p: 'One R breaks three of the centres and three of the triples.', setup: '', alg: 'R', ends: 'split', blocks: ['cU', 'cF', 'cBR', 'u1', 'u2', 't3'] }],
    slips: ['A block you finished came apart. A turn of R, L, B or D did it. Undo your last moves one by one.'],
    doit: [['practice:centre', 'Build a centre', 'Use turns of U, F, BR and BL to carry pieces about without breaking them.']] },
  { id: 'scramble', level: 'Your first solve', title: 'How to scramble', about: 'You can follow a scramble from the right hold.', text: [
    ['Hold the FTO with a corner towards you, the white face on top and the green face below it.', 'Do the moves of the scramble one by one.', 'Compare with the picture of the timer.'],
    'The scrambles in this app are 30 random moves, with no face twice in a row.'],
    cases: [{ t: 'Eight moves and back', p: 'Eight moves, then the same eight undone in reverse order.', setup: '', alg: "R U' BL D F' B L' BR BR' L B' F D' BL' U R'", ends: 'solved' }],
    slips: ['The picture does not match. Check that white is on top and green below it, then start again from a solved puzzle.'],
    doit: [['library:insert', 'Open the library', 'Look at how the hold is drawn, then scramble your puzzle.']] },
  { id: 'first-centre', level: 'Your first solve', title: 'The first centre', about: 'You can build the orange centre in two halves.', text: [
    'The orange centre goes on BL, at the back on the left. It has six pieces: three edges and three triangles. Drag the picture to look around.',
    ['Find the edge that is orange and yellow and two orange triangles.', 'Join them, one triangle on each side of the edge.', 'Find the other two edges and the last triangle.', 'Add them without breaking the half.'],
    'A centre is right when the other colour of each edge sits in the right order. Orange and yellow borders D, orange and blue borders B, orange and purple borders L.',
    'The common shape of the moves is: one turn to bring a piece within reach, one to put it in, and the first turn undone.'],
    cases: [back("B R B'", { t: 'The first half', p: 'The yellow edge and two orange triangles come together. The rest is dimmed.', ends: 'whole', blocks: ['half'], see: ['cBL'], back: true }),
      back("B' R B", { t: 'The second half', p: 'The half you have stays together, and the other three pieces join it.', ends: 'built', blocks: ['cBL'], fresh: 'cBL', keep: ['half'], see: ['cBL'], back: true })],
    slips: ['The centre is whole but an edge is on the wrong side. Check the order: yellow towards D, blue towards B, purple towards L.', 'You lost the half while adding a piece. Undo back to it, then take the piece in with one turn and undo that turn.'],
    doit: [['practice:centre', 'First centre', 'Build the orange centre on the scrambled puzzle and check your moves.']] },
  { id: 'first-triples', level: 'Your first solve', title: 'The first two triples', about: 'You can put two bottom corners next to the orange centre.', text: [
    'Next come two of the three bottom triples: the one at the bottom left (green, purple, yellow and orange) and the one at the back (blue, grey, orange and yellow). Each is a corner with two triangles.',
    ['Find the corner and its two triangles.', 'Put them together wherever that is easy.', 'Carry the finished triple to its corner with turns of U, F and BR, which keep it whole. For the second triple use only U and BR, because F would carry the first one away.', 'Check that the orange centre is still there.'],
    'A short run that goes in, swaps and comes out again keeps the centre: a turn, a second turn, and the first one undone.'],
    cases: [back("F R F'", { t: 'The bottom left triple', p: 'The orange centre stays, and the triple comes to its corner.', ends: 'home', blocks: ['t1'], keep: ['cBL'], see: ['cBL', 't1'] }),
      back("R BR R'", { t: 'The back triple', p: 'Now both the centre and the first triple stay.', ends: 'home', blocks: ['t2'], keep: ['cBL', 't1'], see: ['cBL', 't1', 't2'], back: true })],
    slips: ['The triple is whole but turned the wrong way round. Carry it away with U, F or BR and bring it in again from the other side.', 'The orange centre broke. Undo your moves and use a run that ends by undoing its first turn.'],
    doit: [['practice:triple', 'One triple', 'Build the bottom left triple next to a finished orange centre.']] },
  { id: 'centres', level: 'Your first solve', title: 'The grey centre', about: 'You can build the grey centre and keep what is done.', text: [
    'The grey centre is on BR, at the back on the right. The orange centre and the two triples must stay. Two turns never touch them: U and R. Do not turn F, BR or BL alone here, because each of them carries a finished block away. Use these runs of three moves instead:',
    { table: [['You want to turn', 'Do'], ['the three places on F', "BL F BL' or BL F' BL'"], ['the three places on BR', "BL' BR BL"]] },
    'Now bring in one grey edge after the other. Each one goes to the top, next to R, and R puts it on BR.',
    ["The yellow and grey edge: bring it to the top and turn U until it is next to R. Do R, then BL' BR BL to make room.",
      "The blue and grey edge: bring it to the top and turn U until it is next to B. Bring a grey triangle beside it, to the back right corner of the top. Do U, R, then BL' BR BL.",
      'The red and grey edge: bring it to the top and turn U until it is next to L. Bring a grey triangle to the front corner of the top. Do U. Bring the last grey triangle to the back right corner of the top. Do U, then R.'],
    "An edge gets to the top like this. From F: turn F with its run until the edge is next to R, then do R. From BR, next to R: do R'. If it is elsewhere on BR, do BL' BR BL until it is next to R, do R', and undo those runs.",
    'A triangle gets beside the edge like this. Skip it if a grey one is there already.',
    { table: [['Where the triangle is', 'To the front corner of the top', 'To the back right corner of the top'],
      ['On F', 'turn F with its run until it is at the bottom right corner, then R', 'turn F with its run until it is at the front corner, then R'],
      ['On BR', "at the back right corner: R'", "at the bottom right corner: R'"]] },
    "If it is at the other of those two places on BR, R puts it on F. If it is elsewhere on top, and not at the other end of your edge, R' puts it on F. Then use the first line."],
    cases: [back("R' U R", { t: 'The grey centre', p: "The last step. The red and grey edge is on top with one triangle beside it. R' brings the last triangle up to its other side, U turns all three next to R, and R puts them in. None of these turns touches the orange centre or the triples.", ends: 'home', blocks: ['cBR'], keep: ['cBL', 't1', 't2'], see: ['cBL', 'cBR', 't1', 't2'], back: 'right' })],
    slips: ['A triple or the orange centre came apart. You turned F, BR or BL alone and then R. Undo back to the last good position and use the runs.', 'You cannot see how to add the last piece. Use the exercise: it shows a short way for its own position.'],
    doit: [['practice:finish', 'Finish a centre', 'The orange centre and two triples are done. Finish the grey centre and keep them.']] },
  { id: 'white-centre', level: 'Your first solve', title: 'The white centre', about: 'You can finish the white centre, one piece at a time.', text: [
    'The white centre is on U. Green and the top may stay mixed while you do it, so there is room to move. The orange centre, the grey centre and the two bottom triples must stay.',
    ['Turn U and look: it moves the three white edge places round, and one turn may be enough.', 'Find a white edge that is not where it belongs, and the edge that is in its place.', 'Find a third edge that is wrong too. If two are wrong, there is always a third.', 'Open the set Last centres and do the case that moves these three edges the way they belong.', 'For the triangles, find a white one that is not on U and a green one that is. The same set has a case that makes them trade places.'],
    'Each case of that set changes only the pieces it names, so what is done stays done. Do one case at a time until white is whole.'],
    cases: [back("R U' L' BL' L R' L' BL L", { t: 'Three edges, one of them white', p: 'This case moves three edges round: one white and two green. White is done afterwards. Green may still need a turn of its own.', ends: 'home', blocks: ['cU'], keep: ['cBL', 'cBR', 't1', 't2'], see: ['cU', 'cBL'] })],
    slips: ['No case shows your position. Turn U and look again, the set leaves out what one U turn solves.', 'White and green stickers seem to be swapped on two faces. Do the case of Last centres in which two triangles trade places, then look again.'],
    doit: [['library:centre3', 'Open Last centres', 'Find the case with your three edges or your two triangles.']] },
  { id: 'green-centre', level: 'Your first solve', title: 'The green centre', about: 'You can finish the green centre with three moves.', text: [
    'When white is whole, the green triangles are all green. Only the three green edges can still be wrong, and they can only go round in a ring of three.',
    ['Look at the three edges on F.', 'If they are right, go on to the last bottom triple.', "If not, do BL F BL'. If they are still wrong, do it once more.", "Or see which way they have to go and do BL F BL' or BL F' BL' at once."],
    "BL brings a top triple to where the bottom left one was. F carries the green edges round. BL prime brings the finished pieces back."],
    cases: [back("BL F BL'", { t: 'One way round', p: 'Only the three green edges change.', ends: 'home', blocks: ['cF'], keep: ['cBL', 'cBR', 'cU', 't1', 't2'], see: ['cF', 'cBL', 't1'] }),
      back("BL F' BL'", { t: 'The other way round', p: 'The same three moves with F turned the other way.', ends: 'home', blocks: ['cF'], keep: ['cBL', 'cBR', 'cU', 't1', 't2'], see: ['cF', 'cBL', 't1'] })],
    slips: ['A green triangle is wrong as well. Then white is not finished. Go back to the white centre and swap a pair of triangles.'],
    doit: [['library:centre3', 'See the last centres', 'The three moves are among the cases of the set.']] },
  { id: 'last-bottom', level: 'Your first solve', title: 'The last bottom triple', about: 'You can join the last bottom triple and put it into the slot.', text: [
    'One bottom corner is left, yellow, red, green and grey. Its place at the bottom right is called the slot. Its two triangles are a red one and a yellow one.',
    'The yellow triangle is the only one that is not in a finished triple. Any of the red ones that is free will do.',
    ['Both triangles are on the corner: open the set Insert and do the case that looks like yours.', 'One triangle is on the corner and the other colour is on top: open the set Join and do the case that looks like yours.', 'Anything else: do the next lesson first. It puts the yellow triangle on the corner, and then case 1 or 2 applies.'],
    'Turn U first if the case needs it, and turn it back at the end. The library says which turn.',
    'When the triple is in, the white edges should match their neighbours again: red on R, purple on L, blue on B. If they do not, turn U until they do.'],
    cases: [back("F' U F U'", { t: 'A finished triple goes in', p: 'The triple is together on top. Four moves put it into the slot.', ends: 'home', blocks: ['t3'], keep: BOTTOM }),
      back("R U F' U' F R'", { t: 'Join and put in', p: 'One triangle is still apart. Six moves join it and put the triple in.', ends: 'home', blocks: ['t3'], keep: BOTTOM })],
    set: 'insert',
    slips: ['The case does not match. Turn U and compare again, and look at the yellow and red stickers first.', 'The corner is in the slot but wrong way round. That is a case of its own, it is in the set.'],
    doit: [['library:join', 'See the join cases', 'Find the picture that matches where your loose triangle is.']] },
  { id: 'first-triangle', level: 'Your first solve', title: 'Get a triangle onto the corner', about: 'You can get the yellow triangle onto the last bottom corner from anywhere.', text: [
    ["If the corner is in the slot, do F' U F U'. It comes up to the front.", 'Turn U until the corner is at the front.', 'If the yellow triangle is on the corner now, go back to The last bottom triple.', 'Look at the yellow sticker of the corner: it is on L or on R.', 'Find your yellow triangle in the table and do the moves of that column.'],
    { table: [['The yellow triangle is', 'Yellow of the corner on L', 'Yellow of the corner on R'],
      ['On R, beside the front corner', "U' R' F' U F U' R", 'it is on the corner'],
      ['On L, beside the front corner', 'it is on the corner', "R BR U' BR' U R'"],
      ['On R, beside the back right corner', "R' U F' U' F R", "R' F' U F U' R"],
      ['On L, beside the back left corner', "R' U F' U F U R", "U' R U' BR U BR' R'"],
      ['On B, beside the back right corner', "R U' BR U BR' R'", "BR L U' BR' U L'"],
      ['On B, beside the back left corner', "U BR L' U BR' U' L", "BR L' U BR' U' L"],
      ['On R, down at the slot', "U' R' U F' U' F R", "R U' BR U BR' R'"],
      ['Underneath, on D, down at the slot', "R' F' U' F U R", "L F' U F U' L'"]] },
    'B is at the back: tip the puzzle to look, and hold it as before for the moves. After the moves the yellow triangle is on the corner. Now it is a join or an insert case.',
    'The U turns of steps 2 and 3 also move the white centre. That is fine: The last bottom triple turns it back at the end.'],
    cases: [{ t: 'Yellow underneath, corner yellow on L', p: 'The yellow triangle is underneath, on D. The corner is at the front with yellow on L. Six moves from the table bring the two together.', setup: "U R' U' F' U F R F' U L' U L F U' R U' R' U'", alg: "R' F' U' F U R", ends: 'onto' },
      { t: 'Yellow on B, corner yellow on R', p: 'The yellow triangle is on B beside the back right corner. The corner is at the front with yellow on R.', setup: "U R' U' F' U F R U' R' L R F' U F U' R' L' R", alg: "BR L U' BR' U L'", ends: 'onto' },
      { t: 'The corner is in the slot', p: "It has neither triangle on it. F' U F U' brings it up, and then the table applies.", setup: "U' R' F' U' F U R U BR' F' L F' BR F L' F", alg: "F' U F U'", ends: 'up' }],
    slips: ['The corner is not at the front any more. Turn U until it is, then look at its yellow sticker again.', 'A finished centre broke. One move of the run was wrong. Undo your moves in reverse order and do them again.'],
    doit: [['library:join', 'See the join cases', 'Now that the yellow triangle is on the corner, find your case.']] },
  { id: 'three-corner', level: 'Your first solve', title: 'A short move without edges', about: "R L R' L' moves three corners and no edge at all.", text: [
    "R and L touch only at the front corner. Because of that, R L R' L' moves few pieces: three corners and some triangles, and no edge. Your centres' edges cannot be hurt by it.",
    "It does take all four centres apart, though: their triangles move. So it is not used on its own. Some algs of the last layer have R L R' L' inside them, with other moves around it that bring the centre triangles back.",
    'The corners that move are the front one, the back left one and the bottom right one. Do it on a solved puzzle and follow each corner with your eyes.'],
    cases: [back("R L R' L'", { t: 'Three corners, no edge', p: 'Watch which corners move.', ends: 'three' })],
    slips: ['The centres look broken afterwards. That is expected: the move takes them apart. Do R L R\' L\' twice more and everything is back.'],
    doit: [['library:triple', 'See the triple cases', 'Look for R L R\' L\' inside the algs of the last layer.']] },
  { id: 'pair', level: 'Your first solve', title: 'The last three corners', about: 'The corners first, then their triangles.', text: [
    'Only the top is left: three corners and six triangles of R, L and B. You want each corner to end up with its own two triangles beside it. A triangle is right when it has the colour of the corner sticker on the same face.',
    'Moving the triangles to their corners by hand takes long algs. This way is surer: first the corners, then the triangles. From any position it takes two algs at most.',
    'First the corners. Do not look at the triangles yet. A corner is home when its colours match the edges beside it. If one is not, open the case finder, choose Triples are formed and give the colours of the corners only. It names a triple case and any turn of U. That alg carries each corner with whatever is beside it, and leaves everything below the top alone.',
    'Then the triangles. The corners are home now. If some triangles still show the wrong colour, open the case finder, choose Only triangles are wrong, give the six colours and do the alg it shows. That finishes the solve.'],
    cases: [{ t: 'First, the corners', p: 'Each corner goes home with what is beside it. Some triangles are still wrong afterwards.', setup: `${undo("F R F' U L F' L' F U' R'")} ${undo("BL U F U' F' BL'")}`, alg: "BL U F U' F' BL'", ends: 'corners' },
      back("F R F' U L F' L' F U' R'", { t: 'Then, the triangles', p: 'The finder names this case from the six colours. Three triangles change places and every corner stays.', ends: 'solved' })],
    slips: ['The finder shows nothing. Check the colours you gave, or turn U and give them again.', 'A corner is still not home after the alg. The turn of U before or after the alg was left out. Do it again with both.'],
    doit: [['atlas:read-fto', 'Read them with Atlas', 'First the corners, then the triangles, on real cases. About six minutes.'], ['solver', 'Open the case finder', 'Give the colours on top and follow the alg it shows.']] },
  { id: 'finish', level: 'Your first solve', title: 'Three top triples home', about: 'A handful of cases, and the solve is over.', text: [
    'When every top corner has its triangles, each top triple is one block. Turn U and see where the blocks want to go. There are only a few ways they can be wrong.',
    'Learn these two first: they move the three triples round, one each way. The others are in the library.'],
    cases: [back("BL U F U' F' BL'", { t: 'Round one way', p: 'The three top triples trade places in a ring.', ends: 'solved' }),
      back("BL F U F' U' BL'", { t: 'Round the other way', p: 'The same moves in another order.', ends: 'solved' })], set: 'triple',
    slips: ['The blocks are in a different order. Turn U first, then look again. The puzzle may be one U turn from solved.'],
    doit: [['practice:alg', 'Practise the cases', 'Do each triple case until the moves come without reading.']] },
  { id: 'whole-solve', level: 'Your first solve', title: 'One whole solve', about: 'You can follow one solve from the first move to the last.', text: [
    'Start with a solved puzzle, white on top and green below it, and do this scramble:',
    "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B'",
    'Then go through the ten steps below. Each picture starts where the one before ended. Compare your puzzle with it before you turn.'],
    cases: [
      { t: 'Orange: the first half', p: 'The yellow edge and two orange triangles. Start with these because they sit low, next to D.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B'", alg: "B R B'", ends: 'step', blocks: ['half'], keep: [] },
      { t: 'Orange: the second half', p: 'The other two edges and the last orange triangle join the half. Three moves.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B'", alg: "B' R B", ends: 'step', blocks: ['cBL'], keep: ['half'] },
      { t: 'The bottom left triple', p: 'Its corner is green, purple, yellow and orange. F brings it in, R swaps it, F prime takes F back.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B", alg: "F R F'", ends: 'step', blocks: ['t1'], keep: ['half', 'cBL'] },
      { t: 'The back triple', p: 'Its corner is blue, grey, orange and yellow. R makes room, BR turns it in, R prime puts everything back.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F'", alg: "R BR R'", ends: 'step', blocks: ['t2'], keep: ['half', 'cBL', 't1'] },
      { t: 'The grey centre', p: "R' brings the last grey triangle up beside the red and grey edge, U turns the three next to R, and R puts them in.", setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F' R BR R'", alg: "R' U R", ends: 'step', blocks: ['cBR'], keep: ['half', 'cBL', 't1', 't2'] },
      { t: 'The white centre', p: 'A case from the set Last centres: it moves three edges, one of them white. Green may stay mixed for now.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F' R BR R' R' U R", alg: "R U' L' BL' L R' L' BL L", ends: 'step', blocks: ['cU'], keep: ['half', 'cBL', 't1', 't2', 'cBR'] },
      { t: 'The green centre', p: 'Only the three green edges are left, in a ring. This turns them one way.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F' R BR R' R' U R R U' L' BL' L R' L' BL L", alg: "BL F BL'", ends: 'step', blocks: ['cF'], keep: ['half', 'cBL', 't1', 't2', 'cBR', 'cU'] },
      { t: 'The last bottom triple', p: 'The corner has one triangle on it and the other is on top, so it is a join case. Six moves join it and put it in.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F' R BR R' R' U R R U' L' BL' L R' L' BL L BL F BL'", alg: "R U F' U' F R'", ends: 'step', blocks: ['t3'], keep: ['half', 'cBL', 't1', 't2', 'cBR', 'cU', 'cF'] },
      { t: 'The top corners', p: 'The corners are not home. The case finder, on Triples are formed, names this from the corner colours.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F' R BR R' R' U R R U' L' BL' L R' L' BL L BL F BL' R U F' U' F R'", alg: "BL U F U' F' BL'", ends: 'corners' },
      { t: 'The top triangles', p: 'The corners are home and three triangles are wrong. The finder, on Only triangles are wrong, names it from the six colours. The puzzle is solved.', setup: "R U F' L F L' U' F R' F' BL F U F' U' BL' R F' U F U' R' BL F' BL' L' BL' L R L' BL L U R U' R' BR' R' F R' F' B' R' B' R' B' B R B' B' R B F R F' R BR R' R' U R R U' L' BL' L R' L' BL L BL F BL' R U F' U' F R' BL U F U' F' BL'", alg: "F R F' U L F' L' F U' R'", ends: 'solved' },
    ],
    slips: ['Your puzzle differs from a picture. Do the step before it again from the last picture that matched, or scramble once more.'],
    doit: [['practice:centre', 'Build your own centre', 'Now try the first step on a new scramble, your own way.'], ['solver', 'Open the case finder', 'Give the colours of the top to get the last algs.']] },
  { id: 'order', level: 'Getting faster', title: 'Which half first', about: 'Build where it is out of the way, and hide work at the back.', text: [
    'Start a centre with the half that borders D. It sits low and at the back, so turns of the top and front leave it alone while you find the other pieces.',
    'Count your moves. When a triple is already whole, do not take it apart to place it. One turn of U, F, BR or BL often carries it there.',
    'Pieces that lie at the back can be joined while your eyes are on the front. Leave them there and do not turn the puzzle for them.'],
    cases: [back('F', { t: 'A whole triple only needs carrying', p: 'The triple is finished but in the wrong place. One move of F brings it home, and the orange centre stays.', ends: 'home', blocks: ['t1'], keep: ['cBL'], see: ['cBL', 't1'], counts: 1 }),
      back("B' R B", { t: 'Finishing the second half', p: 'Three moves, all from the back and the right, with the first half left as it is.', ends: 'built', blocks: ['cBL'], fresh: 'cBL', keep: ['half'], see: ['cBL'], back: true, counts: 3 })],
    doit: [['practice:centre', 'First centre', 'Count your moves and compare with the short way.']] },
  { id: 'ahead', level: 'Getting faster', title: 'Planning and looking ahead', about: 'Plan the first centre in inspection, and watch the next block.', text: [
    'You have 15 seconds of inspection. Use them to find the orange and yellow edge and two orange triangles, and plan the first half through. When you can do that, plan the second half as well.',
    'While your hands finish a block, look for the pieces of the next one. Slow down enough that you never stop between blocks.'],
    cases: [back("B R B' B' R B", { t: 'A whole centre in one plan', p: 'Six moves, both halves. See it all before the first turn.', ends: 'built', blocks: ['cBL'], fresh: 'cBL', see: ['cBL'], back: true, counts: 6 })],
    doit: [['practice:centre', 'First centre', 'Look at the whole position before you type the first move.']] },
  { id: 'triangles', level: 'Getting faster', title: 'When only triangles are left', about: 'Corners are home, and three triangles are not.', text: [
    'Sometimes the top corners are home and only some triangles show the wrong colour. When three are wrong, one alg fixes them.',
    'Look at the three wrong triangles: which faces they are on, and which colour each one has. The finder asks for the six triangle colours and names the case.',
    'Learn them after the triple cases. The larger set has two, four, five or six wrong triangles. A few of its algs are as short as these, most are longer, so it can wait until the rest is quick.'],
    cases: [back("F R F' U L F' L' F U' R'", { t: 'Three triangles', p: 'Every corner stays. Three triangles change places.', ends: 'solved' })], set: 'tri3',
    doit: [['atlas:read-fto', 'Read them with Atlas', 'First the corners, then the triangles, on real cases. About six minutes.'], ['library:tri3', 'See all the cases', 'Find the case with your three wrong triangles.']] },
  { id: 'whole-top', level: 'Extra sets', title: 'The whole top at once', about: 'One alg in place of two algs.', text: [
    'After the last bottom triple you do two algs, one for the corners and one for the triangles. Every whole top can also be done with one alg. It takes about 12 moves, and the two algs together take about 22.',
    'More than one top in four has an alg of ten moves or fewer. To see whether yours may be one of them, count the loose triangles. A triangle is loose when it has another colour than the corner beside it on the same side, wherever that corner is.',
    { table: [['Loose triangles', 'How often there is a short alg'], ['Two', 'more than half of the time'], ['Three', 'about 1 time in 3'], ['Four or five', 'about 1 time in 4'], ['Six', 'about 1 time in 14']] },
    'So count first. With two or three loose triangles, give the colours to the case finder under The whole top. With more, do the two steps as before until you know the case.',
    'The set has all 337 cases: 101 of ten moves or fewer, and after them 236 longer ones of 11 to 14 moves. Nobody needs all of them. Learn this set after the triples and the three triangles, because you need those two steps in all the other solves.'],
    cases: [back("F BR' F' L F BR F' L'", { t: 'Two loose triangles', p: 'The corners go round, and two triangles do not go with them. Eight moves bring all of it home.', ends: 'solved' }),
      back("R' F' BL F R F' BL' F", { t: 'The other way round', p: 'Also eight moves. One face goes away and back, and the others work around it.', ends: 'solved' })],
    slips: ['The finder shows nothing: every whole top is in the set, so check the colours. If the corners are home or the triples are formed, choose that in the finder.'],
    doit: [['library:whole', 'See all the cases', 'Sorted by how the corners lie and how many triangles are loose. The longer ones come last.'], ['solver', 'Open the case finder', 'Choose The whole top and give the colours.']] },
  { id: 'first-plan', level: 'Advanced', title: 'A plan with a next step', about: 'Plan the centre, and know where to look when it is done.', text: [
    'The first centre takes six or seven moves on most scrambles, if you find the short way. That is few enough to plan to its end.',
    ['Find the way for the whole centre and count its moves.', 'If you count more than seven, look for another start. There is almost always a shorter one.', 'Go through the moves once more and watch one corner that belongs to the first two triples. Where is it when the centre is done?', 'Start your hands, and look at that corner, not at the centre.'],
    'The third point is what makes the difference. A plan that ends with the centre ends with a stop. A plan that ends with the place of the next piece has no stop in it.',
    'When you cannot follow a corner through six moves, begin with the last three. Follow it from there on, and add a move each week.'],
    slips: ['The corner is not where you thought: say its place out loud after each move, once, slowly. You will hear at which move you lost it.', 'Your centre needs eight or nine moves: you build the halves one after the other. Look whether one turn helps both.'],
    doit: [['practice:centre', 'First centre', 'It shows the short ways after yours.'], ['practice:triple', 'Build a triple', 'The step you want to be ready for.']] },
  { id: 'no-stops', level: 'Advanced', title: 'Where the stops hide', about: 'Five places where most solves stand still, and what to look at instead.', text: [
    'Between two blocks you look for pieces, and nothing turns. That is more time than all your turns together may save. Each of these stops has something you can look at a little earlier.',
    { table: [['The stop', 'Look at this before'], ['After the first centre', 'The corner of a bottom triple'], ['After the first two triples', 'The grey triangles and edges at the back'], ['After the grey centre', 'Which white edges are already on U'], ['After the white and green centres', 'Which half of the last triple is where'], ['Before the top', 'The three top corners, while the triple goes in']] },
    'You know the moves of these algs by heart, so your eyes are free. The first turns of an alg are the best moment: the pieces it does not touch are lying still.',
    'Take one stop a week. Turn on Steps in the timer and watch the step after it. When its slow times come closer to its usual time, take the next.'],
    slips: ['You look ahead and make mistakes in the alg: the alg is not safe enough yet. Do it twenty times without looking, then try again.'],
    doit: [['timer', 'Open the timer', 'With Steps on: compare the slow and the usual time of each step.'], ['practice:finish', 'Build the grey centre', 'Say where the next piece is before the last move.']] },
]);
