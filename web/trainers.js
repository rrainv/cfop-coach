// Every practice of every event, read from the lists the practice pages are drawn from. The search asks for them.
import { switchTab } from './app.js';
import { store } from './store.js';

const CASES = [['alg', 'Do the alg', 'A case comes up, and you do its alg.'], ['exam', 'Set exam', 'Every case of a set once, on the clock. A time attack for any set.'], ['name', 'Which case', 'A case comes up, and you name it.']];
const TOPS = [CASES[0], CASES[1], ['name', 'Which kind', 'A case comes up, and you say which kind it is.'], ['top', 'Name the top', 'You see the top and name it.'], ['bars', 'Read the bars', 'Top and bottom are one colour each, and you say which case it is.']];
const TASKS = ['oh', 'two', 'pyra', 'skewb', 'mega', 'sq', 'fto', 'roux'];
const about = t => typeof t[1] === 'string' ? t[1] : '';

/** [{ event: its tab, id, name, about, open }] */
export async function trainers() {
  const out = [], add = (event, id, name, what, open = () => switchTab(event, `practice:${id}`)) => out.push({ event, id, name, about: what || '', open });
  const [page, big, bigbld, mbld, bld, fmc, ...own] = await Promise.all([import('./practice-page.js'), import('./big-tasks.js'), import('./bigbld-solve.js'), import('./mbld.js'),
    import('./bld-trace.js'), import('./fmc-practice.js'), ...TASKS.map(e => import(`./${e}-tasks.js`))]);
  page.TRAINERS.flatMap(g => g[1]).forEach(([id, name, what, open]) => add('3x3', id, name, what, open));
  TASKS.forEach((event, i) => {
    if (event === 'two') TOPS.forEach(c => add(event, ...c));
    else if (event !== 'roux') CASES.forEach(c => add(event, ...c));
    Object.entries(own[i].TASKS).forEach(([id, t]) => add(event, id, t[0], about(t)));
  });
  for (const event of ['four', 'five', 'six', 'seven']) { CASES.forEach(c => add(event, ...c)); big.tasksOf(event).forEach(([id, name, what]) => add(event, id, name, what)); }
  for (const event of ['fourbld', 'fivebld']) bigbld.modesOf(event).forEach(([id, name]) => add(event, id, name));
  mbld.MODES.forEach(([id, name]) => add('mbld', id, name));
  bld.MODES.forEach(([id, name]) => add('bld', id, name, '', () => { store.setItem('bldTrain', id); switchTab('bld', 'train'); }));
  Object.entries(fmc.TASKS).forEach(([id, t]) => add('fmc', id, t[0], about(t)));
  return out;
}
