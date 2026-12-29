// The study plan of 4x4 and 5x5 blindfolded: small stages in the order to learn them. Nothing is marked or changed without a click.
import { esc, S } from './core.js';
import { switchTab } from './app.js';
import { planOf } from './event-plan.js';
import { STARTS } from './events.js';
import { drillBig, openCase } from './bigbld-lib.js';
import { BB, EVENT, activeFor, isDue, known, stagesOf, state, where, written } from './bigbld-data.js';

export async function renderPlan(event, d, lessons) {
  planOf({ event, title: `${EVENT[event].name} study plan`, key: `${event}Plan`,
    stages: () => stagesOf(event, d.cases).map(({ n, ...s }) => ({ ...s, lesson: (lessons[n - 1] || lessons[0])?.id })),
    state: id => state(event, id), due: id => isDue(event, id), known: id => known(event, id),
    name: id => { const c = d.by[id]; return `${{ wing: 'wing', x: 'x', t: 't', midge: 'edge', corner: 'corner' }[c.orbit]} ${c.name}`; },
    row: id => { const c = d.by[id]; return `<b class="bname${c.set === 'turned' || c.id === 'cpar-4' ? ' small' : ''}">${esc(c.name)}</b><span class="body">${written(activeFor(event, c))} <span class="muted">${esc(where(c))}</span></span>`; },
    open: (id, again) => { BB.redraw = again; openCase(event, id); },
    practise: ids => drillBig(event, ids),
    touched: () => !STARTS[event] || Object.keys(d.states).length > 0,
    first: { title: 'Lessons', count: lessons.length, about: 'The pieces, their letters and how the algs work.', lesson: lessons[0]?.id } }).render();
}
