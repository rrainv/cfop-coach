// Statistics: what you know in each of your events, one line each. The pictures of the cases wait behind a button.
import { esc, S, stateOf } from './core.js';
import { isMine, picked, eventName } from './myevents.js';
import { EVENT, mapHtml } from './progress.js';

const TIMED = { '333': '3x3', oh: '3x3-oh', two: '2x2', four: '4x4', five: '5x5', six: '6x6', seven: '7x7', pyra: 'pyra', skewb: 'skewb', mega: 'megaminx', sq: 'square1', fto: 'fto', bld: '3bld', fourbld: '4bld', fivebld: '5bld' };
/** The solve times to open with: your first event, unless 3x3 is one of yours. */
export const firstTimed = () => isMine('333') ? '3x3' : (picked() || []).map(id => TIMED[id]).find(Boolean) || '3x3';

const known = ['comfortable', 'mastered'], learning = ['learning', 'shaky'];
const of = stage => { const cases = S.data.stages[stage]; return `${cases.filter(c => known.includes(stateOf(stage, c.id).status)).length} of ${cases.length}`; };
const counts = e => `${e.learning} being learned, ${e.due.length} to repeat, ${e.reviews} review${e.reviews === 1 ? '' : 's'} in 7 days`;
/** One line for each chosen event. `list`: /api/events/overview. With none chosen, only those you have touched. */
export function summaryLines(list, names = picked()) {
  const by = Object.fromEntries(list.map(e => [e.event, e])), active = e => e && (e.known || e.learning || e.reviews || e.due.length);
  const lines = [];
  if (isMine('333')) {
    const cases = ['oll', 'pll', 'f2l'].flatMap(st => S.data.stages[st].map(c => stateOf(st, c.id))), now = new Date();
    lines.push(['3x3', `F2L ${of('f2l')} known, OLL ${of('oll')}, PLL ${of('pll')}. ${cases.filter(s => learning.includes(s.status)).length} being learned, ${cases.filter(s => s.due && !['unseen', 'suspended'].includes(s.status) && new Date(s.due) <= now).length} to repeat.`]);
    if (active(by.sets)) lines.push(['3x3, more sets', `${by.sets.known} known, ${counts(by.sets)}.`]);
  }
  const ids = names || list.flatMap(e => e.event === 'sets' ? [] : e.event === 'bigbld' ? ['fivebld'] : [e.event]), seen = new Set(['333']);
  for (const id of ids) {
    const event = id === 'fourbld' || id === 'fivebld' ? 'bigbld' : id, e = by[event];
    if (seen.has(event) || !e || !names && !active(e)) continue;
    seen.add(event);
    lines.push([event === 'bigbld' ? EVENT.bigbld.name : names ? eventName(id) : EVENT[id]?.name || id, active(e) ? `${e.known} known, ${counts(e)}.` : 'Nothing learned yet.']);
  }
  return lines;
}
export const casesHtml = list => `<h3>Your cases</h3>${summaryLines(list).map(([name, words]) => `<p><b>${esc(name)}</b> <span class="muted">${esc(words)}</span></p>`).join('')}${isMine('333') ? '<p><button id="allcases" aria-expanded="false">Show all cases</button></p><div id="casemap" hidden></div>' : ''}`;
/** The pictures are drawn when they are asked for. */
export function wireCases(root) {
  const b = root.querySelector('#allcases'), box = root.querySelector('#casemap'); if (!b) return;
  let open = false;
  b.onclick = () => { open = !open; if (open && !box.innerHTML) box.innerHTML = mapHtml(); box.hidden = !open; b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Hide the cases' : 'Show all cases'; };
}
