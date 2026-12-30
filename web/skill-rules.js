// When a skill is passed and when it comes back, worked out from the rounds that were kept (/api/tries). No page code: tests/test_skills.py runs it.
//   Learning:  so many of the last few rounds right, without help, and the skill is passed.
//   Coming back: after 1, 4 and 14 days. Two right and it rests longer; two wrong and it is asked again the next day.
//   Wrong at two checks in a row and it is learned anew, beginning with the lesson.
export const RETURNS = [1, 4, 14];
export const BAR = { need: 4, of: 5, check: 2 };
const MISS = 2;
/** The day of a moment on this computer's calendar, as a number. */
export const dayOf = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };

/** `tries` of one skill, oldest first, as { ok, slip, ts }. */
export function stateOf(tries, bar = BAR, now = Date.now()) {
  const { need, of, check } = { ...BAR, ...bar }, today = dayOf(now);
  let last = [], passed = false, again = false, step = 0, due = null, missed = 0, ok = 0, bad = 0;
  for (const t of tries) {
    const day = dayOf(t.ts);
    if (!passed) {
      last = [...last, t.ok ? 1 : 0].slice(-of);
      if (last.reduce((a, b) => a + b, 0) >= need) { passed = true; again = false; step = missed = ok = bad = 0; due = day + RETURNS[0]; }
      continue;
    }
    if (due === null || day < due) continue;                    // more practice in between changes nothing
    if (t.ok) ok++; else bad++;
    if (ok >= check) { step++; due = step < RETURNS.length ? day + RETURNS[step] : null; missed = ok = bad = 0; }
    else if (bad >= MISS) {
      missed++; ok = bad = 0; step = 0; due = day + RETURNS[0];
      if (missed >= 2) { passed = false; again = true; last = []; due = null; missed = 0; }
    }
  }
  const isDue = passed && due !== null && due <= today;
  return { rounds: tries.length, last, right: last.filter(Boolean).length, need, of, check, passed, again, step, due, isDue, held: passed && due === null,
    inDays: passed && due !== null ? Math.max(0, due - today) : null, checked: { ok, bad } };
}

/** The slip that keeps coming back: [name, how often], among the last ten rounds, or null when none was there twice. */
export function worstSlip(tries) {
  const n = {}; tries.slice(-10).forEach(t => { if (!t.ok && t.slip) n[t.slip] = (n[t.slip] || 0) + 1; });
  const [top] = Object.entries(n).sort((a, b) => b[1] - a[1]);
  return top && top[1] > 1 ? top : null;
}
/** Share of right rounds among the last `n`, or null while there are fewer than four. */
export const shareRight = (tries, n = 10) => { const t = tries.slice(-n); return t.length < 4 ? null : t.filter(x => x.ok).length / t.length; };
