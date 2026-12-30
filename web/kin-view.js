// In the panel of an OLL or PLL case: what else its alg solves. The mirror image and the way back are often cases you still have to learn.
import { api, esc, post, S, toast } from './core.js';
import { algsOf, chunksHtml } from './cases.js';
import { kinOf, maskOf, pllOf } from './alg-kin.js';
import { ollSvg, topSvg } from './svg.js';
import { parse } from './cube3d.js';

const WAY = { mirror: 'Mirrored, for the other hand', back: 'The same moves backwards', both: 'Mirrored and backwards' };
const bare = alg => parse(alg).join(' ');

/** Fills `host`, and leaves it empty when the alg solves nothing else. `open` shows a case, `changed` is called after an alg was added. */
export function mountKin(host, stage, c, alg, { open, changed }) {
  const cases = S.data.stages[stage], kin = kinOf(stage, cases, alg.alg);
  if (!kin.length) return;
  const rows = kin.map(k => { const to = cases.find(x => String(x.id) === k.id); return { ...k, to, same: String(c.id) === k.id, has: algsOf(stage, to).some(a => bare(a.alg) === k.alg) }; });
  host.innerHTML = `<h3>What else your alg solves</h3>
    <p class="muted">Turned round like this, the moves you know solve these cases. Hold the cube as in the picture.</p>
    <div class="kin">${rows.map((k, i) => `<div class="panel">
      ${stage === 'oll' ? ollSvg(maskOf(k.view), 76) : topSvg(...pllOf(k.view), 76, 1)}
      <div><b>${stage.toUpperCase()} ${esc(k.id)}</b>${String(k.to.name) !== k.id ? ` <span>${esc(k.to.name)}</span>` : ''}${k.same ? ' <span class="muted">this case again</span>' : ''}
        <div class="muted">${WAY[k.way]}</div><div class="kalg">${chunksHtml(k)}</div>
        <div class="row">${k.same ? '' : `<button class="sm" data-kin="${i}">Open case</button>`}${k.has ? '<span class="muted">Already in its list</span>' : `<button class="ghost sm" data-kinadd="${i}">Add to its algs</button>`}</div></div></div>`).join('')}</div>`;
  host.querySelectorAll('[data-kin]').forEach(b => b.onclick = () => open(rows[+b.dataset.kin].id));
  host.querySelectorAll('[data-kinadd]').forEach(b => b.onclick = async () => {
    const k = rows[+b.dataset.kinadd]; b.disabled = true;
    try { await post(`/api/custom_alg/${stage}/${k.id}`, { alg: k.alg }); S.user = await api('/api/state'); toast(`Added to ${stage.toUpperCase()} ${k.id}`); changed(); }
    catch (err) { b.disabled = false; toast(err.message); }
  });
}
