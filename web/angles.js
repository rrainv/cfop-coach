// The angle a case takes you longest to recognise, on the case panel.
import { api, post, S } from './core.js';
import { diagram } from './cases.js';
import { rotateMask, topSvg } from './svg.js';
import { turnFace } from './practice.js';

/** The angle a picture of this case was shown at: quarter turns of the top from the case as the data has it, so it
 *  means the same after you change your alg. Null for F2L, which is not turned. */
export function angleOf(stage, c, alg, rot) {
  if (stage === 'pll') return rot;
  if (stage !== 'oll') return null;
  const mine = alg.exec_mask || c.canonical_mask, base = [0, 1, 2, 3].find(k => rotateMask(c.canonical_mask, k) === mine);
  return base === undefined ? null : (base + rot) % 4;
}
const secs = ms => `${(ms / 1000).toFixed(2)} s`;
/** For each of the four angles the first one that looks the same, like '0101' for a case with two pictures. Colours that
 *  only moved round the cube are the same picture: nobody can tell those angles apart. */
export function sameAngles(stage, c) {
  const looks = [0, 1, 2, 3].map(k => {
    if (stage === 'oll') return rotateMask(c.canonical_mask, k);
    const f = turnFace(c.view, c.bl, k, 0), all = f.view.slice(9, 12) + f.view.slice(18, 21) + f.bl, ring = 'GRBO';
    return [0, 1, 2, 3].map(s => [...all].map(x => ring.includes(x) ? ring[(ring.indexOf(x) + s) % 4] : x).join('')).sort()[0];
  });
  return looks.map(x => looks.indexOf(x)).join('');
}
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
  host.innerHTML = anglesHtml(data, k => picture(stage, c, k));
}
