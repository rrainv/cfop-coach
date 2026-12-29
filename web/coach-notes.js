// What the coach can tell from your own numbers, and when it keeps quiet. No page code here: tests/test_coach_qa.py runs it.
// Every note names what it comes from, what to do in the next ten minutes, and how you know it helped.

/** How a solve usually splits, from the same rule of thumb as the coach's targets (app/coach.py SHARE). */
export const USUAL_SHARE = { Cross: .14, F2L: .57, OLL: .13, PLL: .16, 'Cross and F2L': .71, 'Last layer': .29 };
const PRACTISE = {
  Cross: ['cross', 'Cross trainer', 'Solve crosses in the trainer. Plan the whole cross before the first turn.'],
  F2L: ['ahead', 'Look-ahead drills', 'Do one round of Follow the next pair, then solve slowly enough that you never stop.'],
  'Cross and F2L': ['ahead', 'Look-ahead drills', 'Do one round of Follow the next pair. To see whether it is the cross or the pairs, time four steps.'],
  OLL: ['oll', 'OLL cases', 'Take the OLL cases you hesitate on and drill them.'],
  PLL: ['pll', 'PLL cases', 'Take the PLL cases you hesitate on and drill them.'],
  'Last layer': ['oll', 'OLL cases', 'Drill the last layer cases you hesitate on. To see whether it is OLL or PLL, time four steps.'],
};
const STEP_SOLVES = 12, OVER = .05, WORTH = .8;          // solves with steps, share above usual, seconds it must be worth
const CASE_TIMES = 5, COMPARED = 4, SLOWER = 1.4, LOSES = .5, LAPSES = 3, SPREAD_SOLVES = 25, SPREAD = .18;
const sec = ms => `${(ms / 1000).toFixed(1)} s`;
const pct = x => `${Math.round(100 * x)}%`;
export const middle = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const label = key => key.replace(':', ' ').replace(/^\w+/, w => w.toUpperCase());

/** The one step that takes clearly more of your solve than usual. `a` is /api/solves/steps. */
export function stepNote(a) {
  if (!a || a.count < STEP_SOLVES) return null;
  const whole = a.steps.reduce((n, s) => n + (s.usual || 0), 0);
  const worst = a.steps.filter(s => s.usual && USUAL_SHARE[s.name]).map(s => ({ s, over: s.share - USUAL_SHARE[s.name] }))
    .filter(x => x.over >= OVER && x.over * whole >= WORTH * 1000).sort((x, y) => y.over - x.over)[0];
  if (!worst) return null;
  const { s, over } = worst, [to, button, todo] = PRACTISE[s.name];
  return {
    id: `step:${s.name}`, title: `${s.name} takes more of your solve than usual`, minutes: 10,
    why: `${s.name} is ${pct(s.share)} of your time, ${sec(s.usual)}, from your last ${a.count} solves with step times. About ${pct(USUAL_SHARE[s.name])} is usual. The difference is about ${sec(over * whole)}. The usual share is a rule of thumb.`,
    todo, check: `Time 12 more solves in steps. It helped if the usual ${s.name} time in Statistics is below ${sec(s.usual)}.`,
    action: { type: 'tab', to, button },
  };
}

/** Your solves swing a lot. `times` in ms, oldest first, without DNFs. */
export function spreadNote(times, a) {
  const t = times.slice(-50);
  if (t.length < SPREAD_SOLVES) return null;
  const s = [...t].sort((x, y) => x - y), usual = middle(t), slow = s[Math.floor(.75 * (s.length - 1))];
  if ((slow - usual) / usual < SPREAD || slow - usual < 1000) return null;
  const where = a && a.count >= STEP_SOLVES && a.varies;
  return {
    id: 'spread', title: 'Your times swing a lot', minutes: 10,
    why: `Your last ${t.length} solves are usually ${sec(usual)}, but one in four takes ${sec(slow)} or more.${where ? ` In your step times, ${a.varies} varies the most.` : ''}`,
    todo: where ? `Do 12 solves and, after each slow one, write down what happened during ${a.varies}.`
      : 'Turn on Steps in the timer and do 12 solves. That shows which part the slow ones lose their time in.',
    check: `It helped if one in four of your next 25 solves no longer reaches ${sec(slow)}.`,
    action: { type: 'timer', button: 'Open the timer' },
  };
}

/** Known cases that are slow, split into finding the case and turning it. `moves` = {key: length of your alg},
 *  `rested` = the cases that had a speed round in the last days. */
export function caseNotes(states, moves = {}, rested = []) {
  const out = [];
  for (const stage of ['oll', 'pll']) {
    const rows = [];
    for (const [key, s] of Object.entries(states)) {
      if (!key.startsWith(stage + ':') || !['learning', 'shaky', 'comfortable', 'mastered'].includes(s.status)) continue;
      const look = (s.telemetry?.recog_ms || []).slice(-10), turn = (s.telemetry?.exec_ms || []).slice(-10);
      rows.push({ key, look: look.length >= CASE_TIMES ? middle(look) : null, turn: turn.length >= CASE_TIMES ? middle(turn) : null, n: moves[key] });
    }
    const looks = rows.filter(r => r.look != null), turns = rows.filter(r => r.turn != null && r.n);
    const worst = (list, of, scale) => {
      if (list.length < COMPARED) return null;
      return list.map(r => { const others = middle(list.filter(x => x !== r).map(of)), want = others * scale(r); return { r, others, want, lost: of(r) * scale(r) - want }; })
        .filter(x => of(x.r) >= SLOWER * x.others && x.lost >= LOSES * 1000).sort((a, b) => b.lost - a.lost)[0] || null;
    };
    const slowLook = worst(looks, r => r.look, () => 1), slowTurn = worst(turns, r => r.turn / r.n, r => r.n);
    if (slowLook) {
      const { r, others } = slowLook;
      out.push({
        id: `look:${r.key}`, key: r.key, lost: slowLook.lost, minutes: 3, title: `${label(r.key)}: you are slow to recognise it`,
        why: `You usually need ${sec(r.look)} to name it. Your other ${looks.length - 1} timed ${stage.toUpperCase()}s need ${sec(others)}. From your last ${CASE_TIMES} or more answers on each.`,
        todo: 'Drill it against the cases that look like it, and name the one sticker that differs before you answer.',
        check: `It helped if its recognition time comes under ${sec(SLOWER * others)}.`,
        action: { type: 'look', stage, case_id: r.key.split(':')[1], button: 'Practise recognising it' },
      });
    }
    if (slowTurn && slowTurn.r.key !== slowLook?.r.key && !rested.includes(slowTurn.r.key)) {
      const { r, want } = slowTurn, known = ['comfortable', 'mastered'].includes(states[r.key].status);
      out.push({
        id: `turn:${r.key}`, key: r.key, lost: slowTurn.lost, minutes: 5, title: `${label(r.key)}: the turning is slow`,
        why: `Your alg has ${r.n} moves and usually takes you ${sec(r.turn)}. At the speed of your other ${stage.toUpperCase()}s it would take ${sec(want)}.`,
        todo: !known ? 'Do it slowly without a pause until it runs by itself, then look at the other algs listed for the case. Switch only if one feels better.' : 'Do a speed round: 2 slow tries, 5 fast ones, then 4 timed among other cases. Try another alg only if one feels better.',
        check: `It helped if it takes under ${sec(SLOWER * want)}.`,
        action: known ? { type: 'speed', stage, case_id: r.key.split(':')[1], button: 'Speed round' } : { type: 'open', stage, case_id: r.key.split(':')[1], button: 'Open the case' },
      });
    }
  }
  return out.sort((a, b) => b.lost - a.lost);
}

/** Cases you are still learning that keep going wrong, with what you take them for. */
export function lapseNotes(states, confusions = []) {
  return Object.entries(states)
    .filter(([key, s]) => /^(oll|pll|f2l):/.test(key) && ['learning', 'shaky'].includes(s.status) && s.lapses >= LAPSES)
    .sort((a, b) => b[1].lapses - a[1].lapses).map(([key, s]) => {
      const [stage, id] = key.split(':');
      const twins = [...new Set(confusions.filter(c => c.stage === stage && [String(c.a), String(c.b)].includes(id)).map(c => String(c.a) === id ? String(c.b) : String(c.a)))].slice(0, 2);
      return {
        id: `lapse:${key}`, key, minutes: 3, title: `${label(key)} keeps going wrong`,
        why: `It was marked as missed ${s.lapses} times in reviews and timed attempts.${twins.length ? ` You have also taken it for ${twins.map(t => `${stage.toUpperCase()} ${t}`).join(' and ')}.` : ''}`,
        todo: twins.length ? 'Compare it with the case you take it for, then drill the two mixed.'
          : 'Open it. Press It came out wrong if the cube ends up scrambled, add a cue in your own words, or try another alg.',
        check: 'It helped when it goes right on the first try on three days and leaves your learning list.',
        action: twins.length && stage !== 'f2l' ? { type: 'pair', stage, case_id: id, other: twins[0], button: 'Drill the two' } : { type: 'open', stage, case_id: id, button: 'Open the case' },
      };
    });
}

/** At most three notes, the largest share of the solve first, and never two about the same case. */
export function notes({ steps = null, times = [], states = {}, confusions = [], moves = {}, rested = [] }) {
  const seen = new Set();
  return [stepNote(steps), ...lapseNotes(states, confusions).slice(0, 1), ...caseNotes(states, moves, rested).slice(0, 2), spreadNote(times, steps)]
    .filter(n => n && (!n.key || !seen.has(n.key) && seen.add(n.key))).slice(0, 3);
}

/** A short session out of the first two notes, ending with solves that show whether it worked. */
export function sessionPlan(list) {
  if (!list.length) return null;
  const parts = list.slice(0, 2).map(n => ({ minutes: n.minutes, what: n.title }));
  parts.push({ minutes: 10, what: '12 timed solves with Steps on, to compare with last time' });
  return { minutes: parts.reduce((n, p) => n + p.minutes, 0), parts };
}

/** What one round on your cube showed: the usual time of each part that worked, and the cases that did not. */
export function roundSummary(log) {
  const parts = ['cross', 'f2l', 'oll', 'pll'].map(skill => {
    const mine = log.filter(x => x.skill === skill), good = mine.filter(x => x.ok);
    return mine.length ? { skill, tries: mine.length, right: good.length, ms: good.length ? middle(good.map(x => x.ms)) : null } : null;
  }).filter(Boolean);
  const missed = [...new Map(log.filter(x => !x.ok && x.skill !== 'cross').map(x => [`${x.skill}:${x.case_id}`, x])).values()]
    .map(x => ({ stage: x.skill, case_id: String(x.case_id) }));
  return { parts, missed };
}

/** The two cases taken for each other most often in a round of lookalikes, or null. */
export function mostMixed(log) {
  const n = new Map();
  for (const x of log) if (x.said !== x.id) { const k = [x.id, x.said].sort().join('|'); n.set(k, (n.get(k) || 0) + 1); }
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > 1 ? { ids: top[0].split('|'), times: top[1] } : null;
}
