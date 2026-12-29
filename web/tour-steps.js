// The stops of "Show me around", as data: { page: [tab, arg], targets: data-tour names in order of preference, title, say }.
// tour.js names the menu entries: nav-<tab> or nav-<tab>-<sub>, and "menu" and "search".
import { menuTab } from './places.js';

/** `event` is '333', or the first of your events when the 3x3 is not one of them. */
export function stepsFor(event) {
  const own = event !== '333', multi = event === 'mbld';
  const step = (page, targets, title, say) => ({ page, targets, title, say });
  const at = (tab, sub) => own ? [[event, sub], [`nav-${event}-${sub}`, `nav-${event}`]] : [[tab], [`nav-${menuTab(tab)}`, 'nav-333']];
  const place = (tab, sub, title, say) => { const [page, targets] = at(tab, sub); return step(page, targets, title, say); };
  return [
    step(['session'], ['today'], 'Today', 'Start a session here. It shows what is waiting for you and what to learn next.'),
    step(['session'], ['menu'], 'The menu', 'Each puzzle has its own group, with its cases, its lessons and its practice.'),
    multi ? place('oll', 'attempt', 'Attempts', 'Memorise several cubes, solve them blindfolded, and keep the result.')
      : place('oll', 'library', 'The cases', 'Every case with its algs. Open one to watch it turn and to choose the alg you use.'),
    place('lessons', event === 'bld' ? 'course' : 'lessons', 'Lessons', 'How the solving works, in numbered steps, from the very first solve.'),
    place('plan', 'plan', 'Your plan', 'What to learn, in order. Nothing in it changes unless you change it.'),
    step(['timer'], ['nav-timer'], 'Timing', 'Time your solves here and see your averages.'),
    step(['due'], ['nav-due'], 'Repeating', 'A case you have learned comes back when you are about to forget it.'),
    step(null, ['search'], 'Looking something up', 'Type plain words to find a case, a lesson, a page or a setting. Ctrl and K opens it too.'),
  ];
}
