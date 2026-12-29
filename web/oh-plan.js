// The one-handed study plan: PLL before OLL, and within each the algs that are easiest for your hand first.
import { $, esc, S, head } from './core.js';
import { switchTab } from './app.js';
import { LESSONS } from './oh-text.js';
import { openOh } from './oh-lib.js';
import { OH, algHtml, handHtml, handNow, picOf, sideOf } from './oh-data.js';
import { stagesOf } from './oh-rules.js';
import { planOf } from './event-plan.js';

const plan = planOf({ event: 'oh', title: 'One-handed study plan', key: 'ohPlan', extra: handHtml, stages: () => stagesOf(OH.cases, handNow(), sideOf()), state: OH.state, due: OH.due, known: OH.known, name: i => OH.by[i].name, touched: () => Object.keys(OH.states).length > 0,
  row: i => { const c = OH.by[i]; return `${picOf(c, 48)}<b>${esc(c.name)}</b><span class="body">${algHtml(OH.active(c))}</span>`; },
  open: (id, redraw) => { OH.redraw = redraw; openOh(id); }, practise: ids => { S.ohIds = ids; switchTab('oh', 'practice:alg'); },
  first: { title: 'Getting started', count: LESSONS.filter(l => l.level === 'Getting started').length, about: 'Which hand, the rules, and what makes an alg good for one hand.', lesson: 'hand' } });
export async function renderOhPlan() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('One-handed study plan')}</div>`;
  await OH.load(); if (gen === S.gen) plan.render();
}
