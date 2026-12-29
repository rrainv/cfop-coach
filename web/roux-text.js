// Roux: what each lesson says and shows. No page code here: tests/test_roux_lessons.py runs every example on the
// simulator and counts every number again.
// `cases`: a scrambled cube and moves, with `ends`: what is true afterwards. `left` shows the left side of the cube.
export const SCRAMBLE = "D R2 D' B' D' F' U2 L2 F2 L2 U' F L' U2 R B R' F2 U' B";
const SQUARE = "U2 M2 L' F", JOIN = 'B', IN = "U' B";
const SECOND = "M U M' U2 R U R' U R U2 R' R U r' R U2 M U2 M U'";
const SUNE = "R U R' U R U2 R'", ADJACENT = "R U R' F' R U R' U' R' F R2 U' R'", DIAGONAL = "F R U' R' U' R U R' F' R U R' U' R' F R F'";
const SIX = "U' M U2 M U M' U M U M2 U", EO = "M2 U M' U M'", LR = "U M' U2 M' U M2 U";
const W_SQUARE = "U M2 U r2 U' r' U' R'", W_PAIR = "U R' U2 r";
const W_BLOCKS = `${SCRAMBLE} ${SQUARE} ${JOIN} ${IN} ${W_SQUARE} ${W_PAIR}`;

export const LESSONS = [
  { id: 'what', level: 'Start here', title: 'What Roux is', about: 'Two blocks, four corners, six edges.', text: [
    'Roux solves the 3x3 in four steps. A block on the left side, one row high short of the top: 1x2x3. A second one like it on the right. Then the four top corners. Then the six edges that are left, turning only the middle slice M and the top U.',
    'There is no cross and there are no four pairs. Much of the solve you work out yourself, and you need few algs: with the two looks of the corner lesson, four.',
    'It suits people who like to build and plan, who do not mind turning the middle slice, and who want to get going with few algs. It also suits someone who already knows another method and wants to see the cube differently.',
    'For a first Roux solve you need: the notation of the next two lessons, one block on each side, the corners in two looks, and the last six edges in three small steps. Take the lessons in order.'],
    cases: [{ t: 'The last step, in three parts', p: 'The blocks and the corners are done. First every loose edge is turned the right way, then the left and right edges go in, then the last four.', setup: SIX, alg: `${EO} ${LR} M2 U2 M U2 M`, ends: 'solved' }] },
  { id: 'hold', level: 'Start here', title: 'Holding the cube and colours', about: 'Where each block goes, and which colour is where.', text: [
    'In the app a cube is held with yellow on top and green in front. Then white is underneath, red on the left and orange on the right.',
    'The usual first block is the one on the left, at the bottom, with red on the left and white underneath. The second block is its mirror on the right, with orange. You do not turn the cube round while you build: both blocks stay where they belong.',
    'The centre underneath is not part of a block. In Roux the middle slice moves until the very end, so the white centre can be anywhere on the middle slice while you build.',
    'Many solvers stay with one pair of colours, so that the pieces are always the same ones to look for. Others build the block in whatever colour is easiest. That is called colour neutral. Start with one.'],
    cases: [{ t: 'The two blocks and nothing else', p: 'White underneath, red on the left, orange on the right. The top and the middle slice are mixed up, and that is fine.', setup: "M U M' U2 M' U M", alg: '', ends: 'blocks', left: true }] },
  { id: 'moves', level: 'Start here', title: 'The middle slice and wide turns', about: 'M, M prime, M2 and r.', doit: [['practice:l4', 'Practise the last four edges', 'You do not have to solve it yet. Press Show the shortest way, do those moves slowly and watch the slice.']], text: [
    'M is the slice between the left and the right side. It turns the way L turns: the front goes down, the top comes to the front. M\' is the other way: the front goes up. M2 is a half turn.',
    'A small letter means two layers at once. r is the right side together with the middle slice, the same as R and M\'. Some books write Rw for it, and both are read by the app.',
    'Every turn in this list counts one move, also a slice and a wide turn. Turning the whole cube, x, y or z, counts nothing.',
    'Turn M and M\' slowly at first and watch which way the front of the slice goes. The last step is mostly M\' and U.'],
    cases: [
      { t: "M'", p: 'The front of the middle slice goes up. The blocks stay.', setup: '', alg: "M'", ends: 'blocks' },
      { t: "M' U2 M", p: 'Out, half a turn of the top, and back. Only middle slice pieces and top pieces move.', setup: '', alg: "M' U2 M", ends: 'blocks' },
      { t: 'r', p: 'The right side and the middle slice together. It is the same as R followed by M\'.', setup: '', alg: 'r', ends: 'wide' }] },
  { id: 'pieces', level: 'First block', title: 'The pieces of the first block', about: 'Three edges, two corners, one centre.', practice: 'fb', text: [
    'The block is five pieces around the left centre. Below, the bottom edge with red and white. In front, the edge with red and green and the corner under it. At the back, the edge with red and blue and the corner under it.',
    'The centre with red is already there: a turn of the middle slice or of the left side never moves it away from the left.',
    'So the block is one bottom edge and two pairs. A pair is an edge and a corner that belong on top of each other. A square is the bottom edge with one of the pairs.',
    'Before you move anything, find the five pieces. White and red on the edge, red with green and red with blue on the two other edges, and the two corners that carry red and white.'],
    cases: [
      { t: 'The front pair comes back', p: 'The front pair has been lifted out. F U\' F\' puts it back.', setup: "F U F'", alg: "F U' F'", ends: 'fb', left: true },
      { t: 'The back pair comes back', p: 'The same at the back.', setup: "B' U' B", alg: "B' U B", ends: 'fb', left: true }] },
  { id: 'square', level: 'First block', title: 'Square, then pair', about: 'The most common way to build the first block.', practice: 'fb', slips: ['The block has two colours on one side: a pair went in turned. Take that pair out to the top and bring it in again.'], text: [
    'Build the bottom edge and one pair first: a square. Then join the edge and corner of the other pair, anywhere on the cube, and bring them in together.',
    'A square is short. Over every place its three pieces can be in, the shortest way takes 4.6 moves on average and never more than 7. Choose the square that is nearer: the front one or the back one. Over 200 scrambles the nearer of the two took 4.3 moves on average and at most 6.',
    'While you join the second pair, keep the square out of the way or bring it back. M, r, U and the back turns are the usual tools, because a square at the front leaves them free.',
    'The example is one scramble from start to finish. It takes seven moves, and no shorter first block exists for it in the app\'s search.'],
    cases: [
      { t: '1. The square', p: 'Four moves put the bottom edge and the front pair together on the left.', setup: SCRAMBLE, alg: SQUARE, ends: 'square-front', left: true },
      { t: '2. Join the back pair', p: 'One back turn puts the red and blue edge next to its corner.', setup: `${SCRAMBLE} ${SQUARE}`, alg: JOIN, ends: 'pair-back', left: true },
      { t: '3. Put the pair in', p: 'The top turns out of the way and the pair goes in under it. The block is done.', setup: `${SCRAMBLE} ${SQUARE} ${JOIN}`, alg: IN, ends: 'fb', left: true }] },
  { id: 'second', level: 'Second block', title: 'The second block with R, r, U and M', about: 'Four kinds of turns, and the first block never moves.', practice: 'sb', slips: ['The left block has broken up: a turn of F, B, L or D slipped in. Take your moves back one by one until it is whole.'], link: ['sets:pack:sbls', 'Every last pair in More sets (SBLS)'], text: [
    'The second block is on the right: the bottom edge with white and orange, and the two pairs with orange. It is built like the first, a square and then a pair, or the two pairs around the bottom edge.',
    'From here on use R, r, U and M only. None of them moves the left block, so you can turn freely without looking at it.',
    'The bottom edge often goes first: bring it underneath on the right before you work on the pairs. A pair on top goes in with R U R\' or R U\' R\', as in other methods, and r does the work of R with the middle slice along. M brings edges from underneath to the top without disturbing anything on the right.',
    'Over 100 positions with the first block done, the shortest second block took 8.5 moves on average and at most 12. In a real solve people use more.'],
    cases: [
      { t: 'The back square first', p: 'Six moves bring the back pair and the bottom edge together on the right.', setup: SECOND, alg: "U M' U2 M' U2 R'", ends: 'square-right-back' },
      { t: 'Then the front pair', p: 'Three moves finish the block.', setup: `${SECOND} U M' U2 M' U2 R'`, alg: "r U' R'", ends: 'blocks' }] },
  { id: 'cmll', level: 'Corners and edges', title: 'The top corners in two looks', about: 'First all four yellow, then in the right places.', slips: ['The corners are yellow but do not fit the blocks at any turn of the top: the second look is still to do, or its alg was held the wrong way. Look for two neighbouring corners that match on a side and do the second look again.'], link: ['sets:pack:cmll', 'Open the full set in More sets'], text: [
    'With both blocks done, solve the four top corners. The edges and the middle slice may move as they like. Doing this in one alg is called CMLL, and the app has all cases of it. Two looks get you there with four algs.',
    'First look: turn all corners yellow side up. Use Sune, R U R\' U R U2 R\', and its mirror form Anti-Sune, R U2 R\' U\' R U\' R\'. Turn the top before either of them to aim it. Any pattern of yellow corner stickers is solved with at most two of these two algs.',
    'Second look: move the corners to their places. Turn the top and look for two neighbouring corners that match on a side. If all four already match, you are done: that happens one time in six. If there is one matching side, hold it at the back and use the alg that swaps two neighbouring corners: four times in six. If no side matches, use the alg that swaps two diagonal corners: one time in six.',
    'When the corners show their side colours correctly, turn the top until they sit over the blocks. Learn the full set once the four steps feel easy.'],
    cases: [
      { t: 'One Sune', p: 'The yellow stickers form the Sune shape, and one Sune solves the corners.', setup: "R U2 R' U' R U' R'", alg: SUNE, ends: 'cmll' },
      { t: 'Two of them', p: 'Sune, turn the top twice, Sune again.', setup: "R U2 R' U' R U' R' U2 R U2 R' U' R U' R'", alg: `${SUNE} U2 ${SUNE}`, ends: 'corners-yellow' },
      { t: 'Two neighbours swap', p: 'The matching side is at the back.', setup: "R U R2 F' R U R U' R' F R U' R'", alg: ADJACENT, ends: 'cmll' },
      { t: 'Two diagonal corners swap', p: 'No side of the top has two matching corners.', setup: "F R' F' R U R U' R' F R U' R' U R U R' F'", alg: DIAGONAL, ends: 'cmll' }] },
  { id: 'eo', level: 'Corners and edges', title: 'Count the bad edges', about: 'Say how many edges are turned the wrong way, on top and underneath.', text: [
    'Six edges are left: four on top and two underneath, at the front and the back of the middle slice. From here on only M and U turn. The first job is to turn all six the right way, and it starts with counting.',
    ['Look at the top centre. If it is not white or yellow, turn M until it is.',
      'Look at one edge. It is good when its white or yellow sticker faces up on top, or down underneath. It is bad when that sticker faces to the side. All six edges have white or yellow.',
      'Count the bad edges on top, then the bad ones underneath: the two at the front and at the back.',
      'Say the two numbers, such as two and two.'],
    'The two numbers always add up to 0, 2, 4 or 6. One M or M\' moves the four edges of the middle slice and turns every one of them over, good to bad and bad to good. U moves edges without turning any over.',
    'Over all positions of the last six edges, this step takes 6.0 moves on average and at most 11 at its shortest. The way in the next two lessons is longer and easy to see.'],
    cases: [
      { t: 'Two and two', p: 'On top the back and the right edge are bad. Underneath both are bad.', setup: SIX, alg: '', ends: 'count', bad: ['DB', 'DF', 'UB', 'UR'] },
      { t: 'Two and none', p: 'The front and the right edge on top are bad. Both edges underneath are good.', setup: "U M' U M' U2 M' U M2 U M' U2", alg: '', ends: 'count', bad: ['UF', 'UR'] }],
    slips: ['An odd total means one edge was missed, most often the one at the back underneath. Count all six again.'] },
  { id: 'eo-arrow', level: 'Corners and edges', title: 'The arrow', about: 'The one shape that three turns finish.', practice: 'eo', text: [
    'The arrow is three bad edges on top and one underneath. It is the shape that every other count leads to.',
    ['Count three on top and one underneath.',
      'Find the good edge on top, and turn U until it is on the side away from the bad edge underneath.',
      "If the bad one underneath is at the front, do M' U M'. If it is at the back, do M U M."],
    "Why it works: the last move of this step is always an M or M' with four bad edges on the middle slice. The arrow is one step before that. The first slice turn brings bad edges to the right places, U puts the last two on the slice, and the last slice turn turns all four over."],
    cases: [
      { t: 'The arrow to the front', p: "The bad edge underneath is at the front and the good top edge is at the back. M' U M' turns them all.", setup: "M U' M", alg: "M' U M'", ends: 'eo' },
      { t: 'The arrow to the back', p: 'The bad edge underneath is at the back and the good top edge is at the front. M U M does it.', setup: "M' U' M'", alg: 'M U M', ends: 'eo' }] },
  { id: 'eo-any', level: 'Corners and edges', title: 'From any count to the arrow', about: 'One row of a table brings every count closer to done.', practice: 'eo', text: [
    'Count, find your row, turn the top as it says and do the moves. Then count again and take the next row, until nothing is bad. At most three rows are needed. The numbers are bad edges on top, then underneath. Side by side means two edges at a corner of the top, across means two that face each other.',
    { table: [['Count', 'Turn the top until', 'Do', 'Then you have'],
      ['3 and 1', 'the good top edge is on the side away from the bad one underneath', "M' U M' with that one at the front, M U M at the back", 'none bad'],
      ['1 and 1', 'the bad top edge is on the side away from the bad one underneath', "M U M with that one at the front, M' U M' at the back", '3 and 1'],
      ['0 and 2', 'no turn is needed', "M' U M'", '3 and 1'],
      ['2 and 0, side by side', 'they are at the back and on the left', "M' U M'", '3 and 1'],
      ['2 and 0, across', 'they are at the front and at the back', "M U M'", '3 and 1'],
      ['2 and 2, side by side', 'one is at the front and one on a side', "M' U2 M'", '3 and 1'],
      ['2 and 2, across', 'they are on the left and on the right', "M' U2 M'", '3 and 1'],
      ['4 and 0', 'no turn is needed', "M' U2 M'", '3 and 1'],
      ['4 and 2', 'no turn is needed', "M' U M'", '1 and 1']] },
    'Each row has two slice turns, so a white or yellow centre is on top again when you count.'],
    cases: [
      { t: 'Two and two, side by side', p: 'U brings one bad top edge to the front and one to a side. After the row you have the arrow to the back.', setup: SIX, alg: "U M' U2 M' U M U M", ends: 'eo' },
      { t: 'Two and none, side by side', p: "U2 puts the two at the back and left. Then the arrow is to the front.", setup: "U M' U M' U2 M' U M2 U M' U2", alg: "U2 M' U M' U2 M' U M'", ends: 'eo' },
      { t: 'Four and two', p: 'All six are bad. Three rows finish it: four and two, one and one, then the arrow.', setup: 'M U M U M\' U M U2 M U M', alg: "M' U M' U2 M U M U M' U M'", ends: 'eo' }],
    slips: ['The count does not fit the table: a green, blue, red or orange centre is on top. Turn M until white or yellow is there, then count.',
      'The arrow leaves four bad edges: you did the moves for the other end. M\' U M\' is for a bad edge at the front, M U M for one at the back. If two are left, the good top edge was on the wrong side. Count again and take the row for what you see.'] },
  { id: 'lr', level: 'Corners and edges', title: 'The left and right edges', about: 'Finish both sides.', practice: 'lr', slips: ['An edge is bad again: a quarter turn of the top stood between an M and its undo. Only U2 is safe there. Count the bad edges and go back to the table.'], text: [
    'With all six turned, two of them belong on the left and right of the top: the one with yellow and red, and the one with yellow and orange. When they are in, both side faces are complete and the top corners stay where they are.',
    'The usual way: get both of these edges underneath, at the front and the back, with the top one quarter turn off the blocks. Then M2 lifts them to the top front and back, and U or U\' brings the corners home and takes the edges to their sides.',
    'Getting them underneath is done with U to line one up over a place and M2 to send it down. Watch the colour that will be on the side so that each edge ends on its own side.',
    'M2 never turns an edge. M or M\' is safe when you undo it after a U2 or no top turn at all, and then the edges stay the right way up. Over all positions with the edges already turned, this part takes 5.5 moves on average and at most 7.'],
    cases: [
      { t: 'Both underneath', p: 'M2 lifts them, U takes them to their sides.', setup: "U' M2", alg: 'M2 U', ends: 'lr' },
      { t: 'From the scramble before', p: 'The last step of the first lesson, after its edges are turned.', setup: `${SIX} ${EO}`, alg: LR, ends: 'lr' }] },
  { id: 'l4', level: 'Corners and edges', title: 'The last four edges', about: 'Four edges and the centres on the middle slice.', practice: 'l4', slips: ['The corners no longer sit over the blocks: a single U slipped in where U2 belongs. Take your moves back to that U and go on from there.'], text: [
    'Four edges remain on the middle slice, with its centres, and they are already the right way up. There are only 24 such positions, one of them solved.',
    'They are done with M turns and U2. Top turns come in pairs here, so that the corners and the two sides come back.',
    'At their shortest the 24 positions take 4.4 moves on average and at most 8. Learn them by looking where each piece has to go, and soon you will know the patterns by sight.'],
    cases: [
      { t: 'Two pairs trade places', p: 'M2 U2 M2 U2 swaps the front and back pairs.', setup: 'U2 M2 U2 M2', alg: 'M2 U2 M2 U2', ends: 'solved' },
      { t: 'Three edges in a circle', p: 'Four moves.', setup: "M U2 M' U2", alg: "U2 M U2 M'", ends: 'solved' },
      { t: 'All four move', p: 'None of the four edges is in its place.', setup: "M U2 M2 U2 M", alg: "M' U2 M2 U2 M'", ends: 'solved' }] },
  { id: 'solve', level: 'Corners and edges', title: 'One whole solve', about: 'Every step on one scramble, from the first block to the last turn.', text: [
    `The scramble is ${SCRAMBLE}. Do it on a solved cube with yellow on top and green in front, then follow the pictures in order on your own cube.`,
    'The blocks were chosen with the app\'s search, the corners with one Sune, and the edges of the last six with the table in the lesson From any count to the arrow. A solve of your own will not look the same.'],
    cases: [
      { t: '1. The square on the left', p: 'The front pair and the bottom edge make the square.', setup: SCRAMBLE, alg: SQUARE, ends: 'square-front', left: true },
      { t: '2. Join the back pair', p: 'One back turn puts the red and blue edge beside its corner.', setup: `${SCRAMBLE} ${SQUARE}`, alg: JOIN, ends: 'pair-back', left: true },
      { t: '3. The pair goes in', p: 'The first block is done.', setup: `${SCRAMBLE} ${SQUARE} ${JOIN}`, alg: IN, ends: 'fb', left: true },
      { t: '4. The square on the right', p: 'Only R, r, U and M turn now, so the left block stays. Eight moves bring the bottom edge and the front pair together.', setup: `${SCRAMBLE} ${SQUARE} ${JOIN} ${IN}`, alg: W_SQUARE, ends: 'square-right-front' },
      { t: '5. The back pair', p: 'Four moves finish the second block.', setup: `${SCRAMBLE} ${SQUARE} ${JOIN} ${IN} ${W_SQUARE}`, alg: W_PAIR, ends: 'blocks' },
      { t: '6. The corners', p: "One Sune turns all four yellow and they are already in order. U' turns them over the blocks.", setup: W_BLOCKS, alg: `${SUNE} U'`, ends: 'cmll' },
      { t: '7. Turn the edges', p: "Count one and one, the lower bad edge at the front. U puts the top one at the back and M U M makes the arrow. U and M' U M' finish it.", setup: `${W_BLOCKS} ${SUNE} U'`, alg: 'U M U M U M\' U M\'', ends: 'eo' },
      { t: '8. The left and right edges', p: "Six moves take both edges to their sides. The last U brings the corners back over the blocks.", setup: `${W_BLOCKS} ${SUNE} U' U M U M U M' U M'`, alg: "M2 U M' U2 M' U", ends: 'lr' },
      { t: '9. The last four', p: 'Only the middle slice is left.', setup: `${W_BLOCKS} ${SUNE} U' U M U M U M' U M' M2 U M' U2 M' U`, alg: "M U2 M2 U2 M'", ends: 'solved' }] },
  { id: 'choose', level: 'Getting better', title: 'Choosing the first block well', about: 'Where you can gain the most moves.', practice: 'fb', text: [
    'Every scramble offers several blocks. With one pair of colours, over 200 scrambles the shortest first block took 6.7 moves on average, at least 4 and at most 8. Allowed to choose any of the 24 blocks, the average over 60 scrambles was 5.3.',
    'The turns r and M matter. Over 100 scrambles with face turns only, the average was 7.2 moves.',
    'A block is good when its square is short and the second pair is near each other or goes in without breaking the square. A square that takes two moves and then a long pair is often worse than a square of four moves with an easy pair.',
    'Practise both halves: find two or three squares each time, and see which one leaves a good pair. The exercise shows the shortest way the app finds.'],
    cases: [{ t: 'The front square first', p: 'On this scramble the front square takes four moves and leaves the back pair one move from joining.', setup: SCRAMBLE, alg: SQUARE, ends: 'square-front', left: true }] },
  { id: 'inspect', level: 'Getting better', title: 'Inspection', about: 'What to plan in the 15 seconds.', doit: [['practice:fb', 'Practise the first block', 'Plan the square before your first turn, then check it.']], text: [
    'In the inspection, look for the five pieces of the first block. Do not start until you know which square you will build and where its three pieces are.',
    'First step: plan the square, with the moves in your head, to the end. Later: follow where the pieces of the second pair go while you do the square, so that you can continue without a pause.',
    'A way to practise: do the exercise slowly, without a time limit, and before you press anything say the moves of the whole block out loud. Then do them on the cube without looking away.',
    'A scramble on which the square is long is a sign to try the other square or, if you are colour neutral, another block.'],
    cases: [] },
  { id: 'wastes', level: 'Getting better', title: 'Common wastes', about: 'Where moves and time go.', doit: [['practice:l4', 'Practise the last four edges', 'Read your moves before you do them, and plan two or three at once.']], text: [
    'Turning the cube. Both blocks and the corners can be done without turning it, and so can the last six. Every x, y or z in a solve is a moment in which you do not turn a side.',
    'Breaking a finished block while building the second. After the first block use R, r, U and M.',
    'Fixing the corners with two algs when one view is enough: look at the yellow shape before the first alg, and at the side colours before the second.',
    'In the last six, turning edges the wrong way and then turning them back. Decide which four are on the slice before the M.',
    'Looking at the whole top again after each move in the last step. You have only two kinds of turns, so plan two or three moves at once.'],
    cases: [{ t: 'Pairs of M turns cancel', p: 'M2 followed by M\' is just M. Read over your moves and look for turns that meet.', setup: "M'", alg: "M2 M'", ends: 'solved' }] },
  { id: 'cfop', level: 'Around Roux', title: 'Roux and CFOP', about: 'What is different. Neither is the right one for everyone.', text: [
    'CFOP builds a cross, four pairs, and then turns and places the last layer. Roux builds two blocks, then corners, then six edges.',
    'CFOP uses many algs for the last layer. Roux has a smaller set for the corners, and the last step is worked out by looking. CFOP turns the cube more often. Roux uses the middle slice, which some hands find easy and others do not.',
    'In Roux the blocks and the last step rest on what you see. In CFOP the last layer rests more on algs you have memorised.',
    'What is shortest, or fastest, depends on the person and the practice. Both are used by strong solvers. Try each for a while and keep the one that you like to practise.',
    'For Roux alone, the last six edges take 11.1 moves on average at their shortest when solved in one go, and at most 20. In the three steps the app counts 6.0, then 5.5 from turned edges, then 4.4 for the last four.'],
    cases: [] },
  { id: 'oh', level: 'Around Roux', title: 'Roux with one hand', about: 'What changes when one hand holds the cube.', text: [
    'Roux can be solved with one hand. Much of it uses the side, the top and the middle slice.',
    'M is the slowest turn with one hand, and the last step is full of it, so expect that step to take longest. Many people press the cube on the table for it.',
    'In the left hand, R, r and U are the free turns, so everything stays as you learned it. In the right hand, mirror it: first block on the right, second on the left, and l in place of r.',
    'Start as with two hands. Do the blocks slowly, then the corners, then the last six. The exercises expect the first block on the left.'],
    cases: [{ t: 'A pair with R and U', p: 'Only the right side and the top move.', setup: "R U R'", alg: "R U' R'", ends: 'solved' }] },
];

// The study plan: stages from the first solve to shorter blocks. `lesson` and `practice` are ids of the lessons above and
// of the exercises; `cases` are ids of the packs CMLL and EO4a in More sets, taken from there with what you know of them.
export const FIRST_LESSONS = ['what', 'hold', 'moves'];
const TWO_LOOK = ['cmll-sune-1', 'cmll-antisune-1', 'cmll-cp-1', 'cmll-cp-2'];
const CMLL_GROUPS = ['Sune', 'Antisune', 'H', 'Pi', 'U', 'T', 'L'];
export const caseName = c => c.name.replace('Antisune', 'Anti-Sune');
/** `cases`: those of both packs, each { id, group }. Gives [{ id, name, about, lesson, practice, cases: ids }]. */
export function planStages(cases) {
  const stage = (key, name, lesson, practice, about, ids = []) => ({ id: key, name, lesson, practice, about, cases: ids });
  const have = new Set(cases.map(c => c.id)), these = ids => ids.filter(i => have.has(i));
  const group = g => cases.filter(c => c.id.startsWith('cmll-') && c.group === g && !TWO_LOOK.includes(c.id)).map(c => c.id);
  return [
    stage('fb', 'The first block', 'pieces', 'fb', 'Find the five pieces and build the block on the left, however many moves it takes.'),
    stage('square', 'Square, then pair', 'square', 'fb', 'The same block in two parts that are short enough to plan.'),
    { ...stage('sb', 'The second block', 'second', 'sb', 'The block on the right, with turns that leave the first one alone.'), link: ['pack:sbls', 'Every last pair (SBLS)'] },
    stage('two-look', 'Corners in two looks', 'cmll', '', 'Four algs: Sune, Anti-Sune and one for each of the two swaps. The lesson shows another alg for two neighbours. Both work.', these(TWO_LOOK)),
    stage('eo', 'Turn the edges', 'eo-any', 'eo', 'The first part of the last six edges. Read Count the bad edges and The arrow first.'),
    stage('lr', 'The left and right edges', 'lr', 'lr', 'The second part: both sides become complete.'),
    stage('l4', 'The last four edges', 'l4', 'l4', 'The third part. With it you can finish a solve.'),
    stage('choose', 'Choosing the first block', 'choose', 'fb', 'Look at more than one square before you start, and take the one that leaves an easy pair.'),
    stage('eo4a', 'Every shape of bad edges', 'eo-any', 'eo', 'All the ways the bad edges can lie (the EO4a set), so that you know the moves when you see them.', cases.filter(c => c.id.startsWith('eo4a-')).map(c => c.id)),
    ...CMLL_GROUPS.map(g => { const n = g.replace('Antisune', 'Anti-Sune'); return stage(`cmll-${g}`, `Corners in one alg: ${n}`, 'cmll', '', `Cases of CMLL with the ${n} shape.${['Sune', 'Antisune'].includes(g) ? ' The sixth is in the two looks.' : ''}`, group(g)); }).filter(s => s.cases.length),
    stage('inspect', 'Inspection and wastes', 'inspect', 'fb', 'Plan more of the first block in the inspection, and look through the lesson on common wastes.'),
  ];
}
