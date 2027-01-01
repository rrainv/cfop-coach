// The sentences of the practice summary (summary.js), one list for each part. No page code: tests/test_summary.py reads them.
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** `w`: how things are written: { fmt, single, timed: event => name, event: library => name or nothing, key: case => name }. */
export function sentences(x, w) {
  if (!x.days) return [['Nothing logged in this time.']];
  const parts = [[`Practised on ${count(x.days, 'day', 'days')} of ${x.of}, ${!x.minutes ? 'less than a minute' : x.minutes < 120 ? `about ${count(x.minutes, 'minute', 'minutes')}` : `about ${Math.round(x.minutes / 60)} hours`}.`]];
  if (x.reviews) parts[0].push(`${count(x.reviews, 'review', 'reviews')} of cases.`);
  for (const e of x.events) {
    const p = [`${w.timed(e.event)}: ${count(e.solves, 'solve', 'solves')}.`];
    if (e.done != null && e.done < e.solves) p.push(`${e.solves - e.done} DNF.`);
    if (e.median != null) p.push(`Usual time: ${w.fmt(e.median)}.`);
    if (e.before != null && e.median != null) p.push(x.of === 7 ? `In the week before: ${w.fmt(e.before)}.` : `In the ${x.of / 7} weeks before: ${w.fmt(e.before)}.`);
    if (e.best != null) p.push(`Best single: ${w.single(e.best)}.`);
    if (e.ao5 != null) p.push(`Best average of 5: ${w.fmt(e.ao5)}.`);
    parts.push(p);
  }
  if (x.steps.length) parts.push(['Usual times of the steps on the 3x3:', ...x.steps.filter(s => s.usual != null).map(s => `${s.name}: ${w.fmt(s.usual)}.`)]);
  const other = Object.entries(x.elsewhere).filter(([e]) => w.event(e));
  if (x.learned.length) parts.push(['Learned on the 3x3:', `${x.learned.map(w.key).join(', ')}.`]);
  if (other.length) parts.push(other.map(([e, n]) => `Learned, ${w.event(e)}: ${count(n, 'case', 'cases')}.`));
  if (x.missed.length) parts.push(['Missed most often:', `${x.missed.map(([k, n]) => `${w.key(k)} (${n})`).join(', ')}.`]);
  return parts;
}
