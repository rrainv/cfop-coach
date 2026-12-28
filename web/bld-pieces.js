// What a memo does to the pieces, one letter at a time: the piece in your hand (the buffer) and the groups it belongs to.
const NAME = { W: 'white', Y: 'yellow', G: 'green', B: 'blue', R: 'red', O: 'orange' };
const TITLE = { first: 'Your hand, and the pieces it leads to', new: 'A group of its own', turned: 'In its own place, the wrong way round' };

/** `now`: a place that is about to swap with the buffer. `mine`: the place where the buffer's own piece is waiting. */
export function piecesHtml(view, at, letter, waiting) {
  const frame = view.frames[at], target = frame.findIndex(p => p.letters.includes(letter));
  const box = i => {
    const p = frame[i], own = i === waiting;
    const say = p.status === 'home' ? 'home' : own ? 'buffer\u2019s piece, waiting' : p.status === 'turned' ? 'home, but turned' : `goes to ${p.to}`;
    return `<div class="pbox${i === 0 ? ' hand' : ''}${i === target ? ' target' : ''} ${p.status}${own ? ' waiting' : ''}"><div class="pcols">${p.letters.map((l, k) => `<span class="pcell"><i style="background:var(--c-${p.colours[k]})" title="${NAME[p.colours[k]]}"></i>${l}</span>`).join('')}</div><small>${i === 0 ? 'in your hand, ' : ''}${say}</small></div>`;
  };
  return view.groups.map((g, n) => `<div class="pgroup"><div class="muted">${n === 0 ? TITLE.first : TITLE[g.what]}</div><div class="prow">${g.places.map(box).join('')}</div></div>`).join('');
}

/** The place where the buffer's own piece was put down, before letter `at` (or -1). */
export function waitingAt(view, steps, at) {
  let place = -1;
  for (let i = 0; i < at; i++) {
    if (steps[i].why === 'new') place = view.frames[0].findIndex(p => p.letters.includes(steps[i].letter));
    else if (steps[i].closes) place = -1;
  }
  return place;
}

/** What happens to the pieces with this letter, and why it is this one. `stop`: the moment before a new cycle. */
export function story(view, steps, at, things, stop = false) {
  const s = steps[at], prev = steps[at - 1], hand = view.frames[at][0];
  const turnedToo = hand.status === 'turned' ? ' It is still the wrong way round, and that puts itself right by the end.' : '';
  if (!s) return `${prev.closes ? 'The piece in your hand is the buffer\u2019s own again, so this cycle is over too. ' : 'The piece in your hand is the buffer\u2019s own. '}Every piece is home. The ${things} are done.`;
  if (s.why === 'new') {
    const over = !prev ? 'The piece in your hand is already the buffer\u2019s own.' : 'The piece in your hand is now the buffer\u2019s own. It has nowhere else to go, so the cycle ends here.';
    if (stop) return `${over}${turnedToo} ${s.turned ? 'But one piece is still wrong. It belongs exactly where it is, only turned the right way. It leads to itself, so no other piece ever sends you there.' : 'But look at the other group: each piece goes to a place inside the group, and none goes to your hand. That is why you never got there.'}`;
    if (s.turned) return `Reach in yourself. Write ${s.letter}: the buffer\u2019s piece waits there, and you pick up the turned one.`;
    return `Reach in yourself. Write ${s.letter}: the buffer\u2019s piece waits there, and you pick up the piece that was at ${s.letter}.`;
  }
  if (s.closes) {
    const first = steps.slice(0, at).reverse().find(x => x.why === 'new'), same = first.letter === s.letter;
    if (first.turned) return `You hold the turned piece, and its sticker from ${first.letter} belongs at ${s.letter}: the same place, another sticker. Write ${s.letter}. It goes back the right way round, and the buffer\u2019s piece that was waiting there is back in your hand.`;
    return `The piece in your hand goes to ${s.letter}. ${same ? 'That is exactly where the buffer\u2019s piece is waiting.' : `That is the same place as ${first.letter}, only another sticker of it, and the buffer\u2019s piece is waiting there.`} Write ${s.letter}. This piece is home, and the buffer\u2019s piece is back in your hand. That is what ends the cycle.`;
  }
  return `The piece in your hand goes to ${s.letter}. Write ${s.letter}: it is home now, and you pick up the piece that was there.`;
}
