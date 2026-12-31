// Skewb: what each lesson says and shows. No page code here: tests/test_skewb_web.py runs every example on the simulator.
import { undo } from './skewb3d.js';

export const S1 = 'S', BOTH = 'S z2 S', TIP = "z2 x'";                     // yellow in front, the white layer behind
const back = (alg, rest) => ({ setup: `z2 ${undo(alg)}`, alg, ...rest });
/** One scramble in the letters of the WCA, solved in three ways with white at the bottom and green in front. */
export const SCRAMBLE = "R' B' L U R U' B R' U' L' R", LAYER = "r' B' r B'";
export const WAYS = { steps: [LAYER, "y2 x' S z S", `y' x' ${BOTH}`], algs: [LAYER, "x' H z' S", "r' R' r z2 R r' R' r b"], one: [LAYER, "y2 R' r' R r z' r' R r R'"] };
const step = (way, i) => ({ scramble: SCRAMBLE, setup: ['z2', ...WAYS[way].slice(0, i)].join(' '), alg: WAYS[way][i] });

// `cases`: a puzzle and moves, with `ends`: what is true afterwards. `scramble`: comes first, in WCA letters. `list`: the cases of the app shown below the text.
export const LESSONS = [
  { id: 'pieces', level: 'Your first solve', title: 'Corners and centres', about: 'What the Skewb is made of, and what moves on it.', text: [
    'A Skewb looks like a cube, but it turns around its corners. It has eight corners with three colours each, and six centres with one colour each. There is nothing else on it.',
    'Every turn moves one half of the puzzle: four corners and three centres. So the centres travel too, and a centre does not tell you which colour its side will have. The corners do: two corners that belong next to each other show the same two colours along the edge between them.',
    'The colours lie as on a 3x3: white is across from yellow, green from blue, red from orange. There are 3,149,280 positions. The app knows all of them, and none takes more than 11 moves.'],
    cases: [{ t: 'One turn', p: 'Watch the corner in the middle of the turn: it stays where it is and only spins. Its three neighbours change places, and so do three centres.', setup: '', alg: "R R R", ends: 'solved' }],
    slips: ["The puzzle is not solved after three turns. One turn went the other way. Turn the same corner on until it is."],
    doit: [["library:centres", "Open the library", "Find the corners and the centres in the pictures."]] },
  { id: 'moves', level: 'Your first solve', title: 'How moves are written', about: 'Four letters for the upper corners, small letters for the lower ones.', text: [
    'Hold it with one side on top and one side in front of you. R is the upper corner at the back right, B the upper corner at the back left. L is the upper corner at the front left, F the one at the front right. A letter means: turn the half around this corner, clockwise as you look straight at that corner.',
    'The small letters r, b, l and f are the corners right below them. A mark behind the letter, as in R\', means the other direction. Three turns bring a corner around once, so there are no half turns.',
    'The letters x, y and z turn the whole puzzle, as on a 3x3: y turns it to the side, x tips it backwards, and z tips it to the right. They count as no move.'],
    cases: [{ t: 'The upper corners', p: 'Go through it with the button for one move, and do the same on your own.', setup: '', alg: "R R' B B' L L' F F'", ends: 'solved' }, { t: 'The lower corners', p: 'The same for the small letters.', setup: '', alg: "r r' b b' l l' f f'", ends: 'solved' }],
    slips: ["Your turn moved other corners than in the picture. Check the hold: one side on top, one side in front. Then look straight at the corner you turn."],
    doit: [["practice:layer", "Try a first layer", "Read the scramble, turn it and check that your moves are read as you expect."]] },
  { id: 'scramble', level: 'Your first solve', title: 'Scrambles have letters of their own', about: 'The same four letters mean other corners in a scramble.', text: [
    'Competitions use only four letters for scrambles: R, U, L and B. They were chosen so that the corner in front of you never moves. So one letter can mean one corner in a scramble and another one in an alg.',
    'Hold the Skewb with white on top and green in front. In a scramble, R is the lower corner at the back right, U the upper corner at the back left, L the lower corner at the front left, and B the lower corner at the back left. The upper corner at the front right stays where it is.',
    'You only need this to scramble. Everywhere else, the solver too, this app writes the letters of the last lesson.'],
    cases: [{ t: 'R, U, L and B of a scramble', p: 'The buttons show the same turns with the letters of the algs: r, B, l and b.', setup: '', alg: "r r' B B' l l' b b'", ends: 'solved' }],
    slips: ["The scramble gives another picture than the app. Use white on top and green in front, and read R, U, L and B as the corners named above."],
    doit: [["solver", "Open the solver", "Give it your scrambled Skewb and compare the hold."]] },
  { id: 'layer', level: 'Your first solve', title: 'The first layer', about: 'You can build the white side with its four corners.', text: [
    'We build the white side: its centre and four corners, with matching colours all around. Hold the white centre at the bottom. The same steps work for the first, second, third and fourth corner.',
    ['Choose an open place beside a corner that is in, and turn the puzzle with y until it is at the front right.', 'Find the corner that belongs there: it has white and, next to the corner that is in, the same colour along the edge. The first corner can be any white one: turn the puzzle with y until that corner is at the front left or the back right of the top.', 'Find it in the top layer and look which way its white sticker looks.', 'Do the picture below that matches. None of them moves the other three places.'],
    'If no picture matches:',
    ["White looks up, or the corner is in its place the wrong way round: turn F or F' once. One of the two gives a picture with three moves.", "The corner is in another open place of the layer: turn the puzzle so that place is at the front right, turn F, and turn back. It comes to the top."],
    'The three moves are this turn with one before and one after it: open the layer, bring the corner in, close it again. Any colour works for the layer, not only white.'],
    cases: [
      { t: 'One turn from the back', p: 'The corner is at the top, behind the open place, and white looks to the back. One turn brings it down.', ...back('F', { ends: 'layer' }) },
      { t: 'One turn from the left', p: 'The corner is at the front left, and white looks to the left.', ...back("F'", { ends: 'layer', left: true }) },
      { t: 'Three moves from the back', p: 'The corner is at the back right again, but white looks to the right.', ...back("R' F R", { ends: 'layer' }) },
      { t: 'Three moves from the left', p: 'The mirror image. The corner is at the front left, and white looks at you.', ...back("L F' L'", { ends: 'layer', left: true }) },
      { t: 'The second corner', p: 'Only one corner is in. The one for the front right is at the back right, white looking to the back: the first picture again. It goes in with F.', setup: "z2 R B F'", alg: 'F', ends: 'second' },
      { t: 'In another open place', p: 'The corner for the front right is in the layer, but at the back left. y2, F, y2 lift it to the top, with white up. Then turn F or F\' and use a picture.', setup: 'z2 F B F', alg: 'y2 F y2', ends: 'top' }],
    slips: ["The corner sits right but white looks sideways. Turn F or F' once and do a three-move picture.", "A corner that was in came out. You held the open place somewhere other than the front right. Undo your moves."],
    doit: [["practice:layer", "Practise first layers", "Make layers on new scrambles until you do not need the pictures."]] },
  { id: 'trigger', level: 'Your first solve', title: 'One trigger', about: 'The sledgehammer: four moves for everything that follows.', text: [
    'You need four moves for the rest of the solve: L\' F L F\'. They are called sledgehammer, and we write S for them. The same moves the other way are F L\' F\' L, the hedgeslammer, written H.',
    'The two undo each other. Practise S until you can do it without thinking: only the two upper corners in front turn, the left one and the right one.',
    'From here on the white layer is behind and the side that is left looks at you. Finish the layer at the bottom, then tip the puzzle towards you once so that the top becomes the front. In an alg this is written x\'.'],
    cases: [{ t: 'S and H', p: 'The sledgehammer, and then its way back.', setup: TIP, alg: 'S H', ends: 'solved' }],
    slips: ["The top corners are not as you left them after S and H. One move of the four was turned the wrong way. Do S then H again from a solved puzzle."],
    doit: [["practice:layer", "Practise first layers", "Finish the layer, tip the puzzle with x' and do S until it is smooth."]] },
  { id: 'corners', level: 'Your first solve', title: 'The other four corners', about: 'S once or twice, and all eight corners are right.', text: [
    'The white layer is behind, the last side faces you. Its four corners are in the right places already, they are only turned. Look for yellow on them, or for the colour across from your layer. If all four show it in front, go on to the centres.',
    'If two yellow stickers are next to each other on one of the four sides around the front, turn the puzzle until they are on your left, and do S. That is all.',
    'If two yellow stickers look at you, they are across from each other. Turn the puzzle until there is a yellow one on your right and none on your left. Do S. Now you have the case with two next to each other.'],
    cases: [
      { t: 'Two next to each other', p: 'Both are on the left, one above the other. One S is enough. You see the puzzle from the left here.', left: true, setup: `${TIP} H`, alg: S1, ends: 'corners' },
      { t: 'Two in front', p: 'S, a quarter turn of the whole puzzle, and S again.', setup: `${TIP} H z' H`, alg: 'S z S', ends: 'corners' }],
    tail: 'The centres move around during this. That does not matter, they come last.',
    slips: ["After S the corners are still not right. You held the yellow stickers on another side than the words say. Look again, turn the puzzle with z, and do S.", "Yellow stickers look at you but S made it worse. Check the white layer is behind you."],
    doit: [["practice:alg", "Practise with a scramble", "Solve the corners of a new scramble."], ["practice:name", "Practise naming them", "Say which case you see before you turn."]] },
  { id: 'last', level: 'Your first solve', title: 'The centres', about: 'The same trigger twice, and a rule for how to hold it.', text: [
    'Now all corners are right and only centres can be wrong. A centre belongs to the side whose corners have its colour. Do S, turn the puzzle around by half with z2, and do S again. This moves only three centres: the front one goes to the top, the top one to the bottom, and the bottom one to the front, seen from how you held it at the start.',
    'So hold it like this: the front centre belongs on top, and the bottom one is wrong as well. If the top one belongs at the bottom, even better. Do S z2 S, look again, and repeat.',
    'Sometimes that is not possible, because the last three wrong centres all touch each other. Then hold a right centre on top and a wrong one at the bottom that belongs in front. Do S z2 S, and the rule fits again.',
    'In the rare case that centres have only changed places with the ones across from them, hold it so that front and back are wrong and top and bottom are wrong. After S z2 S the rule fits again. You never need more than four rounds.'],
    cases: [
      { t: 'One round', p: 'The front centre belongs on top, the top one at the bottom.', setup: `${TIP} H z2 H`, alg: BOTH, ends: 'solved' },
      { t: 'Three that touch each other', p: 'The top is right and the bottom one belongs in front. After the first round the puzzle is turned, and the rule fits.', setup: `${TIP} H z2 H y H z2 H`, alg: `${BOTH} y' ${BOTH}`, ends: 'solved' }],
    slips: ["After four rounds it is still wrong. The corners were not all right before you began. Go back to the corners.", "You do not see which centre belongs where. A centre belongs to the side whose four corners have its colour."],
    doit: [["practice:alg", "Practise with a scramble", "Solve whole scrambles, the centres too."], ["lesson:whole", "See a whole solve", "One scramble, every step."]] },
  { id: 'whole', level: 'Your first solve', title: 'A whole solve', about: 'Every step on one scramble.', text: [
    'Scramble with white on top and green in front, then turn the puzzle over with z2: white is at the bottom and green still in front. Follow each step on your own Skewb.',
    'When you have done this with a few scrambles of your own, you can solve the Skewb.'],
    cases: [
      { t: 'The white layer', p: `The scramble is ${SCRAMBLE}. Four moves bring the layer together.`, ...step('steps', 0), ends: 'layer' },
      { t: 'The corners', p: 'Tipped towards you, it shows two yellow stickers in front. So S comes twice.', ...step('steps', 1), ends: 'corners' },
      { t: 'The centres', p: 'Held by the rule, one round is enough.', ...step('steps', 2), ends: 'solved' }],
    slips: ["Your puzzle differs from a picture. Check the hold: scramble with white on top and green in front, then turn it over with z2."],
    doit: [["practice:layer", "Practise first layers", "Then solve your own scrambles with the three steps."]] },
  { id: 'any', level: 'Fewer moves', title: 'A short layer in any colour', about: 'Six colours to choose from save you a whole move.', text: [
    'The best white layer takes 4.9 moves on average. If you take the best of all six colours, it is 3.9. Four of five scrambles have a layer in four moves or fewer, and practically all have one in five.',
    'Begin with what is there: look for two corners that already match, with their centre next to them or one turn away. Then look for the turn that brings a third corner in without parting the first two.',
    'It helps to know that a corner cannot go everywhere. The eight corners form two groups of four, like the two colours of a chessboard, and a corner always stays within its group. So for every corner only three other places come into question. The corner at the top front right can only go to the top back left, the bottom front left or the bottom back right.'],
    doit: [['practice:layer', 'Practise first layers', 'Make layers in as few moves as you can.']] },
  { id: 'two', level: 'Fewer moves', title: 'Pi and Peanut', about: 'Two names for the corners, read from above.', text: [
    'After a layer the other four corners are right in one of nine solves. In four of nine they are a Pi, and in four of nine a Peanut. These are the two cases you know from your first solve.',
    'Now read them with the layer still at the bottom. Two yellow stickers next to each other on one side: it is a Pi. Two yellow corners on top, across from each other: it is a Peanut.',
    'Reading them early saves a look, because you can turn the puzzle and tip it in one motion.'],
    list: 'corners', doit: [['practice:name', 'Practise naming them', 'Say the name before you turn.']] },
  { id: 'centres', level: 'Fewer moves', title: 'One alg for every centre case', about: '14 cases instead of up to four rounds.', text: [
    'With all corners right, there are 60 ways the centres can lie. If you turn the puzzle as you like, 14 cases remain. Eight of them leave the bottom centre right too, and they are called L4C, the last four centres. The other six move all five, and they are called L5C.',
    'To read a case, look at the front centre, the top one and the right one, and say for each where it belongs. Nearly always that is enough.',
    'The first to learn is the U Perm: S z2 S from the front. It comes up three times as often as most others, and you have been using it all along.'],
    list: 'centres', doit: [['practice:name', 'Practise naming them', 'Say the name before you turn.']] },
  { id: 'all', level: 'Fewer moves', title: 'Corners and centres in one alg', about: 'After the layer, one look and one alg.', text: [
    'After a layer there are 134 cases, counting the 14 with right corners. If you know an alg for each, your solve has two steps and one short stop. The best algs take between eight and nine moves on average.',
    'You do not have to learn them all before they help. When you see a case you know, use it. When you do not, do the corners and then the centres, as before.',
    'Many of these algs are only S and H with a turn of the whole puzzle between them. They have more moves, but your hands know them already. The library shows such an alg first where there is one, and shorter ones below it.'],
    cases: [{ t: 'Two triggers for everything after the layer', p: 'A Peanut, solved together with its centres.', setup: `${TIP} ${undo("H z' S")}`, alg: "H z' S", ends: 'solved' }],
    doit: [['plan', 'Open the study plan', 'Add the cases you want to learn.']] },
  { id: 'reading', level: 'Fewer moves', title: 'How to read a case quickly', about: 'Corners first, then two or three centres.', text: [
    'First the corners: Pi or Peanut, and where the yellow stickers are. This tells you how to hold the puzzle. The library shows every case held that way.',
    'Then the centres. After a layer three of them go round, or two pairs trade places, or all five but the one of your layer move. The three centres you see are enough to tell which, because there is no other way for them to lie:',
    ['Two that you see trade places: two pairs.', 'Only one you see is wrong: three go round.', 'Two you see are wrong, and one belongs where the other is: three go round. If both belong to hidden sides, it is two pairs.', 'All three are wrong and belong to each other\'s sides: three go round. If one of them belongs to a hidden side and no two trade places, all five move.'],
    'The names stand for these ways. In a U Perm or an O Perm three of them go around. In a Z Perm, an H Perm or a Triple Sledge they change places in pairs. In a Swirl, a Wat Perm or an X Perm all five move.',
    'Say to yourself where the front centre belongs, then the top one. That leaves very few cases, and the right centre decides. Practise it with one group at a time.'],
    doit: [['atlas:read-skewb', 'Read them with Atlas', 'Pi or Peanut, then the three centres. About six minutes.'], ['practice:name', 'Practise naming the cases', 'Say the name before you turn.']] },
  { id: 'look', level: 'Before you start', title: 'Seeing the corners before you start', about: 'Pi, Peanut or right already: known before the first move.', text: [
    'A layer has about four moves, so there is time during the inspection to look further. The first goal is to know whether you will get a Pi, a Peanut or right corners.',
    'You do not need to follow all four corners. They are two pairs, each with two corners that end across from each other. When one of a pair is right, the other is right too, and when one is turned, the other is turned the other way. So follow one corner of each pair and watch where its yellow goes.',
    'Begin with layers of two moves, then three. When the answer comes easily, also follow one centre.'],
    doit: [['practice:next', 'Practise following them', 'Follow the corners and check yourself.']] },
  { id: 'one', level: 'Before you start', title: 'Knowing the case before you begin', about: 'What the fastest solvers aim for, one step at a time.', text: [
    'A Skewb solve is a dozen moves. At that length the pause after the layer decides more than how fast you turn. The goal is to have no pause: the layer and the case after it, both planned.',
    'You get there in steps. First the corners. Then the centre that ends on top. Then the one that ends in front. With the corners and two centres known, only a few cases are left, and one short look settles it.',
    'Choose the layer that makes this easy, not only the shortest. If two are good, take the one that ends in a case you like.'],
    doit: [['solver', 'Compare the layers of a scramble', 'Look at the layers it offers and pick one.']] },
  { id: 'ways', level: 'Before you start', title: 'One scramble, three ways', about: 'Compare what each way costs.', text: [
    `The scramble is ${SCRAMBLE}. Hold white on top and green in front, then turn it over with z2. Solve it in each of the three ways, and then do the same with scrambles of your own.`,
    'Here the first two ways have the same number of moves. On average, one alg for the centres saves you a round or two. But only the third way takes a whole look away.'],
    cases: [
      { t: 'Only the trigger', p: 'Layer, corners, centres, with nothing but S.', scramble: SCRAMBLE, setup: 'z2', alg: WAYS.steps.join(' '), ends: 'solved' },
      { t: 'Corners, then one alg for the centres', p: 'Three looks, and never more than one alg for each.', scramble: SCRAMBLE, setup: 'z2', alg: WAYS.algs.join(' '), ends: 'solved' },
      { t: 'All at once', p: 'Two looks and twelve moves.', scramble: SCRAMBLE, setup: 'z2', alg: WAYS.one.join(' '), ends: 'solved' }],
    doit: [['solver', 'Open the solver', 'Look at the layers it offers and pick one.']] },
  { id: 'twisted', level: 'Extra sets', title: 'A twisted corner in the layer', about: 'Go on without repairing the layer first.', text: [
    'Sometimes the fourth corner of the layer lands in its place but twisted. You can turn it out and put it back. These two sets let you go on instead. Hold the twisted corner at the front right of the bottom layer: its white shows in front or on the right.',
    'Twisted: corners has 18 cases of 4 to 7 moves. Each brings all eight corners right and leaves the bottom centre in place, and then one of the centre cases you know finishes. Twisted: one alg solves everything at once. It holds only the 36 positions that need 6 moves or fewer, out of 1,080, so about one in thirty.',
    'Learn the corner set first, and only if a twisted last corner is something you often see. The one alg cases are for later.',
    'To read a case, look first at the white of the twisted corner, then at the yellow of the four upper corners. There are nine ways they can be for each side of the white. For one alg, look at the centres last.'],
    cases: [
      { t: 'Corners first, then the centres', p: 'Five moves for the corners, and then a centre case.', setup: "y' x b' r' l r' B r l' r", alg: "F' L F' L' F' y2 z' B' r' B r B R r' R'", ends: 'solved' },
      { t: 'One alg for everything', p: 'One of the short cases.', setup: "y' x B b' l B r' l'", alg: "l r B' l' b B'", ends: 'solved' }],
    doit: [['plan', 'Open the study plan', 'Add the cases you want to learn.']] },
];
