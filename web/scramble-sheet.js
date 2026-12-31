// Scrambles on paper: a few rounds of an event, as many as you want, with a picture of each scramble to check it by.
import { ask } from './dialog.js';
import { esc, toast } from './core.js';
import { store } from './store.js';
import { EVENTS } from './solve-list.js';
import { TOOLS, pictureOf } from './tools.js';
import { timerScramble } from './timer-events.js';
import { present } from './printsheet.js';

const OPTIONS = { rounds: [1, 2, 3, 4, 5, 6, 8, 10], size: [3, 5, 12, 25], extra: [0, 1, 2] };
export function readChoice(text) {
  let x = {}; try { x = JSON.parse(text || '{}') || {}; } catch { /* nothing usable */ }
  const one = (k, d) => OPTIONS[k].includes(x[k]) ? x[k] : d;
  return { rounds: one('rounds', 1), size: one('size', 5), extra: one('extra', 0), pictures: x.pictures !== false };
}
/** "1", "2", … and "E1", "E2" for the spare ones, as on the sheets of a competition. */
export const labels = ({ size, extra }) => [...Array.from({ length: size }, (_, i) => String(i + 1)), ...Array.from({ length: extra }, (_, i) => `E${i + 1}`)];
export const sheetOf = (title, rounds, names, hold) => `<header><h1>${esc(title)}</h1><p>${esc(hold)}</p></header>${rounds.map((round, r) => `<section class="sround">${rounds.length > 1 ? `<h2>Round ${r + 1}</h2>` : ''}<table class="sscr">${round.map((x, i) => `<tr><th>${names[i]}</th><td class="alg">${esc(x.scramble)}</td>${x.pic === undefined ? '' : `<td class="spict">${x.pic}</td>`}</tr>`).join('')}</table></section>`).join('')}
  <footer>Cubing Atlas</footer>`;

async function picture(event, scramble) {
  const host = document.createElement('div'); host.className = 'offstage'; document.body.append(host);
  try { const [tool, top] = drawnAs(event); if (!tool) return ''; await TOOLS[tool].render(host, { scramble, top, event }); return [...host.querySelectorAll('svg')].map(s => s.outerHTML).join(''); }
  catch { return ''; } finally { host.remove(); }
}
const select = (key, now, words = String) => `<select data-o="${key}">${OPTIONS[key].map(v => `<option value="${v}" ${v === now ? 'selected' : ''}>${words(v)}</option>`).join('')}</select>`;

/** As pictureOf, but a blindfolded scramble is shown the way it is scrambled, not turned to how you memorise it. */
const drawnAs = event => { const [tool, top] = pictureOf(event); return [tool, top === 'BLD' ? 'W' : top]; };

export async function printScrambles(event) {
  const was = readChoice(store.getItem('scrambleSheet')), name = EVENTS[event] || event;
  const answer = ask({ title: `Scrambles to print: ${name}`, body: `<div class="soptions"><label>Rounds ${select('rounds', was.rounds)}</label><label>Scrambles in each ${select('size', was.size)}</label><label>Spare ones ${select('extra', was.extra)}</label></div>
      <label class="askcheck"><input type="checkbox" data-o="pictures" ${was.pictures ? 'checked' : ''}> A picture beside each scramble</label>`, actions: [{ label: 'Make them', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1), of = k => box.querySelector(`[data-o=${k}]`);
  if (!await answer) return;
  const c = { rounds: +of('rounds').value, size: +of('size').value, extra: +of('extra').value, pictures: of('pictures').checked }; store.setItem('scrambleSheet', JSON.stringify(c));
  const names = labels(c), all = c.rounds * names.length, rounds = []; let made = 0, stopped = false;
  const wait = ask({ title: 'Making the scrambles', body: `<p data-made>0 of ${all}</p>`, actions: [{ label: 'Stop', value: true }] }).then(() => { stopped = true; });
  const busy = [...document.querySelectorAll('dialog.ask')].at(-1), end = () => { if (busy.isConnected) busy.querySelector('button').click(); return wait; };
  try {
    for (let r = 0; r < c.rounds && !stopped; r++) {
      const round = [];
      for (let i = 0; i < names.length && !stopped; i++) {
        const { scramble } = await timerScramble(event, 'paper'), x = { scramble }; if (c.pictures) x.pic = await picture(event, scramble);
        round.push(x); if (!stopped) busy.querySelector('[data-made]').textContent = `${++made} of ${all}`;
      }
      rounds.push(round);
    }
  } catch (e) { await end(); return toast(e.message); }
  if (stopped) return;
  await end();
  const top = drawnAs(event)[1], turned = !['pyra', 'skewb', 'megaminx', 'square1', 'fto', 'pyra-l4e', 'square1-ori', 'square1-layer'].includes(event);
  present(`Scrambles: ${name}`, sheetOf(`Scrambles: ${name}`, rounds, names, !turned ? '' : `Scramble with ${top === 'Y' ? 'yellow' : 'white'} on top and green in front.`));
}
