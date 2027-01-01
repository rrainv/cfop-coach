// Fewest moves: what each lesson says and shows. No page code here: tests/test_fmc.py runs every example on the simulator.
export const SCRAMBLE = "R' U' F L2 D' U' B2 R2 U' B2 U F L2 R' B' L' R2 D L F2 D' B' R' U' F";
export const STEPS = ["D' R B'", "R' U' R F'", "R' U2 R", "U' R U2 R' U' R U R'"];
export const INSERT = { alg: "D R' U' R D' R' U R", after: 3, gives: "D' R B' D R' U' R D' F' R' U2 R U' R U2 R' U' R U R'" };
export const MODERN = "R' U' F B L2 F' L2 U2 R2 B L2 B2 U2 R' B' R F2 R' D' L' R' B2 U F' R' U' F";
export const CHAIN = ['U F R2 B', "D2 R2 D L D' B2 U L", 'L2 F2 U F2 U', 'R2 B2 U2 F2 L2 B2 L2'];
export const NEAR = "R' U' F R2 F L2 B2 L' U2 F2 D2 F' U' D L R D' F D R' U' F";                        // five moves to a block, or L' in front and two
export const WHOLE = "R' U' F R B2 U B' F2 R' D2 L' D U2 F2 R D' L2 D2 F R' U' F";
export const LINES = ['(R B2 U B)', "R U' B2 U' R B2 D L", "U2 R2 U B2 U R2 U' R2 D", 'D2 F2 B2'];
export const WHOLE_GIVES = "R U' B2 U' R B2 D L U2 R2 U B2 U R2 U' R2 D' F2 B U' B2 R'";
const upTo = n => STEPS.slice(0, n).join(' '), chainTo = n => CHAIN.slice(0, n).join(' ');
const step = n => ({ setup: `${SCRAMBLE} ${upTo(n)}`.trim(), alg: STEPS[n] });
const link = n => ({ setup: `${MODERN} ${chainTo(n)}`.trim(), alg: CHAIN[n] });

// `cases`: a scrambled cube and moves, with `ends`: what is true afterwards (checked by the tests).
export const LESSONS = [
  { id: 'rules', level: 'Start here', title: 'How it works', about: 'One scramble, one hour, and the shortest solution you can find.', text: [
    'You get a scramble on paper and have 60 minutes. You may use up to three cubes, pens, paper and stickers, but no notes you brought along. At the end you hand in one solution, written out from start to finish. Only its length counts, and it may not be longer than 80 moves. For that limit, turns of the whole cube count too.',
    'Every turn of a side counts as one move: U, U\' and U2 are all one. Wide turns such as Rw also count as one. Turning the whole cube with x, y or z adds nothing to your result, only to the limit of 80. Middle layer turns M, E and S are not allowed, so you write them as two turns.',
    'The solution has to solve the scramble exactly as written. One wrong letter and the attempt does not count, so keep the last five minutes for writing it out and checking it on a cube you have just scrambled again.',
    'Your solution has to be your own. You can not take the scramble backwards, or any part of it, and you may be asked to explain your moves.'],
    note: 'These are the WCA rules in short, as of 2 January 2027. Read the regulations themselves before a competition.' },
  { id: 'first', level: 'Start here', title: 'Your first solution', about: 'Solve it the way you know, write down every move, and then look for what cancels.',
    slips: ['Your moves do not solve the cube: one letter or apostrophe is wrong. Scramble again and do the written lines one at a time, and stop at the first that looks odd.',
      'A line works on its own but not after the others: you turned the whole cube and did not write it. Write the x, y or z, or keep the cube still.'], text: [
    'Take an attempt without the clock. Solve the cube slowly, step by step, and write one line per step. Any method will do. If you use CFOP, you will probably end somewhere between 45 and 65 moves. That is a real result, and the next ones will be shorter.',
    'Slow down at each step instead of taking the first thing you see. Look at all four pairs and all their empty places. Try two or three crosses before you choose one. You have an hour, and nobody is timing your turns.',
    'Then read what you wrote across the lines. When one line ends with the same side the next one begins with, the turns merge. This is called a cancellation, and it is free.'],
    cases: [
      { t: 'Two turns become one', p: "The first pair ends with R' and the next one begins with R. Both disappear, and U next to U2 becomes U'. The six moves of R U R' and then R U2 R' turn into three.", setup: "R U R'", alg: "R U' R'", ends: 'solved' },
      { t: 'Turns of opposite sides can swap', p: "R and L do not touch each other. So in R L R the two R turns meet, and it is R2 L.", setup: "L' R2", alg: 'R L R', ends: 'solved' }] },
  { id: 'writing', level: 'Start here', title: 'Writing without turning the cube', about: 'One wrong letter costs the whole attempt. Hold the cube still and the letters stay true.', practice: 'write', text: [
    'Hold the cube with white on top and green in front, and leave it there. Then R is always the red side and every line of your draft fits every other line. If you turn the cube in your hands and go on writing, the letters mean something else from there on.',
    'Algs you know by feel are the hard part, because you are used to doing them from the front. Do them slowly from where the case really is, and name each turn by its colour: the side with the red centre is R, the one with the blue centre is B.',
    "Wide turns and middle layer turns move the centres, and that is where most mistakes come from. Replace them. Rw is the turn L together with a turn of the whole cube, so the sides after it have new names. M is R and L', and then everything after it is renamed too. If you can not do that on paper, do the moves on a cube and write down which centre you turned.",
    'Write clearly: a new line for each step, the number of moves next to it, and the apostrophe where nobody can miss it. Before you hand in, scramble a cube fresh and do what is on the paper, not what is in your head.'],
    cases: [
      { t: 'The same three turns from another side', p: "Turned with y, this is R U R'. With the cube held still it is B U B'. Both count three moves, but only the second fits the rest of your draft.", setup: "B U' B'", alg: "B U B'", ends: 'solved' },
      { t: 'A wide turn, written with single sides', p: "Rw U Rw' becomes L F L': the wide turn brings the front to the top, so the U in the middle is a turn of the front.", setup: "L F' L'", alg: "L F L'", ends: 'solved' }] },
  { id: 'blocks', level: 'Getting shorter', title: 'Building blocks', about: 'A cross makes no use of the corners around it. A block does.', practice: 'block', text: [
    'A cross with four pairs takes about 30 moves, because every pair has to go around the finished ones. Blocks save most of that. You begin with a 2x2x2: one corner with its three edges. Then you make it longer, to a 2x2x3. After that only two sides are still free, and it is easy to see what you can turn.',
    'Most scrambles have a 2x2x2 in five moves or fewer. Look for a corner and an edge that are next to each other already, and ask which turn brings the third piece along. There are eight corners to start from, so do not marry the first one.',
    'You do not have to look at one colour only. The best block can be anywhere, and you can hold the cube any way you like while you search.',
    'The example below goes smoothly from start to finish because we picked the scramble for it. Yours will need more tries.'],
    cases: [
      { t: 'A 2x2x2 in three moves', p: 'One corner and its three edges, at the bottom, back and left.', ...step(0), ends: '2x2x2 block' },
      { t: 'Longer, to a 2x2x3', p: 'Four more moves add the corner and the two edges next to it. Watch the block leave its place and come back.', ...step(1), ends: '2x2x3 block' },
      { t: 'All but one layer and one pair', p: 'Three moves put in the next pair. Ten moves so far, and most of the cube is done.', ...step(2), ends: 'Everything but one layer and one pair' }] },
  { id: 'eo', level: 'Getting shorter', title: 'Turning all edges the right way', about: 'The first step of the method most experts use now.', practice: 'eo', text: [
    'Choose two opposite sides, for example front and back. An edge is good if you can solve it without a quarter turn of these two sides, and bad if you can not. When all 12 are good, you never need F or B quarter turns again. F2 and B2 are still fine. This is called edge orientation, or EO.',
    'You can see it without trying. Hold white on top and green in front. For an edge in the top or bottom layer look at the sticker on top or underneath. For the four in the middle layer look at the sticker in front or at the back. If it is red or orange, the edge is bad. If it is green or blue, look at its other sticker: white or yellow there means bad too. All other edges are good.',
    'The number of bad edges is always even. A quarter turn of F or B changes the four edges on that side: good ones turn bad and bad ones good. So with four bad edges, you bring all four to the front, and one turn of F fixes them. With two, you first bring one of them together with three good ones, and then you have four.',
    'There are three pairs of sides, so three ways to start. A later lesson, The other direction, gives you three more. In our own count over random scrambles, the best of the six took three or four moves most of the time. Write down several. What you do next decides which one was good.'],
    cases: [{ t: 'Six bad edges, four moves', p: 'U and F change the count from six to four. R2 gathers those four at the back, and B fixes them all.', ...link(0), ends: 'EO' }] },
  { id: 'ways', level: 'Getting shorter', title: 'Ways on from a 2x2x3', about: 'Two sides are free, and there are three good ways to use them.', text: [
    'After a 2x2x3, two sides can turn without harm. Most people put in the last bottom edge and then one pair after the other, but that is only one way. Try all of these on the same block, for a few minutes each.',
    'Edges first. An edge is bad when it cannot be solved without a quarter turn of the front or back, as in the lesson before. Count the bad edges that are left. When all of them are good, the two free sides alone can bring every edge home, and you will never be stuck with a flipped edge at the end. The corners often need more than those two sides. The next two lessons show how to finish them. Turning the edges often costs three or four moves, and sometimes nothing, because a pair can turn them on its way in.',
    'A pair first. Build any of the free pairs, also one that takes the place of the other for a moment. All but one layer and one pair is a very good place to look for a solution that leaves only three corners, because there are many short ways to go on from it.',
    'Edges in, corners later. Put the three missing edges of the lower two layers in and do not care about the corners beside them. An edge alone is much cheaper than a pair, and corners are what insertions are made for. It leaves more corners, so count them: three is good, five is all right, more is too many.',
    'Whichever way you take, write down what is left and how many moves you have used. The numbers decide later, not the feeling.'],
    cases: [
      { t: 'All edges good, so two sides are enough', p: 'This is the 2x2x3 from the lesson on blocks. Its edges happen to be good, and so R and U alone lead to the last three corners.', setup: `${SCRAMBLE} ${upTo(2)}`, alg: `${STEPS[2]} ${STEPS[3]}`, ends: 'three corners' },
      { t: 'Turning the edges without losing the block', p: "Two edges are bad here. F' takes the end of the block away, U turns the top, and F brings the block back. Now all edges are good.", setup: "U R U' F' U' F", alg: "F' U F", ends: 'EO' }] },
  { id: 'skeleton', level: 'Getting shorter', title: 'Stop before the end', about: 'The last few pieces are the expensive ones. Leave three corners and come back to them.', text: [
    'An OLL and a PLL cost about 20 moves for a handful of pieces. In fewest moves you nearly never do that. You look for a way to finish everything except three corners. Such an unfinished solution is called a skeleton.',
    'From a 2x2x3, or from all but one layer and one pair, try many short ways to go on: put the last pair in differently, or use an alg that also turns the edges. Write down what is left after each. Three corners that have to change places is what you want. Then add up: a skeleton of 20 moves with three corners left usually ends at about 25 or 26.',
    'Keep more than one. A skeleton that is one move longer can turn out better, because you do not know yet what the last step will cost.'],
    cases: [{ t: 'The pair goes in, and only three corners are left', p: 'Eighteen moves altogether, and all edges are done. Two corners on top and the one below them still have to change places.', ...step(3), ends: 'three corners' }] },
  { id: 'insertions', level: 'Getting shorter', title: 'Insertions', about: 'Three corners can be solved at any point of your solution. Find the point where it is nearly free.', practice: 'insert', text: [
    "About half of all three-corner cycles take eight moves with a commutator, and most of the others nine: do A, do B, undo A, undo B. For example, R' U' R brings one corner into another layer, D turns that layer, then you undo the one and the other. Everything else comes back, and three corners have changed places. You can also begin with the D, as in the example.",
    'You do not have to do it at the end. Go through your skeleton move by move. At every point, the same three corners sit somewhere else, and so a different commutator solves them. At some point its first or last moves turn the same sides as the moves around it, and they cancel.',
    'By hand: put stickers with 1, 2 and 3 on the three corners so that 1 has to go to 2, 2 to 3 and 3 to 1. Scramble the cube, do your skeleton one move at a time, and at each stop look for a commutator for these stickers.',
    'Do the same with everything you leave: the next lesson shows five corners and three edges.'],
    cases: [
      { t: 'The commutator on its own', p: 'Eight moves, and only three corners change.', setup: '', alg: INSERT.alg, ends: 'three corners' },
      { t: 'In the right place it costs two', p: `After the first three moves, six of its eight moves cancel with the skeleton. 18 moves become 20, and the cube is solved.`, setup: SCRAMBLE, alg: INSERT.gives, ends: 'solved' }],
    tail: 'After an attempt the app goes through all places in your skeleton and shows you the best insertions. Look for them yourself first.' },
  { id: 'more-insertions', level: 'Getting shorter', title: 'More than three corners', about: 'Five corners, three edges, and what to leave alone.', practice: 'three', text: [
    'Five corners in one cycle need two commutators. The first one leaves three corners, the second one solves them. Put in the first where it cancels most, write down the new skeleton, and then go through all of it again for the second. The second one may go into the middle of the first.',
    'There are five ways to take three corners out of a cycle of five, so there is a lot to choose from. That is why five corners are not twice as expensive as three. Still, a skeleton with five corners should be a good deal shorter before you prefer it.',
    'Three edges can be inserted too. The cheapest ones turn two opposite sides together, so that a middle layer moves against the rest. In six moves the middle layer steps aside, one side turns, and it all comes back. Look for places where your skeleton turns two opposite sides anyway.',
    'Two swapped corners always come with two swapped edges, and no single commutator solves that. Two corners turned in place take one long commutator of 14 moves, or two short ones. Two flipped edges are nearly as bad. When you see one of these, go back a step and look for another skeleton.'],
    cases: [
      { t: 'Five corners: the first commutator', p: 'Eight moves. Two of the five corners are home now, and three are left.', setup: "R' U' R D R' U R2 D' L' D R' D' L", alg: "L' D R D' L D R' D'", ends: 'three corners' },
      { t: 'And the second', p: "It begins with D, and the one before ended with R' D'. So D' and D disappear, R' and R' become R2, and 16 moves are 13.", setup: "R' U' R D R' U R D'", alg: "D R' U' R D' R' U R", ends: 'solved' },
      { t: 'Three edges in six moves', p: 'D and U move against each other, so the middle layer steps aside and comes back. In between only R2 and F2 turn.', setup: "U F2 U' D R2 D'", alg: "D R2 D' U F2 U'", ends: 'solved' }] },
  { id: 'inverse', level: 'Going further', title: 'The other direction', about: 'Every scramble gives you two cubes to work with.', practice: 'write', text: [
    'Write the scramble backwards, with every turn the other way round. That is the inverse scramble. If some moves solve it, then the same moves backwards solve the original. So whenever nothing good shows up, scramble it the other way and look again. It is a completely different picture.',
    'The better trick is to switch in the middle. Moves you find on the inverse scramble are written in brackets. To go back to the normal side, you first undo the bracket moves, then do the scramble, then your normal moves. To go to the inverse side, it is the other way round: first undo the normal moves, then do the inverse scramble, then the bracket moves.',
    'At the end you write the normal moves first, and after them the bracket moves backwards. Cubers call this NISS. You can switch as often as you like.',
    "Try it by hand with a tiny scramble: R U F. On the normal side, F' takes off the last turn. Then go to the inverse side: do F, then the inverse scramble F' U' R', and you see that R U solves it. So you have F' (R U). Write F' first, and then R U backwards: F' U' R'."],
    cases: [{ t: "R U F, solved with F' (R U)", p: 'Written out, it is just three normal moves.', setup: 'R U F', alg: "F' U' R'", ends: 'solved' }],
    tail: 'In your draft in the app, write moves for the inverse side in brackets. The app keeps the two sides apart and writes out the solution for you.' },
  { id: 'premoves', level: 'Going further', title: 'Nearly right blocks', about: 'A block that is one turn off is still a block. Pay for the turn at the end.', text: [
    'Sometimes four pieces fit together perfectly, only that they belong one turn further. You could turn them home now, but then every move after that has to work around it. You can also leave them as they are and go on as if they were right. Cubers call it a pseudo block.',
    'The turn does not disappear. You do it after the last move of your solution. On paper there is a trick that keeps this simple: do the turn before the scramble. Then the block looks right, everything after it looks right, and when the cube is solved you write the turn at the very end. That is called a premove.',
    'It is the same idea as in the last lesson. A move in front of the scramble is a move on the inverse side, written backwards. So in your draft you put its opposite in brackets, and the app understands it.',
    'Search with it on purpose: when no good block shows up, put one turn in front of the scramble and look again. There are 18 of them, and each one gives you a new cube to look at. More than two or three premoves are hard to keep in order, so write them down at the top of the page.'],
    cases: [
      { t: "With L' in front, the block takes two moves", p: "On this scramble itself no 2x2x2 block takes fewer than five moves. Do L' before the scramble, and D2 F makes one. With the L' that comes at the very end, that is three moves.", setup: `L' ${NEAR}`, alg: 'D2 F', ends: '2x2x2 block' }],
    tail: "In a draft you would write this start as (L) on one line and D2 F on the next." },
  { id: 'dr', level: 'Going further', title: 'From EO to the end', about: 'Every step makes the cube simpler and leaves you fewer turns.', practice: 'dr', text: [
    'Domino reduction, or DR, comes next. All corners show white or yellow on the top and bottom, and the four edges without white or yellow are in the middle layer. From then on U and D turn freely, and the other four sides only by half turns. It behaves like a cube with two layers.',
    'Start with all edges good, as in the lesson on turning all edges. To get from there to a domino, count two things:',
    ['Corners with white or yellow on a side.',
      'Edges without white or yellow that are above or below the middle layer.'],
    'Four corners and two edges is the count to look for, written 4c2e, because one turn of R or L can fix it when the pieces lie right. The next lesson shows how.',
    'After that, make it solvable with half turns alone. Every side then shows only its own colour and the opposite one. That is needed, but it is not enough: most of the time the corners are still wrong. The app tells you when it is really true.',
    'The rest is half turns. If they get long, leave three pieces and insert them, just as before. In our count over random scrambles, a computer that goes through these steps needed 22 moves on average. People who are very good at this get to the low twenties.'],
    cases: [
      { t: 'Domino reduction', p: 'It starts from the edges of the lesson on turning them all. White and yellow end up on top and bottom.', ...link(1), ends: 'DR' },
      { t: 'Down to half turns', p: 'The only quarter turns here are turns of the top.', ...link(2), ends: 'half turns' },
      { t: 'The finish', p: 'Seven half turns, and it is solved. L2 meets the L before it, so 24 moves written down are 23.', ...link(3), ends: 'solved' }] },
  { id: 'triggers', level: 'Going further', title: 'Domino triggers', about: 'Count two numbers, and you know how far away the domino is.', practice: 'see', text: [
    'With all edges good, two things still keep the cube from being a domino. Some corners show white or yellow at the side, and some of the four edges that belong in the middle layer are above or below it. Count both. Four corners and two edges is written 4c2e.',
    'A trigger is a short ending from such a state. The simplest is a single turn: R takes four corners and two middle edges at once. That is why 4c2e is what you look for. Eight corners and four edges can be two turns, R and L.',
    'The numbers alone do not tell you that it is a trigger. The pieces also have to lie in the right places. For 4c2e in one turn, all four corners on the right side show white or yellow in front or at the back, and one edge above and one below belong in the middle layer. Set up the state with U, D and half turns, which change neither number. Only quarter turns of R and L do.',
    'So the plan is: count, then look for the few moves that bring the wrong pieces to one side. When a count such as 3c1e is close to a case you know, do one R or L turn and count again.'],
    cases: [
      { t: '4c2e in one turn', p: 'The whole right side is wrong, and R puts it right.', setup: "U R2 F2 D B2 U' L2 R'", alg: 'R', ends: 'DR' },
      { t: '4c1e in three', p: 'R leaves four corners and two edges, U2 brings them to where R can reach them all.', setup: "U R2 F2 D B2 U' L2 R' U2 R'", alg: 'R U2 R', ends: 'DR' },
      { t: '7c4e in three', p: 'Many wrong pieces, but only two quarter turns away. L takes one half of them and R the other.', setup: "U R2 F2 D B2 U' L2 R' U' L'", alg: 'L U R', ends: 'DR' }],
    tail: 'The library has every state that is at most four moves from a domino. Look yours up there when you know the numbers.' },
  { id: 'corners', level: 'Going further', title: 'What the corners tell you', about: 'From the domino to half turns, and how to end.', practice: 'groups', text: [
    'In a domino, think of the corners as two groups of four. One group is top right front, top left back, bottom left front and bottom right back. The other group is the rest. Half turns never take a corner from one group into the other. So count the corners that sit in a place of the wrong group. There are always 0, 2, 4, 6 or 8 of them.',
    'The edges on top and bottom have two groups as well: the ones in front and at the back, and the ones on the right and left. Half turns keep them apart too. A quarter turn of U or D is the only thing that changes these numbers. It moves four corners and four edges to the other group.',
    'So four wrong corners and four wrong edges on one layer are a single U or D away. Everything else is brought there first, by half turns that collect the wrong pieces on one layer.',
    'When both numbers are 0, half turns are enough only about one time in six, because the corners can still be mixed inside their groups. So collect several ways to get there. The app tells you when it is true.',
    'Then come the half turns. If two pairs of edges are left, or three edges, look at two parallel half turns such as R2 L2 in your solution. A middle layer can step in there for very little. If the end is long, stop at three pieces and insert them.'],
    cases: [
      { t: 'Four corners and four edges', p: 'The top layer is one quarter turn off. U is all it needs.', setup: "R2 F2 L2 B2 D2 F2 U'", alg: 'U', ends: 'half turns' },
      { t: 'Four corners and two edges', p: "U changes the numbers, R2 mixes the layers, and the second U does the rest.", setup: "R2 F2 L2 B2 D2 F2 U' R2 U'", alg: 'U R2 U', ends: 'half turns' },
      { t: 'Two pairs of edges, six half turns', p: 'Six half turns around the middle layer. This end comes up often.', setup: 'R2 U2 L2 U2 R2 D2', alg: 'D2 R2 U2 L2 U2 R2', ends: 'solved' }],
    tail: 'When the counting is quick, take the exercise Half turns on the practice page. There you find the moves yourself.' },
  { id: 'example', level: 'Going further', title: 'A whole solution, line by line', about: 'Twenty-two moves with a change of sides, the way it stands in a draft.', text: [
    `The scramble is ${WHOLE}. The draft has four lines: ${LINES.join(', then ')}.`,
    'It starts on the inverse scramble, because four moves there turn all edges the right way. They stand in brackets. Then it changes to the normal side, and eight moves reach the domino.',
    'Nine more moves make half turns enough, and three half turns finish it. Written down, that is 24.',
    "Now write it out. First the normal moves in their order. Then the bracket moves backwards: (R B2 U B) becomes B' U' B2 R'. Two places cancel. D and D2 meet and become D', and B2 meets B' and becomes B. So 24 moves are 22.",
    'We let the app search for this one, and it had many starts to compare. What you can take from it is the order: a start on the side that offers more, a change of sides, and one look at every place where two steps meet.'],
    cases: [
      { t: 'All of it on the normal side', p: 'The last five moves are the ones from the inverse side, with the end of the half turns in front of them.', setup: WHOLE, alg: WHOLE_GIVES, ends: 'solved' }],
    tail: 'Type the four lines into the draft of an attempt without the clock, on this scramble, if you want to see each step on the cube.' },
  { id: 'hour', level: 'Going further', title: 'Planning your hour', about: 'What to do when, and when to stop looking.', text: [
    'First 5 minutes: only look. Check the scramble on two cubes and see that they match. Write the inverse scramble down as well.',
    'Up to minute 25: collect starts, on both sides. Write each one down with its number of moves, even the ones you do not like. A start you did not write down is a start you find twice.',
    'Up to minute 45: take the two or three best ones further, until you have a skeleton. Once you have any complete solution, write it out clearly. Now you can not come away with nothing.',
    'Up to minute 55: insertions, first into the best skeleton, then into the second.',
    'The last 5 minutes: write the solution out in one line, scramble a cube fresh from the paper, and do exactly what you wrote. If it does not work and there is no time to find out why, hand in the longer one that does.',
    'Afterwards, open the attempt and look at your steps: the app says at which one the moves went, if you wrote a draft with one step per line. One short block or one better insertion that you understand is worth more than another attempt.'] },
  { id: 'practise', level: 'Going further', title: 'How to practise', about: 'A full attempt takes an hour. Most of what you learn fits in ten minutes.', text: [
    'Take one step out and repeat it. Ten scrambles on which you only look for the shortest block teach you more about blocks than one whole attempt. The same goes for turning the edges, for the domino and for insertions. The practice page gives you a scramble for each step and compares your answer with the shortest one it finds.',
    'Do some attempts without the clock, over a day or two if you like. Without time pressure you find out what you could do. With the clock you find out what you do.',
    'Keep your drafts, not only the results. Look at where the moves went: so many for the start, so many until three corners, so many for the insertion. The step that costs most compared with your other attempts is the one to practise next.',
    'Go back to an old scramble after a few weeks and see whether you find something shorter. You will have forgotten the solution, but not the ideas.',
    'Results jump about in this event. One lucky skeleton can save five moves, so judge yourself by the mean of several attempts and not by the best one.'] },
];
