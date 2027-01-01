// What Atlas says about each page. The steps point at things that are on the page; page-guides.js shows them.
// { tab, tabs: several tabs it belongs to, titles: the headings that carry its button, when: which of several pages with that heading,
//   open: how it opens when a tab alone is not enough, name, about, begin, leave, steps }
import { $, S } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { closeModal, openCase } from './modal.js';
import { showPart } from './case-tabs.js';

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

/** The trainers of the Cross page share one tab and one heading: which of them is open, and how to open one. */
const crossOn = mode => () => (store.getItem('crossPage') || '') === mode;
const crossIn = mode => () => { store.setItem('crossPage', mode); return switchTab('cross'); };
/** The algs of a case that has several. */
const atAlgs = async () => { if (!open()) await openCase('oll', '27'); showPart('algs'); };

export const PAGE_GUIDES = {
  today: { tab: 'session', titles: ['Today'], name: 'Today', about: 'What to do now, and where you left off.', steps: [
    step('start', 'look', ['#tchoices .tcard:not([data-card])'], 'Where to start', 'This is a good place to begin. Once the app knows some of your times and reviews, it suggests here what to practise.'),
    step('event', 'look', ['[data-tour="today"]:not(#tchoices)'], 'What comes next', 'Your next lesson and your next cases. What is due for a repeat is below.'),
    step('choices', 'look', ['#tchoices [data-card]'], 'What to do now', 'The app looks at your reviews and times and suggests up to three things. You may turn one down and say why. It remembers.'),
    step('check', 'speak', ['#check'], 'Your parts', 'The timed check-up times cross, pairs, OLL and PLL one by one. After that the suggestions go by your own numbers.'),
    step('plan', 'speak', ['#toplan'], 'Your plan', 'This line says which case is next, or why no new one is added yet. Open the plan to see all of them, or to change the order.') ] },
  library: { tab: 'oll', tabs: ['oll', 'pll', 'f2l'], titles: ['OLL', 'PLL', 'F2L'], name: 'The 3x3 library', about: 'Every case with its algs. Find one, open it, read it.', ...tidy, steps: [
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
  cross: { tab: 'cross', titles: ['Cross'], open: crossIn(''), name: 'Cross', about: 'Practise the cross by the number of moves.', steps: [
    step('moves', 'look', ['#cn'], 'Start short', 'Choose how many moves the shortest cross takes. Begin with three and go up once you see the whole way before you turn.'),
    step('scramble', 'look', ['#tScr'], 'Plan first', 'Do the scramble, then look for as long as you need. Start the clock only when you know every move.'),
    step('modes', 'speak', ['#opmode'], 'More ways to practise', 'Here are the other exercises for the start of a solve.') ] },
  stats: { tab: 'stats', titles: ['Statistics'], name: 'Statistics', about: 'Your times and which cases you know.', steps: [
    step('times', 'look', ['#hist'], 'Your solves', 'Times by event and session, and how they change. You can bring your solves from csTimer and other timers here.'),
    step('cases', 'speak', ['#allcases'], 'Your cases', 'How many cases you know in each set. This button shows every one of them.'),
    step('days', 'look', ['#calendar'], 'Your days', 'On which days you practised, and how much.'),
    step('sitting', 'speak', ['#sits'], 'How a sitting goes', 'Whether you begin slow, and whether you get slower late. It needs a few long sittings before it can tell.'),
    step('summary', 'speak', ['#summary'], 'In plain sentences', 'Your last weeks as a short text, to copy for a coach, a friend or your notebook. Nothing is sent.') ] },
  lessons: { tab: 'lessons', titles: ['Lessons'], name: 'Lessons', about: 'Everything there is to read and try, in the order of a solve.', steps: [
    step('route', 'look', ['[data-guide="first-solve"]'], 'From the beginning', 'This is the way from a mixed cube to your first solve and on to CFOP, one step at a time.'),
    step('next', 'speak', ['.lesson-row.next[data-lesson]'], 'Pairs', 'These lessons show one kind of pair at a time. The marked one is the next for you.') ] },
  practice: { tab: 'practice', titles: ['3x3 practice'], name: '3x3 practice', about: 'Every exercise of the 3x3, and what each is for.', steps: [
    step('list', 'look', ['#view [data-trainer]'], 'One exercise for each problem', 'Every line says what the exercise is for. Choose by what went wrong in your solves, not by what you do best.'),
    step('begin', 'speak', ['#view [data-trainer="type"]'], 'Where to begin', 'You look at a case too long: the recognition trainer. You forget the moves: type the alg. You stop between two pairs: look ahead.') ] },
  levels: { tab: 'levels', titles: ['3x3 levels'], name: 'Levels', about: 'Where you stand, and what helps most from there.', steps: [
    step('average', 'look', ['#lavg'], 'Where you are', 'Type your usual average and see which level that is.'),
    step('work', 'speak', ['.tstage'], 'What to work on', 'Each level names the few things that make the most difference there. A button beside each of them opens it.') ] },
  known: { tab: 'known', titles: ['Mark what you know'], name: 'Mark what you know', about: 'Many cases marked as known in one go.', steps: [
    step('groups', 'look', ['[data-preset]'], 'Whole groups', 'Press the groups you know already, for example 2-look OLL.'),
    step('single', 'look', ['#mkhost details'], 'Single cases', 'Open this to pick cases one by one.'),
    step('save', 'speak', ['#mksave'], 'Then save', 'Nothing changes before you save. Known cases still come back now and then, so you notice when one is gone.') ] },
  solves: { tab: 'solves', titles: ['All solves'], name: 'All solves', about: 'Every solve of a session: find, correct, move, delete.', steps: [
    step('find', 'look', ['#view .filters'], 'Find a solve', 'By penalty, by comment, by day or by time.'),
    step('odd', 'look', ['#sodd'], 'Odd times', 'This finds times far from those around them, such as a timer left running.'),
    step('trash', 'speak', ['#strash'], 'Deleted by mistake?', 'Deleted solves wait in the trash, and you can take them back.'),
    step('session', 'speak', ['#sgoal'], 'The session', 'Give it a goal time here. Below it you can rename the session or merge it into another.') ] },
  settings: { tab: 'settings', titles: ['Settings'], name: 'Settings', about: 'How the app looks, what the menu shows, your keys and your data.', steps: [
    step('find', 'look', ['#setfind'], 'Find a setting', 'Type a word to find a setting, whichever tab it is in.'),
    step('tabs', 'look', ['#settabs'], 'The tabs', 'Colours and language are under Appearance. Under My events you choose what the menu shows.'),
    step('keys', 'speak', ['#settabs [data-set="keys"]'], 'Your own keys', 'Here you change the keys of the timer and the drills.'),
    step('data', 'speak', ['#settabs [data-set="data"]'], 'Your data', 'Everything stays on this computer. Save a backup here now and then, or bring one back.') ] },
  flash: { tab: 'flash', titles: ['Recognition trainer'], name: 'Recognition trainer', about: 'See a case for a moment, then name it.', steps: [
    step('what', 'look', ['#fset', '#fevent'], 'What to see', 'Choose the event, the set, and whether all cases are asked or only those you know or are learning.'),
    step('view', 'look', ['#fview'], 'How much you see', 'In a solve you never see every side. Once the whole picture is easy, show only a part of it.'),
    step('go', 'speak', ['#fgo'], 'Short looks', 'Each case shows for a moment, and you name it. The time gets shorter where you are right and longer where you are not.') ] },
  type: { tab: 'type', titles: ['Type the alg'], name: 'Type the alg', about: 'Write the moves of a case from memory.', steps: [
    step('set', 'look', ['#tset'], 'Choose the cases', 'Any event and any set. You can keep to the cases you know or are learning.'),
    step('write', 'speak', ['#tin'], 'From memory', 'Type the moves. They are tried on a cube, so any alg that solves the case counts.') ] },
  exam: { tab: 'exam', titles: ['Set exam'], name: 'Set exam', about: 'Every case of a set once, on the clock.', steps: [
    step('why', 'think', [], 'What it is for', 'Reviews show you one case now and then. The exam shows how a whole set stands today.'),
    step('choose', 'look', ['.exset'], 'What is asked', 'Every case, or only those you have started. A short exam picks some of them at random.'),
    step('clock', 'speak', ['#tq [data-start]'], 'On the clock', 'You see a case, do its alg on your own cube and press Space. Then the next one comes.'),
    step('after', 'speak', [], 'At the end', 'Press Save the exam. Then what was slow or wrong comes back in your reviews today, and what went well counts as a good review. Cases you have not started are left out of that.') ] },
  ownsets: { tab: 'ownsets', titles: ['Your own sets'], name: 'Your own sets', about: 'Cases you put together yourself.', steps: [
    step('make', 'look', ['#osets [data-do="new"]'], 'Make a set', 'Choose where the cases come from and press New set. Give it a name, then pick the cases.'),
    step('use', 'speak', ['.oset', '#osets'], 'What to do with it', 'Practise it, take an exam over it, or let the timer mix only these cases.'),
    step('share', 'speak', ['#osets [data-do="open"]'], 'For a friend', 'A set can be saved as a file. Your friend opens it here.'),
    step('case', 'speak', ['#osets [data-do="case"]'], 'A case the app does not have', 'Choose the puzzle, then make the case with a name and your algs. The app checks every alg, and the case then drills like all others.') ] },
  thread: { tab: 'thread', titles: ['Pick up the thread'], name: 'Pick up the thread', about: 'The next move from the middle of an alg.', steps: [
    step('set', 'look', ['#thset'], 'What is asked', 'Choose the set. You are asked about the cases you know or are learning.'),
    step('next', 'speak', ['#thopt'], 'The next move', 'The cube stands in the middle of an alg. Say what your hands do next. This helps when you lose your place in a solve.') ] },
  lookalikes: { tab: 'lookalikes', titles: ['OLL lookalikes', 'PLL lookalikes'], name: 'Lookalikes', about: 'Cases that are easy to mix up.', steps: [
    step('compare', 'look', ['#view [data-cmp]'], 'Side by side', 'Compare puts the cases of a group next to each other.'),
    step('drill', 'speak', ['#view .session-item [data-go]'], 'Until you tell them apart', 'Drill shows one of them from any side, and you say which one it is. A group you mixed up comes back after 1, 4 and 14 days.') ] },
  lastturn: { tab: 'lastturn', titles: ['The last turn'], name: 'The last turn', about: 'Know the turn after a PLL before the alg begins.', steps: [
    step('idea', 'think', ['.lsteps'], 'One sticker is enough', 'For every PLL one sticker tells you the turn that comes after it. These lines say how.'),
    step('way', 'look', ['#ltway'], 'First the easy way', 'Begin with the angle your alg starts at. From any angle is what a solve asks of you.'),
    step('say', 'speak', ['#ltopt'], 'Say the turn', 'Find the sticker, then choose the turn. Do this before you would begin the alg.'),
    step('list', 'speak', ['.ltall'], 'Alg by alg', 'This list says for each of your algs which sticker to look at.') ] },
  inspect: { tab: 'cross', titles: ['Cross'], when: crossOn('inspect'), open: crossIn('inspect'), name: 'Inspection planner', about: 'Fifteen seconds for your own plan, then your moves are judged.', steps: [
    step('way', 'look', ['#plway'], 'Two ways', 'Make your own plan for a cross. Or follow given moves in your head and say where two pieces end up.'),
    step('level', 'look', ['#ownlevel'], 'Begin with one edge', 'Go up once most of your plans are right. The app tells you when you are ready.'),
    step('clock', 'speak', ['#ownclock', '#plclock'], 'Fifteen seconds', 'As long as at a competition. Turn the clock off while a level is new to you.'),
    step('plan', 'speak', ['#ownnew', '#plnew'], 'Plan, then answer', 'Press this for a scramble and plan without turning. Then the picture is covered, and the app checks what you planned.') ] },
  first: { tab: 'cross', titles: ['Cross'], when: crossOn('first'), open: crossIn('first'), name: 'First steps solver', about: 'The shortest ways into your own scramble.', steps: [
    step('scramble', 'look', ['#fsscr'], 'Your scramble', 'Type it here or take a new one. White is on top and green in front.'),
    step('done', 'look', ['#fsdone'], 'What you have done', 'Write the moves of your cross here to see the pairs from there. Leave it empty to start at the scramble.'),
    step('kind', 'look', ['#fskind'], 'What to find', 'Ways to put in each pair, EOCross, or the blocks of Roux. EOCross always starts at the scramble.'),
    step('ways', 'speak', ['#fsgo'], 'Compare', 'It lists the shortest ways. Show plays one on a cube. For pairs and blocks, Add puts it behind your moves, and you look on from there.') ] },
  mysolve: { tab: 'cross', titles: ['Cross'], when: crossOn('solve'), open: crossIn('solve'), name: 'My solve', about: 'One solve, written down and split into its steps.', steps: [
    step('write', 'look', ['#mys-form'], 'One solve, written down', 'Type or paste the scramble and every move you made. A slow solve is the easiest to write down.'),
    step('split', 'speak', ['#mys-split'], 'Where your turns go', 'The app finds the steps of the solve and counts the turns in each. So you see which step is longer than it has to be.') ] },
  neutral: { tab: 'lessons', titles: [], name: 'Colour neutrality', about: 'A cross on any colour: whether to learn it, and how.', steps: [
    step('worth', 'think', ['#view [data-route="cn-worth"]'], 'Is it worth it?', 'Read this lesson first. It says what you win and what it costs you.'),
    step('second', 'look', ['#view [data-route="cn-yellow"]'], 'One colour more', 'Begin with the colour opposite yours, because your pairs keep their colours. The next lessons add the others.'),
    step('cross', 'speak', ['#view [data-anycolour]'], 'Practise it', 'This opens the cross page with your colours mixed. There you tick the colours you want.') ] },
  trial: { tab: 'oll', tabs: ['oll', 'pll', 'f2l'], titles: [], name: 'Choosing your alg', about: 'Other algs, your own, and which one is faster for you.', begin: async () => { tidy.begin(); await atAlgs(); }, leave: tidy.leave, steps: [
    step('others', 'look', ['.cpart [data-use]'], 'Other algs', 'Watch plays an alg. Use makes it yours, and every drill takes it from then on.', { later: true, enter: atAlgs }),
    step('own', 'look', ['.ownalg'], 'Your own alg', 'Type an alg you found somewhere. It is tried on a cube before it is kept.', { later: true, enter: atAlgs }),
    step('faster', 'speak', ['#mtrial'], 'Which one is faster?', 'Do two to four of them on the clock, in mixed order. Then their times stand side by side.', { later: true, enter: atAlgs }) ] },
  film: { tab: 'timer', titles: [], open: () => { S.screen = false; return switchTab('timer'); }, name: 'Film your solves', about: 'The camera beside the clock.', steps: [
    step('on', 'look', ['.filmswitch'], 'Turn the camera on', 'Tick this, and the camera runs along with the clock. No sound is recorded.'),
    step('look', 'look', ['.tfilm'], 'After a solve', 'Go through the video picture by picture, or slowly. The clock stands under each picture, so you see where you stop to look.'),
    step('stays', 'speak', [], 'It stays with you', 'The video stays on your computer. Save it if you want to keep it: it is gone when the next solve starts or when you leave the timer.') ] },
  cards: { tab: 'bld', titles: ['Blindfolded: letter pairs'], open: () => { store.setItem('bldPairs', 'drill'); return switchTab('bld', 'pairs'); }, name: 'Letter pair cards', about: 'Words for your letter pairs, on cards that come back.', steps: [
    step('parts', 'look', ['#pv'], 'Two parts', 'Flashcards asks your pairs. My words is the list behind them, where you change a word.'),
    step('today', 'look', ['#cgo'], 'The cards of today', 'See a pair, say its word, turn the card and tell how it went. What was hard comes back sooner.'),
    step('ways', 'speak', ['#cask'], 'Both ways round', 'While you memorise, letters become words. While you solve, words become letters again. Each way has dates of its own.'),
    step('extra', 'speak', ['#cextra'], 'A round on the side', 'Practise some cards once more. Their dates stay as they are.') ] },
  round: { tab: 'round', titles: ['Competition round'], name: 'Competition round', about: 'Attempts in a row, as at a competition.', steps: [
    step('idea', 'think', [], 'What it is for', 'You do the attempts of a round one after another. At the end stands a result as you would get it there.'),
    step('event', 'look', ['#rEvent'], 'Your event', 'The number of attempts and the inspection follow the event, as at a competition.'),
    step('limits', 'look', ['#rCutRow'], 'Cutoff and time limit', 'Type what your competition will use, if you know it.'),
    step('friend', 'speak', ['#rmount details'], 'With a friend', 'With the same code you both get the same scrambles. Then you can compare your rounds.'),
    step('expect', 'speak', ['#rExpect'], 'What to expect', 'From your last practice solves the app works out which result is likely. It needs at least 20 of them.'),
    step('start', 'speak', ['#rStart'], 'Start', 'Do it all in one go, without extra solves in between. That is what makes it feel like the real one.') ] },
  compweek: { tab: 'compweek', titles: ['Competition week'], name: 'Competition week', about: 'What to do on each day before a competition.', steps: [
    step('date', 'look', ['#cwDate'], 'When is it?', 'Type the date. The plan covers the last days before it.'),
    step('events', 'look', ['.cwform fieldset'], 'What you entered', 'Tick your events. Then the plan names them, and a table shows what to expect.'),
    step('plan', 'speak', ['#cwPlan'], 'Day by day', 'Each day has a few things to do. Tick what is done.') ] },
  judging: { tab: 'judging', titles: ['You are the judge'], name: 'You are the judge', about: 'What a finished cube is worth, and what to do at the table.', steps: [
    step('parts', 'look', ['#view .seg'], 'Two parts', 'Judge a finished cube, or answer questions about what happens at the table.'),
    step('cube', 'look', ['#jcube'], 'Look all around it', 'Drag the cube to turn it. A layer may stand at an angle, and how far decides what the solve is worth.'),
    step('decide', 'speak', ['#jopt'], 'Decide', 'Choose with a click or a number key. The answer then says why.') ] },
};
/** The guides in the order of the list, under a few headings. */
export const PAGE_GROUPS = [
  ['The pages of the app', ['today', 'library', 'case', 'trial', 'plan', 'known', 'due', 'lessons', 'levels', 'neutral', 'timer', 'film', 'solves', 'stats', 'settings']],
  ['Practice, page by page', ['practice', 'flash', 'type', 'exam', 'ownsets', 'thread', 'lookalikes', 'lastturn', 'cross', 'inspect', 'first', 'mysolve', 'cards']],
  ['Before a competition', ['round', 'compweek', 'judging']],
];
