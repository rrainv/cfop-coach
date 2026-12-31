// 2x2: what each lesson says and shows. No page code here: tests/test_two.py runs every example on the simulator.
export const undo = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
export const INSERT = "R U R' U'", SUNE = "R U R' U R U2 R'", ANTI = "R U2 R' U' R U' R'", SWAP = "R' U R' F2 R F' R' F2 R2";
const times = (alg, n) => Array(n).fill(alg).join(' ');
const from = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
/** One whole solve, held with white on top and green in front, step by step. */
export const SOLVE = { scramble: "F2 R U2 R U R' U2 R' U F' R", steps: ["U' R F2", 'z', `U ${ANTI}`, 'R2 F2 R2 U'] };
const upTo = n => `z2 ${SOLVE.scramble} ${SOLVE.steps.slice(0, n).join(' ')}`.trim();

// `cases`: a cube and moves, with `ends`: what is true afterwards. `list`: the cases of the app shown below the text.
export const LESSONS = [
  { id: 'cube', level: 'Your first solve', title: 'Only corners', about: 'What is different from a 3x3, and what is easier.', text: [
    'A 2x2 has eight corners and nothing else. No edges and no centres. Every corner has three colours, and it belongs in one place only.',
    'Without centres, nothing tells you which side is which. You decide: the first corner you put down says where everything else goes. On most cubes yellow is opposite white, green opposite blue, and red opposite orange.',
    'Turning the right side, the top and the front is enough to solve any 2x2. Turning the left side does the same as turning the right side and then the whole cube. That is why all moves in this part use R, U and F.',
    'If you solve a 3x3, you know most of this already. Its corners behave in the same way, and the algs for them work here too.'],
    link: ['guide:moves', 'How moves are written'],
    slips: ["Your moves give another cube than the picture. Turn the face you read about, clockwise as you look at it."],
    doit: [["practice:layer", "Practise first layers", "Turn R, U and F on a scramble and check what you read."]] },
  { id: 'layer', level: 'Your first solve', title: 'The first layer', about: 'Four white corners that fit next to each other.', text: [
    'Put any white corner at the bottom, with white underneath. It is finished, and it tells you which colours go next to it: the corner beside it has white and one of the same side colours.',
    'Turn the whole cube so that the empty place is at the bottom, front and right. Bring the corner that belongs there above it, to the top, front and right. Then look where its white sticker is.',
    'The layer is right when the bottom is white and every side has two equal colours in its lower row.'],
    cases: [
      { t: 'White looks to the right', p: 'Four moves. You will need them all the time, so do them until your hand knows them.', ...from(INSERT, { ends: 'layer' }) },
      { t: 'White looks to the front', p: 'The same four moves backwards.', setup: INSERT, alg: undo(INSERT), ends: 'layer' },
      { t: 'White is on top', p: 'The four moves three times. Longer than it has to be, but there is nothing new to learn.', ...from(times(INSERT, 3), { ends: 'layer' }) }],
    tail: 'A white corner that sits in the bottom layer the wrong way round comes up with the same four moves. Then it is one of the three above.',
    slips: ["A corner went in but its side colours are wrong. It belongs in another place. Take it out with R U R' and put it in where the colours match.", "A finished corner came out. You did not hold the empty place at the bottom front right. Undo your moves."],
    doit: [["practice:layer", "Practise first layers", "Build the white layer on new scrambles."]] },
  { id: 'odd', level: 'Your first solve', title: 'When a corner is in an odd place', about: 'Shorter ways out of the positions that hold you up.', text: [
    'Most corners go in with one of the two short ways from the last lesson. Three positions of a corner take longer, and sometimes all four are in the layer but in the wrong order.',
    'For a single corner the idea is always the same: bring it to the top with its white sticker looking to a side, not up. Then it goes in as usual.'],
    cases: [
      { t: 'White on top', p: 'The first four moves turn the white sticker to the right side. The last three are the ones you know. That is seven moves instead of twelve.', ...from("R U2 R' U' R U R'", { ends: 'layer' }) },
      { t: 'In its place, white looks to the front', p: 'The corner comes up with the right side, waits on top, and goes in from the front.', setup: times(INSERT, 2), alg: "R U' R' F' U' F", ends: 'layer' },
      { t: 'In its place, white looks to the right', p: 'The same idea, with one other turn of the top on each side.', setup: "U R U' R' U R U' R'", alg: "R U2 R' F' U2 F", ends: 'layer' },
      { t: 'All white, but no side matches', p: 'All four corners show white underneath, and no two neighbours fit. Three half turns put them right. You can hold the cube any way you like.', setup: "R U' R F2 R' U R'", alg: 'R2 F2 R2', ends: 'neighbours' },
      { t: 'All white, and one side matches', p: 'Hold the matching side at the back. The two corners in front have changed places, and this puts them right.', setup: "F2 U R2 U2 F2 U R2 y2", alg: "F R' U2 F2 R' F", ends: 'neighbours' }],
    tail: 'You do not have to learn these by heart. Taking the corner out with R U R\' and putting it in again always works.',
    slips: ["The corner is still in the wrong way round. Bring it to the top with R U R', then look where the white sticker is.", "Two corners have swapped places. Use one of the last two pictures."],
    doit: [["practice:layer", "Practise first layers", "Show short ways after each try and compare."]] },
  { id: 'top', level: 'Your first solve', title: 'Yellow on top', about: 'One alg, the Anti-Sune, up to four times.', text: [
    'White is at the bottom and stays there. Now all four corners on top should show yellow upwards. Where they sit does not matter yet.',
    'Count the yellow corners on top. With one, turn the top until it is at the back right. With none or two, turn the top until the back right corner shows yellow on the right side. Then do the Anti-Sune, and look again.'],
    cases: [
      { t: 'The last round', p: 'One yellow corner at the back right, and the front left corner shows yellow in front. This round finishes the top.', ...from(ANTI, { ends: 'top' }) },
      { t: 'Two yellow corners', p: 'The back right corner shows yellow on the right side. One round leaves one yellow corner.', setup: `${undo(ANTI)} ${undo(ANTI)} ${undo(ANTI)} U2`, alg: ANTI, ends: 'one' },
      { t: 'No yellow corner', p: 'The same look at the back right corner. One round leaves two yellow corners. This is the longest start, with four rounds in all.', setup: "R2 U2 R' U2 R2 U", alg: ANTI, ends: 'two' }],
    tail: 'With one yellow corner it takes one or two rounds, with two of them three, and with none four. The bottom looks broken in the middle of the alg. It comes back with the last move.',
    slips: ["After four rounds the top is not all yellow. The first layer is not finished, or the cube was held another way. Check the back right corner and count again."],
    doit: [["practice:layer", "Practise first layers", "Build a white layer, then do the Anti-Sune until the top is yellow."]] },
  { id: 'last', level: 'Your first solve', title: 'The last corners', about: 'Look for two equal colours next to each other. One alg.', text: [
    'Both big sides are done. Look at the upper row of the four sides. Two equal colours next to each other are called a bar.',
    'If every side has a bar, turn the top until everything matches, and the cube is solved. If one side has a bar, hold it in front. If there is none, hold the cube any way you like.'],
    cases: [
      { t: 'A bar in front', p: 'The two corners at the back change places.', ...from(SWAP, { ends: 'matched' }) },
      { t: 'No bar', p: 'Do it once from any side. Then there is a bar: hold it in front, and do it again.', setup: "F2 U' R U' R' U F2 U R U R'", alg: SWAP, ends: 'bar' }],
    tail: 'From the 3x3 lessons you may know the Ab perm. With the bar on the right it does the same job here, so you can keep using it.',
    slips: ["No bar appears after one round. The two layers are not both done. Check yellow on top and white at the bottom, then look at every side again.", "Everything matches except a turn of the top. Turn U until it does."],
    doit: [["practice:alg", "Practise the cases", "Do the last alg until it comes without reading."]] },

  { id: 'face', level: 'Ortega', title: 'A side instead of a layer', about: 'The first step gets much shorter when the neighbours do not have to fit.', text: [
    'Ortega is the usual second method for the 2x2. It solves the cube in three steps: one side, the opposite side, and then both layers at once. There are 12 cases, and you know some of them from the 3x3.',
    'The first step is one side in one colour. The colours around it do not have to match, because the last step puts them right. So almost every scramble has a side you can finish in four moves or fewer.',
    'Look at every colour, not only white. Often two corners are together already. Ask how the third gets next to them, and where the fourth can wait while you do that.'],
    cases: [
      { t: 'Three moves', p: 'Two corners join on the way, and the last turn completes the side. Look at the bottom afterwards.', setup: "z2 R U2 F2 U R' U' F U F2 U' F2", alg: "F2 U F' z", ends: 'side' },
      { t: 'Also three', p: 'A different colour. The side ends up on another face of the cube, so you turn the whole cube at the end.', setup: "z2 U2 R' U R2 F U' F U2 R' U F'", alg: 'U2 F R x', ends: 'side' }],
    doit: [["practice:side", "Find first sides", "Finish any one side on a new scramble."], ["solver", "See short first sides for your scramble", "Compare the sides it shows with yours."]] },
  { id: 'short', level: 'Ortega', title: 'Finding a short first side', about: 'What to look for, and how short it can be.', text: [
    'The app has counted every position of the 2x2. In 77 of 100 there is a side within three moves. Four moves are enough for all but a few, and five are always enough. So if your side takes seven moves, there was a shorter one.',
    'Start with what is there. Look for two corners of one colour that lie next to each other on a side, or for three on one side. Do this for all six colours, because the best start is often not white.',
    'Then ask how the missing corners get there without breaking what you have. Move the finished part out of the way, bring the missing corner to its place, and move the part back.',
    'When two ways are equally short, take the one with turns you can do without changing your grip.'],
    cases: [
      { t: 'Two pairs', p: 'Two green corners are together in front and two at the back. One turn sets up the first pair, and a half turn of the top joins them.', setup: "z2 F U R F2 R2 F U F2 R2 F' U2", alg: "F U2 x'", ends: 'side' },
      { t: 'Three of four', p: 'Three green corners are at the bottom. The first turn puts two of them on the right side, the second takes them to the back, and the third brings the other two.', setup: "z2 U R2 F R F' U2 F U' F U2 F'", alg: "F' R2 F z", ends: 'side' },
      { t: 'Only one pair', p: 'Two red corners are together on the right side. Even so, three moves are enough.', setup: "z2 R2 F' U2 F' R2 F R F2 R2 F2 R2", alg: "F2 R' F x2", ends: 'side' }],
    tail: 'A whole first layer, with the neighbours matching, costs about one move more. In 71 of 100 positions it takes four moves or fewer. This matters when you learn CLL.',
    doit: [["practice:side", "Find first sides", "Try for three moves or fewer."]] },
  { id: 'tops', level: 'Ortega', title: 'The seven tops', about: 'With one side done and held at the bottom, the top is one of seven.', text: [
    'Hold the finished side at the bottom. The top wants the opposite colour, which is yellow when white is at the bottom. In the pictures it is always yellow.',
    'First count the yellow corners on top: none, one or two. Then look at the others. Two of them looking the same way are headlights.',
    'These are the same seven shapes as on a 3x3 with a finished yellow cross. The algs may be shorter here, because no edges have to stay in place.'], list: 'top',
    tail: 'Learn the Sune and the Anti-Sune first, then U and T, and the last three after that.',
    doit: [["practice:top", "Name the top", "Say the shape before you read the alg."]] },
  { id: 'reading', level: 'Ortega', title: 'Reading the bars', about: 'Two sides of the cube are enough to know both layers.', text: [
    'Top and bottom are one colour now, but the corners in them may sit in the wrong place. Each layer is finished, has one bar, or has none. You read the two layers on their own.',
    'Look at the front and the right side, one layer at a time. Two bars mean that the layer is finished. If only one of the two sides shows a bar, that is the only one the layer has.',
    'If you see no bar, compare the colours. Opposite colours next to each other on both sides mean there is no bar at all. Opposite colours on only one of them mean that there is a bar, and it is on the side straight across from it.',
    'Opposite colours are green and blue, and red and orange, on a cube with white at the bottom.'], list: 'bars',
    doit: [['atlas:read-two', 'Read them with Atlas', 'The tops first, then the bars of both layers. About six minutes.'], ["practice:bars", "Practise reading the bars", "Look at two sides only."]] },
  { id: 'both', level: 'Ortega', title: 'Both layers at once', about: 'Five cases for the last step.', text: [
    'Turn the top until the two layers stand as the picture shows, then do the alg. A last turn of the top may be left over.',
    'Start with the first two. The one without any bar is three moves long, and the one with a bar in both layers is the most common.'], list: 'bars',
    tail: 'One layer is already finished in more than a quarter of solves, so learn the last two cases soon after.',
    doit: [["practice:alg", "Practise the cases", "Do each case of the both layers set."]] },
  { id: 'look', level: 'Ortega', title: 'See it before you start', about: 'Fifteen seconds to look, and the whole first step fits into them.', text: [
    'In a competition you may look at the cube for 15 seconds before the timer starts. Use them to plan the first side completely, so that you can do it without looking.',
    'After that, follow the two corners that are not part of the side yet. When you know where they end up, you can name the top before you start. It takes a while to learn. Begin with first sides of two or three moves.',
    'Here is one whole solve, step by step.'],
    cases: [
      { t: 'The side', p: 'Three moves and one side is done. It is on the right, so the whole cube is turned afterwards.', setup: upTo(0), alg: `${SOLVE.steps[0]} ${SOLVE.steps[1]}`, ends: 'side' },
      { t: 'The top', p: 'An Anti-Sune, after one turn of the top.', setup: upTo(2), alg: SOLVE.steps[2], ends: 'top' },
      { t: 'Both layers', p: 'Opposite colours everywhere, so no bar at all. Three moves, and a last turn of the top.', setup: upTo(3), alg: SOLVE.steps[3], ends: 'solved' }],
    tail: 'This is a good place to stay for a while. When the 12 cases come without thinking, the next step is a method with one alg instead of two.',
    doit: [["practice:next", "Practise naming the top", "Do the side in your head and say which top comes."]] },
  { id: 'flow', level: 'Ortega', title: 'No pause between the steps', about: 'The bottom layer can be read before you do the top.', text: [
    'After the first side you look for the top. Then you do the alg, stop, and look again for the bars. The second pause is not needed, because half of the answer is there from the start.',
    'The algs for the top leave the bottom layer as it is. A bar that is there before the alg is on the same side after it. So read the bottom layer first: finished, one bar or no bar.',
    'Then do the top alg slowly enough to watch the upper row. When it ends you only have to read one layer, and together the two give you the case.',
    'Go slower than you can at first. A slow alg without a stop is faster than a quick one with a pause after it.'],
    cases: [
      { t: 'The bar stays in front', p: 'Look at the lower row in front before you play it. The two equal colours are still there at the end. Now there is a bar above them too.', setup: `F2 U R2 U2 F2 U R2 ${undo("F R U R' U' F'")}`, alg: "F R U R' U' F'", ends: 'kept' },
      { t: 'No bar stays no bar', p: 'Opposite colours next to each other in the lower row, before and after.', setup: `R2 F2 R2 ${undo(ANTI)}`, alg: ANTI, ends: 'kept' }],
    tail: 'A few other algs in the library do change the bottom layer. Try yours once on a cube whose bottom layer is solved. It should still be solved at the end.',
    doit: [["practice:flow", "Practise both steps together", "Read the bottom layer before the top alg."]] },

  { id: 'cll', level: 'One alg after the first step', title: 'CLL', about: 'Solve the first layer, then everything else with one alg.', text: [
    'Ortega needs two algs after the first side. CLL needs one. The price is that the first layer has to be right, with its neighbours matching, and that there are 40 cases.',
    'You know the first half of every case already. There are the same seven shapes on top, and each of them comes in six kinds, or four for the H. Look at the shape first. Then compare a few colours to see which kind it is.',
    'The library shows every shape from one fixed side, and says what only this one has. Learn a shape as a group, so that you see its six kinds next to each other.',
    'You can mix. When you know the case, use its alg. When you do not, do the top and then both layers, as before.'],
    cases: [
      { t: 'A Sune that solves everything', p: 'One of the six Sunes. The alg you know finishes the whole cube.', setup: "R U2 R' U' R U' R'", alg: "R U R' U R U2 R'", ends: 'solved' },
      { t: 'The same shape, another kind', p: 'The yellow stickers look the same, but the colours next to them do not. With the plain Sune, two corners would stay wrong. This alg finishes it.', setup: "R' F R F' R U R'", alg: "R U' R' F R' F' R", ends: 'solved' }],
    doit: [["library:cll", "Open the 40 cases", "Learn one shape at a time."], ["practice:name", "Practise the kinds", "Say the kind before you turn."]] },
  { id: 'angles', level: 'One alg after the first step', title: 'The same case from another side', about: 'Know the case where it lies, then turn the top.', text: [
    'The library shows every case from one side. In a solve it lies any way it likes, and turning the top until it looks right costs time.',
    'The shape is easy from everywhere, because you know it from Ortega. For the kind you compare a few colours, and which ones you can see depends on the side you look from. So learn a second and a third pair of stickers for the cases you meet often.',
    'Work in this order. First name the shape. Then find the corner that the picture starts from, for example the yellow one of a Sune. Then compare the colours the clue names. Only now turn the top, and go straight on with the alg.',
    'The panel of every case has its clue from all four sides.'],
    cases: [
      { t: 'As in the library', p: 'The yellow corner is at the front left, and the alg starts right away.', setup: undo(SUNE), alg: SUNE, ends: 'solved' },
      { t: 'The same case, turned', p: 'Now the yellow corner is at the back left. One turn of the top brings it to the front left.', setup: `${undo(SUNE)} U`, alg: `U' ${SUNE}`, ends: 'solved' }],
    tail: 'The H looks the same from two sides, so there you have to check the colours before you choose the turn.',
    doit: [["practice:name", "Practise the kinds from every side", "The top may be turned. Read the colours first."]] },
  { id: 'auf', level: 'One alg after the first step', title: 'The last turn', about: 'Know the final turn of the top before the alg begins.', text: [
    'After a CLL alg the top often needs one more turn. If you look for it only at the end, you stop just before the finish.',
    'An alg always moves the corners in the same way. With the Sune, the corner at the front right ends up at the back left, every time. So choose one corner for each alg and remember where it goes.',
    'Before you start, see where that corner belongs. Its two side colours are the same as those of the corner below its home. Compare that with where the alg takes it, and you know the last turn.'],
    cases: [
      { t: 'No turn is left', p: 'The corner at the front right belongs at the back left. The Sune takes it there, and the cube is solved.', setup: undo(SUNE), alg: SUNE, ends: 'solved' },
      { t: 'A half turn is left', p: 'The same alg, but here the corner at the front right is above its own place already. The alg takes it to the back left, so U2 brings it home.', setup: undo(`${SUNE} U2`), alg: `${SUNE} U2`, ends: 'solved' }],
    tail: 'This works for the last step of Ortega too, and for PLL on the 3x3.',
    doit: [["practice:turn", "Say the last turn", "Say it before you start the alg."]] },
  { id: 'eg', level: 'One alg after the first step', title: 'EG-1 and EG-2', about: 'One alg, even when the first side has the wrong neighbours.', text: [
    'EG is CLL for any first side. The side only has to be one colour, as in Ortega, and one alg solves the rest.',
    'It depends on the layer of that side. When its neighbours match, it is CLL. With a single bar it is EG-1, and with no bar it is EG-2. Each set has 40 cases.',
    'The tops are the same 40 in all three sets, so you never have to learn to see them again. Every case in the library shows you the two others with the same top.',
    'For EG-1, look where the bar is before you start. The library shows it in the picture and says it in words.'], tail: 'Learn EG-1 before EG-2. After a random first side, a single bar is four times as common as no bar.',
    doit: [["library:eg1", "Open EG-1", "Learn a few cases for each top."], ["practice:alg", "Practise the cases", "Do them until the moves come without reading."]] },
  { id: 'cancel', level: 'One alg after the first step', title: 'Going straight into the alg', about: 'When the first step ends as the alg begins, turns disappear.', text: [
    'When you know the case before the first step is over, you can join the two. If the first step ends with a turn of the right side and the alg starts with one, they become one turn, or none.',
    'Two turns that undo each other, such as R\' and R, both go. Then look at what meets now, because it can happen again.',
    'It only works when no turn of the top is needed in between. If there is one, see if the last corner can go in from the front instead of the right, or if the case has another alg that starts differently.'],
    cases: [
      { t: 'Ten moves become seven', p: `The layer ends with R U2 R', and then comes the Sune, ${SUNE}. The R' and the R go, and U2 and U become U'.`, setup: undo(`R U2 R' ${SUNE}`), alg: "R U' R' U R U2 R'", ends: 'solved' },
      { t: 'Two turns become one', p: "The layer ends with F' U' F, and the alg is F R U R' U' F'. In the middle, F and F are F2.", setup: undo("F' U' F F R U R' U' F'"), alg: "F' U' F2 R U R' U' F'", ends: 'solved' }],
    doit: [["practice:cancel", "Practise joining them", "Leave out every turn that cancels."]] },
  { id: 'onelook', level: 'One alg after the first step', title: 'The whole solve in one look', about: 'Choose the first side by what comes after it.', text: [
    'The fastest solvers plan the first side and also see the case that follows, all before the timer starts. Then the solve is one long alg.',
    'Get there in steps. First plan the side so well that you can do it with your eyes closed. Then follow one of the corners that end up on top. Then two of them, and work out the shape.',
    'Most scrambles have several short first sides. With time to look, compare two and take the one that leaves a case you like.'],
    doit: [["solver", "See the short sides of a scramble", "Read the case each side leaves."]] },
  { id: 'tcll', level: 'One alg after the first step', title: 'TCLL: a twisted corner', about: 'The layer fits, but one corner is turned in its place. One alg still solves everything.', text: [
    'Sometimes all four white corners are in the right places, but one of them shows white on a side. CLL does not fit, because the first side is not finished. TCLL has an alg that turns that corner and solves the top at the same time.',
    'Hold the twisted corner at the bottom, front right. Then look where its white is. When it faces the front, the corner is twisted clockwise, and the case is TCLL+. When it faces the right side, it is twisted anticlockwise, and the case is TCLL-.',
    'The top can never be all yellow here, because the twist of one corner has to be made up by the others. There are eight patterns of yellow: three on top, two side by side, two across, one on top in three ways, the pinwheel, and three turned alike.',
    'To see the case, take it in this order: where the white of the twisted corner faces, then the pattern of yellow, then the two or three stickers that the clue names, those in front first.',
    'It is worth learning late. Learn CLL and EG first: together with TCLL+ and TCLL- there are 86 more cases. It helps when the first layer with a twisted corner is much quicker to build than any finished side. No alg of the app needs more than 10 moves at its shortest.'],
    cases: [
      { t: 'TCLL+: white to the front', p: 'The bottom front right corner shows white in front. Turn the top twice, then play the alg.', setup: "U R' F U' R U F2 R2 U' R'", alg: "U2 R' U2 R U2 R' U R2 U' R2 U'", ends: 'solved' },
      { t: 'TCLL-: white to the right', p: 'The bottom front right corner shows white on the right side. The alg starts right away.', setup: "U R' U F' R' F2 U2 R F R'", alg: "R2 U R2 U' R U2 R' U2 R U'", ends: 'solved' }], tail: 'The finder under "From your cube" names a TCLL position too.',
    doit: [["library:tcllp", "Open the TCLL+ cases", "Start with the tops you know."]] },
];
