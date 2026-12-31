// The parts of web/course.js that need no page: what can go wrong in a lesson, and which cases a round asks for. tests/test_courses.py runs them.
/** "You see this. Do that." or "You see this: do that. And that.": what you see, and what to do about it. */
export const split = text => {
  const [, first, rest] = text.match(/^(.*?[.?!])\s+(?=[\p{Lu}])(.*)$/su) || [null, text, ''], at = first.indexOf(': ');
  if (at < 0) return { what: first, fix: rest };
  const more = first.slice(at + 2); return { what: `${first.slice(0, at)}.`, fix: `${more[0].toUpperCase()}${more.slice(1)} ${rest}`.trim() };
};
/** Every round can go wrong in these ways. */
export const COMMON = {
  misread: { what: 'You took it for something else.', fix: 'Say out loud what you see before you choose: where the odd piece is, and what is next to it.' },
  moves: { what: 'The moves did not do it.', fix: 'Do them slowly once more and look at the puzzle after every turn. Where it stops being what you expected is the place to look at.' },
  thread: { what: 'You lost the thread of the alg.', fix: 'Do the alg five times without a pause, then again with a stop in the middle.' },
  help: { what: 'You asked for help.', fix: 'That is what the button is for. Try the next one without it.' },
};
/** The things a lesson names under "It does not look like the picture?": the first sentence says what you see, the rest what to do. */
export const slipsOf = l => ({ ...COMMON, ...Object.fromEntries((l.slips || []).map((s, i) => [`${l.id}-${i + 1}`, split(s)])) });

/** The cases a round takes: a set, a list of ids or sets, or a test. */
export function casesOf(cases, which) {
  if (typeof which === 'function') return cases.filter(which);
  const list = [which].flat();
  return cases.filter(c => list.includes(c.id) || list.includes(c.set) || list.includes(`${c.set}:${c.group}`));
}
/** One of `list`, not the one before when there is another. */
export const other = (list, last, rnd = Math.random) => { const free = list.filter(x => x !== last), from = free.length ? free : list; return from[Math.floor(rnd() * from.length)]; };
/** `n` choices with the right one among them, in the order of `list`. */
export function choicesOf(list, right, n = 4, rnd = Math.random) {
  const rest = list.filter(x => x !== right).map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).slice(0, n - 1).map(x => x[1]);
  return list.filter(x => x === right || rest.includes(x));
}
const clock = ms => ms >= 60000 ? `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}` : `${(ms / 1000).toFixed(1)} s`;
/** What the plans on the page Stuck can watch: the time on the timer, and the rounds of these lessons: { id: title }. */
export const watchOf = lessons => ({
  total: { name: 'Time of a solve, in the middle of your last 20 on the timer', read: d => d.lately?.total ?? null, show: clock },
  ...Object.fromEntries(Object.entries(lessons).map(([id, title]) => [id, { name: `Rounds right, of your last 10 in "${title}"`, read: d => d.share(id), show: v => `${Math.round(v * 100)}%`, up: true }])),
});
/** True when your last 20 solves are no faster than the 20 before them. */
export const standsStill = d => !!(d.lately?.total && d.before?.total && d.lately.solves > 9 && d.before.solves > 9 && d.lately.total > d.before.total * .98);
/** How often these things went wrong lately, by the letters they begin with. */
export const slipSum = (d, ...names) => Object.entries(d.slips).filter(([k]) => names.some(n => k === n || k.startsWith(`${n}-`))).reduce((n, x) => n + x[1], 0);
/** Buttons of a plan. */
export const linksOf = (event, lessons) => ({ lesson: id => ({ words: lessons.find(l => l.id === id).title, to: [event, `lesson:${id}`] }), page: (words, ...to) => ({ words, to }) });
