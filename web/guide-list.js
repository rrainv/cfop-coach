// Lessons, "Guides with Atlas": every guide in one list, with a mark on those you have finished.
import { $, cancelTimers, esc, head } from './core.js';
import { switchTab } from './app.js';
import { leftAt } from './atlas-guide.js';
import { startFirstCase } from './first-case.js';
import { PAGE_GUIDES, seenGuide, startPageGuide } from './page-guides.js';

const row = (id, name, about, state) => `<button class="lesson-row plain bare" data-gid="${id}"><span class="t"><b>${esc(name)}</b><span class="muted">${esc(about)}</span></span><span class="p muted">${state}</span></button>`;
export function renderGuideList() {
  cancelTimers();
  const first = leftAt('first-case');
  $('#view').innerHTML = `<div class="page">${head('Guides with Atlas', '<button id="gback">All lessons</button>')}
    <p class="muted">He shows, you do it, and he waits. You can leave at any time.</p>
    <h2>Learning</h2>${row('first-case', 'Your first case', 'One alg, step by step, on your own cube or on the screen. About five minutes.', first === 'done' ? 'done' : first ? 'go on' : '')}
    <h2>The pages of the app</h2>${Object.entries(PAGE_GUIDES).map(([id, p]) => row(id, p.name, p.about, seenGuide(id) ? 'done' : '')).join('')}
    <p class="muted">Under Settings, Atlas, you choose how he appears and whether he offers his help.</p></div>`;
  $('#gback').onclick = () => switchTab('lessons');
  $('#view').onclick = e => { const id = e.target.closest('[data-gid]')?.dataset.gid; if (!id) return; id === 'first-case' ? startFirstCase({ afresh: first === 'done' }) : startPageGuide(id); };
}
