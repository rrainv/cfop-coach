// How a case can land in front of you, and what to do then. No page code here: tests/test_reading.py runs it.
const TURNS = ['', 'U', 'U2', "U'"];
export const turnWord = t => t || 'no turn';
/** The turns that bring a case to your alg. `rs` = the clockwise U turns that look like this, `pre` = the turn your alg starts from. */
export const turnsTo = (rs, pre = '') => rs.map(r => TURNS[(TURNS.indexOf(pre) - r + 4) % 4]);

const spin = top => [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => top[i]).join('');
const repeats = top => { let t = top; for (let i = 0; i < 3; i++) if ((t = spin(t)) === top) return true; return false; };
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

/** Lookalikes whose algs start from the same position can be told apart during the turn. `twins` = [[id, mask of the alg you use]]. */
export function whenToTurn(mask, recog, twins) {
  const top = mask.slice(0, 9);
  if (!twins.length) return recog.rule ? 'No other case has this exact top, but its mirror image comes close, so check a side before you turn.' : 'No other case has this top, so one look is enough.';
  if (repeats(top)) return 'This top looks the same from more than one side, so read the sides before you turn.';
  const away = twins.filter(([, m]) => m.slice(0, 9) !== top).map(([id]) => `OLL ${id}`);
  if (!away.length) return `Turn while you look: ${twins.length > 1 ? 'all these' : 'both'} algs start from the same position. ${recog.apart}`.trim();
  return `Decide before you turn. With the algs you use, ${list(away)} ${away.length > 1 ? 'start' : 'starts'} from another position.`;
}

const LOPSIDED = ['110', '011', '100', '001'];
/** The visible sides worth outlining: the lopsided ones, or every side that shows yellow. */
export function telling(mask) {
  const sides = [['F', mask.slice(15, 18)], ['R', [...mask.slice(12, 15)].reverse().join('')]], lop = sides.filter(([, s]) => LOPSIDED.includes(s));
  return (lop.length ? lop : sides.filter(([, s]) => s.includes('1'))).map(([f]) => f);
}

// ---------- a round of lookalikes ----------
const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Every case from all four sides, as often as each other, and never the same picture twice running. */
export function dealRound(ids, rnd = Math.random) {
  const all = ids.flatMap(id => [0, 1, 2, 3].map(r => ({ id, r }))), spare = Math.max(0, 12 / ids.length - 4);
  const more = ids.flatMap(id => shuffle([0, 1, 2, 3], rnd).slice(0, spare).map(r => ({ id, r }))), same = (a, b) => a && b && a.id === b.id && a.r === b.r;
  for (;;) { const deal = shuffle([...all, ...more], rnd); if (!deal.some((x, i) => same(x, deal[i - 1]))) return deal; }
}
const turned = (top, r) => { for (; r > 0; r--) top = spin(top); return top; };
/** The turn that puts a lookalike's top in the same position as the one on screen. */
export const twinTurn = (shown, twin) => Math.max(0, [0, 1, 2, 3].findIndex(r => turned(twin.slice(0, 9), r) === shown.slice(0, 9)));
/** Which of these algs starts with the top where yours does, or -1. */
export const sameStart = (mask, others) => others.findIndex(m => m.slice(0, 9) === mask.slice(0, 9));

const TOP = ['', 'U', 'U2', "U'"];
/** The turn that takes `t` back. */
export const undone = t => ({ U: "U'", "U'": 'U' })[t] || t;
/** What to do with the top before an alg: one turn, or two of them made into one. */
export const topFirst = (...turns) => { const t = TOP[turns.reduce((n, x) => n + Math.max(0, TOP.indexOf(x || '')), 0) % 4]; return t ? `Turn the top ${t} first` : 'No turn of the top needed first'; };
