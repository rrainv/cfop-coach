// The 2x2 library: every case of Ortega, CLL and EG, to look up, and the panel of one case.
import { $, esc, api, post, S, STATUSES, head, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { applyFocus } from './cases.js';
import { copyText, label } from './browse.js';
import { box, modal, showModal, closeModal, CLOSE } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { twoCorner } from './two-pic.js';
import { S2, SETS, setName, twoData, twoState, saveTwo, algsFor, activeFor, fullName, algHtml, picOf, viewTwo, movesWord, odds } from './two-data.js';

const F = { q: '', shape: '', status: '' };
const setNow = () => store.getItem('twoSet') || '';
const KEY = s => s.toLowerCase().replace(/eg-(\d)/g, 'eg$1').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
function matches(c) {
  if (setNow() && c.set !== setNow()) return false;
  if (F.shape && (F.shape === 'bars' ? c.kind !== 'bars' : c.shape !== F.shape)) return false;
  if (F.status && twoState(c.id).status !== F.status) return false;
  const q = KEY(F.q); if (!q) return true;
  const name = KEY(`${setName(c.set)} ${c.name}`), algs = algsFor(c).map(a => a.alg.toLowerCase());
  return name.includes(q) || q.split(' ').every(w => name.split(' ').some(n => n.startsWith(w))) || algs.some(a => ` ${a} `.includes(` ${q} `) || a.startsWith(q));
}
const card = c => {
  const st = twoState(c.id), a = activeFor(c);
  return `<article class="case-card" role="button" tabindex="0" data-id="${c.id}"><div class="fig">${picOf(c, 86)}</div>
    <div class="hd"><b>${esc(fullName(c))}</b><span class="nm">${movesWord(a.moves)}</span></div>
    <div class="body">${algHtml(a)}<button class="setupline alg" data-act="setup" title="Do this on a solved cube, yellow on top, to get the case. Click to copy.">Setup ${esc(c.setup)}</button></div>
    <div class="ctl"><span class="dot st-${st.status}"></span><select data-act="status" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select>
      <span class="acts"><button class="ghost ic" data-act="copy" title="Copy the alg">Copy</button><button class="ghost ic" data-act="drill" title="Drill this case">Drill</button></span></div></article>`;
};
const drill = ids => { S.twoIds = ids; switchTab('two', 'practice:alg'); };

export async function renderLibrary(open) {
  const gen = S.gen;
  $('#view').innerHTML = `<div class="page">${head('2x2 library')}</div>`;
  await twoData(); if (gen !== S.gen) return;
  const shapes = [...new Map(S2.cases.filter(c => c.shape).map(c => [c.shape, c.set === 'ortega' ? c.name : c.group])).entries()];
  $('#view').innerHTML = `<div class="bar"><div class="head"><h1>2x2 library</h1><span class="muted" id="tcount"></span><div class="grow"></div><button class="ghost" id="tfind">Find by colours</button>
      <div class="seg" id="tview"><button data-v="top">Top</button><button data-v="3d">3D</button></div><button class="primary" id="tdrill"></button></div>
    <div class="filters"><div class="seg" id="tset">${[['', 'All'], ...SETS].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
      <input type="search" id="q" placeholder="Search" title="A name or moves, such as Sune 3, EG-1 or R U R'. Press / to jump here" value="${esc(F.q)}">
      <select id="tshape" aria-label="Shape"><option value="">All shapes</option>${shapes.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}<option value="bars">Both layers</option></select>
      <select id="tstatus" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}">${label(s)}</option>`).join('')}</select></div></div><div id="tlist"></div>`;
  $('#tshape').value = F.shape; $('#tstatus').value = F.status;
  const list = () => S2.cases.filter(matches);
  const draw = () => {
    const now = list(), about = { ortega: 'One side first, then the opposite side, then both layers.', cll: 'The first layer is solved. One alg does the rest.', eg1: 'One side is done, with a single bar in its layer. One alg does the rest.', eg2: 'One side is done, without any bar in its layer. One alg does the rest.' };
    $('#tset').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === setNow())); $('#tview').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === viewTwo()));
    $('#tlist').innerHTML = SETS.map(([s, name]) => {
      const mine = now.filter(c => c.set === s); if (!mine.length) return '';
      return `<h2 class="tset">${name} <span class="muted">${about[s]}</span></h2>${[...new Set(mine.map(c => c.group))].map(g => { const cs = mine.filter(c => c.group === g); return `<div class="group-head"><h3>${esc(g)}</h3><span>${cs.length}</span></div><div class="grid">${cs.map(card).join('')}</div>`; }).join('')}`;
    }).join('') || '<div class="empty">No cases match these filters.</div>';
    $('#tcount').textContent = `${now.length} of ${S2.cases.length}`; $('#tdrill').textContent = `Drill the ${now.length} shown`; $('#tdrill').disabled = !now.length;
    applyFocus($('#tlist'));
  };
  S2.redraw = () => { if ($('#tlist')) draw(); };
  $('#q').oninput = e => { F.q = e.target.value; clearTimeout(renderLibrary.t); renderLibrary.t = setTimeout(() => $('#tlist') && draw(), 90); };
  $('#tshape').onchange = e => { F.shape = e.target.value; draw(); }; $('#tstatus').onchange = e => { F.status = e.target.value; draw(); };
  $('#tset').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('twoSet', b.dataset.v); draw(); } };
  $('#tview').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('twoView', b.dataset.v); draw(); } };
  $('#tdrill').onclick = () => drill(list().map(c => c.id));
  $('#tfind').onclick = () => { store.setItem('twoSolver', 'own'); switchTab('two', 'solver'); };
  const el = $('#tlist');
  el.onclick = e => {
    const id = e.target.closest('.case-card')?.dataset.id; if (!id) return;
    const act = e.target.closest('[data-act]')?.dataset.act, c = S2.by[id];
    if (!act) return openTwo(id);
    if (act === 'copy') copyText(activeFor(c).alg, e.target); else if (act === 'setup') copyText(c.setup, e.target); else if (act === 'drill') drill([id]);
  };
  el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('case-card')) { e.preventDefault(); openTwo(e.target.dataset.id); } };
  el.onchange = async e => { if (e.target.dataset.act !== 'status') return; const id = e.target.closest('.case-card').dataset.id; await saveTwo(id, { status: e.target.value }); toast(`${fullName(S2.by[id])} is now ${e.target.value}`); draw(); };
  draw();
  if (open && S2.by[open]) openTwo(open);
}

// ---- the panel of one case
export async function openTwo(id) { await twoData(); if (modal.hidden) S.stack = []; S.modalKey = ['two', id]; panel(id); showModal(); box.scrollTop = 0; }
function order(id) {
  const shown = [...document.querySelectorAll('#tlist .case-card')].map(c => c.dataset.id);
  return shown.includes(id) ? shown : S2.cases.map(c => c.id);
}
function panel(id) {
  const c = S2.by[id], st = twoState(id), algs = algsFor(c), use = algs.indexOf(activeFor(c)) < 0 ? Math.min(st.active_alg, algs.length - 1) : algs.indexOf(activeFor(c)), a = algs[use];
  const ids = order(id), at = ids.indexOf(id), group = S2.cases.filter(x => x.set === c.set && x.group === c.group && x !== c);
  const tag = x => [x.shortest ? 'shortest there is' : '', x.custom ? 'yours' : '', x.from === 'solver' ? 'found by the app' : ''].filter(Boolean).join(', ');
  const meta = x => `${movesWord(x.moves)}${tag(x) ? `, ${tag(x)}` : ''}`;
  const redo = () => { panel(id); S2.redraw?.(); };
  box.innerHTML = `<header class="phead"><div class="ptitle"><h2>${esc(fullName(c))}</h2></div>
      <label class="pstatus"><span class="dot st-${st.status}"></span><select id="tst" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label>
      <div class="grow"></div><button class="ghost ic" data-step="-1" title="Previous case (left arrow)" aria-label="Previous case"></button><span class="muted ppos">${at + 1} of ${ids.length}</span><button class="ghost ic" data-step="1" title="Next case (right arrow)" aria-label="Next case"></button>${CLOSE}</header>
    <section class="panel phero"><div class="pfigs">${picOf(c, 140, '3d')}${picOf(c, 140, 'top')}</div>
      <div class="pmain"><div class="muted">Your alg</div><div class="bigalg">${algHtml(a)}</div><div class="muted">${esc(meta(a))}${a.last ? `. Then ${esc(a.last)}` : ''}</div>
        <div class="row"><button class="primary" id="tdo">${st.status === 'unseen' ? 'Learn it' : 'Drill'}</button><button data-watch="${use}">Watch</button><button class="ghost" data-copy="${use}">Copy</button></div></div>
      <div class="psetup"><span class="muted">Setup</span> <span class="alg">${esc(c.setup)}</span><button class="ghost sm" id="tsetup">Copy</button></div></section>
    <div data-under="${use}"></div>
    <h3>How to recognise it</h3><dl class="recog precog"><div><dt>How to hold it</dt><dd>${esc(c.hold)}</dd></div><div><dt>${c.kind === 'both' ? `What only this ${esc(c.group)} has` : 'What to look for'}</dt><dd>${esc(c.clue)}</dd></div>
      ${c.odds ? `<div><dt>How often</dt><dd>${esc(odds(c))}</dd></div>` : ''}</dl>
    ${c.angles ? `<details class="sides"><summary>The same case from the other sides</summary><div class="twins">${c.angles.map((x, i) => `<div class="twin flat">${twoCorner(x.net, 64)}<span><b>From the ${['right', 'back', 'left'][i]}</b><span class="muted">${esc(x.clue)}</span></span></div>`).join('')}</div></details>` : ''}
    <h3>Other algs</h3>${algs.length > 1 ? '' : '<p class="muted">None yet.</p>'}
    ${algs.map((x, i) => i === use ? '' : `<div class="algrow"><div class="ralg">${algHtml(x)}<div class="muted same">${esc(meta(x))}</div></div><span class="acts">${x.custom ? `<button class="ghost sm" data-remove="${i}">Remove</button>` : ''}<button class="ghost sm" data-copy="${i}">Copy</button></span><button class="sm" data-watch="${i}">Watch</button><button class="sm" data-use="${i}">Use</button></div><div data-under="${i}"></div>`).join('')}
    <details class="ownalg"><summary class="muted">Add your own alg</summary><div class="row"><input id="town" placeholder="For example R U R' U R U2 R'" aria-label="Your own alg"><button id="tadd">Check and add</button></div><div class="bad" id="tmsg" role="alert"></div></details>
    ${c.same_top ? `<h3>The same top with another bottom</h3><div class="twins">${c.same_top.map(i => mini(S2.by[i], fullName(S2.by[i]))).join('')}</div>` : ''}
    ${group.length ? `<h3>${c.kind === 'both' ? `The other ${esc(setName(c.set))} cases with this shape` : 'The other cases of this step'}</h3><div class="twins">${group.map(x => mini(x, x.name, x.clue)).join('')}</div>` : ''}
    <p class="muted credit">Algs from <a href="https://speedcubedb.com/a/2x2" target="_blank" rel="noopener">SpeedCubeDB</a>, and shortest ones from this app. Every alg is checked on the simulator.</p>`;
  $('#tst').onchange = async e => { await saveTwo(id, { status: e.target.value }); redo(); };
  $('#tdo').onclick = () => { closeModal(); drill([id]); };
  $('#tsetup').onclick = e => copyText(c.setup, e.target);
  box.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => { const next = ids[(at + +b.dataset.step + ids.length) % ids.length]; S.modalKey = ['two', next]; panel(next); box.scrollTop = 0; }; });
  box.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => { S.modalKey = ['two', b.dataset.to]; panel(b.dataset.to); box.scrollTop = 0; }; });
  box.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyText(algs[+b.dataset.copy].alg, b); });
  box.querySelectorAll('[data-use]').forEach(b => { b.onclick = async () => { await saveTwo(id, { active_alg: +b.dataset.use }); redo(); }; });
  box.querySelectorAll('[data-remove]').forEach(b => { b.onclick = async () => { S2.states[id] = await api(`/api/custom_alg/two/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alg: algs[+b.dataset.remove].alg }) }); redo(); toast('Alg removed'); }; });
  box.querySelectorAll('[data-watch]').forEach(b => { b.onclick = () => {
    const host = box.querySelector(`[data-under="${b.dataset.watch}"]`), again = !!host.innerHTML, x = algs[+b.dataset.watch];
    box.querySelectorAll('[data-under]').forEach(h => { h.innerHTML = ''; h.className = ''; }); if (again) return;
    host.className = 'panel under'; mountPlayer(host, { setup: `${c.setup} ${x.turn}`, alg: `${x.alg} ${x.last}`.trim(), size: 200, two: true, note: x.turn ? `Starts after the ${x.turn} from the picture` : '' }).play(); host.scrollIntoView({ block: 'nearest' });
  }; });
  $('#tadd').onclick = async () => { try { const r = await post(`/api/custom_alg/two/${id}`, { alg: $('#town').value }); S2.states = await api('/api/two/states'); redo(); toast(`Checked and added: ${r.alg}`); } catch (e) { $('#tmsg').textContent = e.message; } };
  applyFocus(box);
}
const mini = (c, name, clue = '') => `<button class="twin" data-to="${c.id}">${picOf(c, 64, '3d')}<span><b>${esc(name)}</b>${clue ? `<span class="muted">${esc(clue)}</span>` : ''}</span></button>`;
