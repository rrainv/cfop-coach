// After a break many cases wait at once. Here you look them through: a picture, and whether you still know it. No practice, so nothing is rated.
import { $, S, api, post, esc, head, toast, onViewKey } from './core.js';
import { switchTab } from './app.js';
import { nameOf } from './due.js';
import { library } from './own-sets.js';

const ANSWERS = [['known', 'I still know it', 'Comes back in 3 to 20 days'], ['rusty', 'I am not sure', 'Stays due'], ['gone', 'Gone', 'Comes first in your reviews']];
const many = n => `${n} ${n === 1 ? 'case' : 'cases'}`;
export const split = (event, id) => event === '333' ? id.split(':') : [event.startsWith('sets-') ? 'sets' : event, id];

export async function renderSort(event) {
  const gen = S.gen, page = body => `<div class="page">${head(`${nameOf(event)}: look them through`, '<button class="ghost" id="dsback">Back to Reviews</button>')}${body}</div>`;
  const view = $('#view'), leave = () => switchTab('due'); view.onchange = null;
  view.onclick = e => { if (e.target.closest('#dsback,#dsend')) leave(); };
  view.innerHTML = page('');
  const [{ events }, lib] = await Promise.all([api('/api/due'), library(event.startsWith('sets-') ? `sets:${event.slice(5)}` : event)]); if (gen !== S.gen) return;
  const cases = new Map(lib.all.map(c => [c.id, c])), ids = (events.find(e => e.event === event)?.due || []).filter(id => cases.has(id)), done = []; let busy = false, drawn = 0;
  view.innerHTML = page(`<div class="panel drill dslook"><p class="muted" id="dsat" aria-live="polite"></p><div id="dspic"></div><h3 id="dsname"></h3>
    <div class="row center dsans">${ANSWERS.map(([k, l, what], i) => `<button data-a="${k}" title="Key ${i + 1}"><b>${l}</b><span class="muted">${what}</span></button>`).join('')}</div>
    <p class="row center"><button class="ghost sm" id="dsundo">One back</button></p></div>
    <p class="muted">Go through the alg in your head, or do it once. You can stop at any time, every answer is kept.</p>`);
  const draw = () => {
    const c = cases.get(ids[done.length]); drawn = performance.now();
    if (!c) return finish();
    $('#dsat').textContent = `${done.length + 1} of ${ids.length}`; $('#dspic').innerHTML = c.pic(170); $('#dsname').textContent = c.name; $('#dsundo').disabled = !done.length;
  };
  const finish = () => {
    const n = k => done.filter(d => d.answer === k).length, left = n('rusty') + n('gone');
    view.innerHTML = page(`<div class="panel"><h2>${done.length ? 'That was the last one' : 'Nothing is due here'}</h2>${done.length ? `<p><b>${many(n('known'))}</b> <span>you still know</span>, <b>${many(n('rusty'))}</b> <span>to check</span>, <b>${many(n('gone'))}</b> <span>to learn again</span>.</p>` : ''}
      <p class="row"><button class="primary" id="dsend">${left ? 'Practise what is left' : 'Back to Reviews'}</button></p></div>`);
    $('#dsend').focus();
  };
  // a second click right after the first is meant for the case before, which is gone by then
  const send = async what => {
    if (busy || performance.now() - drawn < 300 || what === 'back' && !done.length || what !== 'back' && !ids[done.length]) return;
    busy = true;
    try {
      const id = ids[done.length - (what === 'back' ? 1 : 0)], [stage, case_id] = split(event, id);
      const r = await post('/api/due/sort', { stage, case_id, ...what === 'back' ? { back: done.at(-1).was } : { answer: what } });
      if (event === '333' && S.user[id]) Object.assign(S.user[id], { status: r.status, due: r.due });
      if (what === 'back') done.pop(); else done.push({ answer: what, was: r.was });
      if (gen === S.gen) draw();
    } catch (e) { toast(e.message); } finally { busy = false; }
  };
  view.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'dsback' || b.id === 'dsend') leave(); else if (b.id === 'dsundo') send('back'); else if (b.dataset.a) send(b.dataset.a);
  };
  const keys = e => {
    if (!view.querySelector('.dslook') || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.matches('input,textarea,select')) return;
    const a = ANSWERS[+e.key - 1]; if (a) { e.preventDefault(); send(a[0]); } else if (e.key === 'Backspace') { e.preventDefault(); send('back'); }
  };
  onViewKey(keys);
  draw();
}
