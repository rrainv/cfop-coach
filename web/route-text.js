// The beginner route: what each lesson says and shows. No page code here: tests/test_beginner.py runs every claim on the
// simulator, and app/beginner.py solves whole cubes with the same algs.
export const INSERT = "R U R' U'", TO_RIGHT = "U R U' R' U' F' U F", TO_LEFT = "U' L' U L U F U' F'";
export const CROSS = "F R U R' U' F'", ANTI = "R U2 R' U' R U' R'", AB = "R2 B2 R F R' B2 R F' R";
export const UA = "R U' R U R U R U' R' U' R2", UB = "R2 U R U R' U' R' U' R' U R'", H = "M2 U M2 U2 M2 U M2", Z = "M' U' M2 U' M2 U' M' U2 M2";
export const undo = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const from = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
/** The same, for the cross: white is on top. */
const above = (alg, rest) => ({ setup: `z2 ${undo(alg)}`, alg, ends: 'edge', ...rest });
const times = (alg, n) => Array(n).fill(alg).join(' ');

// `stage`: the step of a solve it teaches. `goal`: said under the picture of the finished step. `cases`: what you can meet, each
// with `ends` (what is true afterwards). `slips`: what usually went wrong when the cube does not look like the picture.
export const FIRST = [
  { id: 'cube', title: 'What a cube is made of', about: 'Three kinds of pieces, and why you never solve a cube side by side.', text: [
    'The six centres never change places. Yellow is always opposite white, green opposite blue, and red opposite orange. So a centre tells you which colour its side will have.',
    'Between the centres are 12 edges with two colours each, and 8 corners with three. A piece belongs in one place only: the white and green edge goes between the white and the green centre, and it has to be the right way round.',
    'That is why you solve it in layers. A side that is all green does not help if the pieces in it belong somewhere else. You build the white layer, then the middle, then the yellow layer.',
    'You begin with a white cross on top, where you can see what every turn does. Then you turn the cube over once. From there white fills up at the bottom, and everything you still have to do is in front of you.'],
    links: [['guide:moves', 'How moves are written']] },
  { id: 'cross', stage: 'cross', title: 'The white cross', about: 'Four white edges around the white centre. No algs, only looking.', goal: 'White on top: a cross, and the side of every edge matches the centre below it.', text: [
    'Hold white on top. Look for one white edge at a time. Its other colour tells you where it goes: the white and green edge belongs above the green centre.',
    'Three things get you there. Turning a side twice swaps its top and its bottom edge. Turning a side once moves an edge between the top or bottom and the middle layer. Turning the top or the bottom moves an edge around until it is where you want it.',
    'Try it yourself before you look at the moves below. There is nothing to learn by heart here, and there is always more than one way. If you turn a finished edge away on the way, turn it back at the end.',
    'When all four match, turn the whole cube over. White is at the bottom from now on.'],
    cases: [
      { t: 'At the bottom, white underneath', p: 'Turn the bottom until the edge is below its own colour. Then two turns of that side bring it up.', ...above('D F2') },
      { t: 'In the middle layer, on its own side', p: 'The green sticker is on the green side already. One turn of that side brings the edge up.', ...above("F'") },
      { t: 'In the middle layer, on another side', p: 'The same turn would put it above the wrong centre. So first turn the top until its own place is there, bring it up, and turn the top back. The finished edges go along and come back.', ...above("U' F' U") },
      { t: 'At the bottom, white on the side', p: 'Two turns would leave it the wrong way round. Bring it to the middle layer with the side next to it, then up. Turn that side back, because it took a finished edge along.', ...above("R F' R'") },
      { t: 'On top, white on the side', p: 'It is in the right place, but the wrong way round. Turn it down into the middle layer. Now it is there on another side, and you know what to do.', ...above("F U' R U") },
      { t: 'On top, above the wrong centre', p: 'Turn it down to the bottom, bring it below its own colour, and up again.', setup: `z2 R' ${undo("R2 D' F2")}`, alg: "R2 D' F2", ends: 'edge' }],
    slips: ['The cross is white, but a side does not match: turn the top and see how many match. If two or more do, leave the top like that and move only the others.', 'An edge shows its other colour on top: it is the wrong way round. Do what you do with white on the side.'] },
  { id: 'corners', stage: 'corners', title: 'The white corners', about: 'Four moves, repeated. The most useful four moves in cubing.', goal: 'Seen from below: the whole white side, and the bottom row of every side matches its centre.', below: true, text: [
    `Find a corner with white in the top layer. Its other two colours tell you where it belongs: between those two centres. Hold that place at the front right, and turn the top until the corner is above it.`,
    `Then repeat ${INSERT} until the corner is in, with white underneath. It takes one, three or five times. Always finish all four moves before you look.`],
    cases: [
      { t: 'White on the right', p: 'Once is enough.', setup: undo(INSERT), alg: INSERT, ends: 'done' },
      { t: 'White on top', p: 'Three times.', setup: undo(times(INSERT, 3)), alg: times(INSERT, 3), ends: 'done' },
      { t: 'White in front', p: 'Five times. There are shorter ways, and you learn them later with the pairs.', setup: undo(times(INSERT, 5)), alg: times(INSERT, 5), ends: 'done' },
      { t: 'It is at the bottom, but wrong', p: 'Hold it at the front right and do the four moves once. It comes up, and you can start.', setup: undo(times(INSERT, 4)), alg: INSERT, ends: 'up' }],
    slips: ['You lost count or stopped halfway: carry on with the same four moves. After six times you are back where you started, so nothing breaks.', 'A corner is white underneath but its sides do not match: it is in the wrong place. Bring it up and put it between its own two centres.'] },
  { id: 'middle', stage: 'middle', title: 'The middle layer', about: 'Two algs that mirror each other.', goal: 'Everything below the top layer is finished.', text: [
    'Turn the top until you see an edge without yellow. Match the colour on its side with the centre below it, and hold that side in front.',
    'Now look at the colour on top of the edge. The centre with that colour is on the right or on the left, and that is where the edge goes. The first turn moves the edge away from that side.'],
    cases: [
      { t: 'It goes to the right', p: 'The top colour of the edge is the colour of the right side.', ...from(TO_RIGHT, { ends: 'done' }) },
      { t: 'It goes to the left', p: 'The mirror image.', ...from(TO_LEFT, { ends: 'done' }) },
      { t: 'Every edge on top has yellow', p: 'Then one sits wrong in the middle layer. Hold it at the front right and do the first alg once. It comes out on top.', setup: undo(`${TO_RIGHT} U2 ${TO_RIGHT}`), alg: TO_RIGHT, ends: 'out' }],
    slips: ['A white corner came out: one move was missed. Put the corner back first, then the edge.'] },
  { id: 'top-cross', stage: 'top-cross', title: 'The yellow cross', about: 'One alg, up to three times.', goal: 'Four yellow edges on top. The corners do not matter yet.', text: [
    'Look only at the yellow edges on top. They make a dot, an L or a line. If the cross is already there, skip this step.',
    "You know the middle of this alg already: it is the four moves from the corners, with F before and F' after."],
    cases: [
      { t: 'A line', p: 'Hold it from left to right. Once is enough.', ...from(CROSS, { ends: 'done' }) },
      { t: 'An L', p: 'Hold it at the back and left. You get a line, so do it once more.', setup: undo(`${CROSS} ${CROSS}`), alg: CROSS, ends: 'line' },
      { t: 'Only a dot', p: 'Do it from anywhere. You get an L.', setup: `${undo(CROSS)} ${undo(CROSS)} y2 ${undo(CROSS)}`, alg: CROSS, ends: 'ell' }],
    slips: ['You see one or three yellow edges: a piece below is not finished, or the cube was put together wrong. Check the two layers below first.'] },
  { id: 'top', stage: 'top', title: 'The yellow top', about: 'One alg, repeated: the Anti-Sune.', goal: 'The whole top is yellow. The sides of the top layer do not match yet.', text: [
    'Count the yellow corners on top. There are none, one or two, or the top is finished already.',
    'Only one corner decides how you hold the cube: the one at the back right. With one yellow corner on top, put that one there. With none or two, turn the whole cube until the back right corner shows yellow on the right side.',
    'Then do the Anti-Sune and count again. You can follow it along: none becomes two, two becomes one, and one finishes the top, sometimes after one more round. So it takes four rounds at most.'],
    cases: [
      { t: 'The last round', p: 'One yellow corner, held at the back right. When the front left corner also shows yellow in front, this round finishes the top.', ...from(ANTI, { ends: 'done' }) },
      { t: 'No yellow corner', p: 'The back right corner shows yellow on the right side. Do it once, and you have two.', setup: `${undo(ANTI)} ${undo(ANTI)} y`, alg: ANTI, ends: 'round' },
      { t: 'Two yellow corners', p: 'Again, the back right corner shows yellow on the right side. Do it once, and you have one.', setup: `${undo(ANTI)} ${undo(ANTI)} ${undo(ANTI)} y2`, alg: ANTI, ends: 'round' }],
    slips: ['It takes more than four rounds: look at the back right corner before every round. Turn the whole cube to get it there, not the top layer.', 'The layers below are broken afterwards: the alg was not finished. Always do all seven moves before you count.'] },
  { id: 'last-corners', stage: 'last-corners', title: 'The last corners', about: 'Look for headlights. One alg.', goal: 'On every side, the two top corners have the same colour. Only edges are left.', text: [
    'Look at the top row of each side. Two corners of the same colour on one side are called headlights. If every side has them, skip this step.'],
    cases: [
      { t: 'Headlights on one side', p: 'Hold them on the right, and do this. It is called the Ab perm.', ...from(AB, { ends: 'done' }) },
      { t: 'No headlights', p: 'Do the same moves from anywhere. Then one side has them.', setup: undo(`${AB} y' ${AB}`), alg: AB, ends: 'headlights' }],
    slips: ['The bottom is broken afterwards: a B turn went the wrong way or only once. B2 is a half turn, so its direction does not matter, but F and F\' do.'] },
  { id: 'last-edges', stage: 'last-edges', title: 'The last edges', about: 'U, H or Z, and the cube is solved.', goal: 'Turn the top until everything lines up.', text: [
    'If one side is completely finished, hold it at the back. The three other edges only have to go round, one way or the other. If no side is finished, the edges swap in twos.',
    'For the easiest version, learn only the first alg. Hold the finished side at the back, or any side if there is none, and repeat it. It takes three rounds at most.'],
    cases: [
      { t: 'The edge in front belongs on the right', p: 'With the finished side at the back. This is the Ua perm.', ...from(UA, { ends: 'done' }) },
      { t: 'The edge in front belongs on the left', p: 'The Ub perm. It is the first one undone.', ...from(UB, { ends: 'done' }) },
      { t: 'Every edge belongs on the opposite side', p: 'The H perm. Hold it any way you like. M is the layer between left and right, and it turns the way L does.', ...from(H, { ends: 'done' }) },
      { t: 'Every edge belongs next door', p: 'The Z perm. Hold it so that the edge in front belongs on the right.', ...from(Z, { ends: 'done' }) }],
    slips: ['Two edges are swapped and everything else is right: turning can not cause that. The cube was put together wrong once.'] },
];
export const THEN = [
  { id: 'alone', title: 'Solve it without looking anything up', about: 'The same method, until you no longer think about it.', text: [
    'Solve it as often as you like, and look up less each time. You are ready for the next part when you can finish a solve without this app. How long it takes does not matter.',
    'This is everything you need to remember.'], sheet: true, links: [['timer', 'Open the timer']] },
  { id: 'real-cross', title: 'The cross at the bottom', about: 'No more turning the cube over. Never more than eight turns.', text: [
    'You build the cross on top and turn the cube over. Now build it at the bottom right away. The moves are the ones you know, seen from the other side. It saves the turn, and while you do it you can already see the pieces that come next.',
    'Every cross can be done in eight turns or fewer, and on average in six.',
    'You do not need to match every edge with its centre right away. Put the four in the right order next to each other, then turn the bottom once.'],
    cases: [{ t: 'In the right order first', p: 'All four go down one place off. The last turn lines them up together.', ...from("F2 L2 B2 R2 D'", { ends: 'done', stage: 'cross' }) }],
    links: [['cross', 'Open the Cross trainer']] },
  { id: 'pairs', title: 'Corner and edge together', about: 'The biggest step towards fast solving: about 80 turns become about 28.', text: [
    'So far you put in the four corners first, and then the four edges. Each edge goes right on top of a corner, so you can put them in as one pair. That is F2L, the first two layers.',
    'You will be slower at first. That is normal and it passes. You now have to search for two pieces at once and you no longer have an alg to lean on. Keep your old way for when you want a fast solve, and use pairs whenever you practise.',
    'Do not learn cases by heart yet. Bring the corner and its edge into the top layer, join them, and put them in. Watch how these four do it.'],
    cases: [
      { t: 'Already joined', p: 'Move the pair out of the way, open the slot, bring the pair back and close the slot.', ...from("U R U' R'", { ends: 'done', stage: 'middle' }) },
      { t: 'Apart, and they meet on the way', p: 'Opening the slot joins them.', ...from("R U R'", { ends: 'done', stage: 'middle' }) },
      { t: 'The same on the left', p: 'The mirror image, into the front left slot.', ...from("L' U' L", { ends: 'done', stage: 'middle' }) },
      { t: 'White on top', p: 'First turn the white to a side, then put the pair in.', ...from("R U2 R' U' R U R'", { ends: 'done', stage: 'middle' }) }],
    links: [['f2l', 'Find a solution for any pair'], ['lessons', 'All F2L lessons']] },
  { id: 'two-look', title: 'The last layer without repeating', about: 'You know 6 of the 16 algs already.', text: [
    'In your first method you repeat algs until the case is right. With 2-look you learn one alg for each case, and never repeat: two for the yellow top, two for the rest.',
    'The yellow cross from a line, the Anti-Sune, and the U, H and Z perms stay as they are. Ten are new. The first one to learn is the Sune: it is the Anti-Sune undone.'],
    links: [['guide:two-look', 'Open 2-look']] },
  { id: 'full', title: 'Full CFOP', about: 'Cross, pairs, one alg for the top, one for the rest.', text: [
    'This is the method most fast cubers use: the cross, four pairs, 57 cases for the yellow top (OLL) and 21 for the rest (PLL). There is no hurry. Every case you learn saves a look, and 2-look covers all the others.',
    'Most people start with PLL, because there are fewer. The study plan puts the cases in an order for you and shows a few at a time.'],
    links: [['plan', 'Open the study plan'], ['guide:reading', 'Recognising every OLL']] },
];
export const LESSONS = [...FIRST, ...THEN];
/** The algs of the first method, for the one-page overview: [name, when, alg, only for the longer version]. */
export const SHEET = [
  ['White corners', 'Repeat until white is underneath', INSERT], ['Middle edge to the right', 'Its top colour is on the right', TO_RIGHT], ['Middle edge to the left', 'Its top colour is on the left', TO_LEFT],
  ['Yellow cross', 'Line left to right, or L at the back and left', CROSS], ['Anti-Sune', 'Look at the back right corner: yellow on top if there is one, otherwise yellow on the right', ANTI],
  ['Last corners (Ab)', 'Headlights on the right', AB], ['Last edges (Ua)', 'Finished side at the back', UA], ['Last edges (Ub)', 'The same, the other way round', UB, true],
  ['H perm', 'Edges swap straight across', H, true], ['Z perm', 'Edges swap with a neighbour, front goes right', Z, true]];
