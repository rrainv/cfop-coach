// "What is new": the app updates itself, so this page says what an update brought, and each point opens the thing it is about.
import { $, api, esc, head, cancelTimers } from './core.js';
import { store } from './store.js';
import { cross, part, timer, to } from './openers.js';
import { switchTab } from './app.js';
import { openSetting } from './settings.js';
import { unseen } from './news-rules.js';

/** The newest first: [version, [[heading, [[what it is, how it opens], ...]], ...]]. Only what you can use; what was corrected comes without a button. */
export const NEWS = [['0.15.0', [
  ['Finding your way', [
    ['"What can it do?" shows everything in the app on one page, each with a button that opens it.', to('features')],
    ['Atlas explains over twenty more pages, from the set exam to the competition week.', to('lessons', 'atlas')],
  ]],
  ['Lessons', [
    ['Every lesson of the 3x3, blindfolded and multi-blind now has pictures beside the words, and three depths: in short, step by step, and why it works. Your level picks the first one, and you can switch at any time.', to('lessons', 'route:cube')],
    ['You can choose one depth for all lessons in Settings.', () => openSetting('#lessondepth', 'Practice')],
  ]],
  ['Practice', [
    ['Back after a break: "I took a break" on the Stuck page compares you with your times before it.', to('lessons', 'stuck')],
    ['With the keyboard, Space presses the button you went to, and Ctrl+Z takes back a deleted solve.'],
    ['After a break, look through the cases that wait. What you still know comes back later.', to('due')],
    ['The inspection trainer: fifteen seconds for your own plan, and your moves are judged.', cross('inspect')],
    ['The last turn: know the turn after a PLL before its alg begins.', to('lastturn')],
    ['Your own sets of cases, for practice, the exam and the timer.', to('ownsets')],
    ['Your own cases for any puzzle with a library: type your algs, and the app checks them on the simulated puzzle. They go along when you give a set to a friend.', to('ownsets')],
    ['Mark what you already know in one go.', to('known')],
    ['Print a lesson: the button is at the end of each one. Every cube becomes a picture with its moves.', part('lessons')],
    ['A left-handed solver gets left-hand algs for OLL and PLL in one go.', () => openSetting('#lefthand', 'Practice')],
    ['Your own keys for the timer and the drills.', () => openSetting('#ownkeys', 'Keys')],
  ]],
  ['Timer and statistics', [
    ['Film your solves, with the clock under the picture. The film stays on your computer.', timer('.tfilm [data-on]')],
    ['Timed solves on the cube on the screen.', timer('#tscreen', '3x3')],
    ['How a sitting goes: do you start slow, do you get slower late?', part('stats', '#sits')],
    ['A summary of your practice in plain sentences, to copy for a coach or a friend.', part('stats', '#summary')],
    ['Bring your solves from csTimer, Twisty Timer, CubeDesk or Acubemy.', to('stats')],
  ]],
  ['Competitions', [
    ['The week before: what to do on each day, and what average to expect.', to('compweek')],
    ['You are the judge: what a finished cube is worth, by the rules of 2 January 2027.', to('judging')],
  ]],
  ['Library', [
    ['Every F2L pair from any place, EOCross and the blocks of Roux, from a solver.', cross('first')],
    ['Megaminx: the last pair and the edges of the top in one alg, 60 cases.', to('mega', 'library:keep')],
    ['FTO: all 337 whole tops with their shortest algs.', to('fto', 'library:whole')],
    ['Your cube: how tight, how smooth, and when a new one is worth it.', to('lessons', 'guide:puzzle')],
  ]],
  ['Corrected', [
    ['4x4 scrambles are fair random positions again, and every scramble comes sooner.'],
    ['Some FTO algs were called the shortest and were not.'],
    ['"It came out wrong" answers again when you press a picture.'],
    ['Watching an alg starts from the picture of the case, and a first turn is shown.'],
    ['F2L on your own cube and one-handed: the answer now says which turn of the top comes before the alg.'],
    ['Delete session is now under All solves.'],
    ['"Which top comes" of the 2x2 turns the whole cube where it has to.'],
  ]],
]]];

/** Somebody who has just been through the welcome has nothing to catch up with. */
export const newsRead = () => api('/api/version').then(r => store.setItem('newsSeen', r.version), () => {});
/** One quiet line on Today after an update, until you open the page or put the line away. */
export async function newsLine(host, starting) {
  const { version } = await api('/api/version'), seen = store.getItem('newsSeen');
  if (starting && seen !== version) store.setItem('newsSeen', version);
  const v = unseen(NEWS.map(x => x[0]), version, seen, starting); if (!v || !host.isConnected) return;
  host.innerHTML = `<span>This is now version ${esc(v)}.</span> <button class="ghost sm" data-news>See what is new</button><button class="ghost sm" data-newsoff aria-label="Put this line away">Close</button>`; host.hidden = false;
  host.querySelector('[data-news]').onclick = () => switchTab('news');
  host.querySelector('[data-newsoff]').onclick = () => { store.setItem('newsSeen', v); host.hidden = true; $('#totimer')?.focus(); };
}

export function renderNews() {
  cancelTimers();
  $('#view').innerHTML = `<div class="page">${head('What is new', '<button class="ghost" data-all>What can it do?</button><button class="ghost" data-updates>Updates</button>')}${NEWS.map(([v, parts], n) => `<h2>Version ${v}</h2>${parts.map(([title, rows], p) => `<h3>${title}</h3><div class="newslist">${rows.map(([what, open], i) =>
    `<div class="session-item"><span>${esc(what)}</span><div class="grow"></div>${open ? `<button class="sm" data-open="${n},${p},${i}" aria-label="Open: ${esc(what)}">Open</button>` : ''}</div>`).join('')}</div>`).join('')}`).join('')}</div>`;
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('all' in b.dataset) switchTab('features');
    else if ('updates' in b.dataset) openSetting('#upcheck', 'Updates');
    else if (b.dataset.open) { const [n, p, i] = b.dataset.open.split(','); NEWS[n][1][p][1][i][1](); }
  };
  newsRead();
}
