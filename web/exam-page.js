// The set exam of the 3x3: OLL, PLL and F2L (exam.js has the exam itself).
import { $, S, cancelTimers, caseOf, head, stateOf } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { activeAlg, practiceDiagram, slotNow, slotOf } from './cases.js';
import { openCase } from './modal.js';
import { pick, startDrill } from './practice-screens.js';
import { renderExam } from './exam.js';

const slotFor = (stage, c) => stage === 'f2l' ? slotOf(c, slotNow()) : undefined;
const turned = () => Math.floor(Math.random() * 4);
const X = {
  event: '333', sets: [['oll', 'OLL'], ['pll', 'PLL'], ['f2l', 'F2L']], cases: set => S.data.stages[set], stage: set => set, state: stateOf, name: c => `${c.stage.toUpperCase()} ${c.id}`,
  keep: (stage, states) => { for (const [id, st] of Object.entries(states)) S.user[`${stage}:${id}`] = st; },
  moves: c => { const a = activeAlg(c.stage, c, slotFor(c.stage, c)); return a.stm || a.alg.split(' ').length; },
  // large: as it lands in a solve, so the top may be turned; small: only to know it again in the list
  pic: (c, size) => { const slot = slotFor(c.stage, c), a = activeAlg(c.stage, c, slot), big = size > 100; return practiceDiagram(c.stage, c, a, size, big ? turned() : 0, big ? turned() : 0, slot); },
  open: openCase, drill: (stage, ids) => startDrill(ids.map(id => pick(stage, id, 'from the exam')), ['Back to the exam', () => switchTab('exam', stage)]),
};
export function renderExamPage(stage) {
  cancelTimers();
  if (stage && caseOf(stage, S.data.stages[stage]?.[0]?.id)) store.setItem('333ExamSet', stage);
  $('#view').innerHTML = `<div class="page">${head('Set exam', '<button data-go="practice">3x3 practice</button>')}<div class="panel drill ftask" id="tq"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) switchTab(b.dataset.go); };
  return renderExam($('#tq'), X);
}
