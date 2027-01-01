// "What can it do?": everything in the app on one page, in a few groups. Each line says what a thing is for and opens it, and
// where Atlas has a guide for the page he can show it. The exercises come from the practice page, so they are written once.
import { $, S, cancelTimers, esc, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { openSetting } from './settings.js';
import { openCase } from './modal.js';
import { showPart } from './case-tabs.js';
import { startLearning } from './guide-list.js';
import { startPageGuide } from './page-guides.js';
import { TRAINERS } from './practice-page.js';
import { part, timer, to } from './openers.js';

const setting = (where, tab) => () => openSetting(where, tab), press = id => () => $(id).click();
const atCase = tab => async () => { await openCase('oll', '27'); showPart(tab); };
/** Which guide of Atlas belongs to an exercise of the practice page. */
const SHOWS = { flash: 'flash', type: 'type', exam: 'exam', ownsets: 'ownsets', thread: 'thread', 'look-oll': 'lookalikes', lastturn: 'lastturn', cross: 'cross', inspect: 'inspect', first: 'first', solve: 'mysolve', round: 'round', judging: 'judging' };
const exercises = (...groups) => TRAINERS.filter(g => groups.includes(g[0])).flatMap(g => g[1]).filter(t => !['round', 'judging'].includes(t[0])).map(([id, name, what, open]) => [name, what, open, SHOWS[id], id]);
const exercise = id => { const [, name, what, open] = TRAINERS.flatMap(g => g[1]).find(t => t[0] === id); return [name, what, open, SHOWS[id], id]; };

/** [group, [[name, what it is for, open, the guide of its page], ...]] */
export const FEATURES = [
  ['Learning', [
    ['Your first solve', 'From a mixed cube to a solved one, turned by you on the screen.', () => startLearning('first-solve')],
    ['Lessons', 'The whole way from the first solve to fast ones, each with something to do.', to('lessons'), 'lessons'],
    ['In short or in depth', 'Every lesson of the 3x3, blindfolded and multi-blind in three versions: in short, step by step, and why it works.', to('lessons', 'route:cube')],
    ['Guides with Atlas', 'He shows, you do it, and he waits. There is one for every event.', to('lessons', 'atlas')],
    ['Levels', 'Where you stand, and the few things that help most from there.', to('levels'), 'levels'],
    ['Check-up', 'Five minutes, and you know which part of your solve is behind.', to('lessons', 'checkup')],
    ['Stuck?', 'What to do when your times do not move, or after a break.', to('lessons', 'stuck')],
    ['Colour neutrality', 'A cross on any colour: whether to learn it, and how.', part('lessons', '#view [data-route="cn-worth"]'), 'neutral'],
    ['Words cubers use', 'Every word explained, with a picture where one helps.', to('lessons', 'guide:words')],
  ]],
  ['Cases and algs', [
    ['F2L, OLL and PLL', 'The cases, each with its algs and how to recognise it. Find a case by number, name, shape or moves.', to('oll'), 'library'],
    ['More sets', 'Extra alg sets for the 3x3, for when full OLL and PLL are easy.', to('sets')],
    ['Your own cases', 'Make a case the app does not have. Every alg is checked.', to('ownsets'), 'ownsets'],
    ['Study plan', 'Which cases you learn, in which order, and until when.', to('plan'), 'plan'],
    ['Reviews', 'Cases come back just before you would forget them.', to('due'), 'due'],
    ['Mark what you know', 'Whole groups marked as known in one go.', to('known'), 'known'],
    ['Choosing your alg', 'Other algs, your own, and a test on the clock of which one is faster for you.', atCase('algs'), 'trial'],
    ['Notes', 'Your own words on a case or on one alg, in the panel of the case.', atCase('read')],
    ['Left-hand algs', 'OLL and PLL mirrored for the left hand, in one go.', setting('#lefthand', 'Practice')],
    ['Your triggers', 'Move groups you know, marked in every alg.', setting('#triggers', 'Triggers')],
    ['Roux', 'Another way to solve the 3x3, with its own lessons and plan.', to('roux')],
  ]],
  ['Exercises: cases', exercises('Cases')],
  ['Exercises: parts of a solve', exercises('Parts of a solve', 'Whole solves')],
  ['Timer', [
    ['Timer', 'For every event, with inspection, sessions and averages.', to('timer'), 'timer'],
    ['Stackmat or typing', 'Times from a Stackmat on a cable, or typed in.', timer('#tBy button')],
    ['Your own scrambles', 'Paste a list and solve it in order.', timer('#tOwn')],
    ['Scrambles on paper', 'A sheet with pictures, to print.', timer('#tPrint')],
    ['Cube on the screen', 'Timed solves without a cube in your hands.', () => { S.screen = true; return switchTab('timer', '3x3'); }],
    ['Film your solves', 'The camera runs with the clock, and you go through the solve slowly.', timer('.tfilm [data-on]'), 'film'],
    ['Relay', 'Several puzzles in one time.', to('timer', 'relay')],
    ['Move the panels', 'Choose what stands beside the clock, and where.', timer('#tArrange')],
    ['All solves', 'Find, correct, move or delete solves.', to('solves'), 'solves'],
  ]],
  ['Your numbers', [
    ['Statistics', 'Your times, your records, and which cases you know.', to('stats'), 'stats'],
    ['Your goal', 'When you may reach your goal time, if it goes on like this.', part('stats', '#fore')],
    ['How a sitting goes', 'Do you start slow, and do you get slower late?', part('stats', '#sits')],
    ['Two sessions side by side', 'Two cubes or two months, compared fairly. Each needs a session of its own.', part('stats', '#cmp')],
    ['Practice calendar', 'On which days you practised, and how much.', part('stats', '#calendar')],
    ['A summary to copy', 'Your last weeks in plain sentences, for a coach or a friend.', part('stats', '#summary')],
    ['Bring your solves', 'From csTimer, Twisty Timer, CubeDesk or Acubemy.', part('stats', '#himp')],
  ]],
  ['Competitions', [
    ['Your first competition', 'What happens there, and what to bring.', to('lessons', 'guide:competition')],
    ['Competition week', 'What to do on each day before it, and what to expect.', to('compweek'), 'compweek'],
    exercise('round'), exercise('judging'),
  ]],
  ['Other events', [
    ['Your events', 'Choose which events the menu shows. Each has a plan, lessons and practice of its own.', setting('#myevents', 'My events')],
    ['Letter pair cards', 'Words for your blindfolded letter pairs, on cards that come back.', () => { store.setItem('bldPairs', 'drill'); return switchTab('bld', 'pairs'); }, 'cards'],
    ['Memo', 'Memorise a scramble blindfolded and see what you missed.', to('bld', 'memo')],
    ['Multi-blind attempt', 'Several cubes, one clock, and the points worked out.', to('mbld', 'attempt')],
    ['Fewest moves attempt', 'An hour, a draft that checks your moves, and the result.', to('fmc', 'attempts')],
    ['2x2 solver', 'Type a scramble and see short ways to solve it. Pyraminx and Skewb have one too.', to('two', 'solver')],
    ['Megaminx case finder', 'Put in what you see, and it finds the case. Most events have one.', to('mega', 'solver')],
    ['Parity in the shape', 'Square-1: see the parity before you begin.', to('sq', 'parity')],
  ]],
  ['Make it yours', [
    ['Themes and text size', 'Dark or light, several colours, bigger words, less motion.', setting('#thememode', 'Appearance')],
    ['Colours of your puzzles', 'Other colour schemes, and colours that are easy to tell apart.', setting('[data-seg=palette]', 'Appearance')],
    ['Language', 'English or Russian.', setting('#lang', 'Appearance')],
    ['Your own keys', 'For the timer and the drills.', setting('#ownkeys', 'Keys')],
    ['Several people', 'Each person on this computer has data of their own.', setting('#plist', 'Profiles')],
    ['Backup', 'Save everything to a file, or bring it to another computer.', setting('#export', 'Your data')],
    ['Search', 'Finds any case, lesson, page, setting or word. Ctrl+K opens it from anywhere.', press('#findall')],
    ['Write to us', 'Report a problem or suggest something.', setting('#reportidea', 'Help')],
  ]],
];

export function renderFeatures() {
  cancelTimers();
  const list = FEATURES.map(([group, rows]) => [group, rows.filter(r => !(S.settings?.simple_mode && r[4] === 'learn'))]);      // simple mode hides Learn
  $('#view').innerHTML = `<div class="page features">${head('What can it do?', '<button class="ghost" data-go="news">What is new</button>')}
    <p><span>Everything in the app, by what it is for.</span> <span>"Show me" lets Atlas explain the page.</span></p>
    <nav class="row featnav" aria-label="Groups">${list.map(([group], n) => `<button class="sm" data-jump="${n}">${group}</button>`).join('')}</nav>
    ${list.map(([group, rows], n) => `<section aria-labelledby="feat-${n}"><h2 id="feat-${n}" tabindex="-1">${group}</h2><div class="featgrid">${rows.map(([name, what, , guide], i) =>
      `<div class="feat"><div><b>${esc(name)}</b><span class="muted">${esc(what)}</span></div><div class="row">${guide ? `<button class="ghost sm" data-show="${guide}" aria-label="Show me: ${esc(name)}">Show me</button>` : ''}<button class="sm" data-open="${n},${i}" aria-label="Open: ${esc(name)}">Open</button></div></div>`).join('')}</div></section>`).join('')}</div>`;
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) return switchTab(b.dataset.go);
    if (b.dataset.show) return startPageGuide(b.dataset.show);
    if (b.dataset.jump) { const h = $(`#feat-${b.dataset.jump}`); h.scrollIntoView({ block: 'start' }); return h.focus({ preventScroll: true }); }
    if (b.dataset.open) { const [n, i] = b.dataset.open.split(','); return list[n][1][i][2](); }
  };
}
