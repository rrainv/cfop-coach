// Multi-blind: what to keep from each lesson, its rounds, the check-up and what to do when you are stuck. Drawn by course.js.
import { LESSONS } from './mbld-text.js';
import { S } from './core.js';
import { judged } from './judged.js';
import { choose, pick } from './event-drill.js';
import { linksOf, watchOf } from './course-rules.js';

const KEYS = {
  ready: 'Start when a single cube works more often than not. What is new is more memory, not new moves.',
  two: 'Memorise one cube, then the other, then go through both again before the blindfold.',
  words: 'The same word for the same pair every time, and a picture that does something to the next one.',
  places: 'A fixed walk with its own places for every cube. Let a route rest before you use it again.',
  worked: 'A few pairs on each place, and the pictures of one place act on each other.',
  review: 'Go back soon after you place a picture, and once more before you close your eyes.',
  order: 'Solve the last cube first if it is fresh. A cube whose memory is gone, skip and come back.',
  count: 'Points are solved minus unsolved, so add a cube only when the last attempts were nearly clean.',
  score: 'Ten minutes a cube up to five cubes, an hour from six. Below zero points, or one solved cube, is a DNF.',
  risk: 'Six sure cubes give more points than ten unsure ones. Count over five attempts.',
  'clock-plan': 'Decide before the start at which minute the blindfold goes on.',
  'lost-cube': 'Next place, two places back, one detail. Then take another cube.',
};

const READY_Q = [
  ['Your single 3x3 blindfolded solves fail three times in four. Is it time for two cubes?', ['No, make single cubes work more often than not first', 'Yes, two cubes teach faster', 'Yes, with smaller words', 'Only if you have a route'], 'If single cubes often fail, two will fail more and teach little.'],
  ['You want to try multi-blind. Which algs do you have to learn?', ['None, you use the ones for one cube', 'A new set for the second cube', 'Faster algs for every letter', 'A separate corner method'], 'Nothing new is turned. Holding and ordering the memory is what is new.'],
  ['How does the clock run in an attempt?', ['One clock for everything, from the first look to the last turn', 'One clock per cube', 'Only the solving counts', 'The clock stops while you memorise'], 'Memorising and solving share the same clock.'],
  ['You can solve a single cube blindfolded most of the time, but slowly. What is new in multi-blind?', ['Holding more memory and keeping it in order', 'Another way to turn', 'Another buffer', 'A different letter scheme for each cube'], 'Buffers, letters and algs stay the same.'],
  ['Which lessons should you finish before this course?', ['The blindfolded lessons', 'The 4x4 lessons', 'The fewest moves lessons', 'The 2x2 lessons'], 'Multi-blind rests on the single blindfolded solve.'],
  ['You have learnt all your 3x3 letters and buffers. What happens with them here?', ['They are used unchanged on every cube', 'Each cube gets new letters', 'Only edges keep theirs', 'They are replaced by words only'], 'The same buffers, letters and algs as for one cube.'],
];
const PLACES_Q = [
  ['You used your front door route this morning and want another attempt now. What do you do?', ['Take a route that has rested longer', 'Use the same route again, faster', 'Drop routes for this one', 'Put both attempts on one place'], 'Pictures from the last attempt can still be there.'],
  ['Cube two begins where in your route?', ['In the next room after cube one', 'Back at the front door', 'Wherever a picture fits', 'Between the pictures of cube one'], 'Give every cube its own places.'],
  ['A place holds two or three pairs. About how many places does one cube need?', ['Four to five', 'One', 'Twenty', 'Ten to twelve'], 'A cube takes about four to five places for edges and corners.'],
  ['Which way do you walk your route?', ['Always the same way', 'Backwards on even days', 'By the shortest way today', 'Any way, the places are what counts'], 'A fixed order is what keeps the cubes apart.'],
  ['You solve cube one. Which places do you walk?', ['Only the places of cube one', 'All places, then start over', 'The last places first', 'The places of cube two'], 'Each cube has its own places, so the others can wait.'],
  ['You cannot find enough good spots at home. What is best?', ['Use another walk you know well, with places in order', 'Put two cubes on one place', 'Skip the places for the second cube', 'Memorise letters only'], 'A route is any walk you know well, with a fixed order.'],
];
const ORDER_Q = [
  ['You have memorised four cubes. Which do many people solve first?', ['The last one, while it is fresh', 'The first one, before it fades', 'The hardest one', 'Any one with parity'], 'The early cubes have had the most reviews, so they can wait.'],
  ['You are halfway through cube two and a picture is gone. What do you do?', ['Skip the cube, solve the others and come back', 'Think until it comes, however long', 'Guess the letters', 'Stop the whole attempt'], 'An unsolved cube costs the same whether you tried it or not.'],
  ['You are on the edges of cube one. When do you start cube two?', ['When cube one is fully solved', 'When all edges of all cubes are done', 'As soon as you like', 'After the corners of cube two'], 'Solve one cube fully before you take the next.'],
  ['Within one cube, which order do you follow?', ['Edges, parity if there is one, then corners', 'Corners, then edges, then parity', 'Whatever pictures come first', 'Parity first'], 'Edges, parity, corners, and then the next cube.'],
  ['You have reviewed the first cube many times and the last one once. Which should you solve first?', ['The last one', 'The first one', 'The middle one', 'It makes no difference'], 'The last has had the fewest reviews, so take it while it is fresh.'],
  ['The clock is running low and one cube is gone from memory. What is it worth?', ['The same as a cube you failed to solve', 'Less than a failed cube', 'More than a solved one', 'Nothing is counted if you skip'], 'An unsolved cube costs a point, so spend the time on the others.'],
];
const COUNT_Q = [
  ['Your last three attempts of four cubes were 4 of 4 or 3 of 4. What is sensible?', ['Try five if there is time left', 'Try eight at once', 'Go down to two', 'Stay at four for good'], 'Add a cube when the last attempts are clean or nearly clean.'],
  ['In your last attempts you often missed two or more cubes. What now?', ['Try fewer and make them reliable', 'Add one, to push yourself', 'Keep the count and hurry', 'Skip the review'], 'Each missed cube takes a point away.'],
  ['You solve 5 of 7. How many points?', ['3', '5', '2', '4'], 'Solved minus unsolved: five minus two.'],
  ['One more cube that you solve changes your points how?', ['Up by one', 'Up by two', 'Not at all', 'Down by one'], 'A solved cube adds a point, a missed one takes a point away.'],
  ['You have six cubes at the 60 minute limit, with no time left. Should you add a seventh?', ['No, the limit stays at 60 minutes', 'Yes, it gives ten more minutes', 'Yes, the limit rises with every cube', 'Only if you skip the reviews of all'], 'From six cubes on the limit stays at an hour.'],
  ['You try two cubes and solve only one. What is the attempt?', ['A DNF', 'One point', 'Zero points that count', 'Two points'], 'Points are zero and only one cube is solved, so it is a DNF.'],
];

const nextRow = '<p class="row center"><button class="primary" data-next>Next</button></p>';
const pts = (solved, tried) => solved - (tried - solved);
const say = (points, dnf) => `${points} point${Math.abs(points) === 1 ? '' : 's'}, ${dnf ? 'a DNF' : 'it counts'}`;

/** Three results to score and one time limit. A wrong answer is told at once, and the round then does not count as right. */
function score(host) {
  let i = 0;
  const next = () => {
    host.innerHTML = `<p class="muted center">Question ${i + 1} of 4</p><div data-q></div><div class="center" data-out aria-live="polite"></div>`;
    const box = host.querySelector('[data-q]'), limit = i === 3;
    let want, options, why;
    if (limit) {
      const n = pick([2, 3, 4, 5, 6, 8, 10]), minutes = Math.min(n, 6) * 10;
      want = `${minutes} minutes`; why = n < 6 ? 'Ten minutes for each cube below six.' : 'From six cubes on the limit is an hour.';
      options = [want, ...[10, 20, 30, 40, 50, 60, 80, 100].filter(x => x !== minutes).sort(() => Math.random() - .5).slice(0, 3).map(x => `${x} minutes`)];
      box.innerHTML = `<div class="center"><p>You try ${n} cubes. What is the time limit?</p><div class="twoans" data-ans></div></div>`;
    } else {
      const tried = pick([2, 3, 4, 5, 6, 7]), solved = pick(Array.from({ length: tried + 1 }, (_, k) => k));
      const points = pts(solved, tried), dnf = points < 0 || solved < 2;
      want = say(points, dnf); why = `Solved minus unsolved is ${points}. ${solved < 2 && points >= 0 ? 'Only one cube solved is a DNF.' : points < 0 ? 'Below zero points is a DNF.' : 'At least two cubes solved and not below zero counts.'}`;
      const near = [say(points, !dnf), say(solved, false), say(solved, true), say(points + 1, false), say(points - 1, true), say(tried - solved, false)];
      options = [want, ...[...new Set(near)].filter(x => x !== want).sort(() => Math.random() - .5).slice(0, 3)];
      box.innerHTML = `<div class="center"><p>You solved ${solved} of ${tried} cubes. What is the result?</p><div class="twoans" data-ans></div></div>`;
    }
    const list = options.sort(() => Math.random() - .5);
    choose(box.querySelector('[data-ans]'), list.map((x, k) => [String(k), x]), String(list.indexOf(want)), ok => {
      if (!ok) { judged(host, false); judged(host, false); }
      const last = ++i >= 4;
      host.querySelector('[data-out]').innerHTML = `<p class="${ok ? 'good' : 'bad'}">${ok ? 'Right.' : `It is ${want}.`} ${why}</p>${last ? nextRow : '<p class="row center"><button class="primary" data-on>Next question</button></p>'}`;
      if (last) judged(host, true); else host.querySelector('[data-on]').onclick = next;
    }, () => {});
  };
  next();
}

/** `kind`: an exercise of the Practice page with two cubes, or score. */
export async function renderTask(host, kind) {
  if (kind === 'score') return score(host);
  const gen = S.gen; host.innerHTML = '<p class="muted">One moment</p>';
  try {
    const { exercise } = await import('./mbld.js'); if (gen !== S.gen || !host.isConnected) return;
    exercise(host, kind, 2);
  } catch (e) { if (gen === S.gen) host.innerHTML = `<p>That did not work: ${e.message}</p>`; }
}

const task = kind => ['task', kind, renderTask], LONG = { need: 2, of: 3, check: 1 };
const ROUNDS = {
  ready: { do: ['ask', READY_Q] },
  two: { do: [task('memo'), ['do', 'Scramble two cubes and number them. Memorise 1, then 2, then both again, and solve them without looking.', {}]], bar: LONG },
  words: { do: task('recall'), bar: LONG },
  places: { do: [['ask', PLACES_Q], ['do', 'Walk your route in your head, forwards and then backwards, and name each place without a break.', {}]] },
  worked: { do: task('memo'), bar: LONG },
  review: { do: task('delayed'), bar: LONG },
  order: { do: ['ask', ORDER_Q] },
  count: { do: ['ask', COUNT_Q] },
  score: { do: task('score') },
  risk: { do: ['ask', [
    ['You solve about nine of ten cubes when you try six. With ten cubes it would be about seven of ten. Which gives more points on average?', ['Six cubes', 'Ten cubes', 'Both the same'], 'Six cubes give 4.8, ten give 4.0.'],
    ['From which rate on is a cube worth a point or a part of it?', ['When you solve it more often than not', 'Only when it always works', 'From one in ten'], 'A miss takes away as much as a success gives.'],
    ['Your last attempt was perfect, the four before were not. What do you count?', ['All five together', 'The last one', 'The best one'], 'One attempt says little.'],
    ['You solve eight of ten on average and try ten cubes. How many points can you expect?', ['6', '8', '10', '4'], 'Eight solved minus two missed.'],
    ['Why try two cubes too many now and then in practice?', ['Your normal number feels short afterwards', 'It gives the best results', 'The rules ask for it'], 'It is practice for the memory, not for the points.'],
  ]] },
  'clock-plan': { do: ['ask', [
    ['You try eight cubes. How many minutes are there for each, with everything in it?', ['7.5', '10', '6', '5'], 'Sixty minutes for eight cubes.'],
    ['The minute for the blindfold comes, and one cube feels weak. What do you do?', ['Put the blindfold on', 'Review it once more', 'Review all of them again'], 'The minute was chosen when you were calm.'],
    ['Your plan needs 66 minutes for nine cubes. What do you change?', ['Try eight', 'Hope for a quicker memo', 'Leave out the reviews'], 'A plan that does not fit at home will not fit on the day.'],
    ['Which part is the largest for most people, next to the first memo?', ['Reviews of cubes they already know', 'Putting the cubes in a row', 'The last cube'], 'A cube that comes back at once needs only a quick look.'],
    ['Why keep five minutes free?', ['For a cube you have to come back to', 'To rest', 'To check the solved cubes'], 'A lost picture often comes back later.'],
    ['When do you decide how the time is divided?', ['Before the attempt', 'After the first memo', 'When half of the time is over'], 'In the attempt you have no head for it.'],
  ]] },
  'lost-cube': { do: ['ask', [
    ['A place is empty, and you have not begun this cube. You have tried three ways to get it back. What now?', ['Put it down and take the next cube', 'Wait until it comes', 'Guess the letters'], 'Come back at the end.'],
    ['What do you try first when a picture does not come?', ['Go on to the next place', 'Start the route from the beginning', 'Take off the blindfold'], 'The next picture often pulls the missing one back.'],
    ['You stop in the middle of a cube. What must you remember?', ['The letter you stopped at and how you held the cube', 'Only the time', 'Nothing, start it again'], 'Otherwise the rest of its letters is useless.'],
    ['The same place is empty again and again. What do you change?', ['The place', 'The words of all pairs', 'The number of cubes'], 'A weak place loses whatever you put there.'],
    ['One pair is missing and no other cube is waiting. What may help?', ['Ask which letters are not in your memo', 'Turn anything and look', 'Say the memo faster'], 'Only a few letters are left, and a word may come to mind.'],
  ]] },
};

const { lesson, page } = linksOf('mbld', LESSONS), titled = id => LESSONS.find(l => l.id === id).title;
const practice = (words, mode) => page(words, 'mbld', `practice:${mode}`), low = (d, ...ids) => ids.some(id => (d.share(id) ?? 1) < .5);

const STUCK = [
  { id: 'second', title: 'The second cube pushes out the first', watch: 'two',
    why: ['You repeat letters in your head, which works for one cube only. The pictures of cube one were seen once and never again.'],
    test: ['Memorise two cubes and write them down. If cube one has the holes, it is the review and the pictures, not the turning.'],
    plan: [['Days 1 to 4', 'Turn every pair into the same word every time.', lesson('words')], ['Days 5 to 9', 'Two cubes, review cube one after cube two.', practice('Recall several cubes', 'recall')], ['Days 10 to 14', 'Two real scrambles, without turning.', practice('Memo only', 'memo')]],
    stop: 'When both cubes come back most of the time, try the solving.',
    points: d => low(d, 'two', 'words') },
  { id: 'pictures', title: 'My pictures fade before I solve', watch: 'review',
    why: ['A picture seen once is weak. Without going back to it, and back again a little later, it is gone by the time you reach the last cube.'],
    test: ['Memorise, do another memo, then write the first down. If the old letters are gone, the review is what is missing.'],
    plan: [['Days 1 to 4', 'Follow the order of memorising and reviewing from the lesson.', lesson('review')], ['Days 5 to 14', 'Delayed recall every day.', practice('Delayed recall', 'delayed')]],
    stop: 'When delayed recall is nearly complete, add a cube.',
    points: d => low(d, 'review') },
  { id: 'mixed', title: 'I mix up which cube a picture belongs to', watch: 'words',
    why: ['Pictures from two cubes sit in the same place, or the route is used again while the last attempt is still there.'],
    test: ['Write both memos and look at the mistakes. If a pair is right but in the wrong cube, the places are not apart.'],
    plan: [['Days 1 to 4', 'Give each cube its own places.', lesson('places')], ['Days 5 to 9', 'Write your routes down and walk them.', practice('My routes', 'places')], ['Days 10 to 14', 'Two cubes, each on its own stretch.', practice('Recall several cubes', 'recall')]],
    stop: 'When no pair lands on the wrong cube for a week, leave it.',
    points: d => low(d, 'words', 'two') },
  { id: 'words', title: 'Some pairs never get a good word', watch: 'words',
    why: ['A word made on the spot is weak and takes time. Pairs that come up often deserve a fixed word you can see.'],
    test: ['Note which pairs you stumble over in three recalls. If they are the same ones, they have no fixed picture.'],
    plan: [['Days 1 to 7', 'Add your words under Letter pairs for every pair that stops you.', lesson('words')], ['Days 8 to 14', 'Recall with two cubes and use those words.', practice('Recall several cubes', 'recall')]],
    stop: 'When you no longer invent words during a memo, stop.',
    points: d => low(d, 'words') },
  { id: 'clock', title: 'I run out of time', watch: 'score',
    why: ['The limit is shared by memorising and solving. A slow memo, or too many cubes, leaves too little for the turning.'],
    test: ['Look at the memo and solving times of your last attempts. The larger share shows where the time goes.'],
    plan: [['Days 1 to 7', 'Check the limit for your number of cubes and plan the split.', lesson('score')], ['Days 8 to 14', 'Stay at this count and look at your results.', page('Results', 'mbld', 'results')]],
    stop: 'When two attempts finish inside the limit, you may add a cube.',
    points: () => false },
  { id: 'plateau', title: 'I keep failing the same attempts', watch: 'review',
    why: ['Trying the same count again and again hides the weak step. One lost cube may come from a weak picture, the order or the turning.'],
    test: ['Mark the cubes in your last attempts. If the lost one is always the first, or always the last, that points at one step.'],
    plan: [['Day 1', 'The check-up.', page('Check-up', 'mbld', 'checkup')], ['Days 2 to 9', 'Only the weakest part.', page('All lessons', 'mbld', 'lessons')], ['Days 10 to 14', 'One attempt a day, one cube fewer than usual.', page('Attempt', 'mbld', 'attempt')]],
    stop: 'When your last three attempts are nearly clean, go back up.',
    points: () => false },
  { id: 'next', title: 'Should I add another cube now?', watch: 'review',
    why: ['Points are solved minus unsolved. A cube you miss costs a point, so a bigger attempt only pays if you solve it.'],
    test: ['Look at your last three attempts with the same number of cubes. The results page says which number to try next.'],
    plan: [['Days 1 to 7', 'Read how to choose the count.', lesson('count')], ['Days 8 to 14', 'Attempts at the count the page suggests.', page('Results', 'mbld', 'results')]],
    stop: 'If the misses go up, go back a cube.',
    points: () => false },
];

const { total, ...watch } = watchOf(Object.fromEntries(['two', 'words', 'review', 'score'].map(id => [id, titled(id)])));
export const COURSE = { event: 'mbld', name: 'Multi-blind', lessons: LESSONS, p: null, scramble: '3bld', hold: 'White on top, green in front.', keys: KEYS, rounds: ROUNDS,
  check: ['two', 'words', 'worked', 'review', 'score'], stuck: STUCK, watch };
export const courseOf = () => COURSE;
