// The angle a case takes you longest to recognise, on the case panel.
import { api, post, S } from './core.js';
import { diagram, algsOf, activeIndex, chunksHtml, applyFocus } from './cases.js';
import { rotateMask, topSvg } from './svg.js';
import { turnFace, angleOf, sameAngles, atOnce } from './practice.js';
import { showPart } from './case-tabs.js';
export { angleOf, sameAngles };

const secs = ms => `${(ms / 1000).toFixed(2)} s`;
// ---- the angle you are slowest from comes up more often
const OFTEN = .4, slow = {};
/** Looks up the slow angles of all OLL and PLL cases, once per round. The round does not wait for it. */
export const loadSlow = () => Promise.all(['oll', 'pll'].map(async stage => {
  const cases = S.data?.stages?.[stage] || [];
  slow[stage] = await post('/api/angles/slow', { stage, same: Object.fromEntries(cases.map(c => [c.id, sameAngles(stage, c)])) }).catch(() => ({}));
}));
/** How far the top is turned for the next picture: any of the four ways, and the slow one in four of ten. */
export function pickTurn(stage, c, alg, rnd = Math.random, known = slow[stage]?.[c.id]) {
  if (known !== undefined && rnd() < OFTEN) {
    const same = sameAngles(stage, c), ways = [0, 1, 2, 3].filter(r => same[angleOf(stage, c, alg, r)] === String(known));
    if (ways.length) return ways[Math.floor(rnd() * ways.length)];
  }
  return Math.floor(rnd() * 4);
}
export function anglesHtml(data, picture) {
  if (data.angles.length < 2 || !data.counts.some(n => n)) return '';
  const head = '<h3>From each angle</h3>';
  if (data.slowest === null) return `${head}<p class="muted">Not enough answers yet. It needs ${data.need} right answers from each of the ${['', '', 'two', 'three', 'four'][data.angles.length]} angles that look different; you have ${data.counts.join(', ')}.</p>`;
  return `${head}<p class="muted">Recognising takes longest from the angle marked. Each time is the middle one of your right answers from that angle.</p>
    <div class="angles">${data.times.map((ms, k) => `<figure class="${k === data.slowest ? 'slowest' : ''}">${picture(data.angles[k])}<figcaption><b>${secs(ms)}</b><span class="muted">${data.counts[k]} answers${k === data.slowest ? ', slowest' : ''}</span></figcaption></figure>`).join('')}</div>`;
}
const picture = (stage, c, k) => {
  if (stage === 'oll') return diagram('oll', c, { exec_mask: rotateMask(c.canonical_mask, k) }, 70, '2d');
  const f = turnFace(c.view, c.bl, k, 0); return topSvg(f.view, f.bl, 70, 1);
};
export async function mountAngles(host, stage, c) {
  const data = await api(`/api/angles/${stage}/${encodeURIComponent(c.id)}?same=${sameAngles(stage, c)}`).catch(() => null);
  if (!data || !host?.isConnected) return;
  const algs = algsOf(stage, c), slow = data.slowest === null ? null : data.angles[data.slowest];
  const better = slow === null ? null : atOnce(stage, c, algs, activeIndex(stage, c, algs), slow);
  host.innerHTML = anglesHtml(data, k => picture(stage, c, k)) + (host.isConnected && better ? betterHtml(algs, better) : '');
  applyFocus(host);
  host.querySelectorAll('[data-show]').forEach(b => b.onclick = () => showInList(b.dataset.show));
}
/** Another alg of the case for the angle you are slowest from. Nothing is chosen for you. */
const betterHtml = (algs, { turn, picks }) => `<div class="atonce"><p>From this angle your alg needs ${turn} first.</p>
  <p class="muted">${picks.length > 1 ? 'These start at once:' : 'This one starts at once:'}</p>
  ${picks.map(i => `<div class="atrow"><div class="ralg">${chunksHtml(algs[i])}</div><span class="muted">${algs[i].stm} moves</span><button class="sm" data-show="${i}">Show it in the list</button></div>`).join('')}</div>`;
function showInList(i) {
  showPart('algs');
  const row = document.querySelector(`#modal [data-use="${i}"]`)?.closest('.algrow');
  if (!row) return;
  row.classList.add('pointed'); row.scrollIntoView({ block: 'center' }); row.querySelector('[data-use]').focus({ preventScroll: true });
}
