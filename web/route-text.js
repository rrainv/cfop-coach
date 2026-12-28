// The beginner route: what each lesson says and shows. No page code here: tests/test_beginner.py runs every claim on the
// simulator, and app/beginner.py solves whole cubes with the same algs.
export const INSERT = "R U R' U'", TO_RIGHT = "U R U' R' U' F' U F", TO_LEFT = "U' L' U L U F U' F'";
export const CROSS = "F R U R' U' F'", SUNE = "R U R' U R U2 R'", ANTI = "R U2 R' U' R U' R'", AB = "R2 B2 R F R' B2 R F' R";
export const UA = "R U' R U R U R U' R' U' R2", UB = "R2 U R U R' U' R' U' R' U R'", H = "M2 U M2 U2 M2 U M2", Z = "M' U' M2 U' M2 U' M' U2 M2";
export const undo = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const from = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
const times = (alg, n) => Array(n).fill(alg).join(' ');

// `stage`: the step of a solve it teaches. `goal`: said under the picture of the finished step. `cases`: what you can meet, each
// with `ends` (what is true afterwards). `slips`: what usually went wrong when the cube does not look like the picture.
export const FIRST = [
  { id: 'cube', title: 'What a cube is made of', about: 'Three kinds of pieces, and why you never solve a cube side by side.', text: [
    'The six centres never change places. Yellow is always opposite white, green opposite blue, and red opposite orange. So a centre tells you which colour its side will have.',
    'Between the centres are 12 edges with two colours each, and 8 corners with three. A piece belongs in one place only: the white and green edge goes between the white and the green centre, and it has to be the right way round.',
    'That is why you solve it in layers. A side that is all green does not help if the pieces in it belong somewhere else. You build the white layer, then the middle, then the yellow layer.',
    'You hold yellow on top for the whole solve. White fills up at the bottom, out of sight, and everything you still have to do is in front of you.'],
    links: [['guide:moves', 'How moves are written']] },
  { id: 'daisy', stage: 'daisy', title: 'The daisy', about: 'Four white edges around the yellow centre. No algs.', goal: 'Yellow in the middle, and a white petal on each side of it. The colours on the sides do not matter yet.', text: [
    'Bring the four white edges up, one at a time. Work this out yourself if you can: it is the best way to learn how the pieces move.',
    'Before you turn a petal up, look at the place where it will land. If a finished petal is there, turn the top first.'],
    cases: [
      { t: 'In the middle layer', p: 'One turn brings it up, with white on top.', setup: 'L2 B2 R2 F', alg: 'F', ends: 'petal' },
      { t: 'At the bottom, white underneath', p: 'Turn that side twice.', setup: 'L2 B2 R2', alg: 'F2', ends: 'petal' },
      { t: 'White on the side', p: 'A half turn would leave white on the side. Turn it into the middle layer, bring it up from there, and turn the first side back, because it took a finished petal along.', setup: "L2 B2 R' F' R'", alg: "R F' R'", ends: 'petal' }],
    slips: ['A petal shows another colour on top: that edge is the wrong way round. Turn its side once, so that it sits in the middle layer, and bring it up from there.'] },
  { id: 'cross', stage: 'cross', title: 'The white cross', about: 'Each petal goes down to its own colour.', goal: 'Seen from below: a white cross, and each arm matches the centre on its side.', below: true, text: [
    'Look at the side colour of one petal. Turn the top until that colour is above its own centre, then turn that side twice. The petal is now at the bottom. Do the same with the other three.'],
    cases: [{ t: 'One petal', p: 'The green side sits above the green centre, so the front turns twice.', setup: 'F2', alg: 'F2', ends: 'done' },
      { t: 'It does not match yet', p: 'Turn only the top until it does.', setup: "F2 U", alg: "U' F2", ends: 'done' }],
    slips: ['The cross is white, but the sides do not match: a petal went down on the wrong side. Turn that side twice to bring it back up, then match it.'] },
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
  { id: 'top', stage: 'top', title: 'The yellow top', about: 'The Sune and the Anti-Sune.', goal: 'The whole top is yellow. The sides of the top layer do not match yet.', text: [
    'Count the yellow corners on top. With one, you are one alg away. With none or two, one Sune gets you to one.',
    'Two algs are enough for every cube. For the easiest version, learn only the Sune and keep repeating: count, hold, Sune. That takes at most three.'],
    cases: [
      { t: 'One yellow corner: the Sune', p: 'Hold the yellow corner at the front left. If the corner next to it shows yellow in front, this is it.', ...from(SUNE, { ends: 'done' }) },
      { t: 'One yellow corner: the Anti-Sune', p: 'If the corner next to it shows yellow on the right instead, turn the cube so that the yellow corner is at the back right, and do this. It is the Sune undone.', ...from(ANTI, { ends: 'done' }) },
      { t: 'No yellow corner', p: 'Hold the cube so that the front left corner shows yellow on the left. The Sune leaves one yellow corner.', setup: `${undo(SUNE)} ${undo(SUNE)}`, alg: SUNE, ends: 'one' },
      { t: 'Two yellow corners', p: 'Hold the cube so that the front left corner shows yellow in front. The Sune leaves one yellow corner.', setup: `${undo(ANTI)} y ${undo(SUNE)}`, alg: SUNE, ends: 'one' }],
    slips: ['It takes more than three: look at the hold again before each Sune. It is always the front left corner that decides.'] },
  { id: 'last-corners', stage: 'last-corners', title: 'The last corners', about: 'Look for headlights. One alg.', goal: 'On every side, the two top corners have the same colour. Only edges are left.', text: [
    'Look at the top row of each side. Two corners of the same colour on one side are called headlights. If every side has them, skip this step.'],
    cases: [
      { t: 'Headlights on one side', p: 'Hold them on the right, and do this. It is called the Ab perm.', ...from(AB, { ends: 'done' }) },
      { t: 'No headlights', p: 'Do the same moves from anywhere. Then one side has them.', setup: undo(`${AB} y' ${AB}`), alg: AB, ends: 'headlights' }],
    slips: ['The bottom is broken afterwards: a B turn went the wrong way or only once. B2 is a half turn, so its direction does not matter, but F and F\' do.'] },
  { id: 'last-edges', stage: 'last-edges', title: 'The last edges', about: 'U, H or Z, and the cube is solved.', goal: 'Turn the top until everything lines up.', text: [
    'If one side is completely finished, hold it at the back. The three other edges only have to go round, one way or the other. If no side is finished, the edges swap in twos.',
    'For the easiest version, learn only the first alg. Hold the finished side at the back, or any side if there is none, and repeat it. It takes at most three.'],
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
  { id: 'real-cross', title: 'The cross without the daisy', about: 'Straight to the bottom. Never more than eight turns.', text: [
    'The daisy moves every edge twice. Put the white edges straight at the bottom instead. Every cross can be done in eight turns or fewer, and on average in six.',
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
  { id: 'two-look', title: 'The last layer without repeating', about: 'You know 7 of the 16 algs already.', text: [
    'In your first method you repeat algs until the case is right. With 2-look you learn one alg for each case, and never repeat: two for the yellow top, two for the rest.',
    'The yellow cross from a line, the Sune, the Anti-Sune, and the U, H and Z perms stay as they are. Nine are new.'],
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
  ['Yellow cross', 'Line left to right, or L at the back and left', CROSS], ['Sune', 'Yellow corner at the front left', SUNE], ['Anti-Sune', 'Yellow corner at the back right', ANTI, true],
  ['Last corners (Ab)', 'Headlights on the right', AB], ['Last edges (Ua)', 'Finished side at the back', UA], ['Last edges (Ub)', 'The same, the other way round', UB, true],
  ['H perm', 'Edges swap straight across', H, true], ['Z perm', 'Edges swap with a neighbour, front goes right', Z, true]];
