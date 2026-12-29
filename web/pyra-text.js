// Pyraminx: what each lesson says and shows. No page code here: tests/test_pyra_web.py runs every example on the simulator.
export const undo = alg => alg.split(' ').filter(Boolean).reverse().map(m => m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const from = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
export const RIGHT = "R U' R'", LEFT = "L' U L", ONE = "R' U' L' U L R";
/** One scramble, solved in three ways. Yellow at the bottom, green in front. */
export const SCRAMBLE = "L' U' B R L' B U' B U R' U";
export const WAYS = { layer: ["B' L' B", `U ${RIGHT}`, "R' L' U' L U R"], v: ["B' L' B", "U L' U L R U' R' U'"], top: ["R' B L", "y' B U' L' U' R U'", "y L' R L' U L U' L R'"] };
const step = (way, i) => ({ setup: [SCRAMBLE, ...WAYS[way].slice(0, i)].join(' '), alg: WAYS[way][i] });

// `cases`: a puzzle and moves, with `ends`: what is true afterwards. `list`: the cases of the app shown below the text.
export const LESSONS = [
  { id: 'pieces', level: 'Your first solve', title: 'Tips, corners and edges', about: 'What the Pyraminx is made of, and why it is easier than it looks.', text: [
    'A Pyraminx has four sides and four colours. Its pieces come in three kinds. The four tips are the small ends. Under every tip sits a corner with three colours. Between the corners sit six edges with two colours each.',
    'A corner never leaves its place, it only turns there. So the corners tell you which colour belongs where, just as the centres of a 3x3 do. A tip turns on its own and never touches another piece.',
    'That leaves the edges. Only the six edges really travel, and that is why this puzzle has fewer than a million positions when you do not count the tips. The app knows all of them: none takes more than 11 moves.'],
    cases: [{ t: 'The tips first', p: 'Turn each tip until its three colours match the corner below it. This takes one turn for each at most, and nothing you do later will spoil it.', ...from("u l' b", { ends: 'solved' }) }] },
  { id: 'moves', level: 'Your first solve', title: 'How moves are written', about: 'Four letters, a mark, and small letters for the tips.', text: [
    'Hold it with one side flat at the bottom and one side facing you. U is the corner at the top, L the one at the left, R the one at the right and B the one at the back. A letter means: turn this corner together with its tip and the three edges around it, clockwise as you look straight at that corner.',
    'A mark behind the letter, as in R\', means the other direction. There are no half turns: three turns bring a corner around once, so two turns one way are the same as one turn the other way.',
    'Small letters, u l r b, turn only the tip. The letter y turns the whole puzzle to the side, in the direction of U, and changes nothing on it.'],
    cases: [{ t: 'The four corners, one after the other', p: 'Go through it slowly with the button for one move, and do the same on your own.', setup: '', alg: "U U' L L' R R' B B'", ends: 'solved' }] },
  { id: 'corners', level: 'Your first solve', title: 'The corners of one side', about: 'Choose a colour, and turn three corners.', text: [
    'We build the yellow side first. Look for the corner that has no yellow on it and hold it at the top. The other three have yellow, and they are already in the right places.',
    'Turn each of the three until its yellow looks down. One turn each is enough, in one direction or the other. Now the yellow side has its three corners, and the sides around it show which edges belong between them.'],
    cases: [{ t: 'Three corners, one turn each', p: 'Each corner is turned the short way.', ...from("L' R B'", { ends: 'corners' }) }],
    tail: 'Any colour will do. The lessons use yellow at the bottom and green in front, so that your puzzle and the pictures look the same.' },
  { id: 'edge', level: 'Your first solve', title: 'The three edges of the side', about: 'Two ways in, each of them three moves.', text: [
    'Now the edges with yellow. Find one at the top and look at its other colour. Turn the top until that colour is next to the corners of the same colour, and hold the place where the edge belongs in front of you.',
    'The edge goes in from the side that lets yellow come down to the bottom. Open the way with one corner, bring the edge over with the top, and close it again. The rest of the yellow side stays as it was.'],
    cases: [
      { t: 'From the top left', p: 'Yellow is on the left side, the other colour looks at you.', setup: undo(RIGHT), alg: RIGHT, ends: 'layer' },
      { t: 'From the top right', p: 'The same thing in the mirror. Yellow is on the right side.', setup: undo(LEFT), alg: LEFT, ends: 'layer' },
      { t: 'In its place, but the wrong way round', p: 'Bring it out with one way and put it in with the other.', setup: "R U R' U L' U' L", alg: `${LEFT} U' ${RIGHT}`, ends: 'layer' }],
    link: ['practice:layer', 'Practise first layers'],
    tail: 'If a yellow edge sits in the wrong place of the layer, put any other edge in there. That brings it to the top.' },
  { id: 'last', level: 'Your first solve', title: 'The last three edges with one alg', about: 'Six moves, at most four times.', text: [
    'The yellow side is done. Only the three edges at the top are left. Look at the top corner and the edge on each side of it: where both have the same colour, call it a bar.',
    'Count the sides with a bar. If two sides have one, turn the puzzle until the side without a bar is on your left. If there is no bar anywhere, hold it as you like. Do the alg, and look again.',
    'You need it four times at most. In the end the top corner may need one more turn, and the Pyraminx is solved.'],
    cases: [
      { t: 'Bars in front and on the right', p: 'In both of them the edge is to the left of the corner. This is the good case: one time is enough.', ...from(ONE, { ends: 'solved' }) },
      { t: 'No bar at all', p: 'From here this alg is needed twice.', setup: "R' U R U R' U R", alg: ONE, ends: 'bars' }],
    link: ['practice:alg', 'Practise with a scramble'] },
  { id: 'five', level: 'Fewer moves', title: 'Five algs for the last three edges', about: 'One alg for each case, so one look is enough.', text: [
    'After a finished layer there are 12 possible ends: solved, or one of these five cases. Three of them come up three times as often as the other two.',
    'Read the bars again. Bars to the left of the corner on two sides, bars to the right of the corner on two sides, or one bar on each side of a finished edge: that is Lefty Bars, Righty Bars and 2 Flip. Without any bar the three edges go around, and it is Sune or Anti-Sune.'],
    list: 'l3e', link: ['practice:name', 'Practise naming them'] },
  { id: 'v', level: 'Fewer moves', title: 'Leave one edge out', about: 'The V: a layer in which one edge is missing.', text: [
    'You can stop before the layer is finished. A V is a layer with all three corners and two of its edges. The third edge gets solved together with the last three, so you do not spend moves on it.',
    'It is a short start. If you take the best of the four colours, nine of ten scrambles have a V in four moves or fewer, and five are practically always enough. A whole layer takes one or two moves more.',
    'You do not need to find the shortest one. Begin by choosing two edges that belong to the same corner of a layer, bring them together, and fit the corners last.'],
    cases: [{ t: 'A V in three moves', p: 'After it, the open place is in front.', ...step('v', 0), ends: 'v' }],
    link: ['practice:v', 'Practise finding a V'] },
  { id: 'four', level: 'Fewer moves', title: 'The last four edges', about: 'L4E: one alg after the V.', text: [
    'With a V done, four edges are left: the open one in the layer and the three at the top. There are 96 ways they can lie. Once you turn the top as you like, 35 cases remain, and five of them are the ones you know already.',
    'The algs are short, about six moves on average. The best V and one alg come to about ten moves and two looks. A finished layer and the last three edges take a move or two more, and a third look.',
    'You can begin before you know all of them. When you see a case you have learned, use it. When you do not, put the last edge in as before.'],
    cases: [{ t: 'The same solve goes on', p: 'One turn of the top, then six moves, and the top corner goes back.', ...step('v', 1), ends: 'solved' }],
    link: ['plan', 'Open the study plan'] },
  { id: 'yellow', level: 'Fewer moves', title: 'Find the yellow edge first', about: 'How to tell the 35 cases apart without looking everywhere.', text: [
    'Hold the open place in front. The edge that belongs there is the only one with yellow that is not in the layer yet. Where is it? This one question sorts all the cases.',
    'In three of four solves it is somewhere at the top. Turn the top until its yellow looks at you. Now it is either at the top right or at the top left. Each side has 12 cases, and every case on one side is the mirror image of one on the other.',
    'If it is in its place already, it is either right, and you have one of the five cases of the last three edges, or it is flipped. There are six cases with a flipped yellow edge.',
    'After that you only look at the front and the right side, and compare the other edges with the top corner. An edge at the top with the same colour as the top corner beside it makes a bar. If the bottom edge in front has the colour of the top corner, that is a bar pointing down. The edge at the front right can match the corner on both sides, and that is a block. Everything else shows one of the two other colours of the top corner.',
    'You never have to look at the back. The front and the right side are enough for every case, and the library tells you what to look for.'],
    link: ['practice:name', 'Practise naming the cases'],
    tail: 'To mirror an alg, swap R and L, and turn everything the other way: R\' L R L\' becomes L R\' L\' R.' },
  { id: 'families', level: 'Fewer moves', title: 'Algs that belong together', about: 'Six groups, and what their algs are made of.', text: [
    'Learn the short ones first. In the first group one edge is right already and three change places. Righty and Lefty are the ways into a layer that you know, Sexy and Left Sexy turn the top the other way, and Sledge and Hedge use only the two lower corners.',
    'Most of the longer algs are made of these. Good Niky is one way in from the right and one from the left. Super Sledge is a way in from the right with a sledge after it. If you see the parts, there is much less to remember.'],
    cases: [
      { t: 'Sledge', p: 'Four moves without turning the top.', ...from("R' L R L'", { ends: 'solved' }) },
      { t: 'Good Niky', p: 'In from the right, then in from the left.', ...from("R U' R' L' U L", { ends: 'solved' }) },
      { t: 'Super Sledge', p: 'In from the right, then a sledge. Where the first ends with R\' and the second begins with R\', the two become one R.', ...from("R U' R L R L'", { ends: 'solved' }) }],
    link: ['library:l4e', 'See all of them'] },
  { id: 'look', level: 'Before you start', title: 'What to do with 15 seconds', about: 'Plan the whole V, and one thing more.', text: [
    'In a competition you may look at the puzzle for 15 seconds. The V is short enough to plan all of it. Start with the edges, not with the corners: a corner takes one turn whenever you like, but two edges that already lie well save you the most.',
    'Then ask for one thing more: where does the last edge of the layer go while you do these moves? Follow only that one edge. If you know whether it lands at the top or in its place, you know which half of the cases to expect.',
    'Do this slowly at first and without the clock. Say your V aloud, close your eyes, do the moves, and look whether you were right.'],
    link: ['practice:next', 'Practise following the last edge'] },
  { id: 'turn', level: 'Before you start', title: 'The last turn is no surprise', about: 'Count the turns of the top before you do them.', text: [
    'Many solves end with a turn of the top. You can know it before you start the alg, because only U moves the top corner. No other move touches it.',
    'So look at the top corner first: does it fit the layer, or is it one turn away? Then count the U turns in the alg, with those that go back taken off. Both together tell you what is left. Three in the same direction are a full circle and count as nothing.'],
    cases: [
      { t: 'No turn of the top at all', p: 'The top corner fits before the sledge, so it fits after it.', ...from("R' L R L'", { ends: 'solved' }) },
      { t: 'Three turns the same way', p: 'A full circle. The corner is back where it began.', ...from("R U R' U R U R'", { ends: 'solved' }) },
      { t: 'One turn too many', p: 'The top corner fits at the start and the alg turns it once, so one turn back is left over.', setup: "U R U' R'", alg: "R U R' U'", ends: 'solved' }],
    link: ['practice:turn', 'Practise the last turn'] },
  { id: 'one', level: 'Before you start', title: 'Knowing the case before you begin', about: 'What the fastest solvers aim for, one step at a time.', text: [
    'A Pyraminx solve is so short that the pause after the V can take as long as the turning. The goal is to have no pause at all: the V and the case after it, both known when you put your hands on the timer.',
    'You get there in steps. First follow the last edge of the layer. Then also follow one edge of the top, so that you know whether there will be a bar. The third edge follows from the others, as only one of the few remaining cases fits.',
    'Choose the V that makes this easy, not only the shortest. A V of four moves whose end you can see beats one of three moves that leaves you guessing. And if there are two good ones, take the one with the case you like.'],
    link: ['solver', 'Compare the starts on a scramble'] },
  { id: 'top', level: 'Another way', title: 'Beginning with the top', about: 'Three edges around one corner, then the rest below.', text: [
    'You can also begin at the other end. Choose a corner and put its three edges around it. That takes four moves or fewer in more than nine of ten scrambles, and you can plan all of it.',
    'Then the three lower corners. They may be turned, and there are 10 cases. You read them from the yellow stickers alone. At last the three edges at the bottom, with five cases, of which two have only four moves.',
    'This way has only 15 cases in total and is easy to read. It takes more moves than a V with one alg. Some people solve very fast with it, because there is hardly anything to think about.'],
    cases: [
      { t: 'The top', p: 'The same scramble as before. Three edges around the top corner.', ...step('top', 0), ends: 'top' },
      { t: 'The corners', p: 'All three are turned. After this alg yellow looks down everywhere, and the top is still done.', ...step('top', 1), ends: 'corners' },
      { t: 'The bottom edges', p: 'One edge is right, two are flipped.', ...step('top', 2), ends: 'solved' }],
    link: ['library:turn', 'See the 10 cases'] },
  { id: 'ways', level: 'Another way', title: 'One scramble, three ways', about: 'Compare what each way costs.', text: [
    'Do this scramble with yellow at the bottom and green in front, and solve it in each of the three ways. Then do the same with scrambles of your own.',
    'Moves are not everything. What counts is how many times you have to stop and look, and how well the algs lie in your hands. But if two ways cost you the same number of looks, the shorter one is better.'],
    cases: [
      { t: 'A layer, then the last three edges', p: 'Three looks: the V, the last edge, the last case.', setup: SCRAMBLE, alg: WAYS.layer.join(' '), ends: 'solved' },
      { t: 'A V, then the last four edges', p: 'Two looks.', setup: SCRAMBLE, alg: WAYS.v.join(' '), ends: 'solved' },
      { t: 'The top first', p: 'Three looks. The letter y turns the whole puzzle.', setup: SCRAMBLE, alg: WAYS.top.join(' '), ends: 'solved' }],
    link: ['solver', 'Open the solver'] },
  { id: 'extra', level: 'Extra sets', title: 'A flipped edge in the V', about: 'One more set, for a V edge that sits the wrong way round.', text: [
    'The last four edges expect a whole V. Sometimes one bottom edge of it is in its place but flipped. Hold the puzzle so that the other side of the V is right on the left: the flipped edge is then at the bottom of the right side.',
    'If the front bottom edge happens to be solved, two bottom edges are right. That is a V again, and one of the cases of the last four edges. The Flipped V edge set is for all the other times: 30 cases of 6 to 9 moves, about 7 on average, that finish the puzzle in one alg.',
    'It is worth it only after you know the last four edges well. Then you no longer have to stop and repair the V.',
    'To see the case, check that the bottom edge on the right side shows yellow. Then read the front and the right side against the top corner, as for the last four edges.'],
    cases: [
      { t: 'The flipped edge', p: 'On the right side the bottom edge shows yellow.', setup: "B R' L U B' R L' U'", alg: "y U B L' R U' B' L R'", ends: 'solved' }],
    link: ['plan', 'Open the study plan'] },
];
