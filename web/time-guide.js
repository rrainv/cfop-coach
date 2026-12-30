// What usually costs time on the 3x3, by average: short numbered pages, each step with the drill for it.
// Only what coaches commonly say. The numbers shown are your own, from your saved solves.
import { $, api, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { stepNote } from './coach-notes.js';

const go = (label, ...to) => ({ label, to });
const AHEAD = { label: 'Look-ahead drills', to: ['f2l'], ahead: true };
/** `upTo` is the average in seconds where the next faster page begins. */
export const PAGES = [
  { id: 'over60', name: 'Over 60 s', upTo: Infinity, steps: [
    ['Pauses to remember what to do', 'At this level most of the time goes into stopping to think about the next move, not into turning. Make sure every step is something you know without working it out.', go('2-look last layer', 'lessons', 'guide:two-look')],
    ['The cross', 'Once you can solve without looking anything up, hold white at the bottom from the first turn. Before you start, find the four white edges and say where each one goes. Do ten crosses like that without the clock.', go('Cross trainer', 'cross')],
    ['Pairs', 'Pair each corner with its edge and insert them together.', go('F2L cases', 'f2l')]] },
  { id: '40', name: '40 to 60 s', upTo: 60, steps: [
    ['Searching for the next pair', 'The pause between two pairs is usually longer than the moves themselves. Look for pieces in the top layer and in the back slots first.', AHEAD],
    ['Turning the whole cube', 'Each turn of the whole cube costs time and makes you search again.', go('Solving without turning the cube', 'lessons', 'guide:no-turns')],
    ['The cross', 'Plan the whole cross during inspection, so that the first turns need no thought.', go('Cross trainer', 'cross')]] },
  { id: '25', name: '25 to 40 s', upTo: 40, steps: [
    ['Pauses in the first two layers', 'This is the longest step of a solve, so it usually has the most to give. Turn slower and keep moving, and watch the next pair while your hands finish this one.', AHEAD],
    ['Choosing the pair', 'The nearest pair is not always the cheapest one.', go('Choosing the next pair', 'lessons', 'guide:next-pair')],
    ['Two looks at the last layer', 'Once the first two layers flow, learning full PLL takes one look away on every solve. Then OLL.', go('PLL cases', 'pll')]] },
  { id: '15', name: '15 to 25 s', upTo: 25, steps: [
    ['Recognising the last layer', 'Knowing the alg is not the same as seeing the case. Practise naming a case from two sides.', go('Recognition trainer', 'flash', '333:pll')],
    ['Algs you have to think about', 'An alg that stops in the middle costs more than a longer one that flows. Time your cases and drill the slow ones.', go('Type the alg', 'type', '333:pll')],
    ['The join between cross and first pair', 'Try to follow one pair while you plan the cross.', go('Cross trainer', 'cross')]] },
  { id: 'under15', name: 'Under 15 s', upTo: 15, steps: [
    ['Inspection', 'A planned cross with the first pair in mind saves the pause after the cross.', go('Cross trainer', 'cross')],
    ['Small pauses', 'Look at your own solves step by step and take the step with the largest share first.', go('Timer with steps', 'timer')],
    ['The angle you are slow from', 'A case seen from one side can cost far more than from another. The case panel shows it once there are enough answers.', go('Recognition trainer', 'flash', '333:oll')]] },
];
export const pageFor = seconds => seconds == null ? null : [...PAGES].reverse().find(p => seconds < p.upTo)?.id || PAGES[0].id;

export async function renderTimeGuide() {
  const gen = S.gen; $('#view').onclick = null;
  $('#view').innerHTML = `<div class="page">${head('What usually costs time')}</div>`;
  const [profile, steps] = await Promise.all([api('/api/coach/profile').catch(() => null), api('/api/solves/steps').catch(() => null)]);
  if (gen !== S.gen) return;
  const mine = pageFor(profile?.current), note = stepNote(steps);
  const show = page => {
  $('#view').innerHTML = `<div class="page">${head('What usually costs time', '<button id="gback">All lessons</button>')}
    <p>These are the things coaches commonly point at for each average. They are a place to start, not a measurement of you.</p>
    <p class="muted">${mine ? `The middle of your latest 3x3 solves is ${profile.current} s.` : 'Save some 3x3 solves on the timer and the page for your average opens first.'}${note ? ` ${note.title}.` : ''}</p>
    <div class="seg" id="tranges" role="group" aria-label="Average">${PAGES.map(p => `<button data-range="${p.id}" class="${p === page ? 'on' : ''}" aria-pressed="${p === page}">${p.name}</button>`).join('')}</div>
    ${page.steps.map(([title, text, action], i) => `<section class="gstep ranked"><span class="rank">${i + 1}</span><div><h2>${title}</h2><p>${text}</p></div><button data-step="${i}">${action.label}</button></section>`).join('')}</div>`;
  $('#gback').onclick = () => switchTab('lessons');
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.range) { show(PAGES.find(p => p.id === b.dataset.range)); $(`[data-range="${b.dataset.range}"]`)?.focus(); }
    else if (b.dataset.step) { const a = page.steps[+b.dataset.step][2]; if (a.ahead) store.setItem('f2lMode', 'ahead'); switchTab(...a.to); }
  };
  };
  show(PAGES.find(p => p.id === mine) || PAGES[1]);
}
