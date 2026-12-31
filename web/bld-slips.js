// What can go wrong blindfolded, and what to do about it. The names are kept with every round (/api/tries).
//   what: said right after the round, and counted ("three times")   fix: what to do in the next round   lesson: where it is explained
export const SLIPS = {
  // tracing
  sticker: { what: 'You named the right piece, but another of its stickers.', fix: 'Say the colour you look at first. The letter is always on the side of that colour.', lesson: { edge: 'edges', corner: 'corners' } },
  side: { what: 'You wrote a place that does not fit the colours.', fix: 'Two questions, in this order: which side has this colour, and which side has the other colour of the piece?', lesson: { edge: 'edges', corner: 'corners' } },
  buffer: { what: 'You wrote a letter of your buffer.', fix: 'The buffer never gets a letter. When you meet its own piece, the cycle is over.', lesson: 'new' },
  early: { what: 'You stopped while pieces were still wrong.', fix: 'Before you finish, go over every place once: it is either in your letters or already solved.', lesson: 'new' },
  back: { what: 'You left out the last letter of a new cycle.', fix: 'A new cycle ends in the place where it began, so that place is written twice.', lesson: 'new' },
  solved: { what: 'You started a new cycle on a piece that is already solved.', fix: 'Compare both colours with the centres before you start on a piece.', lesson: 'new' },
  late: { what: 'You went on after everything was solved.', fix: 'Count what you have visited. Touching each piece as you pass it helps.', lesson: 'new' },
  turned: { what: 'You did not see a piece that is only turned.', fix: 'Look for them before you trace: a piece whose colours belong right there, but the wrong way round.', lesson: 'turned' },
  twist: { what: 'You turned a piece the wrong way.', fix: 'Look at the sticker on the first of the two letters. Its colour names the side of the second.', lesson: 'turned' },
  signs: { what: 'You counted the turned pieces wrong.', fix: 'Look at the buffer\u2019s own piece as well. The signs of the corners add up to nothing or to three, and flipped edges are an even number.', lesson: 'twist-ways' },
  parity: { what: 'You had the parity wrong.', fix: 'Count the letters, with two for each turned piece. Odd means parity.', lesson: 'whole' },
  help: { what: 'You asked for help.', fix: 'That is what the button is for. Try the next one without it.' },
  // remembering
  swapped: { what: 'The two letters of a pair came back the other way round.', fix: 'Take a word that begins with the first letter of the pair.', lesson: 'words' },
  moved: { what: 'You had the pair, but in another place.', fix: 'Let the first picture do something to the second, so that the scene says which comes first.', lesson: 'words' },
  mixed: { what: 'Another pair came to mind.', fix: 'Give that picture one detail you cannot mix up, or take another word.', lesson: 'words' },
  gone: { what: 'A pair was gone.', fix: 'Go back over the pictures after every two rooms, and once more before you close your eyes.', lesson: 'places' },
  memo: { what: 'The letters you remembered were not the right ones.', fix: 'Trace the same scramble again on paper, and see whether you traced it wrong or remembered it wrong.', lesson: 'blind' },
  slow: { what: 'All the letters were there, but some came late.', fix: 'Call up the next picture while you still say the last letter. A pair that is late twice needs another word.', lesson: 'steady' },
  what: { what: 'You took one kind of mistake for another.', fix: 'Count first: how many pieces are wrong, of which kind, and whether they are in the wrong place or only turned.', lesson: 'after' },
  rate: { what: 'The pace does not fit the rate.', fix: 'Ask first whether there is a result already, and then how often this pace works.', lesson: 'pace' },
  // turning
  setup: { what: 'A setup did not bring the target to the swap spot.', fix: 'Look at the sticker of the letter only, and follow it with every turn of the setup.', lesson: 'setups' },
  undo: { what: 'A setup was not undone.', fix: 'Say "back" to yourself after every swap.', lesson: 'hands' },
  undoway: { what: 'A setup was undone the wrong way round.', fix: 'Last move first, and every move the other way.', lesson: 'hands' },
  skip: { what: 'A letter was left out.', fix: 'Say each letter before its setup, also the second one of a pair.', lesson: 'hands' },
  order: { what: 'Two letters were done the other way round.', fix: 'Take a word that begins with the first letter of the pair.', lesson: 'words' },
  switch: { what: 'The second letter of a pair kept its own M2 moves.', fix: 'Second in a pair, four letters of the middle layer trade their moves.', lesson: 'm2-middle' },
  trade: { what: 'You changed the moves of a letter that keeps its own.', fix: 'Only four letters trade their moves, and only when they come second in their pair.', lesson: 'm2-middle' },
  mixup: { what: 'Two letters were done the other way round.', fix: 'Put a finger on the letter you are at, and move on only when its setup is undone.', lesson: 'hands' },
  lost: { what: 'You lost your place while turning.', fix: 'Turn slower than you think you need to. Finish each letter before you think of the next.', lesson: 'hands' },
  // commutators
  link: { what: 'You chose a turn that does not link two of the stickers.', fix: 'The sticker has to land on the sticker, not just on the same piece.', lesson: 'three-find' },
  moves: { what: 'The moves were not the ones of the commutator.', fix: 'Write the four parts down one after another: A, B, A undone, B undone.', lesson: 'comm-idea' },
  cancel: { what: 'The moves are right, but some of them can still melt together.', fix: 'Look where two parts meet. Two turns of the same side there become one, or none.', lesson: 'three-setup' },
};
/** The lesson that explains a slip, or undefined. */
export const lessonFor = (slip, kind = 'edge') => { const l = SLIPS[slip]?.lesson; return l && (typeof l === 'string' ? l : l[kind]); };
