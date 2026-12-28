// Blindfolded course: what each lesson says. {eb} and {cb} become the learner's own buffer letters, {ebp} and {cbp} their
// places. No page code here: tests/test_bld_course.py reads this file.
export const LESSONS = [
  { id: 'swap', level: 'The idea', title: 'One letter, one swap', about: 'What a buffer is, and what your hands do for every letter.', show: 'swap', text: {
    all: ['Blindfolded, you send the pieces home one at a time. First you look at the cube and memorise where each piece has to go. Then you put the blindfold on and send them there in that order.',
      'One place is your buffer. For edges yours is {eb}, at {ebp}. For corners it is {cb}, at {cbp}. The piece in the buffer is always the one you send. The piece that was in its way comes back to the buffer, and it is the next to go.'],
    op: ['Old Pochmann does this with one algorithm for edges and one for corners. A short setup brings the target to the swap spot, the algorithm swaps it with the buffer, and then you undo the setup.',
      'Each algorithm also swaps two pieces of the other kind. The next letter swaps them back, so this only matters when the number of letters is odd. The last lesson is about that.'],
    m2: ['For edges you use M2. A short setup brings the target to the back of the top layer, M2 swaps it with the buffer, and then you undo the setup. The next letter puts the middle layer back.',
      'For corners you use Old Pochmann: a setup, one algorithm that swaps the target with the buffer, and the setup undone.'],
    other: ['How your hands do the swap depends on your method. The tracing in the next lessons is the same for all of them.'] } },
  { id: 'letters', level: 'The idea', title: 'Every sticker has a letter', about: 'One letter says which place, and which way round.', show: 'letters', text: {
    all: ['Every sticker place on a corner or an edge has its own letter. An edge has two letters and a corner has three. So one letter tells you where a piece goes and also which way round.'],
    speffz: ['Your letters go side by side: top, left, front, right, back, bottom. Each side has four, starting at the top left corner or the top edge and going clockwise as you look at that side.'] } },
  { id: 'edges', level: 'Tracing', title: 'Tracing the edges', about: 'Read the letters off the cube, one after another.', tasks: ['edge-first'], text: {
    all: ['Look at the sticker on your buffer, {eb}. It belongs on the side of its own colour, next to the colour on the other side of the piece. The letter of that place is your first letter.',
      'Now look at the sticker on the place you just wrote down and ask the same question. You read everything off the cube as it lies in front of you. Nothing moves yet.',
      'Carry on until you meet the piece that belongs in the buffer. It gets no letter. You have come full circle, and that is why this is called a cycle.'] } },
  { id: 'corners', level: 'Tracing', title: 'Tracing the corners', about: 'The same question, with one more colour.', tasks: ['corner-first'], text: {
    all: ['Corners work the same way. Start at your buffer, {cb}, and look at that one sticker. Its colour tells you the side it belongs on. The other two colours of the piece tell you which corner of that side.',
      'Keep your eye on the sticker of the letter itself. The three stickers of a corner lead to three different letters, and only the one you are looking at counts.'] } },
  { id: 'new', level: 'More than one cycle', title: 'Starting a new cycle', about: 'Why a cycle ends, and how to reach the pieces that are left.', tasks: ['edge-new', 'corner-new'], text: {
    all: ['Think of the buffer as your hand. You hold one piece, carry it to where it belongs, and pick up the piece that was there. That is one letter.',
      'Sooner or later you pick up the piece that belongs in the buffer. It has nowhere else to go, so you can not carry on. That is the only thing that ever ends a cycle.',
      'If other pieces are still wrong, they form a group of their own. Each one belongs in the place of another one in the group, and none of them leads to your hand. So you have to reach in: put the buffer\u2019s piece down on any of them and pick that one up.',
      'Now carry on as usual. The buffer\u2019s piece is waiting where you put it down. The cycle ends when you bring home the piece that belongs in that place, because then you get the buffer\u2019s piece back. So a new cycle always begins and ends in the same place, and that place gets two letters.'],
    tail: 'Before you call it finished, go over every place once. Each piece should either be in your letters or already be solved.' } },
  { id: 'turned', level: 'More than one cycle', title: 'Flipped and twisted pieces', about: 'In the right place, but the wrong way round.', tasks: ['edge-turned', 'corner-turned'], text: {
    all: ['A flipped edge or a twisted corner is already in its own place. It is a group of one: it leads only to itself, so no other piece will ever send you there. You have to look for it.',
      'You can not turn a piece where it sits. You take it out and put it back the right way round. That is why it needs two letters.',
      'The first letter takes it out: write any of its letters. The buffer\u2019s piece waits there and the turned piece is in your hand. The second letter puts it back: look at the sticker on the letter you just wrote and ask where it belongs, as always. It is the same place, but another sticker.',
      'A flipped edge has only one other sticker, so its two letters do it in either order. A twisted corner has two others, and only one of them is right. Let the colours tell you which.',
      'If the buffer\u2019s own piece is turned, write nothing for it. Each time you put a piece back turned, the buffer\u2019s piece turns as well, and it comes out right once all the others are.'] } },
  { id: 'whole', level: 'Put it together', title: 'A whole scramble, odd or even', about: 'All edges, all corners, and what an odd number of letters means.', tasks: ['whole'], text: {
    all: ['Now a full scramble: all the edges, then all the corners, with everything that comes up on the way.',
      'Count your letters, including the two for each flipped or twisted piece. The edges and the corners are always both even or both odd. If one is odd and the other even, a letter is missing or there is one too many. That makes the count a free check.'],
    op: ['Both odd is called parity. After the edges, two pieces are still swapped, and one extra algorithm between the edges and the corners puts them right: {parity}'],
    m2: ['Both odd is called parity. After the edges, the middle layer is still off, and one extra algorithm between the edges and the corners puts it right: {parity}'] } },
  { id: 'words', level: 'Memorising', title: 'Letters into pictures', about: 'Two letters make a word, two words make a scene.', show: 'recall', sizes: [2, 4], did: 'Recalled', text: {
    all: ['Twenty loose letters are hard to keep. Ten things you can see are not. So take the letters two at a time and turn each pair into a word for something you can picture.',
      'A good word is a thing or a person, not an idea, and it begins with the first letter of the pair. That way AB and BA never get mixed up. The word itself matters less than using the same one every time.',
      'Then join two words into one small scene. The first does something to the second, so the scene also tells you which came first. Four letters are now one picture.',
      'The words under the letters are yours from Letter pairs, or ideas from your list. Click one to choose another.'],
    example: [['CT', 'cat'], ['BX', 'box'], ['MP', 'map'], ['FR', 'fire']],
    scenes: ['The cat rips open the box.', 'The map falls into the fire.'],
    after: 'Eight letters, two scenes. To get them back, look at each scene and read off who does what: cat, box, map, fire.' } },
  { id: 'recall', level: 'Memorising', title: 'Memorise, hide, recall', about: 'What to keep as pictures, what to keep as sounds, and in which order.', show: 'recall', sizes: [4, 6, 'whole'], did: 'Recalled', text: {
    all: ['You memorise the corners first and the edges last, but you solve the edges first. The edges only have to last for a short while, the corners have to wait until the end.',
      'So give the corners the strong pictures. Put each scene in a place you know well, such as your front door, then the hall, then the kitchen. To recall them, walk the same way again.',
      'The edges can be pictures too. Many people keep some of them as sounds instead: say the letters as short syllables, over and over, and start solving at once while they still ring. Try both and keep what holds.',
      'If a single letter is left at the end, it means parity. Keep it as one picture of its own, or as a sound at the very end.',
      'Go over everything once more before you hide it. The second look is quick and saves more solves than a faster first one.'],
    tail: 'Start with four pairs. Once they come back most of the time, take six, then a whole scramble.' } },
  { id: 'blind', level: 'Memorising', title: 'Straight from the cube', about: 'Trace and memorise at the same time, without writing anything down.', show: 'blind', did: 'Recalled', text: {
    all: ['Until now the letters stood in front of you. In a solve you read them off the cube and keep them as you go.',
      'Trace two letters, stop, and make the word. Trace two more, make the word, and join the two into a scene. Only then go on. Tracing everything first and memorising afterwards means doing it twice.',
      'Remember which pieces you have visited, or you will miss a new cycle. Touching each piece with a finger as you pass it helps.',
      'You can start a new cycle on any piece you like, and any order that works counts as right here.'] } },
];
