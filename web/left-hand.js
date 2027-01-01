// Algs for the left hand: a list in the panel of every OLL and PLL, and one switch in Settings for the cases you have not started.
import { api, esc, post, put, S, toast } from './core.js';
import { ask } from './dialog.js';
import { chunksHtml, algsOf } from './cases.js';
import { chunkAlg } from './triggers.js';
import { store } from './store.js';

const use = async on => { const r = await post('/api/left', { use: on }); S.user = await api('/api/state'); return r; };

/** F2L opens at the front left slot, and afterwards where it stood before. */
function slots(yes) {
  const now = store.getItem('f2lSlot') || 'FR', was = store.getItem('f2lSlotWas');
  if (yes && now !== 'FL') { store.setItem('f2lSlotWas', now); store.setItem('f2lSlot', 'FL'); }
  if (!yes && was) { if (now === 'FL') store.setItem('f2lSlot', was); store.removeItem('f2lSlotWas'); }
}

/** Fills `host` with the left-hand algs the case does not have yet, and leaves it empty when there are none. */
export async function mountLeft(host, stage, c, changed) {
  const { algs } = await api('/api/left'), have = new Set(algsOf(stage, c).map(a => a.alg)), list = (algs[`${stage}:${c.id}`] || []).filter(a => !have.has(a));
  if (!host.isConnected || !list.length) return;
  host.innerHTML = `<details class="ownalg"><summary class="muted">For the left hand</summary><p class="muted">Algs of the mirrored case, turned over. The left hand does here what the right hand does there.</p>
    ${list.map((a, i) => `<div class="algrow"><div class="ralg">${chunksHtml({ alg: a, chunks: chunkAlg(a) })}</div><span class="meta">${a.split(' ').filter(m => !/^[xyz]/.test(m)).length} moves</span><button class="sm" data-left="${i}">Add and use</button></div>`).join('')}</details>`;
  host.querySelectorAll('[data-left]').forEach(b => b.onclick = async () => {
    host.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try {
      const r = await post(`/api/custom_alg/${stage}/${c.id}`, { alg: list[+b.dataset.left] });
      await put(`/api/state/${stage}/${c.id}`, { active_alg: c.algs.length + r.custom_algs.indexOf(r.alg) });
      S.user = await api('/api/state'); toast('Added. It is your alg for this case now.'); changed();
    } catch (e) { host.querySelectorAll('button').forEach(x => { x.disabled = false; }); toast(e.message); }
  });
}

/** The cases you have started, which the way back leaves alone: by name, or how many when they are many. */
const stayedText = (keys = []) => !keys.length ? '' : keys.length > 6 ? ` ${keys.length} cases you have started keep their left-hand alg.` : ` What you have started keeps its left-hand alg: ${keys.map(k => k.replace(/^(\w+):/, (_, s) => `${s.toUpperCase()} `)).join(', ')}.`;
export const leftHtml = () => `<h3 id="lefthand">Left hand</h3><div class="field"><span>Turn mostly with the left hand<small>OLL and PLL cases you have not started get an alg for the left hand, and F2L opens at the front left slot. Cases you are learning keep their alg. In a case you find more under Algs.</small></span>
  <span class="row"><button id="leftoff" class="ghost">Back to the usual algs</button><button id="lefton">Use left-hand algs</button></span></div>`;
export function wireLeft(root) {
  const on = root.querySelector('#lefton'), off = root.querySelector('#leftoff'); if (!on) return;
  const go = (b, yes, title, body, label) => { b.onclick = async () => {
    if (!await ask({ title, body, actions: [{ label, value: true, kind: 'primary' }, { label: 'Cancel', value: null }] })) return;
    on.disabled = off.disabled = true;
    try { const r = await use(yes); slots(yes); toast(`${r.changed ? `${r.changed} ${r.changed === 1 ? 'case has' : 'cases have'} another alg now.` : 'No case had to change.'}${stayedText(r.stayed)}`); } catch (e) { toast(e.message); }
    on.disabled = off.disabled = false;
  }; };
  go(on, true, 'Use left-hand algs?', 'Every OLL and PLL you have not started gets an alg that the left hand leads. You can take this back.', 'Use them');
  go(off, false, 'Back to the usual algs?', 'Every OLL and PLL you have not started gets the alg back that it had before. Algs you added yourself stay, and so do the cases you have started.', 'Go back');
}
