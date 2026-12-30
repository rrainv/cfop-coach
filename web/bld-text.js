// Blindfolded course: what each lesson says. {eb} and {cb} become the learner's own buffer letters, {ebp} and {cbp} their
// places. No page code here: tests/test_bld_course.py reads this file.
//   goal: what you can do afterwards.  key: the one rule to keep.  bar: how many of the last rounds have to be right (skill-rules.js);
//   {} is four of five. A lesson without a bar has no exercise that can be checked, and is done once you have read it.
export const LESSONS = [
  { id: 'swap', level: 'The idea', title: 'One letter, one swap', about: 'What a buffer is, and what your hands do for every letter.',
    goal: 'Say what the buffer is, and what one letter does to the cube.', key: 'One letter sends the piece in your buffer home, and the piece that was there comes to the buffer.', show: 'swap', text: {
    all: ['Blindfolded, you send the pieces home one at a time. First you look at the cube and memorise where each piece has to go. Then you put the blindfold on and send them there in that order.',
      'One place is your buffer. For edges yours is {eb}, at {ebp}. For corners it is {cb}, at {cbp}. The piece in the buffer is always the one you send. The piece that was in its way comes back to the buffer, and it is the next to go.'],
    op: ['Old Pochmann does this with one algorithm for edges and one for corners. A short setup brings the target to the swap spot, the algorithm swaps it with the buffer, and then you undo the setup.',
      'Each algorithm also swaps two pieces of the other kind. The next letter swaps them back, so this only matters when the number of letters is odd. The lesson about a whole scramble shows what to do then.'],
    m2: ['For edges you use M2. A short setup brings the target to the back of the top layer, M2 swaps it with the buffer, and then you undo the setup. The next letter puts the middle layer back.',
      'For corners you use Old Pochmann: a setup, one algorithm that swaps the target with the buffer, and the setup undone.'],
    other: ['How your hands do the swap depends on your method. The tracing in the next lessons is the same for all of them.'] } },
  { id: 'letters', level: 'The idea', title: 'Every sticker has a letter', about: 'One letter says which place, and which way round.',
    goal: 'Name the letter of any sticker without counting.', key: 'The letter names the place and the side you look at, so every piece has more than one.', bar: { need: 3, of: 4, check: 1 }, show: 'letters', text: {
    all: ['Every sticker place on a corner or an edge has its own letter. An edge has two letters and a corner has three. So one letter tells you where a piece goes and also which way round.'],
    speffz: ['Your letters go side by side: top, left, front, right, back, bottom. Each side has four, starting at the top left corner or the top edge and going clockwise as you look at that side.'] } },
  { id: 'setups', level: 'The idea', title: 'Setups', about: 'Which layers you may turn to bring a target to the swap spot.',
    goal: 'Find a setup for any letter, and know that it is safe.', key: 'Bring the target to the swap spot, leave everything else the swap needs alone, and undo it backwards.', bar: {}, show: 'swap',
    doit: [['moves', 'Open the setups', 'Say the setup for a letter before you look, then check it on your own cube.']], text: {
    all: ['A setup is a few turns that bring your target to the place where the swap algorithm acts. Then you swap, and you undo the setup: the last move first, and every move the other way.',
      'A setup must leave your buffer alone, and also the other pieces the swap algorithm moves. So only some layers may turn.'],
    op: [['For edges, set up only with L, D and the inner layers M and E.',
      'For corners, use only R, F and D.',
      'These never move the buffer or the pieces the swap algorithm moves on the side.']],
    m2: [['For corners, use only R, F and D.',
      'For edges, turn outer sides only, never M, E or S.',
      'An edge setup may move other pieces on the way, but it ends with the buffer, the top front edge and the bottom back edge back where they were.']],
    other: ['With your buffers, a setup is safe when it ends with your buffer and the other pieces of your swap back where they were.'] } },
  { id: 'hands', level: 'The idea', title: 'From letters to turns', about: 'Two letters, with your eyes open, on your own cube.',
    goal: 'Turn a given memo without a mistake.', key: 'Finish one letter completely, with its setup undone, before you think of the next.', bar: {}, show: 'hands', text: {
    all: ['Now your hands. You get a scramble and the letters that solve it, so there is nothing to trace and nothing to remember. Do the letters one after another with your eyes open.',
      'After the last one the cube is solved. If it is not, one letter went wrong, and the app helps you find out which.',
      ['Say the letter and think where that sticker is.', 'Do the setup. The target is now at the swap spot.', 'Do the swap.', 'Undo the setup: the last move first, every move the other way.', 'Go on to the next letter.']],
    op: ['With one letter two pieces of the other kind are still swapped. That is normal, and the second letter puts it right. So the number of letters here is always even.'],
    m2: ['After one edge letter the middle layer is off. That is normal, and the second letter puts it right. So the number of letters here is always even.'] } },
  { id: 'edges', level: 'Tracing', title: 'Tracing the edges', about: 'Read the letters off the cube, one after another.',
    goal: 'Read the letters of the edges off the cube, from the buffer until the cycle ends.', key: 'Look at the sticker on the letter you just wrote. Where it belongs is your next letter.', bar: {}, tasks: ['edge-first'], text: {
    all: ['Look at the sticker on your buffer, {eb}. It belongs on the side of its own colour, next to the colour on the other side of the piece. The letter of that place is your first letter.',
      'Now look at the sticker on the place you just wrote down and ask the same question. You read everything off the cube as it lies in front of you. Nothing moves yet.',
      'Carry on until you meet the piece that belongs in the buffer. It gets no letter. You have come full circle, and that is why this is called a cycle.'] } },
  { id: 'corners', level: 'Tracing', title: 'Tracing the corners', about: 'The same question, with one more colour.',
    goal: 'Read the letters of the corners off the cube, from the buffer until the cycle ends.', key: 'Only the sticker of the letter itself counts. The other two only tell you which corner.', bar: {}, tasks: ['corner-first'], text: {
    all: ['Corners work the same way. Start at your buffer, {cb}, and look at that one sticker. Its colour tells you the side it belongs on. The other two colours of the piece tell you which corner of that side.',
      'Keep your eye on the sticker of the letter itself. The three stickers of a corner lead to three different letters, and only the one you are looking at counts.'] } },
  { id: 'new', level: 'More than one cycle', title: 'Starting a new cycle', about: 'Why a cycle ends, and how to reach the pieces that are left.',
    goal: 'Notice by yourself that a cycle has ended, and reach the pieces that are left.', key: 'You meet the buffer\u2019s own piece: the cycle is over. Then start on any piece that is still wrong, and end on that same piece.', bar: {}, tasks: ['edge-new', 'corner-new'], text: {
    all: ['Think of the buffer as your hand. You hold one piece, carry it to where it belongs, and pick up the piece that was there. That is one letter.',
      'Sooner or later you pick up the piece that belongs in the buffer. It has nowhere else to go, so you can not carry on. That is the only thing that ever ends a cycle.',
      'If other pieces are still wrong, they form a group of their own. Each one belongs in the place of another one in the group, and none of them leads to your hand. So you have to reach in: put the buffer\u2019s piece down on any of them and pick that one up.',
      'Now carry on as usual. The buffer\u2019s piece is waiting where you put it down. The cycle ends when you bring home the piece that belongs in that place, because then you get the buffer\u2019s piece back. So a new cycle always begins and ends in the same place, and that place gets two letters.'],
    tail: 'Before you call it finished, go over every place once. Each piece should either be in your letters or already be solved.' } },
  { id: 'turned', level: 'More than one cycle', title: 'Flipped and twisted pieces', about: 'In the right place, but the wrong way round.',
    goal: 'Find the pieces that are only turned, and write their two letters.', key: 'A turned piece takes two letters: any of its stickers first, then where that sticker belongs.', bar: {}, tasks: ['edge-turned', 'corner-turned'], text: {
    all: ['A flipped edge or a twisted corner is already in its own place. It is a group of one: it leads only to itself, so no other piece will ever send you there. You have to look for it.',
      'You can not turn a piece where it sits. You take it out and put it back the right way round. That is why it needs two letters.',
      'The first letter takes it out: write any of its letters. The buffer\u2019s piece waits there and the turned piece is in your hand. The second letter puts it back: look at the sticker on the letter you just wrote and ask where it belongs, as always. It is the same place, but another sticker.',
      'A flipped edge has only one other sticker, so its two letters do it in either order. A twisted corner has two others, and only one of them is right. Let the colours tell you which.',
      'If the buffer\u2019s own piece is turned, write nothing for it. Each time you put a piece back turned, the buffer\u2019s piece turns as well, and it comes out right once all the others are.'] } },
  { id: 'whole', level: 'Put it together', title: 'A whole scramble, odd or even', about: 'All edges, all corners, and what an odd number of letters means.',
    goal: 'Trace every scramble to the end, and know whether there is parity.', key: 'Edges and corners are both even or both odd. If they are not, a letter is missing.', bar: {}, tasks: ['whole'], text: {
    all: ['Now a full scramble: all the edges, then all the corners, with everything that comes up on the way.',
      'Count your letters, including the two for each flipped or twisted piece. The edges and the corners are always both even or both odd. If one is odd and the other even, a letter is missing or there is one too many. That makes the count a free check.'],
    op: ['Both odd is called parity. After the edges, two pieces are still swapped, and one extra algorithm between the edges and the corners puts them right: {parity}'],
    m2: ['Both odd is called parity. After the edges, the middle layer is still off, and one extra algorithm between the edges and the corners puts it right: {parity}'] } },
  { id: 'words', level: 'Memorising', title: 'Letters into pictures', about: 'Two letters make a word, two words make a scene.',
    goal: 'Keep eight letters as two small scenes.', key: 'Two letters are one word. Two words are one scene in which the first does something to the second.', bar: {}, show: 'recall', sizes: [2, 4], did: 'Recalled', text: {
    all: ['Twenty loose letters are hard to keep. Ten things you can see are not. So take the letters two at a time and turn each pair into a word for something you can picture.',
      'A good word is a thing or a person, not an idea, and it begins with the first letter of the pair. That way AB and BA never get mixed up. The word itself matters less than using the same one every time.',
      'Then join two words into one small scene. The first does something to the second, so the scene also tells you which came first. Four letters are now one picture.',
      'The words under the letters are yours from Letter pairs, or ideas from your list. Click one to choose another.'],
    example: [['CT', 'cat'], ['BX', 'box'], ['MP', 'map'], ['FR', 'fire']],
    scenes: ['The cat rips open the box.', 'The map falls into the fire.'],
    after: 'Eight letters, two scenes. To get them back, look at each scene and read off who does what: cat, box, map, fire.' } },
  { id: 'places', level: 'Memorising', title: 'Rooms, and going back', about: 'So that the last letters are still there when you need them.',
    goal: 'Keep twelve letters in rooms, in the right order.', key: 'One scene in each room, and always the same way through the rooms.', bar: {}, show: 'recall', sizes: [4, 6, 8, 'whole'], did: 'Recalled', text: {
    all: ['Until now you may have linked one scene to the next. If one link breaks, everything after it is gone. With places that does not happen: every scene is in a room of its own, and you can walk on even if one room is empty.',
      'Take a way you know by heart, such as from your bed to the front door. Choose five stops on it, always in the same order. Put one scene, so two pairs, at each stop. Let the scene do something to the place: the cat does not stand in the hall, it scratches the paint off the door.',
      'Use one way for a while, then another. If you use the same rooms again at once, you may find the pictures from the last cube there. Three or four different ways are plenty.',
      'Pictures fade quickly at first. So go back early: after every two rooms, walk through them once more, and once through everything before you close your eyes. A short second look keeps more than a long first one.'] } },
  { id: 'recall', level: 'Memorising', title: 'Memorise, hide, recall', about: 'What to keep as pictures, what to keep as sounds, and in which order.',
    goal: 'Keep a whole scramble, also while your hands do something else.', key: 'Corners first and as strong pictures, edges last and fresh.', bar: { need: 3, of: 5, check: 1 }, show: 'recall', sizes: [4, 6, 'whole'], did: 'Recalled', text: {
    all: ['You memorise the corners first and the edges last, but you solve the edges first. The edges only have to last for a short while, the corners have to wait until the end.',
      'So give the corners the strong pictures. Put each scene in a room of a way you know, as in the lesson before: your front door, then the hall, then the kitchen. To recall them, walk the same way again.',
      'The edges can be pictures too. Many people keep some of them as sounds instead: say the letters as short syllables, over and over, and start solving at once while they still ring. Try both and keep what holds.',
      'If a single letter is left at the end, it means parity. Keep it as one picture of its own, or as a sound at the very end.',
      'Go over everything once more before you hide it. The second look is quick and saves more solves than a faster first one.'] } },
  { id: 'blind', level: 'Memorising', title: 'Straight from the cube', about: 'Trace and memorise at the same time, without writing anything down.',
    goal: 'Look at a cube and write its letters down without looking again.', key: 'Trace two letters, make the word, join two words, and only then go on.', bar: { need: 3, of: 5, check: 1 }, show: 'blind', did: 'Recalled', text: {
    all: ['Until now the letters stood in front of you. In a solve you read them off the cube and keep them as you go.',
      'Trace two letters, stop, and make the word. Trace two more, make the word, and join the two into a scene. Only then go on. Tracing everything first and memorising afterwards means doing it twice.',
      'Remember which pieces you have visited, or you will miss a new cycle. Touching each piece with a finger as you pass it helps.',
      'You can start a new cycle on any piece you like, and any order that works counts as right here.'] } },
  { id: 'edges-only', level: 'Eyes closed', title: 'Edges only', about: 'Your first real blindfolded solves, with half the letters to remember.',
    goal: 'Solve all the edges with your eyes closed.', key: 'Say the letter, do its moves, undo the setup, and only then think of the next one.', bar: { need: 2, of: 3, check: 1 }, show: 'solve', pieces: 'edges',
    slips: ['Several edges are wrong: most often a setup was not undone, or not backwards. Solve the same letters again slowly with your eyes open.',
      'Two edges are swapped or flipped: one letter was wrong or left out. Trace the same scramble again and compare.'], text: {
    all: ['Only the edges are scrambled, so there is half as much to remember and the corners show you at once if something went wrong.',
      'For each letter do three things: the setup, the swap, the setup undone. Say the letter, do its moves, and only then think of the next one. Slow and even beats fast.',
      'The setup is undone backwards, with every move the other way. That is the step most often forgotten.'],
    op: ['The T perm also swaps two corners each time. After every second letter they are back, so do not worry if you peek and see them off.'],
    m2: ['After every second letter the middle layer is back in line. If you peek after an odd number, it looks worse than it is.'] } },
  { id: 'corners-only', level: 'Eyes closed', title: 'Corners only', about: 'Fewer letters, longer moves.',
    goal: 'Solve all the corners with your eyes closed.', key: 'Be sure which sticker the letter means before you begin its setup.', bar: { need: 2, of: 3, check: 1 }, show: 'solve', pieces: 'corners', text: {
    all: ['Now only the corners. There are about eight letters, but each one has another sticker beside it that is easy to take by mistake. Be sure which side you mean before you begin the setup.',
      'Keep hold of the cube the way you memorised it. If you lose track of which side is on top, do not guess: open your eyes, look at what is left, and take a new scramble.'] } },
  { id: 'full', level: 'Eyes closed', title: 'A full solve', about: 'Corners in, edges in, edges out, corners out.',
    goal: 'Solve a whole cube with your eyes closed, more often than not.', key: 'Corners in, edges in, edges out, parity if it is odd, corners out.', bar: { need: 3, of: 5, check: 1 }, show: 'solve', pieces: '',
    slips: ['Edges and corners are both a little off after an odd number of letters: the parity algorithm was left out or done twice.',
      'Only two or three pieces are wrong: tap them, and the app looks for the letter.'], text: {
    all: ['Memorise the corners, then the edges, and go over both once more. Then close your eyes and solve the edges first, while they are fresh. The corners come last.',
      'Before the corners, stop for a moment and ask whether the number of edge letters was odd. If it was, do the parity algorithm now: {parity}',
      'It is normal that the first ones fail, and often it is a single letter. Then tap the pieces that are wrong, and the app looks for the letter it was.',
      'The Timer has 3BLD as well, for when you want to keep your times. It can find the mistake in the same way.'] } },
  { id: 'm2', level: 'Faster edges: M2', title: 'One turn instead of a T perm', about: 'The same idea with a much shorter swap.',
    goal: 'Find the M2 setup for every letter outside the middle layer.', key: 'Bring the target to the top back with outer turns, then M2, then undo the setup.', bar: {}, show: 'm2', text: {
    all: ['Wait with this until full solves work most of the time. M2 changes only the edges. Tracing, words and corners stay exactly as they are.',
      'The buffer moves to the bottom front edge, and your letter for it is {e:U}. A half turn of the middle layer, M2, swaps that place with the one at the top back. So the setup brings your target to the top back, M2 swaps it, and the setup is undone.',
      'That is one turn where the T perm has fourteen. The setups are short too, and none of them may move the middle layer.',
      'M2 also moves the rest of the middle layer. The next M2 brings it back, as with the corners in the T perm.'] } },
  { id: 'm2-middle', level: 'Faster edges: M2', title: 'The letters in the middle layer', about: 'Six letters that can not be set up, and four that change places.',
    goal: 'Know which moves a letter of the middle layer needs, first or second in its pair.', key: 'First in a pair: its own moves. Second in a pair: four letters trade theirs.', bar: {}, show: 'm2middle', text: {
    all: ['Six letters are in the middle layer themselves, so a setup can not bring them to the top back without breaking it. {e:A} is there already: it is just M2. The other five have a short sequence of their own.',
      'Every M2 also swaps the top front edge with the bottom back edge. After the first letter of a pair those two have changed places. After the second they are back.',
      'So if one of these four comes second in a pair, its place has moved. {e:C} then needs the moves of {e:W}, and {e:W} those of {e:C}. In the same way {e:I} and {e:S} trade.',
      'First in a pair: the letter as it is. Second in a pair: the other one. All other letters never change.'] } },
  { id: 'm2-switch', level: 'Faster edges: M2', title: 'Switching over', about: 'Your new buffer, and a safe way to get used to it.',
    goal: 'Solve the edges with M2 as surely as you did before.', key: 'Begin on the new buffer. The old one is a target like any other now.', bar: { need: 2, of: 3, check: 1 }, show: 'm2switch', text: {
    all: ['The only thing to relearn in tracing is where you begin. Look at {e:U} first instead of your old buffer. The old buffer is now a target like any other, and it has letters too.',
      'With an odd number of letters the middle layer is still off after the edges, and M2 has its own parity algorithm for that: {parity}',
      'Practise the setups until you do not have to think, then do edges only for a while. Go back to full solves when those work.'] } },
  { id: 'turned-algs', level: 'Flips and twists', title: 'Two turned pieces with one alg', about: 'For pieces that are in the right place, but turned.',
    goal: 'See which corner has to turn which way, and turn two pieces with one alg.', key: 'Turn one in place, bring the other to the same spot, undo.', bar: {}, show: 'turned', text: {
    all: ['Until now a flipped edge or a twisted corner cost you two letters. Two of them cost four letters, and that means four setups and four swaps. One alg can turn both where they are.',
      'It has two parts. The first part turns one piece in place, and the rest of that layer stays as it was. Then a turn of the layer brings the second piece to the same spot. Now you undo the first part, and it turns the second piece the opposite way. Turn the layer back, and you are done.',
      'With edges it does not matter which way they turn. With corners it does: one of them turns clockwise and the other one against the clock. So this works for two corners that are twisted in opposite ways.',
      'Do not write letters for these pieces. Keep them as one picture at the end of your memo, for example the two places, and solve them last.'],
    tail: 'All 66 pairs of edges are in the library, and all 28 pairs of corners, each in both directions. The ones in the top layer are a good start, because a turn or two brings most others there.' } },
  { id: 'comm-idea', level: 'Commutators', title: 'Two letters, one sequence', about: 'What a commutator is, and why nothing else moves.',
    goal: 'Read a commutator and turn it without writing it out.', key: '[A, B] is A, B, A undone, B undone.', bar: {}, show: 'comm', direct: true, text: {
    all: ['Two letters move three pieces in a circle: the buffer to the first letter, the first to the second, the second back to the buffer. With single letters that is two setups and two swaps. A commutator does it in one go, usually in eight or nine moves.',
      'It has two parts, and you write them as [A, B]. You do A, then B, then A undone, then B undone.',
      'One part is the interchange. It is a single turn, and it brings one of your three places to another. The other part is the insert. It exchanges one piece of that layer with the third piece, which is outside, and leaves the rest of the layer alone.',
      'If the two parts had nothing in common, undoing them would bring everything back. They share a single place, and so everything comes back except the three pieces.'],
    tail: 'Play it slowly and stop after each part. Watch when the third piece enters the layer.' } },
  { id: 'three-find', level: 'Commutators', title: 'Find one yourself', about: 'The interchange first, then the insert, then the order.',
    goal: 'Find the interchange for three stickers.', key: 'One turn links two of the three. The third must be outside that layer.', bar: {}, show: 'comm', direct: true, quiz: true,
    // each example is played on the simulator by tests/test_bld_library.py; a sticker is named with its own side first
    examples: [{ kind: 'corner', stickers: ['LUB', 'BUR', 'BDR'], alg: '[U, R D R\u2019]' }, { kind: 'edge', stickers: ['UR', 'LU', 'FR'], alg: '[R, U M U\u2019]' }], text: {
    all: ['A sticker is named with its own side first, so BUR is the back sticker of the corner at the back right of the top. The examples here use the buffers LUB for corners and UR for edges. Each one sends the buffer to the second sticker named, that one to the third, and the third back to the buffer.',
      ['Look at your three stickers: the buffer and your two letters.',
        'Find the interchange: the one turn that takes one of them exactly to the place of another. The sticker has to land on the sticker, not just on the same piece.',
        'Check that the third sticker is outside the layer you turn.',
        'Find the insert: a short sequence, often three moves, that takes the third sticker to one of the two places you linked and changes nothing else in the layer of the interchange.'],
      'In LUB, BUR, BDR the interchange is U: it takes LUB to BUR, and BDR is in the bottom layer. The insert is R D R\u2019: R opens the right side, D brings the sticker round, R\u2019 closes it, and BDR has arrived at BUR.',
      'Put them together as [U, R D R\u2019]: U, then R D R\u2019, then U\u2019, then R D\u2019 R\u2019. If the pieces go round the wrong way, do the insert first. [R D R\u2019, U] is the same pair with the two letters swapped.',
      'Edges work the same way. For UR, LU, FR the turn R takes FR to UR, and LU is outside the right layer. The insert U M U\u2019 takes LU to UR, so the alg is [R, U M U\u2019]. Some edges with the middle slice have other shapes. The library shows insert and interchange for each pair.'] } },
  { id: 'three-setup', level: 'Commutators', title: 'Setup and cancel', about: 'When no single turn fits, and the moves that melt away.',
    goal: 'Turn a commutator with a setup, with the moves that melt away already gone.', key: 'Setup, A, B, A undone, B undone, setup undone. Turns of the same side next to each other become one.', bar: {}, show: 'comm', direct: false,
    examples: [{ kind: 'corner', stickers: ['LUB', 'UBR', 'UFR'], alg: '[R: [R D R\u2019, U]]', moves: 'R2 D R\u2019 U R D\u2019 R\u2019 U\u2019 R\u2019' }, { kind: 'edge', stickers: ['UR', 'LD', 'BR'], alg: '[R: [D M D\u2019, R]]', moves: 'R D M D\u2019 R D M\u2019 D\u2019 R2' }], text: {
    all: ['Sometimes no single turn brings one of your stickers to the place of another. Then you do a setup, as with single letters: one or two moves, rarely three, that bring the stickers to where an interchange and an insert exist. Do the setup, find the two parts as before, and undo the setup at the end.',
      'You write it as [S: [A, B]]. The setup stands in front of the colon. Where two parts meet, they often turn the same layer: R and then R becomes R2, and R and then R\u2019 disappears.',
      'In LUB, UBR, UFR the turn U\u2019 takes UFR to UBR, but LUB is in the top layer too, so there is nothing to insert from outside. R moves UFR to BUR and UBR to BDR, and LUB stays. That is the pair of the first example the other way round: [R D R\u2019, U]. With the setup it is [R: [R D R\u2019, U]].',
      'Now cancel. Written out it begins R, then R D R\u2019. The two R turns are one R2, so the moves you do are R2 D R\u2019 U R D\u2019 R\u2019 U\u2019 R\u2019.',
      'An edge example: UR, LD, BR. After the setup R, the turn R takes your buffer sticker to where the BR sticker now is, and D M D\u2019 inserts LD. [R: [D M D\u2019, R]] ends in R\u2019 and R\u2019, which is R2: R D M D\u2019 R D M\u2019 D\u2019 R2.',
      'To choose a setup, try the turns that move one or two of the three stickers. After each, look again for a turn that links two of them with the third outside.'],
    tail: 'A pair can have several commutators of the same length. In the library you can choose the one your hands like best.' } },
  { id: 'comm-mix', level: 'Commutators', title: 'One pair at a time', about: 'You can use the first one today.',
    goal: 'Use the pairs you know in a solve today.', key: 'A pair and its commutator do the same, so you can mix both in one solve.', show: 'mix', text: {
    all: ['You do not have to know them all before you start. After two letters, Old Pochmann and M2 have put everything else back in its place. So a pair of letters and its commutator have exactly the same effect, and in one solve you can use both kinds.',
      'Two things to watch. Take the pairs as you memorised them: the first and second letter, the third and fourth, and so on. And do a commutator on its own, not in the middle of a pair.',
      'If one letter is left at the end, do it as a single letter, with the parity alg as before.',
      'Begin with the corners. That is where a commutator saves the most. Learn a pair and the pair the other way round together, because one is the other backwards.'] } },
  { id: 'floating', level: 'Commutators', title: 'Floating: another place to start', about: 'Two letters less when a new cycle begins.',
    goal: 'Write a new cycle from one of its own pieces.', key: 'A cycle with an odd number of pieces costs two letters less from one of its own places.', bar: {}, show: 'float', text: {
    all: ['A new cycle costs you two letters extra: you reach in with one, and you come back to the same place with another. That is because the pieces of the cycle have nothing to do with your buffer.',
      'For a commutator the buffer is only the place where the three pieces start. So you can start the new cycle on one of its own pieces instead. That place is the buffer for this cycle, and it gets no letter. A cycle of three edges takes four letters from your own buffer and two from one of its own places.',
      'It works out when the cycle has an odd number of pieces: three, five or seven. Then its letters come in whole pairs. With an even number one letter would be left over, so take your own buffer there.',
      'The rest of your memo does not change, because no other piece is touched. Do the floated cycle first and on its own, before the rest of its edges or corners.',
      'You need the pairs from a second buffer for it. Begin with one place, and take one in the top layer: UF or UB for edges, UFR for corners, or the next one if that is your own buffer. The library shows the pairs from each place in the top layer. Choose it above the list of pairs.'],
    tail: 'With all places in the top layer it helps in about one solve out of four or five. So it is worth it when you know most pairs from your own buffer already, and not before.' } },
];

/** Lessons that were joined into another: old id to the one that has its words now. */
export const MOVED = { 'comm-swap': 'three-find', 'comm-setup': 'three-setup' };
/** Marks and results kept under a joined lesson's old id, moved to the new one: { course, done } as they should be. */
export function adopt(course, done) {
  const kept = { ...course }; let marks = [...done];
  for (const [old, now] of Object.entries(MOVED)) {
    if (kept[old]) { kept[now] = { ...kept[old], ...kept[now] }; delete kept[old]; }
    if (marks.includes(old)) marks = [...marks.filter(x => x !== old && x !== now), now];
  }
  return { course: kept, done: marks };
}
