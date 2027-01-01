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

const PLANNED = "F2 B2 U D B2 L' R' F L' B2 D L F2 U D2 B2 R U2 B' D'";
const PAIR_A = "F2 L' D' U R' B' F L D' U L2 R U D2 L' F U2 D2 L' B'", PAIR_B = "U2 F' R' L U' D L' F D2 B' U2 R' L' U D2 B R' F L U";
const CASE_5 = undo("U' R U R' U2 R U' R'"), CASE_10 = undo("U' R U R' U R U R'"), CASE_17 = undo("R U2 R' U' R U R'"), CASE_19 = undo("U R U2 R' U R U' R'");
const CASE_27 = undo("R U' R' U R U' R'"), CASE_33 = undo("U' R U' R' U2 R U' R'"), CASE_38 = undo("R U' R' U' R U R' U2 R U' R'");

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
      { t: 'A line', p: 'Hold it from left to right. Once is enough.', ...from(CROSS, { ends: 'done', lib: 'oll:45' }) },
      { t: 'An L', p: 'Hold it at the back and left. You get a line, so do it once more.', setup: undo(`${CROSS} ${CROSS}`), alg: CROSS, ends: 'line' },
      { t: 'Only a dot', p: 'Do it from anywhere. You get an L.', setup: `${undo(CROSS)} ${undo(CROSS)} y2 ${undo(CROSS)}`, alg: CROSS, ends: 'ell' }],
    slips: ['You see one or three yellow edges: a piece below is not finished, or the cube was put together wrong. Check the two layers below first.'] },
  { id: 'top', stage: 'top', title: 'The yellow top', about: 'One alg, repeated: the Anti-Sune.', goal: 'The whole top is yellow. The sides of the top layer do not match yet.', text: [
    'Count the yellow corners on top. There are none, one or two, or the top is finished already.',
    'Only one corner decides how you hold the cube: the one at the back right. With one yellow corner on top, put that one there. With none or two, turn the whole cube until the back right corner shows yellow on the right side.',
    'Then do the Anti-Sune and count again. You can follow it along: none becomes two, two becomes one, and one finishes the top, sometimes after one more round. So it takes four rounds at most.'],
    cases: [
      { t: 'The last round', p: 'One yellow corner, held at the back right. When the front left corner also shows yellow in front, this round finishes the top.', ...from(ANTI, { ends: 'done', lib: 'oll:26' }) },
      { t: 'No yellow corner', p: 'The back right corner shows yellow on the right side. Do it once, and you have two.', setup: `${undo(ANTI)} ${undo(ANTI)} y`, alg: ANTI, ends: 'round' },
      { t: 'Two yellow corners', p: 'Again, the back right corner shows yellow on the right side. Do it once, and you have one.', setup: `${undo(ANTI)} ${undo(ANTI)} ${undo(ANTI)} y2`, alg: ANTI, ends: 'round' }],
    slips: ['It takes more than four rounds: look at the back right corner before every round. Turn the whole cube to get it there, not the top layer.', 'The layers below are broken afterwards: the alg was not finished. Always do all seven moves before you count.'] },
  { id: 'last-corners', stage: 'last-corners', title: 'The last corners', about: 'Look for headlights. One alg.', goal: 'On every side, the two top corners have the same colour. Only edges are left.', text: [
    'Look at the top row of each side. Two corners of the same colour on one side are called headlights. If every side has them, skip this step.'],
    cases: [
      { t: 'Headlights on one side', p: 'Hold them on the right, and do this. It is called the Ab perm.', ...from(AB, { ends: 'done', lib: 'pll:Ab' }) },
      { t: 'No headlights', p: 'Do the same moves from anywhere. Then one side has them.', setup: undo(`${AB} y' ${AB}`), alg: AB, ends: 'headlights' }],
    slips: ['The bottom is broken afterwards: a B turn went the wrong way or only once. B2 is a half turn, so its direction does not matter, but F and F\' do.'] },
  { id: 'last-edges', stage: 'last-edges', title: 'The last edges', about: 'U, H or Z, and the cube is solved.', goal: 'Turn the top until everything lines up.', text: [
    'If one side is completely finished, hold it at the back. The three other edges only have to go round, one way or the other. If no side is finished, the edges swap in twos.',
    'For the easiest version, learn only the first alg. Hold the finished side at the back, or any side if there is none, and repeat it. It takes three rounds at most.'],
    cases: [
      { t: 'The edge in front belongs on the right', p: 'With the finished side at the back. This is the Ua perm.', ...from(UA, { ends: 'done', lib: 'pll:Ua' }) },
      { t: 'The edge in front belongs on the left', p: 'The Ub perm. It is the first one undone.', ...from(UB, { ends: 'done', lib: 'pll:Ub' }) },
      { t: 'Every edge belongs on the opposite side', p: 'The H perm. Hold it any way you like. M is the layer between left and right, and it turns the way L does.', ...from(H, { ends: 'done', lib: 'pll:H' }) },
      { t: 'Every edge belongs next door', p: 'The Z perm. Hold it so that the edge in front belongs on the right.', ...from(Z, { ends: 'done', lib: 'pll:Z' }) }],
    slips: ['Two edges are swapped and everything else is right: turning can not cause that. The cube was put together wrong once.'] },
];
export const THEN = [
  { id: 'alone', title: 'Solve it without looking anything up', about: 'The same method, until you no longer think about it.', text: [
    'Solve it as often as you like, and look up less each time. You are ready for the next part when you can finish three solves in a row without this app. How long it takes does not matter.',
    'This is everything you need to remember.'], sheet: true, links: [['timer', 'Open the timer']] },
  { id: 'real-cross', title: 'The cross at the bottom', about: 'No more turning the cube over. Never more than eight turns.', text: [
    'You build the cross on top and turn the cube over. Now build it at the bottom right away. The moves are the ones you know, seen from the other side. It saves the turn, and while you do it you can already see the pieces that come next.',
    'Every cross can be done in eight turns or fewer, and on average in six.',
    'You do not need to match every edge with its centre right away. Put the four in the right order next to each other, then turn the bottom once.'],
    cases: [{ t: 'In the right order first', p: 'All four go down one place off. The last turn lines them up together.', ...from("F2 L2 B2 R2 D'", { ends: 'done', stage: 'cross' }) }],
    links: [['cross', 'Open the Cross trainer']] },
  { id: 'cross-order', title: 'The order around the centre', about: 'Place each white edge by its neighbour, without lining up the bottom after every edge.', text: [
    'Lining every edge up with its own centre costs turns. The four edges only have to be in the right order around the white centre. One turn of the bottom then lines all of them up at once.',
    'Hold white at the bottom and green in front. Going from the front to the right, the back and the left, the centres are green, orange, blue, red. That ring is the order.',
    ['Place the first edge anywhere on the bottom. It does not have to be under its own centre.',
      'Place every other edge by its neighbour: orange is just after green, blue is opposite green, red is just before green.',
      'When all four are down, turn the bottom until one edge matches its centre. Then all four match.']],
    cases: [
      { t: 'It goes by its neighbour', p: 'Three edges are down, each one place to the right of its centre: red at the front, orange at the back, blue on the left. Green is missing, on top. It belongs just before orange, which is the free place on the right. R2 puts it there, and D\' lines up all four.', ...from("R2 D'", { stage: 'cross', check: 'cross' }) },
      { t: 'Opposite colours sit opposite', p: 'Blue is already in front, so green belongs at the back, whatever the centres say. B2 puts it there, and D2 lines up all four.', ...from('B2 D2', { stage: 'cross', check: 'cross' }) }],
    slips: ['No turn of the bottom matches all four: two edges are in the wrong order. Say the ring again, take both of them out and put each one by its neighbour.'],
    doit: [['cross', 'Open the Cross trainer', 'Do some crosses and say the ring to yourself each time you place an edge.']] },
  { id: 'cross-plan', title: 'Planning the cross before you start', about: 'Work out the moves while you look, then do them without stopping.', text: [
    'In competition you get 15 seconds to look before you start. Moves you planned need no thought when the clock runs. A cross never needs more than eight turns, and one edge alone never more than three.',
    ['Find the four white edges without turning anything.',
      'Plan one edge. Say its moves, close your eyes, do them, then look.',
      'When one edge works almost every time, plan two. Before you say the moves for the second, ask what they do to the first.',
      'Then plan all four, in the order you will do them.']],
    cases: [
      { t: 'One edge', p: 'The white and orange edge is at the bottom front, with white underneath. One turn of the bottom, D, takes it to the right, where it belongs.', setup: PLANNED, alg: 'D', stage: 'cross', check: ['O'] },
      { t: 'Two edges', p: 'Next, the white and green edge, on the right of the top with white up. U brings it above the front, and F2 takes it down. Neither turn touches the orange edge.', setup: PLANNED, alg: 'D U F2', stage: 'cross', check: ['O', 'G'] },
      { t: 'All four', p: 'Blue: after those moves it is on the left of the bottom with white on the side. L lifts it to the back, and B turns it down. Red: it is now in the middle layer at the back left, and L\' turns it down. L\' also takes back the L.', setup: PLANNED, alg: "D U F2 L B L'", stage: 'cross', check: ['O', 'G', 'B', 'R'] }],
    slips: ['You forget the moves halfway: plan fewer edges and do them well.', 'The first edge is gone at the end: a later turn took it along. A turn moves only the pieces in its own layer, so follow the first edge through your later moves.'],
    doit: [['atlas:plan-cross', 'Plan one with Atlas', 'He asks, you look and answer, and then you do the whole cross without a stop.'], ['cross:inspect', 'Open the Inspection planner', 'Read the moves, follow the pieces in your head, then say where they end up.'], ['cross', 'Open the Cross trainer', 'Choose few moves, and plan the whole cross before the first turn.']] },
  { id: 'cross-edges', title: 'Good and bad edges', about: 'See which edges can reach their place without a quarter turn of the front or back.', text: [
    'R, L, U, D, F2 and B2 never turn an edge over. A quarter turn of F or B turns four edges over. An edge that needs such a turn is called bad. Knowing that in advance tells you which cross edge will cost an F or a B.',
    ['Hold green in front.',
      'On an edge in the top or bottom layer, read the sticker that faces up or down. On an edge in the middle layer, read the sticker that faces front or back.',
      'White or yellow there: good. Red or orange there: bad.',
      'Green or blue there: look at the other sticker. White or yellow means bad, anything else means good.']],
    cases: [
      { t: 'Good: white faces up', p: 'The sticker facing up is white, so this edge is good. F2 takes it home.', ...from('F2', { stage: 'cross', check: 'good' }) },
      { t: 'Good: in the middle layer', p: 'It sits at the front right with white in front, so it is good. D turns its place out of the way to the right, R\' brings the edge down, and D\' turns it back.', ...from("D R' D'", { stage: 'cross', check: 'good' }) },
      { t: 'Bad: in the middle layer', p: 'At the front right with green in front and white on the right. The sticker to read is green, the other is white, so it is bad. One quarter turn of the front, F, takes it home.', ...from('F', { stage: 'cross', check: 'bad' }) },
      { t: 'Bad: on top', p: 'On top at the front with green up and white in front. Bad. It takes four moves, one of them a quarter turn of F.', ...from("U' R' F R", { stage: 'cross', check: 'bad' }) }],
    slips: ['You read a different side: the rule only works with green or blue in front. Turn the whole cube back first.'],
    doit: [['cross:lesson', 'Open the Bad edges lesson', 'See the rule on every edge.'], ['cross:eo', 'Open EOLine and EOCross', 'Count the bad edges on a scramble and check your count.']] },
  { id: 'cross-pair', title: 'From the cross into the first pair', about: 'Know where your first pair will be when the cross is done.', text: [
    'The pause after the cross is you searching. If you know where one pair ends up, you start it at once.',
    ['Plan the cross first.',
      'Pick one pair. Its corner and its edge are easiest when both are in the top layer or easy to see.',
      'Go through your cross moves. A turn moves the corner only if the corner is in that layer, so skip the others.',
      'Do the same for the edge.',
      'After the cross, look straight at those two places.'],
    'At first follow only the corner. It has three colours, so it is easier to find again.'],
    cases: [
      { t: 'The corner stays on top', p: 'Follow the green and orange corner. It starts at the top back right. F\' does not touch it, U brings it to the top front right, and no later turn of this cross moves it. The edge ends at the top back, so R U R\' puts the pair in.', setup: PAIR_A, alg: "F' U B2 D' B' R U R'", stage: 'middle', keep: 'GO', check: { cross: 5, corner: ['UBR', 'UFR'], edge: 'UB' } },
      { t: 'The corner goes round the bottom', p: 'It starts at the top back right. R takes it down, D moves it round the bottom, and B\' brings it up to the top back left, where it stays. The edge ends at the top front. U2 R U R\' puts the pair in.', setup: PAIR_B, alg: "R D B' D F2 U2 R U R'", stage: 'middle', keep: 'GO', check: { cross: 5, corner: ['UBR', 'UBL'], edge: 'UF' } }],
    slips: ['The corner is not where you expected: one turn was in its layer and you skipped it. Do the cross again slowly and watch only the corner.'],
    doit: [['cross:inspect', 'Open the Inspection planner', 'It asks you where one corner and one edge end up.'], ['cross:plus1', 'Open the Cross trainer with a pair', 'Plan the cross and then say where the named pair will be.']] },
  { id: 'cross-mistakes', title: 'Common cross mistakes', about: 'Five habits that cost time, and what to do instead.', text: [
    { table: [['Habit', 'Instead'],
      ['Turning the cube over to see the cross', 'Keep white at the bottom. Tilt the cube a little, and read the bottom row of each side.'],
      ['Lining up the bottom after every edge', 'Keep the ring order and turn the bottom once at the end.'],
      ['Taking a finished edge away and not noticing', 'Before a side turn, ask what is at the bottom of that side. If an edge is there, turn it back or move the bottom first.'],
      ['Starting before you know the moves', 'Say the moves for two edges first.'],
      ['Looking for the next edge after each one', 'Look for it while your hands still place the one before.']] }],
    cases: [
      { t: 'Move the bottom out of the way', p: 'Three edges are down. The white and green edge is at the front right with white in front, and R\' alone would push out the orange edge. D first turns the free place to the right, R\' puts the edge there, and D\' turns the ring back.', ...from("D R' D'", { stage: 'cross', check: 'cross' }) }],
    doit: [['cross', 'Open the Cross trainer', 'Take one habit from the table and do ten crosses watching only for it.']] },
  { id: 'pairs', title: 'Corner and edge together', about: 'The biggest step towards fast solving: about 80 turns become about 28.', text: [
    'So far you put in the four corners first, and then the four edges. Each edge goes right on top of a corner, so you can put them in as one pair. That is F2L, the first two layers.',
    'You will be slower at first. That is normal and it passes. You now have to search for two pieces at once and you no longer have an alg to lean on. Keep your old way for when you want a fast solve, and use pairs whenever you practise.',
    'Do not learn cases by heart yet. Bring the corner and its edge into the top layer, join them, and put them in. Watch how these four do it.'],
    cases: [
      { t: 'Already joined', p: 'Move the pair out of the way, open the slot, bring the pair back and close the slot.', ...from("U R U' R'", { ends: 'done', stage: 'middle' }) },
      { t: 'Apart, and they meet on the way', p: 'Opening the slot joins them.', ...from("R U R'", { ends: 'done', stage: 'middle' }) },
      { t: 'The same on the left', p: 'The mirror image, into the front left slot.', ...from("L' U' L", { ends: 'done', stage: 'middle' }) },
      { t: 'White on top', p: 'First turn the white to a side, then put the pair in.', ...from("R U2 R' U' R U R'", { ends: 'done', stage: 'middle' }) }],
    links: [['atlas:first-pair', 'Do it with Atlas'], ['f2l', 'Find a solution for any pair'], ['lessons', 'All F2L lessons']] },
  { id: 'f2l-colours', title: 'The two top colours', about: 'Look at two stickers and know whether the pair can be joined as it is.', text: [
    'Hold yellow on top, green in front and orange on the right. Every picture here uses the pair for the front right slot: the green and orange corner and edge.',
    'With both pieces in the top layer and white on a side of the corner, look at the sticker each has on top. Turning the top never changes which colour that is.',
    ['Read the colour on top of the corner.',
      'Read the colour on top of the edge.',
      'The same colour: the two can sit joined, with their colours agreeing. Join them away from the slot, then put the pair in.',
      'Different colours: turning the top can never join them that way. Leave them apart, where opening the slot brings them together.']],
    cases: [
      { t: 'Same colour: joined', p: 'Green is on top of both and they already touch. U moves the pair off the slot, R opens it, U\' brings the pair over it and R\' closes.', ...from("U R U' R'", { keep: 'GO', check: 'same' }) },
      { t: 'Different colours: they meet on the way', p: 'Orange is on top of the corner, green on top of the edge. R opens the slot, and the pieces join. U R\' puts them in.', ...from("R U R'", { keep: 'GO', check: 'differ' }) },
      { t: 'The same from the front', p: 'Green on the corner, orange on the edge. F\' opens the slot from the front and the pieces join. U\' brings the pair over the slot, and F closes.', ...from("F' U' F", { keep: 'GO', check: 'differ' }) }],
    slips: ['Same colour on top, but the pieces touch and a side colour does not match: they are joined the wrong way round. Take one out as in the next lesson.'],
    doit: [['lesson:basic', 'Open The four inserts', 'Look at the two top colours before you turn.']] },
  { id: 'f2l-hide', title: 'Hide the corner, bring the edge', about: 'Change how the two pieces sit against each other.', text: [
    'Turning the top moves both pieces together, so it never changes how they sit against each other. To change that, take one of them out of the top layer for a moment.',
    ['Turn the top until the corner is over the back right slot.',
      'Turn R. The corner goes down the back, where the top cannot reach it.',
      'Turn the top. Now only the edge moves of the pair. Put it where the corner will meet it.',
      "Turn R'. The corner comes back. With the same colour on top of both it is now next to the edge. With different colours the two stay apart."]],
    cases: [
      { t: 'Out of reach', p: "U' puts the corner over the back right, and R takes it down.", setup: CASE_5, alg: "U' R", keep: 'GO', check: 'hidden' },
      { t: 'Bring it back joined', p: "U brings the edge to the back, and R' brings the corner up beside it. They are joined, with green on top of both.", setup: CASE_5, alg: "U' R U R'", keep: 'GO', check: 'joined' },
      { t: 'Then insert the pair', p: 'U2 turns the pair round to the front, and R U\' R\' puts it in.', setup: CASE_5, alg: "U' R U R' U2 R U' R'", keep: 'GO', check: 'solved' },
      { t: 'Different colours on top', p: "The same move hides the corner: U' R U R'. The pieces come back apart, and U R U R' joins them and puts them in.", setup: CASE_10, alg: "U' R U R' U R U R'", keep: 'GO', check: 'solved' }],
    slips: ["The top colours are the same, but after R' they are not neighbours: the edge was in the wrong place. Undo R', try another turn of the top.", 'The cross broke: a side turn was not turned back. Every R needs its R\'.'],
    doit: [['lesson:side-apart', 'Open White on a side, pieces apart', 'Find the move that hides the corner in each case.']] },
  { id: 'f2l-white', title: 'White on top', about: 'Turn the white to a side, then it is a case you know.', text: [
    'An insert ends with white underneath. With white facing up, no insert takes the corner straight in. So turn white to a side first.',
    ['Turn the top until the corner is above its slot, at the front right.',
      'Open the slot with R. The corner goes to the back with white facing sideways.',
      'Turn the top twice, so that the corner is clear of the right side.',
      "Close with R'.",
      'Compare the two top colours as before, and finish.'],
    'With the corner at the front left the same moves work. Then it is R\' that turns the white to a side, as in the third picture.'],
    cases: [
      { t: 'Turn white to a side', p: "Here R U2 R' brings the corner back with white on the right, and U' sets the top. Now orange is on the corner and green on the edge: different colours.", setup: CASE_17, alg: "R U2 R' U'", keep: 'GO', check: 'side' },
      { t: 'And finish: different colours', p: "They sit apart, so R U R' joins them and puts them in.", setup: CASE_17, alg: "R U2 R' U' R U R'", keep: 'GO', check: 'solved' },
      { t: 'The other way: same colours', p: "U R U2 R' leaves green on top of both, joined. The same insert as a joined pair, U R U' R', finishes it.", setup: CASE_19, alg: "U R U2 R' U R U' R'", keep: 'GO', check: 'solved' }],
    slips: ['White is still on top: the corner was at the back right, where R and R\' only take it down and up again. Start with it at the front right or the front left.'],
    doit: [['lesson:white-up', 'Open White facing up', 'After the first turns, stop and read the two top colours.']] },
  { id: 'f2l-stuck', title: 'A piece stuck in a slot', about: 'Bring a piece out without breaking anything else.', text: [
    'A piece of your pair is down in a slot, in the wrong place or the wrong way round. You cannot pair it there. Bring it up, then use the ideas above.',
    ['See which slot holds the piece.',
      "Open that slot, turn the top once, close it. Front right: R U R' or R U' R'. Front left: L' U L or L' U' L. Back right: R' U R or R' U' R. Back left: L U L' or L U' L'.",
      'The piece is now on top, and the cross and the other slots are as they were.',
      'If only the edge is stuck, look where the corner is first. When it is above the slot, turn the top so that it is out of the way, or R U R\' takes it down into the slot. Then compare the top colours.']],
    cases: [
      { t: 'The corner is in the slot', p: "R U' R' brings the corner up beside the edge, joined, with green on top of both.", setup: CASE_27, alg: "R U' R'", keep: 'GO', check: 'up' },
      { t: 'The edge is in the slot', p: "U' moves the corner over to the back first. Then R U' R' lifts the edge out beside it.", setup: CASE_33, alg: "U' R U' R'", keep: 'GO', check: 'up' },
      { t: 'Both are in the slot', p: "R U' R' takes both out. Green is on top of both, and they sit apart: they are a case you have met.", setup: CASE_38, alg: "R U' R'", keep: 'GO', check: 'up' }],
    slips: ['The piece went back into the slot: the middle turn was missing. It is open, turn the top, close.'],
    doit: [['f2l', 'Find a solution for any pair', 'Choose where your two pieces are and read the moves.']] },
  { id: 'next-pair', title: 'The second pair during the first', about: 'Know where the next pair will be before this one is in.', text: [
    'Most of the time you lose between two pairs is searching. While your hands put one pair in, your eyes can already follow the next.',
    'One rule tells you where a piece in the top layer goes. When you open a side, the pieces on that side miss the turn of the top. The others turn with it.',
    ['Know the moves of this pair before you start.',
      'Choose one corner in the top layer that belongs to another slot.',
      'Ask whether it lies on the side you open. If it does, it goes down, waits, and comes back to where it was, unless the turn of the top took it away first.',
      'If it does not, turn it with the top in your head.',
      'Look at that place while you close the slot. Then look for the edge with the same two colours.'],
    'Follow only the corner until that is easy, and the edge as well after that.'],
    cases: [
      { t: 'The corner misses the turn', p: "The blue and orange corner is at the top back right, and its edge is at the top right. R takes both of them down, so U' does not move them, and R' brings them back. They are where they were, and U' R' U R puts them in.", setup: "R' U' R F R' F' R U", alg: "R U' R' U' R' U R", stage: 'middle', check: { first: 3, colours: 'BO', corner: ['UBR', 'UBR'], edge: ['UR', 'UR'] } },
      { t: 'The corner turns with the top', p: "Now the corner is at the top front left and the edge at the top left. R does not touch them. U carries both of them to the back, and R' leaves them alone. The corner is at the top back left, the edge is at the top back, and R' U R puts them in.", setup: "R' U' R2 U' R'", alg: "R U R' R' U R", stage: 'middle', check: { first: 3, colours: 'BO', corner: ['UFL', 'UBL'], edge: ['UL', 'UB'] } }],
    slips: ['The corner is not where you expected: it was on the side you opened, and you turned it with the top. Do the first pair again slowly and watch only that corner.'],
    doit: [['guide:look-ahead', 'Open Looking ahead', 'How to do this in a whole solve.']] },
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
