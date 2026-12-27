// "I keep forgetting this": what usually helps, in one place. Another alg, a cue in your own words, the case it is
// mixed up with, and a place in the queue.
import { $, esc, api, put, S, stateOf, toast } from './core.js';
import { store } from './store.js';
import { algsOf, activeIndex, slotOf, chunksHtml, applyFocus } from './cases.js';
import { startQuiz } from './practice-screens.js';

const cueKey = (stage, id) => `cue:${stage}:${id}`;
export const cueOf = (stage, id) => store.getItem(cueKey(stage, id)) || '';

export async function mountForget(host, stage, c, done) {
  if (host.innerHTML) { host.innerHTML = ''; return; }
  const id = String(c.id), algs = algsOf(stage, c), now = activeIndex(stage, c, algs), others = algs.map((a, i) => [a, i]).filter(([, i]) => i !== now).slice(0, 3);
  const mixed = (await api('/api/confusions')).filter(r => r.stage === stage && [String(r.a), String(r.b)].includes(id)).map(r => String(r.a) === id ? String(r.b) : String(r.a));
  const queued = ['learning', 'shaky'].includes(stateOf(stage, id).status);
  host.innerHTML = `<div class="panel" style="margin-top:12px">
    <h3 style="margin-top:0">A cue in your own words</h3><p class="muted">What does the case look like, or what do your hands do first? Your own words stick better than anyone else's.</p>
    <div class="row"><input id="fcue" maxlength="200" style="flex:1;min-width:220px" value="${esc(cueOf(stage, id))}" placeholder="For example: fish swims away, then two triggers"><button id="fsave">Save cue</button></div>
    ${others.length ? `<h3>Try a different alg</h3><p class="muted">Sometimes the alg is the problem, not you.</p>${others.map(([a, i]) => `<div class="algrow"><button data-switch="${i}">Use</button><div style="flex:1">${chunksHtml(a)}</div><span class="meta">${a.stm} moves</span></div>`).join('')}` : ''}
    ${mixed.length ? `<h3>You mixed it up with ${mixed.map(esc).join(', ')}</h3><p><button data-mix="${esc(mixed[0])}">Quiz just these two</button></p>` : ''}
    ${queued ? '<p class="muted">It is already in your practice queue.</p>' : '<h3>Practise it again</h3><p><button id="fqueue">Put it back in the queue</button></p>'}</div>`;
  applyFocus(host);
  $('#fsave').onclick = () => { const v = $('#fcue').value.trim(); v ? store.setItem(cueKey(stage, id), v) : store.removeItem(cueKey(stage, id)); toast(v ? 'Cue saved' : 'Cue removed'); done(false); };
  host.querySelectorAll('[data-switch]').forEach(b => b.onclick = async () => {
    if (stage === 'f2l') store.setItem(`f2lAlg:${id}:${slotOf(c)}`, algs[+b.dataset.switch].alg);
    else await put(`/api/state/${stage}/${id}`, { active_alg: +b.dataset.switch });
    toast('Alg changed'); done(true);
  });
  const mix = host.querySelector('[data-mix]'); if (mix) mix.onclick = () => { $('#modal [data-close]').click(); startQuiz(stage, [id, mix.dataset.mix]); };
  const q = $('#fqueue'); if (q) q.onclick = async () => { await put(`/api/state/${stage}/${id}`, { status: 'shaky' }); toast('It comes up in your next session'); done(true); };
}
