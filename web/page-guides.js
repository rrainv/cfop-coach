// "Show me this page": what each page is for and how to use it, in a few steps, by Atlas. The steps point at things that are
// on the page; one that is not there now is left out. The engine is atlas-guide.js.
import { $, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { closeModal, openCase } from './modal.js';
import { showPart } from './case-tabs.js';
import { findAny, focusPage, guiding, leftAt, startGuide } from './atlas-guide.js';
import { answered, offers } from './atlas-prefs.js';
import { guideFor, startEvent } from './event-names.js';

const open = () => { const m = $('#modal'); return !m.hidden && !m.classList.contains('closing'); };
const step = (id, pose, targets, title, say, more) => ({ id, pose, targets, title, say, ...more });
/** The two steps about a case need one on the screen: the first of the list, or the T. */
const withCase = async () => { if (open()) return; const id = $('#grid .case-card')?.dataset.id; await (id ? openCase(S.tab, id) : openCase('oll', '45')); };
const CASE = [
  step('alg', 'look', ['.phero'], 'The case and its alg', 'On the left you see the case, on the right the alg. Watch plays it on a cube. The first button starts practice: a new case is shown to you before you are timed.', { later: true, enter: withCase }),
  step('see', 'look', ['.precog'], 'How to recognise it', 'What to look for, in words. Read this before you learn the moves: seeing the case is half of the work.', { later: true, enter: async () => { await withCase(); showPart('read'); } }),
  step('parts', 'speak', ['.ctabs'], 'More about the case', 'Under Algs you find other ways to do it and can add your own. Under You are your times and help when it does not stay.', { later: true, enter: withCase }),
];
let was = false;                                              // a case was open before the guide began
const tidy = { begin: () => { was = open(); }, leave: () => { if (!was && open()) closeModal(); } };

export const PAGE_GUIDES = {
  today: { tab: 'session', titles: ['Today'], name: 'Today', about: 'What to do now, and where you left off.', steps: [
    step('start', 'look', ['#tchoices .tcard:not([data-card])'], 'Where to start', 'This is a good place to begin. Once the app knows some of your times and reviews, it suggests here what to practise.'),
    step('event', 'look', ['[data-tour="today"]:not(#tchoices)'], 'What comes next', 'Your next lesson and your next cases. What is due for a repeat is below.'),
    step('choices', 'look', ['#tchoices [data-card]'], 'What to do now', 'The app looks at your reviews and times and suggests up to three things. You may turn one down and say why. It remembers.'),
    step('check', 'speak', ['#check'], 'Your parts', 'The timed check-up times cross, pairs, OLL and PLL one by one. After that the suggestions go by your own numbers.'),
    step('plan', 'speak', ['#toplan'], 'Your plan', 'This line says which case is next, or why no new one is added yet. Open the plan to see all of them, or to change the order.') ] },
  library: { tab: 'oll', tabs: ['oll', 'pll', 'f2l'], titles: ['OLL', 'PLL', 'F2L'], name: 'The library', about: 'Every case with its algs. Find one, open it, read it.', ...tidy, steps: [
    step('find', 'look', ['.bar .filters'], 'Finding a case', 'Type a number, a name or a few moves. Or choose a shape or a status, and the rest disappears.'),
    step('open', 'turn', ['#grid .case-card'], 'Open a case', 'Click this one. I will wait.', { live: true, until: open, enter: () => { if (open()) closeModal(false); $('#main').scrollTop = 0; } }),
    ...CASE] },
  case: { tab: 'oll', tabs: ['oll', 'pll', 'f2l'], titles: [], name: 'A case, part by part', about: 'The picture, the alg, how to recognise it, and its status.', begin: async () => { tidy.begin(); if (!open()) await openCase('oll', '45'); }, leave: tidy.leave, steps: [
    ...CASE,
    step('status', 'speak', ['#mst'], 'How well you know it', 'The status follows your reviews. Set it yourself if you know a case already, and it will only come back now and then.', { later: true, enter: withCase }) ] },
  plan: { tab: 'plan', titles: ['Study plan'], name: 'Study plan', about: 'Which cases you learn, and in which order.', steps: [
    step('next', 'look', ['#planstate'], 'One after the other', 'New cases come in this order, a few at a time. The next ones wait until the last ones hold.'),
    step('stages', 'look', ['#planbody .group-head'], 'Stages', 'Cases that belong together form a stage. You can move a case up or down, or to another stage. Nothing changes unless you do it.'),
    step('goal', 'speak', ['#plangoal'], 'A goal', 'Set a date here if you have one. The app then works out how many new cases a week that takes.') ] },
  due: { tab: 'due', titles: ['Reviews'], name: 'Reviews', about: 'Cases come back before you forget them.', steps: [
    step('why', 'think', [], 'Why cases come back', 'What you learn fades. Each time you recall a case it holds longer, so the breaks between two reviews grow.'),
    step('rate', 'speak', [], 'Be honest', 'After each case you say how it went. Again brings it back soon, Easy sends it far away. An honest answer saves you the most time.') ] },
  timer: { tab: 'timer', titles: ['Timer'], name: 'Timer', about: 'Time your solves and see your averages.', steps: [
    step('scramble', 'look', ['#tScr'], 'The scramble', 'Do these moves on a solved puzzle. Then it is mixed, and you are ready to solve it.'),
    step('how', 'look', ['#tBy'], 'How you time', 'Choose this before you solve: the space bar, typing a time from another timer, or a Stackmat on a cable.'),
    step('clock', 'look', ['#tClock'], 'The clock', 'Hold Space until the clock turns green, then let go. With inspection on, the first press starts your 15 seconds. Press Space again when you are done.'),
    step('after', 'speak', ['#tmount .tbar'], 'After a solve', 'Correct a solve here: two seconds more, not finished, or delete it.'),
    step('tools', 'speak', ['#tTools'], 'Tools', 'Choose what stands beside your solve: a picture of the scramble, the shortest cross or a metronome. Off leaves the place empty. With Arrange you move the panels or put them away.'),
    step('averages', 'look', ['#tStats'], 'Averages', 'Click an average to see its solves and to copy them. Under it stands what the next solve can do to the ao5 and the ao12.'),
    step('session', 'speak', ['#tsess'], 'Sessions', 'A session keeps solves together, for example one for each cube you use.') ] },
  cross: { tab: 'cross', titles: ['Cross'], name: 'Cross', about: 'Practise the cross by the number of moves.', steps: [
    step('moves', 'look', ['#cn'], 'Start short', 'Choose how many moves the shortest cross takes. Begin with three and go up once you see the whole way before you turn.'),
    step('scramble', 'look', ['#tScr'], 'Plan first', 'Do the scramble, then look for as long as you need. Start the clock only when you know every move.'),
    step('modes', 'speak', ['#opmode'], 'More ways to practise', 'Here are the other exercises for the start of a solve.') ] },
  stats: { tab: 'stats', titles: ['Statistics'], name: 'Statistics', about: 'Your times and which cases you know.', steps: [
    step('times', 'look', ['#hist'], 'Your solves', 'Times by event and session, and how they change. You can bring your solves from csTimer and other timers here.'),
    step('cases', 'speak', ['#allcases'], 'Your cases', 'How many cases you know in each set. This button shows every one of them.') ] },
  lessons: { tab: 'lessons', titles: ['Lessons'], name: 'Lessons', about: 'Everything there is to read and try, in the order of a solve.', steps: [
    step('route', 'look', ['[data-guide="first-solve"]'], 'From the beginning', 'This is the way from a mixed cube to your first solve and on to CFOP, one step at a time.'),
    step('next', 'speak', ['.lesson-row.next[data-lesson]'], 'Pairs', 'These lessons show one kind of pair at a time. The marked one is the next for you.') ] },
};

const tabsOf = p => p.tabs || [p.tab];
/** The guide of the page that has this heading and is open now, as its id. */
export const guideOf = title => Object.keys(PAGE_GUIDES).find(id => PAGE_GUIDES[id].titles.includes(title) && tabsOf(PAGE_GUIDES[id]).includes(S.tab));
/** The button in the head of a page. */
export const pageButton = title => { const id = guideOf(title); return id ? `<button class="ghost sm pguide" data-pageguide="${id}">Show me this page</button>` : ''; };
export const seenGuide = id => leftAt(`page-${id}`) === 'done';

let opening = false;
/** True while a guide opens its page: that is not a visit of yours, and nothing is offered on it. */
export const openingGuide = () => opening;
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function startPageGuide(id) {
  const p = PAGE_GUIDES[id]; if (!p) return;
  if (guiding()) return;
  dropOffer();
  // its button is in the head of the page itself, but not on a page below it, such as one lesson, or in a drill
  const here = () => tabsOf(p).includes(S.tab), button = `#view [data-pageguide="${id === 'case' ? 'library' : id}"]`;
  if (!here() || !document.querySelector(button)) { opening = true; let done; try { done = switchTab(p.tab); } finally { opening = false; } await done; if (!here()) return; }
  const gen = S.gen; await p.begin?.();
  // the page may still be drawing: wait for the things the guide points at, then leave out what is not there
  const wanted = p.steps.filter(s => s.targets.length && !s.later), there = () => wanted.filter(s => findAny(s.targets)).length;
  // a part that is on the page but still empty is on its way, such as the history of many thousand solves
  const coming = () => wanted.some(s => !findAny(s.targets) && s.targets.some(n => /^[#.[]/.test(n) && document.querySelector(n)?.childElementCount === 0));
  for (let i = 0; wanted.length && gen === S.gen && (i < 20 && (!there() || i < 8 && there() < wanted.length) || i < 60 && coming()); i++) await wait(50);
  if (gen !== S.gen || !here()) return;
  const steps = p.steps.filter(s => s.later || !s.targets.length || findAny(s.targets));
  if (steps.length) startGuide({ id: `page-${id}`, name: p.name, steps, leave: p.leave, page: true });
}

// ---------- his offer, above a page you open for the first time ----------
let offered = false, line = null, lineTab = '';                             // once each time the app starts
export function dropOffer(passed = false) {
  if (!line) return;
  const held = line.contains(document.activeElement); line.remove(); line = null; if (passed) answered(false);
  if (held) focusPage();
}
/** Called when a page is opened. `fresh`: a page that a new user has not opened before. `below`: a part of it, such as one lesson. */
export function offerPage(tab, fresh, below) {
  if (line && tab === lineTab && !below) return;             // the same page, drawn again
  dropOffer(true);
  const id = Object.keys(PAGE_GUIDES).find(k => PAGE_GUIDES[k].titles.length && tabsOf(PAGE_GUIDES[k]).includes(tab));
  if (!fresh || below || offered || !id || id === 'today' || !offers() || seenGuide(id)) return;
  offered = true; lineTab = tab;
  line = document.createElement('div'); line.className = 'atlasoffer'; line.setAttribute('role', 'note');
  line.innerHTML = `<span>You are here for the first time. Atlas can show you this page.</span><button class="sm" data-pageguide="${id}">Show me this page</button><button class="ghost sm" data-notnow>Not now</button>`;
  $('#view').before(line);
}
/** One place for the buttons of the pages and of the offer. */
export function wirePageGuides() {
  document.addEventListener('click', e => {
    const page = e.target.closest?.('[data-eventguide]')?.dataset.eventguide;
    if (page) { e.stopPropagation(); return startEvent(guideFor(page), page); }
    if (e.target.closest?.('[data-notnow]')) return dropOffer(true);
    const id = e.target.closest?.('[data-pageguide]')?.dataset.pageguide; if (!id) return;
    e.stopPropagation(); if (line?.contains(e.target)) answered(true); startPageGuide(id);
  }, true);
}
