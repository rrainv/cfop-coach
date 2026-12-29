// Roux: what each lesson says and shows. No page code here: tests/test_roux_lessons.py runs every example on the
// simulator and counts every number again.
// `cases`: a scrambled cube and moves, with `ends`: what is true afterwards. `left` shows the left side of the cube.
export const SCRAMBLE = "D R2 D' B' D' F' U2 L2 F2 L2 U' F L' U2 R B R' F2 U' B";
const SQUARE = "U2 M2 L' F", JOIN = 'B', IN = "U' B";
const SECOND = "M U M' U2 R U R' U R U2 R' R U r' R U2 M U2 M U'";
const SUNE = "R U R' U R U2 R'", ADJACENT = "R U R' F' R U R' U' R' F R2 U' R'", DIAGONAL = "F R U' R' U' R U R' F' R U R' U' R' F R F'";
const SIX = "U' M U2 M U M' U M U M2 U", EO = "M2 U M' U M'", LR = "U M' U2 M' U M2 U";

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
  { id: 'moves', level: 'Start here', title: 'The middle slice and wide turns', about: 'M, M prime, M2 and r.', text: [
    'M is the slice between the left and the right side. It turns the way L turns: the front goes down, the top comes to the front. M\' is the other way: the front goes up. M2 is a half turn.',
    'A small letter means two layers at once. r is the right side together with the middle slice, the same as R and M\'. Some books write Rw for it, and both are read by the app.',
    'Every turn in this list counts one move, also a slice and a wide turn. Turning the whole cube, x, y or z, counts nothing.',
    'For M\' most people flick the bottom back of the slice with the ring finger of the left or right hand. Practise it slowly first. The last step is mostly M\' and U.'],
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
  { id: 'square', level: 'First block', title: 'Square, then pair', about: 'The most common way to build the first block.', practice: 'fb', text: [
    'Build the bottom edge and one pair first: a square. Then join the edge and corner of the other pair, anywhere on the cube, and bring them in together.',
    'A square is short. Over every place its three pieces can be in, the shortest way takes 4.6 moves on average and never more than 7. Choose the square that is nearer: the front one or the back one. Over 200 scrambles the nearer of the two took 4.3 moves on average and at most 6.',
    'While you join the second pair, keep the square out of the way or bring it back. M, r, U and the back turns are the usual tools, because a square at the front leaves them free.',
    'The example is one scramble from start to finish. It takes seven moves, and no shorter first block exists for it in the app\'s search.'],
    cases: [
      { t: '1. The square', p: 'Four moves put the bottom edge and the front pair together on the left.', setup: SCRAMBLE, alg: SQUARE, ends: 'square-front', left: true },
      { t: '2. Join the back pair', p: 'One back turn puts the red and blue edge next to its corner.', setup: `${SCRAMBLE} ${SQUARE}`, alg: JOIN, ends: 'pair-back', left: true },
      { t: '3. Put the pair in', p: 'The top turns out of the way and the pair goes in under it. The block is done.', setup: `${SCRAMBLE} ${SQUARE} ${JOIN}`, alg: IN, ends: 'fb', left: true }] },
  { id: 'second', level: 'Second block', title: 'The second block with R, r, U and M', about: 'Four kinds of turns, and the first block never moves.', practice: 'sb', link: ['sets:pack:sbls', 'Every last pair in More sets (SBLS)'], text: [
    'The second block is on the right: the bottom edge with white and orange, and the two pairs with orange. It is built like the first, a square and then a pair, or the two pairs around the bottom edge.',
    'From here on use R, r, U and M only. None of them moves the left block, so you can turn freely without looking at it.',
    'The bottom edge often goes first: bring it underneath on the right before you work on the pairs. A pair on top goes in with R U R\' or R U\' R\', as in other methods, and r does the work of R with the middle slice along. M brings edges from underneath to the top without disturbing anything on the right.',
    'Over 100 positions with the first block done, the shortest second block took 8.5 moves on average and at most 12. In a real solve people use more.'],
    cases: [
      { t: 'The back square first', p: 'Six moves bring the back pair and the bottom edge together on the right.', setup: SECOND, alg: "U M' U2 M' U2 R'", ends: 'square-right-back' },
      { t: 'Then the front pair', p: 'Three moves finish the block.', setup: `${SECOND} U M' U2 M' U2 R'`, alg: "r U' R'", ends: 'blocks' }] },
  { id: 'cmll', level: 'Corners and edges', title: 'The top corners in two looks', about: 'First all four yellow, then in the right places.', link: ['sets:pack:cmll', 'Open the full set in More sets'], text: [
    'With both blocks done, solve the four top corners. The edges and the middle slice may move as they like. Doing this in one alg is called CMLL, and the app has all cases of it. Two looks get you there with four algs.',
    'First look: turn all corners yellow side up. Use Sune, R U R\' U R U2 R\', and its mirror form Anti-Sune, R U2 R\' U\' R U\' R\'. Turn the top before either of them to aim it. Any pattern of yellow corner stickers is solved with at most two of these two algs.',
    'Second look: move the corners to their places. Turn the top and look for two neighbouring corners that match on a side. If all four already match, you are done: that happens one time in six. If there is one matching side, hold it at the back and use the alg that swaps two neighbouring corners: four times in six. If no side matches, use the alg that swaps two diagonal corners: one time in six.',
    'When the corners show their side colours correctly, turn the top until they sit over the blocks. Learn the full set once the four steps feel easy.'],
    cases: [
      { t: 'One Sune', p: 'The yellow stickers form the Sune shape, and one Sune solves the corners.', setup: "R U2 R' U' R U' R'", alg: SUNE, ends: 'cmll' },
      { t: 'Two of them', p: 'Sune, turn the top twice, Sune again.', setup: "R U2 R' U' R U' R' U2 R U2 R' U' R U' R'", alg: `${SUNE} U2 ${SUNE}`, ends: 'corners-yellow' },
      { t: 'Two neighbours swap', p: 'The matching side is at the back.', setup: "R U R2 F' R U R U' R' F R U' R'", alg: ADJACENT, ends: 'cmll' },
      { t: 'Two diagonal corners swap', p: 'No side of the top has two matching corners.', setup: "F R' F' R U R U' R' F R U' R' U R U R' F'", alg: DIAGONAL, ends: 'cmll' }] },
  { id: 'eo', level: 'Corners and edges', title: 'Turn the edges the right way', about: 'The first part of the last six.', practice: 'eo', text: [
    'Six edges are left: four on top and two underneath, at the front and the back of the middle slice. Only M and U turn now.',
    'First make sure a white or yellow centre is on top. Then look at each of the six edges. It is good when its white or yellow sticker faces up, or down underneath, and bad when that sticker faces to the side. An edge without white or yellow does not exist among these six.',
    'The number of bad edges is always even: 0, 2, 4 or 6. One M or M\' flips the four edges of the middle slice, and U moves edges without flipping them. So you use U to choose which four are on the slice, and M to flip them.',
    'One shape to know is the arrow: three bad on top and one bad underneath at the front. M\' U M\' fixes it. Over all positions of the last six edges, this part takes 6.0 moves on average and at most 11 at its shortest.'],
    cases: [
      { t: 'The arrow', p: 'Three bad edges on top and one underneath. Three moves turn them all.', setup: "M U' M", alg: "M' U M'", ends: 'eo' },
      { t: 'Four bad edges', p: 'M2 U first brings them into the arrow, and M\' U M\' flips it.', setup: SIX, alg: EO, ends: 'eo' },
      { t: 'Two bad edges', p: 'With two, first make them four, then flip.', setup: "U M' U M' U2 M' U M2 U M' U2", alg: "M U M' U2 M U M'", ends: 'eo' }] },
  { id: 'lr', level: 'Corners and edges', title: 'The left and right edges', about: 'Finish both sides.', practice: 'lr', text: [
    'With all six turned, two of them belong on the left and right of the top: the one with yellow and red, and the one with yellow and orange. When they are in, both side faces are complete and the top corners stay where they are.',
    'The usual way: get both of these edges underneath, at the front and the back, with the top one quarter turn off the blocks. Then M2 lifts them to the top front and back, and U or U\' brings the corners home and takes the edges to their sides.',
    'Getting them underneath is done with U to line one up over a place and M2 to send it down. Watch the colour that will be on the side so that each edge ends on its own side.',
    'M2 never turns an edge. M or M\' is safe when you undo it after a U2 or no top turn at all, and then the edges stay the right way up. Over all positions with the edges already turned, this part takes 5.5 moves on average and at most 7.'],
    cases: [
      { t: 'Both underneath', p: 'M2 lifts them, U takes them to their sides.', setup: "U' M2", alg: 'M2 U', ends: 'lr' },
      { t: 'From the scramble before', p: 'The same position as in the last lesson, after turning the edges.', setup: `${SIX} ${EO}`, alg: LR, ends: 'lr' }] },
  { id: 'l4', level: 'Corners and edges', title: 'The last four edges', about: 'Four edges and the centres on the middle slice.', practice: 'l4', text: [
    'Four edges remain on the middle slice, with its centres, and they are already the right way up. There are only 24 such positions, one of them solved.',
    'They are done with M turns and U2. Top turns come in pairs here, so that the corners and the two sides come back.',
    'At their shortest the 24 positions take 4.4 moves on average and at most 8. Learn them by looking where each piece has to go, and soon you will know the patterns by sight.'],
    cases: [
      { t: 'Two pairs trade places', p: 'M2 U2 M2 U2 swaps the front and back pairs.', setup: 'U2 M2 U2 M2', alg: 'M2 U2 M2 U2', ends: 'solved' },
      { t: 'Three edges in a circle', p: 'Four moves.', setup: "M U2 M' U2", alg: "U2 M U2 M'", ends: 'solved' },
      { t: 'All four move', p: 'None of the four edges is in its place.', setup: "M U2 M2 U2 M", alg: "M' U2 M2 U2 M'", ends: 'solved' }] },
  { id: 'choose', level: 'Getting better', title: 'Choosing the first block well', about: 'Where you can gain the most moves.', practice: 'fb', text: [
    'Every scramble offers several blocks. With one pair of colours, over 200 scrambles the shortest first block took 6.7 moves on average, at least 4 and at most 8. Allowed to choose any of the 24 blocks, the average over 60 scrambles was 5.3.',
    'The turns r and M matter. Over 100 scrambles with face turns only, the average was 7.2 moves.',
    'A block is good when its square is short and the second pair is near each other or goes in without breaking the square. A square that takes two moves and then a long pair is often worse than a square of four moves with an easy pair.',
    'Practise both halves: find two or three squares each time, and see which one leaves a good pair. The exercise shows the shortest way the app finds.'],
    cases: [{ t: 'The front square first', p: 'On this scramble the front square takes four moves and leaves the back pair one move from joining.', setup: SCRAMBLE, alg: SQUARE, ends: 'square-front', left: true }] },
  { id: 'inspect', level: 'Getting better', title: 'Inspection', about: 'What to plan in the 15 seconds.', text: [
    'In the inspection, look for the five pieces of the first block. Do not start until you know which square you will build and where its three pieces are.',
    'First step: plan the square, with the moves in your head, to the end. Later: follow where the pieces of the second pair go while you do the square, so that you can continue without a pause.',
    'A way to practise: do the exercise slowly, without a time limit, and before you press anything say the moves of the whole block out loud. Then do them on the cube without looking away.',
    'A scramble on which the square is long is a sign to try the other square or, if you are colour neutral, another block.'],
    cases: [] },
  { id: 'wastes', level: 'Getting better', title: 'Common wastes', about: 'Where moves and time go.', text: [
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
    'Both blocks use the right side, the top and the middle slice, so they can be done with one hand, with a regrip now and then.',
    'M is the hard turn with one hand. Most people push it with a finger while the cube rests on the table, or they learn to flick M\' with a ring finger. Practise the flick before you care about speed.',
    'Wide turns r are easy with the right hand. When your left hand solves, mirror everything: the first block on the right, the second on the left, and l instead of r.',
    'Start as with two hands. Do the blocks slowly, then the corners, then the last six. In the exercises the moves are counted the same way.'],
    cases: [{ t: 'A pair with the right hand', p: 'Only the right side and the top move.', setup: "R U R'", alg: "R U' R'", ends: 'solved' }] },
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
    stage('eo', 'Turn the edges', 'eo', 'eo', 'The first part of the last six edges.'),
    stage('lr', 'The left and right edges', 'lr', 'lr', 'The second part: both sides become complete.'),
    stage('l4', 'The last four edges', 'l4', 'l4', 'The third part. With it you can finish a solve.'),
    stage('choose', 'Choosing the first block', 'choose', 'fb', 'Look at more than one square before you start, and take the one that leaves an easy pair.'),
    stage('eo4a', 'Every shape of bad edges', 'eo', 'eo', 'All the ways the bad edges can lie (the EO4a set), so that you know the moves when you see them.', cases.filter(c => c.id.startsWith('eo4a-')).map(c => c.id)),
    ...CMLL_GROUPS.map(g => { const n = g.replace('Antisune', 'Anti-Sune'); return stage(`cmll-${g}`, `Corners in one alg: ${n}`, 'cmll', '', `Cases of CMLL with the ${n} shape.${['Sune', 'Antisune'].includes(g) ? ' One of them you know from the two looks.' : ''}`, group(g)); }).filter(s => s.cases.length),
    stage('inspect', 'Inspection and wastes', 'inspect', 'fb', 'Plan more of the first block in the inspection, and look through the lesson on common wastes.'),
  ];
}
