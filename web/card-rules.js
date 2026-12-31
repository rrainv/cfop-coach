// The rules of the letter pair flashcards that need no page: which card comes next, how a time is written, whether a typed answer is right.

/** A card that comes back within this time is still part of the round, so it is asked again before you stop. */
export const SOON = 20 * 60;

/** How long until a card comes back, short enough for a button. */
export function waits(s) {
  if (s < 60) return 'under 1 min';
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400 * .9) return `${Math.max(1, Math.round(s / 3600))} h`;
  const d = Math.max(1, Math.round(s / 86400));
  return d < 60 ? `${d} d` : d < 700 ? `${Math.round(d / 30.4)} months` : `${(d / 365).toFixed(1)} years`;
}

/** A round: `rest` are the cards not asked yet, `back` those that come again soon: {card, at}. */
export const roundOf = cards => ({ rest: [...cards], back: [] });
/** Takes the next card out of the round. One whose time has come goes first, and at the end nobody waits for the clock. */
export function draw(r, now) {
  r.back.sort((a, b) => a.at - b.at);
  if (r.back.length && (r.back[0].at <= now || !r.rest.length)) return r.back.shift().card;
  return r.rest.shift() || null;
}
/** Puts a card back that comes again in `seconds`. True when that is still in this round. */
export function comeBack(r, card, seconds, now) {
  if (seconds > SOON) return false;
  r.back.push({ card, at: now + seconds * 1000 });
  return true;
}
/** The three numbers over a card: new ones, ones in the middle of being learned, reviews. */
export function counts(r) {
  const all = [...r.rest, ...r.back.map(x => x.card)], kind = c => c.new ? 'fresh' : c.learning ? 'steps' : 'old';
  return all.reduce((n, c) => ({ ...n, [kind(c)]: n[kind(c)] + 1 }), { fresh: 0, steps: 0, old: 0 });
}

const bare = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Whether what you typed is the answer. For a word any part between commas or slashes will do. */
export function right(card, said) {
  if (card.deck === 'letters') return bare(said).replace(/ /g, '') === card.pair.toLowerCase();
  const want = card.word.split(/[,;/]/).map(bare).filter(Boolean);
  return !!bare(said) && (want.includes(bare(said)) || bare(said) === bare(card.word));
}

/** Takes a card out of a round, wherever it waits. */
export function without(round, card) {
  const other = c => c.pair !== card.pair || c.deck !== card.deck;
  round.rest = round.rest.filter(other); round.back = round.back.filter(b => other(b.card));
}
