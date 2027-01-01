// Cases you make yourself: a name and your algs, and for the 3x3 a setup. The server checks every alg on the simulator (pipeline/own_cases.py, own_puzzles.py).
// Those of the 3x3 are the pack "own" of More sets, those of another puzzle the set "own" of its library, so they open, drill and come back in reviews like any other case.
import { api, put, post, esc, toast } from './core.js';
import { ask } from './dialog.js';
import { linesOf, readMany } from './own-cases-rules.js';
import { GOALS_OF, linesSample, sampleOf } from './own-goals.js';

/** A sentence of the server; an alg in it stands apart, so that the words can be translated. */
const sayHtml = text => { const [words, alg] = String(text).split('the case: '); return alg ? `<span>${esc(words)}the case:</span> <span class="alg" data-raw>${esc(alg)}</span>` : esc(text); };
const list = event => api(`/api/own-cases?event=${event}`);
const MORE = Symbol('several at once');
/** How the pictures of a puzzle are drawn: { picOf, view, D }. */
async function looksOf(event) {
  if (event === '333') return import('./sets-data.js');
  if (['four', 'five', 'six', 'seven'].includes(event)) { const m = await import('./big-data.js'); return { picOf: m.picOf, view: 'flat', D: m.BIG[event].D }; }
  const m = await import(`./${event}-data.js`); return { picOf: m.picOf, D: Object.values(m).find(x => x?.stage === event && x.load) };
}
/** The library of a puzzle asks for its cases again. More sets does so by itself. */
export async function renew(event) { if (event !== '333') await (await looksOf(event)).D.fresh(); }
const goalsHtml = (event, now) => `<select data-f="goal">${GOALS_OF[event].map(([v, l]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="muted" data-about></span>`;

/** A dialog that stays open until what is in it is right. `save` gives back something true, or throws the sentence to show. */
function form(title, body, yes, wire, save, more = '') {
  return new Promise(resolve => {
    const d = document.createElement('dialog'), before = document.activeElement; d.className = 'ask wide ocase';
    d.innerHTML = `<form method="dialog"><h3>${title}</h3>${body}<p class="ocsay" role="alert" data-say></p><div class="row"><button type="button" class="primary" data-yes>${yes}</button><button type="button" data-no>Cancel</button>${more ? `<div class="grow"></div><button type="button" class="ghost" data-more>${more}</button>` : ''}</div></form>`;
    document.body.append(d);
    const q = s => d.querySelector(s), say = (text, bad = true) => { const p = q('[data-say]'); p.innerHTML = sayHtml(text); p.classList.toggle('bad', bad); };
    const typed = () => [...d.querySelectorAll('input,textarea,select')].map(x => x.value).join('\n'), close = v => { d.close(); d.remove(); before?.focus?.({ preventScroll: true }); resolve(v); };
    wire(d, q, say);
    const start = typed(), leave = async (to = null) => { if (typed() === start || await ask({ title: 'Leave without saving?', body: 'What you typed is not kept.', actions: [{ label: 'Leave', value: true, kind: 'danger' }, { label: 'Stay', value: null }] })) close(to); };
    const go = async () => { const b = q('[data-yes]'); if (b.disabled) return; b.disabled = true; try { const v = await save(q); if (v) return close(v); } catch (e) { say(e.message); } b.disabled = false; };
    q('[data-yes]').onclick = go; q('[data-no]').onclick = () => leave();
    d.oncancel = e => { e.preventDefault(); leave(); };
    if (more) q('[data-more]').onclick = () => leave(MORE);
    q('form').onsubmit = e => e.preventDefault();
    d.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } };
    d.showModal(); q('input,textarea').focus();
  });
}

/** Makes a case, or changes one. Gives back the stored case, or null. */
export async function editCase(id = '', group = '', event = '333') {
  const all = await list(event), three = event === '333', was = all.find(c => c.id === id), c = was || { name: '', group, setup: '', goal: 'solved', clue: '', algs: [] };
  if (id && !was) { toast('This case is gone.'); return null; }
  const drawn = await looksOf(event), groups = [...new Set(all.map(x => x.group))];
  const field = (key, words, html) => `<label><span>${words}</span>${html}</label>`, text = (key, value, more = '') => `<input data-f="${key}" value="${esc(value)}" autocomplete="off" spellcheck="false" ${more}>`;
  const read = q => ({ ...was ? { id } : {}, event, ...Object.fromEntries(['name', 'group', 'setup', 'goal', 'clue'].map(k => [k, q(`[data-f="${k}"]`)?.value.trim() || ''])), algs: q('[data-f="algs"]').value.split('\n').map(x => x.trim()).filter(Boolean) });
  let asked = 0, timer = 0;
  let got = await form(was ? 'Change this case' : 'A case of your own', `<div class="ocgrid"><div class="ocfields">
      ${field('name', 'Name', text('name', c.name, 'maxlength="60"'))}
      ${field('algs', 'Algs, one on each line', `<textarea data-f="algs" rows="3" spellcheck="false" placeholder="${esc(sampleOf(event))}">${esc(c.algs.join('\n'))}</textarea>`)}
      ${field('goal', 'What an alg has to leave done', goalsHtml(event, c.goal))}
      ${three ? field('setup', 'Setup, from a solved cube with yellow on top and green in front', text('setup', c.setup, 'maxlength="500" placeholder="Leave it empty: the first alg, undone"')) : '<p class="muted">The first alg decides what the case looks like. Every other alg has to do the same case.</p>'}
      ${field('group', 'Group', text('group', c.group, 'maxlength="40" list="ocgroups" placeholder="My cases"'))}<datalist id="ocgroups">${groups.map(g => `<option value="${esc(g)}"></option>`).join('')}</datalist>
      ${field('clue', 'How you recognise it', text('clue', c.clue, 'maxlength="500"'))}</div>
    <div class="ocpic"><div data-pic></div><p class="muted" data-facts></p></div></div>`, was ? 'Save the case' : 'Make the case', (d, q, say) => {
    const look = async () => {
      const now = ++asked, x = read(q); q('[data-about]').textContent = GOALS_OF[event].find(g => g[0] === x.goal)[2];
      const empty = text => { q('[data-pic]').innerHTML = ''; q('[data-facts]').textContent = text; };
      if (!x.algs.length) { say(''); return empty('The picture shows here once there is an alg.'); }
      try {
        const r = await post('/api/own-cases/check', x); if (now !== asked || !d.isConnected) return;
        q('[data-pic]').innerHTML = drawn.picOf(r, r.flat ? 180 : three || event === 'two' ? 150 : 130, drawn.view); q('[data-facts]').innerHTML = `<span>Setup</span> <span class="alg">${esc(r.setup)}</span>`;
        say(r.algs.length === 1 ? 'The alg does this case.' : `${r.algs.length} algs, and each does this case.`, false);
      } catch (e) { if (now === asked && d.isConnected) { empty(''); say(e.message); } }
    };
    q('.ocfields').oninput = e => { if (['name', 'group', 'clue'].includes(e.target.dataset.f)) return; clearTimeout(timer); timer = setTimeout(look, 300); };
    look();
  }, async q => put('/api/own-cases', read(q)), was || three ? '' : 'Several at once');
  if (got === MORE) got = await manyCases('', undefined, event); else if (got) await renew(event);
  if (got?.id) toast(got.dropped ? `Saved. ${got.dropped} of the algs you added later no longer fit and were taken out.` : 'The case is saved');
  return got;
}

/** Many cases at once, pasted as lines "name: alg". Gives back how many came in, or null. */
export async function manyCases(start = '', goal = 'solved', event = '333') {
  let used = goal; const r = await form('Several cases at once', `<p class="muted">One line for each alg: the name, a colon, the alg. Lines with the same name make one case with several algs. A line that ends with a colon begins a group.</p>
    <label class="ocfields"><span>Your lines</span><textarea data-f="lines" rows="10" spellcheck="false" placeholder="${esc(linesSample(event)).replace(/\n/g, '&#10;')}">${esc(start)}</textarea></label>
    <div class="ocfields ocgap"><label><span>What an alg has to leave done</span>${goalsHtml(event, goal)}</label></div>`, 'Make the cases', (d, q, say) => {
    const count = () => { q('[data-about]').textContent = GOALS_OF[event].find(g => g[0] === q('[data-f="goal"]').value)[2]; const { cases, odd } = readMany(q('[data-f="lines"]').value); say(odd.length ? `Line ${odd[0]} has no name and alg.` : cases.length ? `${cases.length} ${cases.length === 1 ? 'case' : 'cases'}` : '', !!odd.length); };
    d.oninput = count; count();
  }, async q => {
    const { cases, odd } = readMany(q('[data-f="lines"]').value), goal = q('[data-f="goal"]').value;
    if (odd.length) throw new Error(`Line ${odd[0]} has no name and alg.`); if (!cases.length) throw new Error('Type at least one line.');
    used = goal; return post('/api/own-cases/many', { cases: cases.map(c => ({ ...c, goal, event })) });
  });
  if (!r) return null;
  await renew(event);
  if (r.failed.length) { const again = await ask({ title: `${r.added.length} made, ${r.failed.length} left out`, body: `<ul class="oclist">${r.failed.map(f => `<li><b data-raw>${esc(f.name)}</b> <span>${sayHtml(f.why)}</span></li>`).join('')}</ul>`, actions: [{ label: 'Correct these lines', value: true, kind: 'primary' }, { label: 'Close', value: null }] });
    if (again) return r.added.length + (await manyCases(linesOf(r.failed), used, event) || 0) || null;
  } else toast(`${r.added.length} ${r.added.length === 1 ? 'case' : 'cases'} made`);
  return r.added.length;
}

/** Deletes a case after asking. True when it is gone. */
export async function removeCase(id, name, event = '333') {
  if (!await ask({ title: 'Delete this case?', body: `<span data-raw>${esc(name)}</span><br>Its algs, your notes on it and what you know of it go too. This cannot be undone.`, actions: [{ label: 'Delete', value: true, kind: 'danger' }, { label: 'Keep it', value: null }] })) return false;
  await api(`/api/own-cases/${id}`, { method: 'DELETE' }); await renew(event); toast('The case is deleted'); return true;
}
export const countCases = async (event = '333') => (await list(event)).length;
