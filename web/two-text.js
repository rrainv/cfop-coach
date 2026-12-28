// 2x2: what each lesson says and shows. No page code here: tests/test_two.py runs every example on the simulator.
export const undo = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
export const INSERT = "R U R' U'", ANTI = "R U2 R' U' R U' R'", SWAP = "R' U R' F2 R F' R' F2 R2";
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
    link: ['guide:moves', 'How moves are written'] },
  { id: 'layer', level: 'Your first solve', title: 'The first layer', about: 'Four white corners that fit next to each other.', text: [
    'Put any white corner at the bottom, with white underneath. It is finished, and it tells you which colours go next to it: the corner beside it has white and one of the same side colours.',
    'Turn the whole cube so that the empty place is at the bottom, front and right. Bring the corner that belongs there above it, to the top, front and right. Then look where its white sticker is.',
    'The layer is right when the bottom is white and every side has two equal colours in its lower row.'],
    cases: [
      { t: 'White looks to the right', p: 'Four moves. You will need them all the time, so do them until your hand knows them.', ...from(INSERT, { ends: 'layer' }) },
      { t: 'White looks to the front', p: 'The same four moves backwards.', setup: INSERT, alg: undo(INSERT), ends: 'layer' },
      { t: 'White is on top', p: 'The four moves three times. Longer than it has to be, but there is nothing new to learn.', ...from(times(INSERT, 3), { ends: 'layer' }) }],
    tail: 'A white corner that sits in the bottom layer the wrong way round comes up with the same four moves. Then it is one of the three above.' },
  { id: 'top', level: 'Your first solve', title: 'Yellow on top', about: 'One alg, the Anti-Sune, up to four times.', text: [
    'White is at the bottom and stays there. Now all four corners on top should show yellow upwards. Where they sit does not matter yet.',
    'Count the yellow corners on top. With one, turn the top until it is at the back right. With none or two, turn the top until the back right corner shows yellow on the right side. Then do the Anti-Sune, and look again.'],
    cases: [
      { t: 'The last round', p: 'One yellow corner at the back right, and the front left corner shows yellow in front. This round finishes the top.', ...from(ANTI, { ends: 'top' }) },
      { t: 'Two yellow corners', p: 'The back right corner shows yellow on the right side. One round leaves one yellow corner.', setup: `${undo(ANTI)} ${undo(ANTI)} ${undo(ANTI)} U2`, alg: ANTI, ends: 'one' },
      { t: 'No yellow corner', p: 'The same look at the back right corner. One round leaves two yellow corners. This is the longest start, with four rounds in all.', setup: "R2 U2 R' U2 R2 U", alg: ANTI, ends: 'two' }],
    tail: 'With one yellow corner it takes one or two rounds, with two of them three, and with none four. The bottom looks broken in the middle of the alg. It comes back with the last move.' },
  { id: 'last', level: 'Your first solve', title: 'The last corners', about: 'Look for two equal colours next to each other. One alg.', text: [
    'Both big sides are done. Look at the upper row of the four sides. Two equal colours next to each other are called a bar.',
    'If every side has a bar, turn the top until everything matches, and the cube is solved. If one side has a bar, hold it in front. If there is none, hold the cube any way you like.'],
    cases: [
      { t: 'A bar in front', p: 'The two corners at the back change places.', ...from(SWAP, { ends: 'matched' }) },
      { t: 'No bar', p: 'Do it once from any side. Then there is a bar: hold it in front, and do it again.', setup: "F2 U' R U' R' U F2 U R U R'", alg: SWAP, ends: 'bar' }],
    tail: 'From the 3x3 lessons you may know the Ab perm. With the bar on the right it does the same job here, so you can keep using it.' },

  { id: 'face', level: 'Ortega', title: 'A side instead of a layer', about: 'The first step gets much shorter when the neighbours do not have to fit.', text: [
    'Ortega is the usual second method for the 2x2. It solves the cube in three steps: one side, the opposite side, and then both layers at once. There are 12 cases, and you know some of them from the 3x3.',
    'The first step is one side in one colour. The colours around it do not have to match, because the last step puts them right. So almost every scramble has a side you can finish in four moves or fewer.',
    'Look at every colour, not only white. Often two corners are together already. Ask how the third gets next to them, and where the fourth can wait while you do that.'],
    cases: [
      { t: 'Three moves', p: 'Two corners join on the way, and the last turn completes the side. Look at the bottom afterwards.', setup: "z2 R U2 F2 U R' U' F U F2 U' F2", alg: "F2 U F' z", ends: 'side' },
      { t: 'Also three', p: 'A different colour. The side ends up on another face of the cube, so you turn the whole cube at the end.', setup: "z2 U2 R' U R2 F U' F U2 R' U F'", alg: 'U2 F R x', ends: 'side' }],
    link: ['solver', 'See short first sides for your own scramble'] },
  { id: 'tops', level: 'Ortega', title: 'The seven tops', about: 'With one side done and held at the bottom, the top is one of seven.', text: [
    'Hold the finished side at the bottom. The top wants the opposite colour, which is yellow when white is at the bottom. In the pictures it is always yellow.',
    'First count the yellow corners on top: none, one or two. Then look at the others. Two of them looking the same way are headlights.',
    'These are the same seven shapes as on a 3x3 with a finished yellow cross. The algs may be shorter here, because no edges have to stay in place.'], list: 'top',
    tail: 'Learn the Sune and the Anti-Sune first, then U and T, and the last three after that.' },
  { id: 'reading', level: 'Ortega', title: 'Reading the bars', about: 'Two sides of the cube are enough to know both layers.', text: [
    'Top and bottom are one colour now, but the corners in them may sit in the wrong place. Each layer is finished, has one bar, or has none. You read the two layers on their own.',
    'Look at the front and the right side, one layer at a time. Two bars mean that the layer is finished. One bar means that it has a single bar.',
    'If you see no bar, compare the colours. Opposite colours next to each other on both sides mean there is no bar at all. Opposite colours on only one of them mean that there is a bar, and it is on the side straight across from it.',
    'Opposite colours are green and blue, and red and orange, on a cube with white at the bottom.'], list: 'bars',
    link: ['practice:bars', 'Practise reading the bars'] },
  { id: 'both', level: 'Ortega', title: 'Both layers at once', about: 'Five cases for the last step.', text: [
    'Turn the top until the two layers stand as the picture shows, then do the alg. A last turn of the top may be left over.',
    'Start with the first two. The one without any bar is three moves long, and the one with a bar in both layers is the most common.'], list: 'bars',
    tail: 'A finished layer is rare after a random first side, so the last two cases can wait.' },
  { id: 'look', level: 'Ortega', title: 'See it before you start', about: 'Fifteen seconds to look, and the whole first step fits into them.', text: [
    'In a competition you may look at the cube for 15 seconds before the timer starts. Use them to plan the first side completely, so that you can do it without looking.',
    'After that, follow the two corners that are not part of the side yet. When you know where they end up, you can name the top before you start. It takes a while to learn. Begin with first sides of two or three moves.',
    'Here is one whole solve, step by step.'],
    cases: [
      { t: 'The side', p: 'Three moves and one side is done. It is on the right, so the whole cube is turned afterwards.', setup: upTo(0), alg: `${SOLVE.steps[0]} ${SOLVE.steps[1]}`, ends: 'side' },
      { t: 'The top', p: 'An Anti-Sune, after one turn of the top.', setup: upTo(2), alg: SOLVE.steps[2], ends: 'top' },
      { t: 'Both layers', p: 'Opposite colours everywhere, so no bar at all. Three moves, and a last turn of the top.', setup: upTo(3), alg: SOLVE.steps[3], ends: 'solved' }],
    tail: 'This is a good place to stay for a while. When the 12 cases come without thinking, the next step is a method with one alg instead of two.' },

  { id: 'cll', level: 'One alg after the first step', title: 'CLL', about: 'Solve the first layer, then everything else with one alg.', text: [
    'Ortega needs two algs after the first side. CLL needs one. The price is that the first layer has to be right, with its neighbours matching, and that there are 40 cases.',
    'You know the first half of every case already. There are the same seven shapes on top, and each of them comes in six kinds, or four for the H. Look at the shape first. Then compare a few colours to see which kind it is.',
    'The library shows every shape from one fixed side, and says what only this one has. Learn a shape as a group, so that you see its six kinds next to each other.',
    'You can mix. When you know the case, use its alg. When you do not, do the top and then both layers, as before.'],
    cases: [
      { t: 'A Sune that solves everything', p: 'One of the six Sunes. The alg you know finishes the whole cube.', setup: "R U2 R' U' R U' R'", alg: "R U R' U R U2 R'", ends: 'solved' },
      { t: 'The same shape, another kind', p: 'The yellow stickers look the same, but the colours next to them do not. With the plain Sune, two corners would stay wrong. This alg finishes it.', setup: "R' F R F' R U R'", alg: "R U' R' F R' F' R", ends: 'solved' }],
    link: ['library:cll', 'Open the 40 cases'] },
  { id: 'eg', level: 'One alg after the first step', title: 'EG-1 and EG-2', about: 'One alg, even when the first side has the wrong neighbours.', text: [
    'EG is CLL for any first side. The side only has to be one colour, as in Ortega, and one alg solves the rest.',
    'It depends on the layer of that side. When its neighbours match, it is CLL. With a single bar it is EG-1, and with no bar it is EG-2. Each set has 40 cases.',
    'The tops are the same 40 in all three sets, so you never have to learn to see them again. Every case in the library shows you the two others with the same top.',
    'For EG-1, look where the bar is before you start. The library shows it in the picture and says it in words.'],
    link: ['library:eg1', 'Open EG-1'], tail: 'Learn EG-1 before EG-2. After a random first side, a single bar is four times as common as no bar.' },
  { id: 'onelook', level: 'One alg after the first step', title: 'The whole solve in one look', about: 'Choose the first side by what comes after it.', text: [
    'The fastest solvers plan the first side and also see the case that follows, all before the timer starts. Then the solve is one long alg.',
    'Get there in steps. First plan the side so well that you can do it with your eyes closed. Then follow one of the corners that end up on top. Then two of them, and work out the shape.',
    'Most scrambles have several short first sides. With time to look, compare two and take the one that leaves a case you like.'],
    link: ['solver', 'See the short sides of a scramble, and the case each one leaves'] },
];
