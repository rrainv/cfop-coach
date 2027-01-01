// The search: things people look for that are neither a page nor a case, by the words they use for them.
// Each: [key, title, where it is, go, other names, words]. tests/test_search.py asks for them.
import { chooseSession, S } from './core.js';
import { firstTimed } from './stats-cases.js';
import { switchTab } from './app.js';
import { openSetting } from './settings.js';
import { triggers } from './triggers.js';
import { t } from './lang.js';
import { store } from './store.js';

const timer = async sel => { await switchTab('timer'); const el = document.querySelector(sel); el?.scrollIntoView({ block: 'center' }); el?.focus(); };
/** The event the timer stands on, or your first one. */
const yours = () => S.timerEvent || firstTimed();
const word = () => switchTab('lessons', 'guide:words');
const THINGS = [
  ['bring', 'Bring your solves', 'Statistics', async () => { await switchTab('stats'); const { bringSolves, goOnAt } = await import('./bring-solves.js'), got = await bringSolves(yours()); if (got) { chooseSession(got.event, got.session); switchTab(...goOnAt(got)); } },
    ['Import times', 'Import solves', 'csTimer', 'Twisty Timer', 'CubeDesk', 'Acubemy'], ['import', 'transfer', 'move', 'switch', 'other timer', 'file', 'csv', 'json']],
  ['first', 'Learn to solve a cube', '3x3 lessons', () => switchTab('lessons', 'route'), ['How to solve a cube', 'How to solve a Rubik cube', 'Solve a cube'], ['beginner', 'start', 'new', 'layer by layer', 'method', 'rubiks', 'first time']],
  ['moves', 'What the letters mean', '3x3 lesson', () => switchTab('lessons', 'guide:moves'), ['Notation', 'How to read moves', 'How to read an alg', 'What does R mean'], ['letters', 'prime', 'turn', 'moves', 'write']],
  ['records', 'Your records and averages', 'Statistics', () => switchTab('stats'), ['Records', 'PB', 'Personal best', 'PB history', 'Best times', 'ao5', 'ao12', 'ao100', 'mo3', 'Graph'], ['single', 'average', 'progress', 'chart', 'session', 'statistics']],
  ['solves', 'All your solves', 'Timer', () => switchTab('solves', yours()), ['Delete a solve', 'Delete solve', 'Edit a solve', 'Undo', 'Trash'], ['list', 'remove', 'change', 'comment', 'penalty', 'deleted', 'get back', 'move']],
  ['goal', 'A goal time', 'Timer', () => timer('#tGoalSet'), ['Goal time', 'Sub 60', 'Sub 45', 'Sub 30', 'Sub 25', 'Sub 20', 'Sub 15', 'Sub 10'], ['target', 'sub']],
  ['warmup', 'Warm-up', 'Timer', () => timer('#twarmup'), ['Warm up', 'Warmup'], ['before', 'count', 'session']],
  ['film', 'Film my solves', 'Timer', () => timer('.tfilm [data-on]'), ['Camera', 'Record a video', 'Webcam'], ['video', 'record', 'replay', 'slow motion']],
  ['printscr', 'Print scrambles', 'Timer', () => timer('#tPrint'), ['Scramble sheet', 'Scrambles on paper'], ['paper', 'print', 'pdf', 'печать']],
  ['printcases', 'Print algs', '3x3 library', async () => { await switchTab('pll'); document.querySelector('[data-printsheet]')?.focus(); }, ['Alg sheet', 'Print a case sheet', 'Cheat sheet'], ['paper', 'print', 'pdf', 'export', 'list', 'algorithms', 'печать']],
  ['printlesson', 'Print a lesson', 'Lessons, at the end of each', () => switchTab('lessons'), ['Print lessons', 'Lesson on paper', 'Handout'], ['paper', 'pdf', 'teacher', 'class', 'club', 'export']],
  ['people', 'Profiles', 'Settings, Profiles', () => openSetting('#plist', 'Profiles'), ['Account', 'Accounts', 'Profile', 'User', 'People on this computer'], ['brother', 'sister', 'family', 'login', 'several', 'switch']],
  ['news', 'What is new', 'Updates', () => switchTab('news'), ['News', 'Changes', 'Changelog', 'Release notes', 'New features'], ['version', 'update', 'changed', 'latest']],
  ['features', 'What can it do?', 'The whole app on one page', () => switchTab('features'), ['Features', 'Overview', 'Everything in the app', 'All tools', 'Что умеет приложение'], ['feature', 'list', 'tools', 'help', 'where', 'find', 'menu']],
  ['support', 'Support the app', 'Settings, About', () => openSetting('#about', 'About'), ['Donate', 'Ko-fi', 'Tip'], ['money', 'pay', 'coffee', 'free']],
  ['op', 'Old Pochmann', 'Blindfolded lesson', () => switchTab('bld', 'lesson:swap'), ['OP', 'How to solve blindfolded'], ['blind', 'bld', 'buffer', 'first', 'begin', 'start', 'method']],
  ['fingers', 'Changes of grip and pauses', '3x3 lesson', () => switchTab('lessons', 'time'), ['Finger tricks', 'Fingertricks', 'How to get faster', 'How to be faster'], ['turn faster', 'speed', 'tps', 'slow', 'plateau', 'improve']],
  ['colours', 'Colours that are easy to tell apart', 'Settings, Appearance', () => openSetting('[data-seg=palette]', 'Appearance'), ['Colour blind', 'Colour blindness', 'Color blind'], ['palette', 'stickers', 'red', 'green']],
  ['expect', 'What to expect', 'Competition round', async () => { await switchTab('round'); setTimeout(() => document.querySelector('#rExpect')?.scrollIntoView({ block: 'center' }), 400); }, ['What average can I expect', 'Chance of a cutoff'], ['probability', 'likely', 'competition', 'odds', 'predict', 'average']],
  ['known', 'Mark what you know', '3x3 library', () => switchTab('known'), ['Mark cases as known', 'I already know OLL', 'I already know PLL'], ['status', 'tick', 'set', 'skip', 'learned', 'many']],
  ['puzzle', 'Your cube: how tight, how smooth', '3x3 lesson', () => switchTab('lessons', 'guide:puzzle'), ['Lube', 'Lubricant', 'Tension', 'Magnets', 'Springs', 'Which cube to buy', 'Lock up', 'Corner cutting', 'Corner twist', 'Pop'], ['buy', 'best', 'screw', 'loose', 'tight', 'clean', 'silicone', 'hardware', 'speed', 'setup', 'catch', 'slow']],
  ['firstcomp', 'Your first competition', '3x3 lesson', () => switchTab('lessons', 'guide:competition'), ['WCA rules', 'Regulations', 'Nerves', 'Nervous', 'Register', 'WCA ID', 'What to bring'], ['official', 'wca', 'delegate', 'judge', 'rules']],
  ['neutral', 'Colour neutral', '3x3 lesson', () => switchTab('lessons', 'route:cn-worth'), ['Colour neutrality', 'Dual colour neutral', 'CN'], ['any', 'colour', 'cross', 'white', 'yellow']],
  ['summary', 'A summary to copy', 'Statistics', async () => { await switchTab('stats'); setTimeout(() => { const d = document.querySelector('#summary details'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }, 600); }, ['Report for my coach', 'Practice report', 'Progress report', 'Share my progress'], ['coach', 'teacher', 'trainer', 'friend', 'week', 'month', 'text', 'send']],
  ['left', 'Algs for the left hand', 'Settings, Practice', () => openSetting('#lefthand', 'Practice'), ['Left-handed', 'Lefty', 'Left hand', 'Mirror algs'], ['mirrored', 'left', 'hander']],
  ['zz', 'EOLine and EOCross', '3x3 practice', () => { store.setItem('crossPage', 'eo'); switchTab('cross'); }, ['ZZ', 'ZZ method', 'Edge orientation', 'EO'], ['bad', 'edges']],
  ['rouxsteps', 'Roux: blocks, corners, last six edges', 'Roux lessons', () => switchTab('roux', 'lessons'), ['LSE', 'F2B', 'FB', 'SB', 'Roux method', 'Last six edges'], ['block', 'building']],
  ['words3', 'Pictures and sounds for a memo', 'Blindfolded lesson', () => switchTab('bld', 'lesson:recall'), ['Letter pair images', 'Images', 'Audio', 'Memory palace'], ['picture', 'remember', 'memorise', 'loci', 'word', 'list']],
  ['privacy', 'What the app sends', 'Settings, About', () => openSetting('#online', 'About'), ['Privacy', 'Internet', 'Offline', 'Data protection'], ['online', 'tracking', 'send']],
  ['hard', 'Cases you mix up', '3x3', () => switchTab('lookalikes', 'oll'), ['Hard to recognise', 'Cases that look the same'], ['confuse', 'mix up', 'wrong', 'similar', 'recognition']],
];
/** The entries, and every trigger by its name: "sexy move" is the word most people know first. */
export const things = entry => [
  ...THINGS.map(([key, title, sub, go, names, words]) => entry('page', `thing:${key}`, title, sub, go, { names: names.flatMap(n => [n, t(n)]), words })),
  ...triggers().filter(x => x.name && x.moves).map(x => entry('word', `trigger:${x.id || x.name}`, x.name, x.moves, word, { names: [`${x.name} move`, ...x.name === 'Sledge' ? ['Sledgehammer'] : x.name === 'Hedge' ? ['Hedgeslammer'] : []], words: ['trigger'], algs: [x.moves] })),
];
