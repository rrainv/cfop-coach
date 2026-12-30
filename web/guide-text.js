// What the guides say and show. No page code here: tests/test_guides.py runs every claim on the simulator.
// A step has: t (title), p (text), and for the cube: setup, alg, note. `leaves` is what the alg must achieve.
// The first solve is a course of its own: route-text.js.
const undo = alg => alg.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const from = (alg, rest) => ({ setup: undo(alg), alg, ...rest });
const solve = (scramble, steps) => { let so = scramble; return steps.map(s => { if (!s.alg) return s; const step = { ...s, setup: so }; so += ` ${s.alg}`; return step; }); };
/** The solve of the two pages at the end of the course: the scramble of the example solve with only R, U and L. */
export const SOLVE = "U L2 B2 R' F' B2 R' L' F' B2 U2 L2 D F2 L D R' U2 F' B2", SOLVE_CROSS = "D L' D' L' F' R'";
export const GUIDES = [
  { id: 'moves', title: 'How moves are written', about: 'Letters, and what your hands do. Five minutes.', steps: [
    { t: 'A letter turns one side', p: 'R is the right side, a quarter turn clockwise as if you were looking straight at it. Press Play, and drag the cube to look around it.', alg: 'R' },
    { t: 'A mark turns it back', p: "R' (say \"R prime\") is the same side the other way. After R and R' you are where you started.", alg: "R R'" },
    { t: 'A 2 turns it twice', p: 'R2 is a half turn. The direction makes no difference.', alg: 'R2' },
    { t: 'The other sides', p: 'U is up, F is front, L is left, D is down and B is back. Clockwise always means as seen from outside that side, which is why L goes the opposite way to R.', alg: 'U F L D B' },
    { t: 'Small letters take two layers', p: 'r is the right side together with the middle. Algs for OLL use this a lot.', alg: "r U r'" },
    { t: 'M is only the middle', p: 'M turns the layer between left and right, in the direction L goes.', alg: "M' U2 M" },
    { t: 'x, y and z turn the whole cube', p: 'Nothing gets mixed; you just hold it differently.', alg: "x x' y y'" },
    { t: 'Your first trigger', p: "R U R' U' is the most useful four moves in cubing. Do it six times on a solved cube and it is solved again. Do it until you no longer think about the letters.", alg: "R U R' U' R U R' U' R U R' U' R U R' U' R U R' U' R U R' U'", leaves: 'solved' },
  ] },
  { id: 'two-look', title: '2-look last layer', about: 'Ten algs for the top colour and six for the rest. They finish every cube.', steps: [] },
  { id: 'reading', title: 'Recognising every OLL', about: 'Two questions settle most lookalikes, from any angle. Then the shapes, one by one.', steps: [] },
  { id: 'reading-pll', title: 'Recognising PLL', about: 'Headlights, bars and blocks on the front and right sides narrow the 21 cases to a few.', steps: [] },
  { id: 'learn-alg', title: 'How to learn an alg', about: 'Cut it into triggers, repeat it slowly, then mix it with cases you know.', steps: [
    { t: 'Cut it into triggers', p: ["Read the alg and mark the groups your hands already do, such as R U R' U'.", "The T perm is three of them: R U R' U', then R' F R2 U' R', then U' R U R' F'.", 'Learn one group until it runs, then add the next. You remember three things, not fourteen letters.'], alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
    { t: 'Repeat it slowly', p: ['Do it slowly enough that you never stop inside a group.', 'Look at the cube after each group, not at the screen.', 'The T perm done twice leaves a solved cube solved, so you can repeat it without setting anything up.', 'Make it faster only when you can do it ten times without a mistake.'], alg: "R U R' U' R' F R2 U' R' U' R U R' F' R U R' U' R' F R2 U' R' U' R U R' F'", leaves: 'solved' },
    { t: 'Mix it with cases you know', p: ['An alg you only ever do on its own case feels known and is not.', 'Drill it together with two or three cases you already know, in random order, so that each time you have to see which one it is first.', 'When it comes out wrong, go back one step: slow, by groups.'] },
  ], doit: [['plan', 'Open the study plan', 'It gives you a few cases at a time and brings them back before you forget them.'], ['type', 'Type the alg', 'Say the alg for a case without the cube in your hands.']] },
  { id: 'on-the-way', title: 'What an alg does on the way', about: 'Every alg takes finished pieces out and brings them back. Knowing which ones helps you when your hands stop.', steps: [
    { t: 'One pair goes out and comes back', p: ['Play the Sune slowly and watch the green and orange pair at the front right.', "The first R lifts it out. The last R' puts it back. In between it travels with the top.", 'So for five moves your first two layers are open, and that is how it should be.'], ...from("R U R' U R U2 R'") },
    { t: 'Why the top changes', p: ['The top turns while the pair is out.', 'When the pair is back in its slot, the first two layers look as before, but the pieces of the top have new places.', "Compare it with R U R' U' and its way back, U R U' R'. There everything is undone, and nothing changes."], alg: "R U R' U' U R U' R'", leaves: 'solved' },
    { t: 'One side opens the door', p: ["In F R U R' U' F' the first move is F and the last one is F'.", 'F takes the front left pair out of its slot. The four moves in the middle work on the top, and F\' brings the pair home.', "The front right pair is moved as well. It is back in its place at the same moment, with F'.", "Whenever an alg starts with a move and ends with its opposite, look at it like this: door open, work, door shut."], ...from("F R U R' U' F'") },
    { t: 'Long algs have a place to rest', p: ["The T perm has fourteen moves, but after the first five, R U R' U' R', the front right pair is home again.", "The picture still looks open there, because the back right pair and one edge of the cross are out. The next R2 and R take care of them.", 'With the sixth move, F, the front left pair goes out, and it comes back with the last one.', 'So the alg has two halves. If you know where one ends, you can learn them one after the other.'], ...from("R U R' U' R' F R2 U' R' U' R U R' F'") },
    { t: 'When your hands stop', p: ['Look at the first two layers. In the T perm, look at the front left pair: if it is out, you are in the second half.', 'If you still know the next move, go on. If you do not, turn back the moves you remember, one by one, until the first two layers are whole.', 'Under What your alg does, each case in the library shows when a pair is out and with which move it comes back.'] },
  ], doit: [['thread', 'Pick up the thread', 'The cube stands in the middle of an alg you know. Say which move comes next.'], ['pll', 'Open the PLL cases', 'Pick a case you know and look at What your alg does.']] },
  { id: 'whole-solve', title: 'One whole solve, start to finish', about: 'One scramble from inspection to the last turn: what your hands do and where your eyes are.', scramble: SOLVE, steps: [
    { t: 'Inspection', p: ['Hands: they do not turn.', 'Eyes: find the four white edges, plan the cross, then look for the blue and red pair. It will be on top when the cross is done.'] },
    ...solve(SOLVE, [
      { t: 'The cross, six moves', alg: SOLVE_CROSS, p: ['Hands: do the six moves without stopping, at a speed you can keep.', 'Eyes: not on the cross, you planned it. Find the blue and red corner at the top back left and its edge at the top front.'] },
      { t: 'Blue and red', alg: "L U L'", p: ['Hands: three moves into the back left slot.', 'Eyes: on the blue and orange pair. Its corner is stuck at the front left and its edge is on the left of the top, and this insert leaves both where they are.'] },
      { t: 'Blue and orange', alg: "L' U L R' U2 R", p: ["Hands: L' U L brings the corner out, then R' U2 R puts the pair in at the back right.", 'Eyes: on the green pieces while your right hand finishes.'] },
      { t: 'Green and orange', alg: "R U2 R'", p: ['Hands: into the front right slot.', 'Eyes: on the green and red pair, which this insert does not move.'] },
      { t: 'Green and red', alg: "L' U2 L", p: ['Hands: into the front left slot. The first two layers are done.', 'Eyes: move to the top as the last L goes in.'] },
      { t: 'The yellow top, OLL 46', alg: "U R' U' R' F R F' U R", p: ['Hands: U to set the case up, then the alg in one go. If you do not know this case yet, use your two looks here. Your last layer will then look different from the pictures.', 'Eyes: on the top until you know the case. During the last moves, move them to the front and right sides.'] },
      { t: 'The last layer, the Ra perm', alg: "U' R U' R' U' R U R D R' U' R D' R' U2 R'", p: ["Hands: U' to set the case up, then the alg.", 'Eyes: after the U\', the front shows a block on the left and the right side shows nothing. Near the end of the alg, look at the front colour.'] },
      { t: 'The last turn', alg: "U'", p: ["Hands: one U'.", 'Eyes: the front shows orange, and orange belongs on the right, so the turn is U\'.'] },
    ])] },
  { id: 'look-ahead', title: 'Looking ahead', about: 'Keep your eyes one step in front of your hands, at every join of the solve.', scramble: SOLVE, steps: [
    ...solve(`${SOLVE} ${SOLVE_CROSS}`, [
      { t: 'From the cross to the first pair', alg: "L U L'", p: ['During inspection, or during the last cross moves, find one pair.', 'Here it is blue and red: corner at the top back left, edge at the top front.', 'Start the insert the moment the cross is done.'] },
      { t: 'From pair to pair', alg: "L' U L R' U2 R", p: ['Turn slower than you can while you watch the next pair.', 'The insert before did not move this pair, so you can start it at once.', "While R' U2 R goes in, look for the green pieces."] },
      { t: 'Turning without looking at your hands', alg: "R U2 R'", p: ['An insert you know by feel needs no eyes.', 'Green and orange goes in here. Green and red does not move, so plan it now.'] },
      { t: 'From the last pair to OLL', alg: "L' U2 L", p: ['You know the last insert, so your eyes go to the top before it ends.', 'Read only the yellow: it tells you the case.'] },
      { t: 'From OLL to PLL', alg: "U R' U' R' F R F' U R", p: ['In the last moves of the OLL, look at the front and right sides.', 'Headlights, a bar or a block there already narrow down the PLL.'] },
      { t: 'The last turn', alg: "U' R U' R' U' R U R D R' U' R D' R' U2 R' U'", p: ['While the PLL ends, look at one side sticker and its centre.', 'That one look says whether the last turn is U, U2, U\' or nothing.'] },
    ])], doit: [['ahead:follow', 'Follow the next pair', 'Trains watching one pair while another goes in, without a cube.'], ['ahead:stays', 'What stays the same', 'Trains seeing which pair an insert leaves alone.']] },
  { id: 'competition', title: 'Your first competition', about: 'What to bring, what happens at the table, and what costs you a penalty. These are the WCA rules in short, as of April 2026. Read the regulations themselves before you go.', steps: [
    { t: 'What to bring', p: ['Your own cubes, one for each event. Nobody lends you one at the table.', 'Stickers or coloured plastic are both fine. A smart cube is not: a puzzle may hold no electronics.', 'A logo may be on one centre piece only. On a puzzle without centres, such as the 2x2, it may be on any one piece.', 'For blindfolded solving, your own blindfold.', 'Leave headphones and earbuds away from the table, even when they are off. A phone may film you, but you may not see its screen.'] },
    { t: 'One attempt, from start to end', p: ['You hand in your cube solved and wait. Someone else scrambles it, and it comes to the table under a cover.', 'The judge lifts the cover, not you, and you have 15 seconds to look. The judge calls out at 8 and at 12 seconds. You may turn the whole cube in your hands, but no side of it.', 'Put the cube down so that it does not touch the timer. Lay your fingers on the two pads, palms down, and wait until the timer is ready. It starts when you lift your hands.', 'Solve. Then let go of the cube first, and stop the timer with both hands flat.', 'Do not touch the cube now. The judge looks at it before anyone moves it.', 'The judge writes down the time and signs. Compare it with the timer, then sign too. Your signature ends the attempt, so read before you sign.'] },
    { t: 'What costs you something', p: { table: [['What happens', 'What it costs'],
      ['You start after 15 seconds of looking', '+2 seconds'], ['You start after 17 seconds', 'DNF'], ['You turn a side while you are looking', 'DNF'],
      ['Your hands are wrong on the timer, or touch the cube while you start', '+2 seconds'], ['You stop the timer before you have let go', '+2 seconds'],
      ['One side is turned too far off at the end, on a cube more than 45 degrees', '+2 seconds'], ['More than one side is off', 'DNF'],
      ['You touch the cube before the judge has looked', '+2 seconds'], ['You turn it before the judge has looked', 'DNF'], ['You lift the cover yourself', 'DNF'], ['You reset the timer before the time is written down and signed', 'can be a DNF'],
      ['You talk to someone else than the judge during the attempt', 'DNF'], ['You reach the time limit, 10 minutes if nothing else was announced', 'DNF']] } },
    { t: 'How five attempts become one number', p: ['The best and the worst attempt are left out. The average is taken of the other three.', 'One DNF counts as your worst attempt, so you still get an average. With two there is none.', 'Some rounds have a cutoff. One of your first two attempts has to beat it, or the round ends there for you. The two times you have still count. On the 6x6 and the 7x7 it is the first attempt alone.', 'The 6x6 and the 7x7 have three attempts, and all of them count. One DNF there means no average.'] },
    { t: 'When something goes wrong', p: ['A piece flies out: the timer keeps running. Pick it up yourself, put it back and go on. A broken cube alone gives you no new attempt.', 'A corner is twisted in place: you may turn that corner back.', 'Someone gets in your way, or the timer fails: tell the judge at once and ask for the delegate, before you sign. The delegate decides whether you get another attempt.', 'You do not understand what the judge says: ask. Talking to the judge is allowed at any time.'] },
    { t: 'Practise it once at home', p: ['The first attempts at a table are slower for almost everyone. The waiting is new, and hands shake.', 'Do one round here with inspection, a cutoff and waiting between the attempts.', 'Put the cube down and let go before you stop the timer, in every solve at home. Then you do not have to think about it there.'] },
  ], doit: [['round', 'Do a competition round', 'Five attempts in a row with inspection and waiting.'], ['timer', 'Open the timer', 'Turn on inspection and get used to the calls.']] },
];
// ---- F2L: rules and example solves (tests/test_f2l_guides.py recomputes all of it).
// `solves`: the pair that goes in, as its two colours. `open`: moves each open pair would take. `shows`: only a demonstration.
const TURN = { scramble: "B' R2 F L2 D2 B' R2 D U L2 F2 B D' R2 F2 B' D2 U' B D", cross: "D' F' D B L2" };
export const F2L_GUIDES = [
  { id: 'no-turns', title: 'Solving without turning the cube', about: 'One look at the edge tells you whether you need to turn the cube.', steps: [
    { t: 'Why it matters', p: 'When you turn the whole cube, every piece you had already spotted is somewhere else. You also pause to do it. So it is worth knowing when you can stay where you are.' },
    { t: 'All four slots are within reach', ...from("R U R' R' U' R L' U' L L U L'", { shows: 'four inserts' }), p: "R opens the front right slot, and R' the back right one. L' opens the front left slot, and L the back left one. Here is the plainest insert for each: front right, back right, front left, back left." },
    { t: 'The colour on top of the edge decides', ...from("R U R'", { solves: 'GO' }), p: 'Find the edge of your pair in the top layer and look at the sticker on top. If it has the colour of your front or back centre, R, L and U are enough, whichever slot it belongs to. If it has the colour of your left or right centre, they are never enough. For an edge down in a slot, the front or back centre colour has to be on its front or back side instead.' },
    { t: 'Wrong colour, front slot: use F', ...from("F' U' F", { solves: 'GO' }), p: "The front slots also open with F. For the front right slot that is F' to open and F to close, for the front left slot F and then F'. With F these pairs are about as short as the others: 6.8 moves on average instead of 6.7." },
    { t: 'Wrong colour, back slot: leave it for later', ...from("R2 F R F' R", { solves: 'BO' }), p: 'These are the awkward ones, because F does not reach the back. R, L and U never change which colour is on top, so it does not fix itself, but another pair with F in it can flip the edge on the way. If it is all you have left, look it up in the case finder. This is one of the short ones.' },
    { t: 'One turn changes every edge on top', setup: `${TURN.scramble} ${TURN.cross}`, alg: "y'", shows: 'three wrong edges become right', p: 'After a quarter turn of the whole cube, your front and back centres have the other two colours. Every edge on top that was wrong is now right, and every right one is wrong. So if most of them are wrong after the cross, turn the cube once, before the first pair, and then stay there. Here three pairs have their edge on top, and all three are wrong. The example solve with one turn starts from this position.' },
  ] },
  { id: 'next-pair', title: 'Choosing the next pair', about: 'What to look for first, with the average solution length for each. Counted over every position, in R, U, F and L moves.', steps: [
    { t: 'Both pieces on top', p: 'Start with pairs that have both pieces in the top layer. They take 7.1 moves on average, and you can see both pieces. With a piece stuck in another slot it is 7.6, and part of it is hidden.' },
    { t: 'White on a side, not on top', ...from("U R U' R'", { solves: 'GO' }), p: 'A corner with white on a side takes 6.8 moves on average, a corner with white on top 7.7. White on top first has to be turned to a side.' },
    { t: 'For a back slot, check the edge', p: 'With the front or back centre colour on top of the edge, a back slot takes 6.8 moves on average. With the other colour it is 8.1. For the front slots it makes almost no difference, because you can use F there.' },
    { t: 'Equally good? Take the back slot', p: 'What is left to find then belongs in front, where you can see the slots without tilting the cube.' },
    { t: 'Look for the pair your moves leave alone', ...from("R U2 R'", { solves: 'GO', setup: "L' U2 L R U2 R'" }), p: 'Some pairs are the same case before and after an insert. You can plan those while your hands are still busy. Here the green and orange pair goes in, and the green and red pair ends up exactly where it was. The drill What stays the same trains this.', drill: 'stays' },
    { t: 'Turn slower than you can', p: 'Watch the next pair, not the one you are solving. If you have to stop and search after every pair, slow your turning down until you no longer stop. The drill Follow the next pair trains this without a cube in your hands.', drill: 'follow' },
  ] },
  { id: 'back-slots', title: 'Filling the back slots', about: 'The same inserts as in front, seen in a mirror. You do not have to turn the cube to see them.', steps: [
    { t: 'Every front insert has a twin at the back', p: "Imagine a mirror between the front and the back of the cube. R becomes R', and U becomes U'. So an insert you know for the front right slot gives you one for the back right slot. On the left it is the same with L and L'." },
    { t: 'The joined pair', ...from("U' R' U R", { solves: 'BO' }), p: "In front it is U R U' R'. At the back it is U' R' U R: take the pair out of the way, open the slot, bring the pair back, close the slot." },
    { t: 'The pair that joins on the way', ...from("R' U' R", { solves: 'BO' }), p: "In front it is R U R'. At the back it is R' U' R. White looks to the right in both cases, because R is the side that opens the slot." },
    { t: 'The back left slot', ...from("L U L'", { solves: 'BR' }), p: "L opens this one and L' closes it. It is the twin of R' U' R, once more in a mirror." },
    { t: 'Knowing what is there without looking', p: ['You filled the slots yourself, so you know which ones are open. Say it after every pair: "back left is open".', 'A piece that is neither on top nor in one of the two front slots is in a back slot. You can conclude that without tilting the cube.', 'If you do want to look, tilt the cube a little during a turn of the top. Do not turn it over.'] },
    { t: 'Why it pays to fill them early', p: 'What lies in an open slot at the back is hidden from you. What lies in an open slot in front you see. So of two equally good pairs the one at the back goes first.' },
  ], doit: [['ahead:follow', 'Follow the next pair', 'A pair goes in, and you say where the next one ends up.'], ['f2l', 'Look up a pair', 'Choose a back slot and place the two pieces.']] },
  { id: 'wrong-slot', title: 'A piece in the wrong slot', about: 'How much it costs, and how to bring it out so that it lands beside its partner.', steps: [
    { t: 'An edge costs nothing, a corner does', p: 'With both pieces on top a pair takes 7.1 moves on average. With the edge in a wrong slot it is 6.9, so there is no reason to avoid it. With the corner in a wrong slot it is 7.5. With both in two different slots it is 8.5, and with both in the same wrong slot 9.1.' },
    { t: 'Fill that slot first, and it comes out for free', p: 'Every insert pushes out what was in the slot. If the pair that belongs there is ready, put it in, and the stuck piece is on top afterwards without a single extra move.' },
    { t: 'Bring it out beside its partner', ...from("L U2 L' R U R'", { solves: 'GO', setup: "L U L' R U' R' L U2 L'" }), p: 'The green and orange corner is stuck in the back left slot. L opens that slot. Now do not close it at once: turn the top until the corner and its edge fit together when they come back. Here U2 does it, and the last three moves are a plain insert.' },
    { t: 'Out and in with the same side', ...from("R' U' R2 U R'", { solves: 'GO', setup: "R' U R R U' R2 U R" }), p: "The edge is stuck in the back right slot. R' U' R brings it out, and R U R' puts the pair in. The last move of the first part and the first move of the second are the same turn, so together they are R2. Look for this whenever a piece is stuck on the side where the pair belongs." },
    { t: 'Both in the same wrong slot', ...from("L R U2 R' L'", { solves: 'GO', setup: "L U L' L R U2 R' L'" }), p: 'The finished pair sits in the back left slot. You could take it out and put it in again, with six moves. Or you open both slots together, turn the top twice, and close both. The pair moves over from one to the other.' },
  ], slips: ['You took a finished pair out by mistake: do the last three moves backwards. That always brings it back.', 'The piece came out, but far from its partner: you closed the slot too early. Next time keep it open and turn the top until they fit.'],
    doit: [['f2l', 'Look up a pair', 'Place one of the two pieces in another slot and compare the ways out.']] },
  { id: 'keyhole', title: 'Keyhole: through a slot that is still open', about: 'One half of the pair is in, the other is not. An open slot next to it makes this short.', steps: [
    { t: 'The problem', p: 'The corner is in its place and the edge is still on top. The usual way takes the corner out again, and costs 7 or 8 moves. As long as another slot is open you can do it in five, and the corner stays where it is.' },
    { t: 'The edge, with the corner already in', ...from("D' R U R' D", { solves: 'GO', setup: "R' U R D' R U' R' D" }), p: "The back right slot is still open. D' brings its empty corner place below the edge you want to fill. Now R U R' puts the edge in, and the corner that is lifted on the way is one you do not need yet. D takes everything back." },
    { t: 'The corner, with the edge already in', ...from("D R' U' R D'", { solves: 'GO', setup: "U' R' U' R D R' U R D'" }), p: "The other way round. D brings the place of the corner below the back right slot, which is open. R' U' R puts the corner in there, and D' takes it home. The edge in front was never touched." },
    { t: 'When to use it', p: ['Only while a slot beside it is open. With the last pair it is no longer possible.', 'The white cross is turned for a moment. Always finish with the turn of the bottom that brings it back.', 'It is a tool for awkward pairs. If the usual way is four moves or fewer, take the usual way.'] },
  ], slips: ['A finished corner is gone: you turned the bottom the other way. The empty place has to come below the slot, not a filled one.', 'The cross is one turn off at the end: the last turn of the bottom is missing.'],
    doit: [['f2l', 'Look up a pair', 'Put the corner into its slot and the edge on top, and see how long the usual way is.']] },
  { id: 'solve-plain', title: 'Example solve: only R, U and L', about: 'Four pairs in 15 moves. Two of them can be planned one pair ahead.', scramble: "U L2 B2 R' F' B2 R' L' F' B2 U2 L2 D F2 L D R' U2 F' B2", steps: solve("U L2 B2 R' F' B2 R' L' F' B2 U2 L2 D F2 L D R' U2 F' B2", [
    { t: 'The cross', alg: "D L' D' L' F' R'", shows: 'cross', p: 'The cross takes 6 moves. After it, every edge you can use has its front or back colour where it should be, so R, U and L will do.' },
    { t: 'Blue and red', alg: "L U L'", solves: 'BR', open: { BR: 3, GO: 6, GR: 11, BO: 6 }, p: 'Both pieces are on top and it goes straight in. It is by far the shortest, and it fills the back left slot. The blue and orange pair does not change at all, so it can be your next one.' },
    { t: 'Blue and orange', alg: "L' U L R' U2 R", solves: 'BO', open: { GO: 6, GR: 8, BO: 6 }, p: 'As short as green and orange, but it goes in the back right slot, so it comes first. Its corner is stuck in the front left slot. The first three moves bring it out, the last three put the pair in. That also frees the green and orange edge, which was stuck in the back right slot.' },
    { t: 'Green and orange', alg: "R U2 R'", solves: 'GO', open: { GO: 3, GR: 3 }, p: 'Two pairs are left, and both are plain inserts. This one goes in the front right slot and leaves the green and red pair exactly where it is.' },
    { t: 'Green and red', alg: "L' U2 L", solves: 'GR', open: { GR: 3 }, p: 'You already knew this one was coming, so there is nothing to search for. It goes in the front left slot.' },
  ]) },
  { id: 'solve-f', title: 'Example solve: one insert with F', about: 'Four pairs in 13 moves. One edge has the wrong colour on top, and F takes care of it.', scramble: "U F B L' F2 R2 L2 D B' R D2 F L' U' D2 F2 B D F' B2", steps: solve("U F B L' F2 R2 L2 D B' R D2 F L' U' D2 F2 B D F' B2", [
    { t: 'The cross', alg: "D L' R F' L2 D", shows: 'cross', p: 'The cross takes 6 moves. After it, green and red is the only pair whose edge is the wrong way round.' },
    { t: 'Blue and red', alg: "L U2 L'", solves: 'BR', open: { BR: 3, GR: 7, BO: 8, GO: 4 }, p: 'The shortest one, and it goes in the back left slot. The blue and orange edge was stuck there, so it comes out as well.' },
    { t: 'Green and orange', alg: "U2 R U' R'", solves: 'GO', open: { GR: 8, BO: 8, GO: 4 }, p: 'The other two would take 8 moves each, so take this one, in the front right slot. It also moves the green and red pieces, and now they are 3 moves away.' },
    { t: 'Green and red', alg: "F U F'", solves: 'GR', open: { GR: 3, BO: 8 }, p: 'Red is on top of the edge, so R, L and U can not do it. It belongs in the front left slot, and F opens that one too. No cube turn.' },
    { t: 'Blue and orange', alg: "R' U' R", solves: 'BO', open: { BO: 3 }, p: 'It needed 8 moves before the last insert, and 3 now. It goes in the back right slot.' },
  ]) },
  { id: 'solve-turn', title: 'Example solve: one turn that pays off', about: 'Four pairs in 19 moves after one cube turn. Choosing the same way without the turn takes 31.', scramble: TURN.scramble, steps: solve(TURN.scramble, [
    { t: 'The cross', alg: TURN.cross, shows: 'cross', p: 'The cross takes 5 moves. Three pairs now have their edge in the top layer. Each of those edges shows orange or red on top while you hold green in front, so all three are wrong.' },
    { t: 'Turn the cube once', alg: "y'", shows: 'turn', p: 'Now red is in front and orange at the back, so all three are right. The fourth edge sits in a slot, was right before, and still is. From here on R, U and L are enough.' },
    { t: 'Blue and orange', alg: "L U' L'", solves: 'BO', open: { BO: 3, BR: 6, GO: 6, GR: 8 }, p: 'A plain insert. The way you hold the cube now, this pair belongs in the back left slot.' },
    { t: 'Green and orange', alg: "L' U' L R' U' R", solves: 'GO', open: { BR: 6, GO: 6, GR: 6 }, p: 'All three take 6 moves, so take the one for the back right slot. Its edge is stuck in the front left slot. The first three moves bring it out, the last three put the pair in.' },
    { t: 'Green and red', alg: "R U2 R'", solves: 'GR', open: { BR: 6, GR: 3 }, p: 'Another plain insert, into the front right slot.' },
    { t: 'Blue and red', alg: "L' U L U2 L' U L", solves: 'BR', open: { BR: 7 }, p: 'The last one takes 7 moves, in the front left slot. Nothing is left to choose.' },
  ]) },
];
/** First look of 2-look OLL: only the yellow edges count. */
export const FIRST_LOOK = [
  { id: 'line', name: 'Line', hold: 'left to right', oll: '45' },
  { id: 'ell', name: 'L', hold: 'as the picture shows it', oll: '44' },
  { id: 'dot', name: 'Dot', hold: 'any way round', oll: '2' },
];
/** Two ways to do the L of the first look: [alg of OLL 44, where the L lies, what is good about it]. */
export const ELL_WAYS = [
  ["F U R U' R' F'", 'Hold the L at the back left.', 'It begins and ends with F, like the alg for the line. In between, U and R change places.'],
  ["f R U R' U' f'", 'Hold the L at the front right.', 'The same moves as for the line, but the first and the last turn take two layers.'],
];
/** Pictures for the recognition lesson: [OLL, clockwise U turns from the start of its first alg, name, what you see]. */
export const LOPSIDED = [
  ['33', 0, 'OLL 33', 'A block in front, so lopsided.'], ['45', 0, 'OLL 45', 'A middle tile in front, so balanced.'],
  ['32', 0, 'OLL 32', 'A corner tile in front, so lopsided.'], ['44', 2, 'OLL 44', 'A full bar on the right, so balanced.'],
];
export const LEANING = [
  ['3', 1, 'OLL 3', 'Both blocks sit on the right half, so it leans right.'], ['4', 0, 'OLL 4', 'Both blocks sit on the left half, so it leans left.'],
  ['27', 0, 'OLL 27, the Sune', 'Both tiles sit at the right end, so it leans right.'], ['26', 0, 'OLL 26, the Anti-Sune', 'Both tiles sit at the left end, so it leans left.'],
];
/** Recognising PLL: what the front and the right side of the top layer can show, and which cases show that. */
export const PLL_LOOKS = [
  ['headlights', 'Headlights', 'The two corners of a side match, and the edge between them does not.', "x R' U R' D2' R U' R' D2' R2' x' U"],
  ['bar', 'Bar', 'All three stickers of a side match.', "R' U' R U' R' U R U R2' F' R U R U' R' F U R y' y U'"],
  ['left block', 'Left block', 'The left corner and the edge match, reading the side as if it faced you.', "x R2' D2' R U R' D2' R U' R x'"],
  ['right block', 'Right block', 'The edge and the right corner match.', "R' U' R D' U R2' U R' U R U' R U' R2' D"],
];
export const PLL_TABLES = [
  ['A bar on one side', [['bar', 'left block', 'Ja'], ['left block', 'bar', 'Ja'], ['bar', 'right block', 'Jb'], ['right block', 'bar', 'Jb'], ['bar', 'headlights', 'Ua, Ub'], ['headlights', 'bar', 'Ua, Ub'], ['bar', 'nothing', 'F'], ['nothing', 'bar', 'F']]],
  ['Headlights on a side', [['headlights', 'headlights', 'H, Z, Ua, Ub'], ['headlights', 'left block', 'Ra, T'], ['headlights', 'right block', 'Aa, Ga'], ['headlights', 'nothing', 'Ab, Gb, Gc, Gd, Rb'],
    ['left block', 'headlights', 'Ab, Gc'], ['right block', 'headlights', 'Rb, T'], ['nothing', 'headlights', 'Aa, Ga, Gb, Gd, Ra']]],
  ['Blocks, or nothing', [['left block', 'left block', 'Ja, Nb'], ['right block', 'right block', 'Jb, Na'], ['left block', 'right block', 'Y'], ['right block', 'left block', 'Aa, Ab, V'],
    ['left block', 'nothing', 'Aa, Gd, Ra, T, V'], ['right block', 'nothing', 'Ga, Gb, Y'], ['nothing', 'left block', 'Gc, Gd, Y'], ['nothing', 'right block', 'Ab, Gb, Rb, T, V'],
    ['nothing', 'nothing', 'E, F, Ga, Gc, Ra, Rb, V, Y']]],
];
