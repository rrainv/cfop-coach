// The plan for the week of a competition: the days and what to do on each. Pure functions: no page code.
// Rules facts follow the WCA Regulations (A3 inspection, A4 the timer, 10e and 10f an unfinished turn). Where competitions differ, the text says to ask.
import { EVENTS } from './round-rules.js';

export const NAMES = { ...Object.fromEntries(Object.entries(EVENTS).map(([id, e]) => [id, e.name])), fmc: 'Fewest moves', mbld: 'Multi-blind' };
export const IDS = Object.keys(NAMES);
const BLIND = ['3bld', '4bld', '5bld', 'mbld'], BIG = ['4x4', '5x5', '6x6', '7x7'];
// those that most often have a cutoff or a short time limit come first
const LONG_FIRST = ['mbld', 'fmc', '5bld', '4bld', '7x7', '6x6', 'megaminx', '5x5', '4x4', '3bld'];

export const TIPS = {
  '3x3': 'An average of 5 with inspection. Plan the whole cross before you start.',
  '2x2': 'An average of 5 with inspection. Use all of it to plan the start.',
  '4x4': 'Make sure you know what to do for each parity.',
  '5x5': 'Care more about pairing edges without pauses than about fast turning.',
  '6x6': 'A mean of 3. Turn the inner layers all the way.',
  '7x7': 'A mean of 3. Keep an even pace: a pause costs more than a slower turn.',
  '3x3-oh': 'Use the hand you will use there, and decide now whether the cube may rest on the table.',
  '3bld': 'Keep the memo method you trust. No new letters or images this week.',
  pyra: 'Plan as much as you can in inspection, and check the tips at the end.',
  skewb: 'Plan the first face in inspection.',
  '4bld': 'One careful attempt. Go through the parity step.',
  '5bld': 'One careful attempt in a quiet place, from start to end without a break.',
  megaminx: 'Keep turning steadily and go through your last layer.',
  square1: 'Check that the slice moves freely, and that you know your parity alg.',
  fto: 'Look over the whole puzzle before you stop the clock.',
  fmc: 'One attempt of a full hour, with a solution you have written out and checked.',
  mbld: 'One attempt with the number of cubes you plan to take.',
};

const DAY = 86400000;
const stamp = day => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day || ''); if (!m || +m[1] < 2000) return NaN; const t = Date.UTC(+m[1], m[2] - 1, +m[3]); return new Date(t).toISOString().startsWith(day) ? t : NaN; };
const dayOf = t => new Date(t).toISOString().slice(0, 10);

/** The day of each event: spread over fixed days, so that the plan stays the same from day to day. One whose day is gone and that was
 *  never ticked comes on one of the days left; one ticked on such a day stays there. */
function placed(events, days, toGo, ticked) {
  const left = days.filter(l => l <= toGo), out = new Map(left.map(l => [l, []])), was = (e, l) => ticked.has(`${l}.r.${e}`) || ticked.has(`${l}.m.${e}`);
  events.forEach((e, i) => {
    const home = days[i % days.length], done = days.find(l => was(e, l));
    const at = home <= toGo ? home : done ?? left[i % left.length];
    out.get(at)?.push(e);
  });
  return out;
}

const roundTask = (event, text) => ({
  key: `r.${event}`, name: NAMES[event], text,
  go: event === 'fmc' || event === 'mbld' ? { tab: event, arg: 'attempt', label: 'Open an attempt' } : { tab: 'round', event, label: 'Open a round' },
});

function tasksFor(left, events, rounds, tipped) {
  const has = list => events.some(e => list.includes(e)), t = [];
  const add = (key, text, go, more = {}) => t.push({ key, text, go, ...more });
  const tipOr = (e, plain) => { if (tipped.has(e)) return plain; tipped.add(e); return TIPS[e]; };
  const timer = (event, label = 'Open the timer') => ({ tab: 'timer', arg: EVENTS[event] ? event : undefined, label });
  if (left >= 5) {
    add('normal', 'Practise as you normally do.', { tab: 'session', label: 'Open Today' });
    add('nonew', 'Stop learning new algs now. Make the ones you know solid.');
    add('due', 'Look at which cases are due for review, and do them.', { tab: 'due', label: 'Open Reviews' });
    if (!tipped.has('expect') && events.some(e => EVENTS[e])) { tipped.add('expect'); add('expect', 'See what average you can expect there, and how likely you make a cutoff.', { tab: 'round', label: 'What to expect' }); }
    for (const e of rounds.get(left) || []) t.push(roundTask(e, tipOr(e, 'One more round, or one attempt.')));
  } else if (left >= 3) {
    if (!tipped.has('rules')) add('rules', 'Do your rounds by competition rules: inspection, waiting, and one go at each attempt.');
    if (!tipped.has('rules') && events.length > 1 && has(LONG_FIRST)) add('order', 'The long events come first: they most often have a cutoff or a short time limit. Ask the organisers for both.');
    tipped.add('rules');                                // said once, not on both days
    if (has(BLIND)) add('safe', 'Blindfolded: go at a safe pace. A success matters more than speed.');
    for (const e of rounds.get(left) || []) {
      if (BIG.includes(e)) add(`m.${e}`, tipOr(e, 'One mean of 3 is enough for a big cube today.'), timer(e), { name: NAMES[e] });
      else t.push(roundTask(e, tipOr(e, 'One round, or one attempt.')));
    }
  } else if (left === 2) {
    add('tension', 'Check your puzzles: tension, lubricant, and that no piece is loose or broken.');
    add('colours', 'Check the stickers or colours: every side clear and different from the others.');
    add('puzzles', 'Pack a puzzle for every event you entered:', undefined, { list: events.map(e => NAMES[e]) });
    add('spare', 'Pack a spare 3x3 and your lubricant. You do not need a timer: the competition has them.');
    add('id', 'Take an ID if the competition asks for one, and food and water.');
    if (has(BLIND)) add('fold', 'Pack your blindfold.');
    if (has(['mbld'])) add('mbcubes', 'Count your multi-blind cubes and ask the organisers when to hand them in.');
    if (has(['fmc'])) add('pens', 'Pack pens for fewest moves. Ask the organisers what else you may have on the table, such as a watch or cubes.');
    add('schedule', 'Save or print the schedule: your events, when they are and where.');
  } else if (left === 1) {
    add('judge', 'You will judge other people there as well. Practise it for five minutes.', { tab: 'judging', label: 'Be the judge' });
    add('short', 'Only a short warm-up today. No long sessions and nothing new.', { tab: 'timer', label: 'Open the timer' });
    add('when', 'Read the schedule once more, and plan when to leave.');
    add('sleep', 'Go to bed on time.');
  } else if (left === 0) {
    const looks = events.some(e => EVENTS[e] && !EVENTS[e].noInspection);
    add('warm', 'Before your group, warm up with 10 to 15 solves of that event. For long events, far fewer.', { tab: 'timer', label: 'Open the timer' });
    if (looks) add('insp', 'Inspection is up to 15 seconds. The judge calls at 8 seconds and at 12 seconds. Starting after 15 is +2, after 17 it is DNF.');
    add('hands', 'Check that the timer is reset. Put your fingers on the large pads and your thumbs on the small ones, palms down, to start and to stop it.');
    add('turn', 'At the end, a cube layer more than 45 degrees off counts as a move still to do: one is +2, more is DNF. Other puzzles have their own angle.');
    add('after', 'After you stop, leave the puzzle until the judge has looked. Read the result on your scorecard before you sign it.');
    add('between', 'Between solves, stay where the organisers want you and let the last time go.');
    if (has(BLIND.filter(e => e !== 'mbld'))) add('noinsp', 'Blindfolded has no inspection: the time runs from the moment you see the puzzle, memorising included.');
    if (has(['fmc'])) add('fmcday', 'Fewest moves: keep time for writing out the solution and checking it.');
  } else {
    add('wrong', 'Write down what went wrong, and one thing to practise for it.');
    add('stats', 'Open Statistics and see where your practice times stand.', { tab: 'stats', label: 'Open Statistics' });
  }
  return t;
}

/** date, today: 'YYYY-MM-DD'. events: ids of IDS. ticked: ids of tasks already ticked.
 *  { status: 'none' (no date) | 'empty' (no events) | 'past' | 'ahead' (the plan begins later) | 'now', begins, days }
 *  days: [{ left, date, today, tasks: [{ id, text, name?, list?, go? }] }], left counting down to 0 (the competition) and -1 (the day after). */
export function weekPlan({ date, today, events, ticked = [] }) {
  ticked = new Set(ticked);
  const at = stamp(date), now = stamp(today), chosen = IDS.filter(e => (events || []).includes(e));
  if (Number.isNaN(at) || Number.isNaN(now)) return { status: 'none', days: [] };
  const toGo = Math.round((at - now) / DAY), begins = dayOf(at - 7 * DAY);
  if (toGo < -1) return { status: 'past', begins, days: [] };
  if (!chosen.length) return { status: 'empty', begins, days: [] };
  const lefts = []; for (let l = Math.min(7, toGo); l >= -1; l--) lefts.push(l);
  const longFirst = [...chosen].sort((a, b) => (LONG_FIRST.indexOf(a) + 1 || 99) - (LONG_FIRST.indexOf(b) + 1 || 99));
  const tipped = new Set(['expect', 'rules'].filter(key => [7, 6, 5, 4, 3].some(l => l > toGo && ticked.has(`${l}.${key}`))));      // ticked on a day that is gone: done
  const rounds = new Map([...placed(chosen, [7, 6, 5], toGo, ticked), ...placed(longFirst, [4, 3], toGo, ticked)]);
  const days = lefts.map(left => ({
    left, date: dayOf(at - left * DAY), today: left === toGo,
    tasks: tasksFor(left, chosen, rounds, tipped).map(({ key, ...t }) => ({ id: `${left}.${key}`, ...t })),
  }));
  return { status: toGo > 7 ? 'ahead' : 'now', begins, days };
}
