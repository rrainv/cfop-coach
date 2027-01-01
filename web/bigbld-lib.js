// The library of 4x4 and 5x5 blindfolded: letters and pairs as a list and a table, one part at a time, and the panel of a case.
import { notesHtml } from './case-notes.js';
import { caseTabs, wireTabs } from './case-tabs.js';
import { setPicture } from './printsheet.js';
import { $, esc, api, post, put, S, STATUSES, head, onViewKey, toast } from './core.js';
import { startTrial, trialButton } from './alg-trial.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { copyText, label } from './browse.js';
import { pickHtml } from './pick.js';
import { box, modal, showModal, closeModal, CLOSE } from './modal.js';
import { apply, mountBig, solved } from './big3d.js';
import { usualMs } from './event-data.js';
import { BB, EVENT, ORBIT, PAGE, activeIndex, algsFor, activeFor, caseOf, cellsOf, clean, fullName, invert, isDue, isPairs, load, markedNet, marksOf, movesWord, only, partsOf, save, shown, state, where, written } from './bigbld-data.js';

const filters = {};                                          // kept while the app is open
const filterOf = event => filters[event] ||= { set: '', part: '', q: '', status: '', kind: '' };
export const drillBig = (event, ids) => { S[`${event}Ids`] = ids; switchTab(event, 'drill'); };
const holdTurn = n => ['', 'x', 'x2', "x'", 'z', "z'"].flatMap(a => ['', 'y', 'y2', "y'"].map(b => `${a} ${b}`.trim())).find(t => apply(solved(n), t, n) === BB.setup.solved[n]) || '';

export async function renderLibrary(event, set, id) {
  const gen = S.gen, F = filterOf(event);
  $('#view').innerHTML = `<div class="page">${head(`${EVENT[event].name}: library`)}<div id="bblib"><p class="muted">One moment</p></div></div>`;
  const d = await load(event); if (gen !== S.gen) return;
  const has = s => d.sets.some(x => x.id === s), saved = store.getItem(`${event}Set`);
  if (has(set)) store.setItem(`${event}Set`, set);
  F.set = has(set) ? set : has(saved) ? saved : d.sets[0].id;
  draw(event);
  if (id) openCase(event, id);
}

function setupHtml(event) {
  const own = ['wing', 'x', 't'].filter(o => event === 'fivebld' || o !== 't');
  const at = (o, x) => BB.setup.orbits[o].places.find(p => p.speffz === x);
  return `<details class="panel" id="bbsetup" style="margin-bottom:16px"><summary><b>Your letters and buffers</b> <span class="muted">${own.map(o => `${ORBIT[o][1].toLowerCase()} buffer ${esc(at(o, BB.setup.orbits[o].buffer).letter)}`).join(', ')}</span></summary>
    ${own.map(o => `<div class="row" style="margin-top:8px"><label>${ORBIT[o][1]} buffer <select data-buffer="${o}">${BB.setup.orbits[o].places.map(p => `<option value="${p.letter}" ${p.speffz === BB.setup.orbits[o].buffer ? 'selected' : ''}>${p.letter}: ${esc(p.name)}</option>`).join('')}</select></label>
      <label>Letters <input class="alg" style="width:17em;max-width:100%" maxlength="24" data-scheme="${o}" value="${esc(BB.setup.orbits[o].scheme)}"></label></div>`).join('')}
    <p class="muted">The letters stand in Speffz order: A to D on the top, then left, front, right, back and bottom. A wing has one letter. Corners, ${event === 'fivebld' ? 'middle edges, ' : ''}and the colours on top and in front are set on the 3x3 Blindfolded pages.</p>
    <p class="row"><button data-savesetup>Save</button><button class="ghost" data-blind>Open the 3x3 Blindfolded pages</button></p><div class="bad" id="bbmsg" role="alert"></div></details>`;
}

function row(event, c) {
  const st = state(event, c.id), a = activeFor(event, c);
  return `<div class="brow" role="button" tabindex="0" data-id="${c.id}"><b class="bname${c.set === 'turned' || c.id === 'cpar-4' ? ' small' : ''}">${esc(c.name)}</b><span class="muted">${esc(where(c))}</span><span class="body">${written(a)}</span><span class="muted">${movesWord(a.length)}</span>
    <span class="ctl"><span class="dot st-${st.status}"></span>${pickHtml('status', st.status, `Status of ${fullName(c)}`, 'data-act="status"')}</span></div>`;
}

/** First letter down, second across. A dot shows what you know; no dot where the two are the same piece. */
function grid(event, cases) {
  const at = Object.fromEntries(cases.map(c => [c.letters.join(' '), c])), letters = [...new Set(cases.flatMap(c => c.letters))].sort();
  return `<div class="wide"><table class="bgrid"><tr><td></td>${letters.map(x => `<th>${x}</th>`).join('')}</tr>${letters.map(x => `<tr><th>${x}</th>${letters.map(y => { const c = at[`${x} ${y}`]; return c ? `<td><button data-id="${c.id}" title="${x}${y}: ${esc(activeFor(event, c).notation || activeFor(event, c).alg)}" aria-label="${x}${y}, ${state(event, c.id).status}"><span class="dot st-${state(event, c.id).status}"></span></button></td>` : '<td></td>'; }).join('')}</tr>`).join('')}</table></div>
    <p class="muted">The first letter is on the left, the second one on top. Point at a dot to see the moves, or open it.</p>`;
}

function parityHtml() {
  const options = o => BB.setup.orbits[o].places.filter(p => { const b = BB.setup.orbits[o].places.find(x => x.speffz === BB.setup.orbits[o].buffer); return !p.cells[5].some(i => b.cells[5].includes(i)); }).map(p => `<option value="${p.letter}">${p.letter}: ${esc(p.name)}</option>`).join('');
  return `<h2>Odd corners and middle edges</h2><p class="muted">On the 5x5 these two are odd together. One alg does your last middle-edge letter and your last corner letter at once. Do it before the wings.</p>
    <div class="row"><label>Last middle edge <select id="pmid">${options('midge')}</select></label><label>Last corner <select id="pcor">${options('corner')}</select></label><button id="pshow">Show the alg</button></div><div id="pout" aria-live="polite"></div>`;
}

function draw(event) {
  const F = filterOf(event), d = BB.events[event], host = $('#bblib');
  host.innerHTML = `${setupHtml(event)}<div class="filters"><div class="seg wrapseg" id="bbset">${d.sets.map(s => `<button data-v="${s.id}">${s.name}</button>`).join('')}</div>
      <input type="search" id="q" aria-label="Search" placeholder="Search" title="Letters such as BD, places such as UFr DBl, or moves. Press / to jump here" value="${esc(F.q)}">
      <select id="bbstat" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}">${label(s)}</option>`).join('')}</select><select class="keep" id="bbkind" aria-label="Setup"><option value="">Any setup</option><option value="direct">No setup</option><option value="setup">With setup</option></select></div>
    <div class="row blibhead"><span class="muted" id="bcount"></span><span class="grow"></span><select class="keep" id="bbpart" aria-label="First letter"></select><div class="seg keep" id="bbview"><button data-v="list">List</button><button data-v="table">Table</button></div><button class="ghost" data-printsheet>Print</button><button class="primary" id="bbdrill"></button></div>
    <div id="bblist" data-pics="bigbld"></div><div id="bbpar"></div>
    <p class="muted">The algs were found by the app's own search, or taken from its 3x3 library, and checked on the simulator. Which one comes first is our own judgement of what turns easily, not a measurement. A place is written with the side of the sticker first.</p>`;
  $('#bbstat').value = F.status; $('#bbkind').value = F.kind;
  if (event === 'fivebld') $('#bbpar').innerHTML = parityHtml();
  let list = [];
  const show = () => {
    const searching = !!clean(F.q), pairs = isPairs(F.set), parts = partsOf(d.cases, F.set), view = pairs && !searching && store.getItem('bigbldView') === 'table' ? 'table' : 'list';
    if (!parts.includes(F.part)) F.part = parts[0] || '';
    $('#bbset').querySelectorAll('button').forEach(b => b.classList.toggle('on', !searching && b.dataset.v === F.set));
    $('#bbpart').hidden = searching || !parts.length || view === 'table'; $('#bbview').hidden = searching || !pairs; $('#bbkind').hidden = !searching && !pairs;
    if ($('#bbkind').hidden && F.kind) F.kind = $('#bbkind').value = '';
    $('#bbpart').innerHTML = parts.map(p => `<option value="${p}" ${p === F.part ? 'selected' : ''}>${F.set === 'turned' ? p : `${p} first`}</option>`).join('');
    $('#bbview').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
    list = shown(d.cases, { ...F, part: view === 'table' ? '' : F.part }, id => state(event, id), c => algsFor(event, c));
    const all = d.cases.filter(c => c.set === F.set).length, about = d.sets.find(s => s.id === F.set).about;
    $('#bcount').textContent = searching ? `${list.length} found in all sets` : `${list.length} of ${all}. ${about}`;
    $('#bbdrill').textContent = `Drill the ${list.length} shown`; $('#bbdrill').disabled = !list.length;
    $('#bbpar').hidden = searching || F.set !== 'parity';
    $('#bblist').innerHTML = view === 'table' ? grid(event, list) : list.slice(0, PAGE).map(c => row(event, c)).join('') + (list.length > PAGE ? `<p class="muted">The first ${PAGE} are shown. Type more to narrow it down.</p>` : '')
      || '<div class="empty">Nothing matches. Try the letters of a pair, such as BD, or two places, such as UFr DBl.</div>';
  };
  BB.redraw = () => { if ($('#bblist')) show(); };
  setPicture('bigbld', id => markedNet(BB.setup.solved[EVENT[event].n], { marks: marksOf(d.by[id], BB.setup, EVENT[event].n), width: 130 }));
  let wait; $('#q').oninput = e => { F.q = e.target.value; clearTimeout(wait); wait = setTimeout(() => $('#bblist') && show(), 90); };
  $('#bbstat').onchange = e => { F.status = e.target.value; show(); }; $('#bbkind').onchange = e => { F.kind = e.target.value; show(); };
  $('#bbpart').onchange = e => { F.part = e.target.value; show(); };
  $('#bbset').onclick = e => { const b = e.target.closest('button'); if (b) { F.set = b.dataset.v; F.q = $('#q').value = ''; store.setItem(`${event}Set`, F.set); show(); } };
  $('#bbview').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem('bigbldView', b.dataset.v); show(); } };
  $('#bbdrill').onclick = () => drillBig(event, list.map(c => c.id));
  const el = $('#bblist');
  el.onclick = e => { if (e.target.closest('.ctl')) return; const id = e.target.closest('[data-id]')?.dataset.id; if (id) openCase(event, id); };
  el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('brow')) { e.preventDefault(); openCase(event, e.target.dataset.id); } };
  el.onchange = async e => {
    const c = d.by[e.target.closest('.brow').dataset.id];
    try { await save(event, c, { status: e.target.value }); toast(`${fullName(c)} is now ${e.target.value}`); } catch (err) { toast(`That did not work: ${err.message}`); }
    show();
  };
  const gen = S.gen;
  host.querySelector('[data-blind]').onclick = () => switchTab('bld', 'library');
  host.querySelector('[data-savesetup]').onclick = async () => {
    const body = {};
    host.querySelectorAll('[data-scheme]').forEach(x => { body[`${x.dataset.scheme}_scheme`] = x.value.toUpperCase(); });
    // a buffer is a place: with new letters it keeps the place picked, not the letter shown
    host.querySelectorAll('[data-buffer]').forEach(x => { const o = x.dataset.buffer; body[`${o}_buffer`] = (body[`${o}_scheme`] || '')[x.selectedIndex] || x.value; });
    try {
      await put('/api/bigbld/setup', body);
      await load(event, true); if (gen !== S.gen) return;
      draw(event); toast('Saved');
    } catch (err) { $('#bbmsg').textContent = err.message; }
  };
  if ($('#pshow')) $('#pshow').onclick = async () => {
    try {
      const r = await api(`/api/fivebld/parity?midge=${$('#pmid').value}&corner=${$('#pcor').value}`);
      if (gen === S.gen) $('#pout').innerHTML = `<div class="panel"><div class="bigalg">${written(r)}</div>${r.setup ? `<div class="alg muted">${esc(r.alg)}</div>` : ''}<p class="muted">${movesWord(r.length)}</p></div>`;
    } catch (e) { if (gen === S.gen) $('#pout').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  };
  show();
}

// ---- the panel of one case
export async function openCase(event, id) {
  if (!BB.events[event].cases) await load(event);
  if (modal.hidden) S.stack = [];
  S.modalKey = ['bigbld', id];
  await panel(event, id); showModal(); box.scrollTop = 0;
}

const partsHtml = a => `<ol class="cparts">${[[a.setup, 'Setup: brings the pieces to where the rest works.'], [a.a, 'First part, A.'], [a.b, 'Second part, B.'], [a.a && invert(a.a), 'A undone.'], [a.b && invert(a.b), 'B undone. Now only the three pieces have moved.'], [a.setup && invert(a.setup), 'Setup undone.']]
  .filter(x => x[0]).map(([m, t]) => `<li><span class="alg">${esc(m)}</span><span class="muted">${t}</span></li>`).join('')}</ol>`;

function does(event, c) {
  const letter = x => BB.setup.orbits[c.orbit].places.find(p => p.speffz === x).letter, mine = c.buffer && letter(c.buffer), what = ORBIT[c.orbit][0];
  if (c.id === 'cpar-4') return 'Old Pochmann corners with an odd number of letters leave two whole edges swapped. This puts them back.';
  if (c.set === 'r2') return `The ${what} in your buffer ${mine} and the one at ${c.name} change places. 2R2 also moves other pieces of its slice, and the next letter takes them back. ${c.trade === c.name ? '' : `These moves are for the 1st, 3rd, 5th letter and so on. When ${c.name} is the 2nd, 4th or 6th letter, do the moves of ${c.trade}. `}After an even number of letters everything in the slice is home. An odd memo ends with the parity alg instead.`;
  if (c.set === 'parity') return `It swaps the wing in your buffer ${mine} with the wing at ${c.name} and nothing else you can see, so use it for the last letter of an odd wing memo. Some centres may change places with others of their colour.`;
  if (c.set === 'turned') return `${c.places.join(' and ')} ${c.id.startsWith('flip') ? 'flip in place' : 'twist, the first one clockwise and the second the other way'}. No other piece you can see moves.`;
  const three = `The ${what} in your buffer ${mine} goes to ${c.letters[0]}, the one there to ${c.letters[1]}, and the one there to the buffer.`;
  return c.set === 'corner' || c.set === 'edge' ? `${three} It comes from your 3x3 library and was checked on the big cube: every piece you can see that is not part of it stays.` : `${three} Nothing else moves at all, not even a centre.`;
}

async function panel(event, id) {
  const c = await caseOf(event, id), st = state(event, id), n = EVENT[event].n;
  const algs = algsFor(event, c), use = activeIndex(algs, st.active_alg), a = algs[use];
  const listed = [...document.querySelectorAll('#bblist [data-id]')].map(x => x.dataset.id), ids = listed.includes(id) ? listed : [id], at = ids.indexOf(id);
  const back = isPairs(c.set) && await caseOf(event, `${id.slice(0, -2)}${c.targets[1]}${c.targets[0]}`);
  const redo = async () => { await panel(event, id); BB.redraw?.(); };
  box.innerHTML = `<header class="phead"><div class="ptitle"><h2>${esc(fullName(c))}</h2></div>
      <label class="pstatus"><span class="dot st-${st.status}"></span><select id="tst" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label>
      <div class="grow"></div>${ids.length > 1 ? `<button class="ghost ic" data-step="-1" title="Previous case (left arrow)" aria-label="Previous case"></button><span class="muted ppos">${at + 1} of ${ids.length}</span><button class="ghost ic" data-step="1" title="Next case (right arrow)" aria-label="Next case"></button>` : ''}${CLOSE}</header>
    <section class="panel phero"><div class="bnet">${markedNet(BB.setup.solved[n], { marks: marksOf(c, BB.setup, n) })}</div>
      <div class="pmain"><div class="muted">Your alg</div><div class="bigalg">${written(a)}</div>${a.notation ? `<div class="alg muted">${esc(a.alg)}</div>` : ''}<div class="muted">${movesWord(a.length)}${a.custom ? ', yours' : ''}</div>
        ${notesHtml('bigbld', id, a.alg)}<div class="row"><button class="primary" id="tdo">${st.status === 'unseen' ? 'Learn it' : 'Drill'}</button><button data-watch="${use}">Watch</button><button class="ghost" data-copy="${use}">Copy the moves</button></div></div></section>
    <div data-under="${use}"></div>
    ${caseTabs([['read', 'How it works', `<h3>What it does</h3><p>${esc(does(event, c))}</p>
    ${a.a ? `<h3>Its parts</h3><p class="muted">A commutator, written [A, B], is A, then B, then A undone, then B undone.${a.setup ? ' Written [S: [A, B]], the setup S comes before it and is undone after it.' : ''}</p>${partsHtml(a)}` : ''}`], ['algs', `Algs (${algs.length})`, `<h3>Other algs</h3>${algs.length > 1 ? '' : '<p class="muted">None yet.</p>'}${algs.map((x, i) => i === use ? '' : `<div class="algrow"><div class="ralg">${written(x)}<div class="muted same">${x.notation ? `<span class="alg">${esc(x.alg)}</span>, ` : ''}${movesWord(x.length)}${x.custom ? ', yours' : ''}</div>${notesHtml('bigbld', id, x.alg, ['alg'])}</div><span class="acts">${x.custom ? `<button class="ghost sm" data-remove="${i}">Remove</button>` : ''}<button class="ghost sm" data-copy="${i}">Copy</button></span><button class="sm" data-watch="${i}">Watch</button><button class="sm" data-use="${i}">Use</button></div><div data-under="${i}"></div>`).join('')}
    ${trialButton(algs)}<details class="ownalg"><summary class="muted">Add your own alg</summary><div class="row"><input id="town" placeholder="For example [2R U 2R', D2] or the plain moves" aria-label="Your own alg"><button id="tadd">Check and add</button></div><p class="muted">Write the second layer as 2R. A small r is read as Rw, two layers.</p><div class="bad" id="tmsg" role="alert"></div></details>`]], 'read')}
    ${back ? `<h3>The other way round</h3><div class="twins"><button class="twin" data-to="${back.id}"><span><b>${esc(back.name)}</b><span class="muted">The same moves backwards do this one: <span class="alg">${esc(invert(a.alg))}</span></span></span></button></div>` : ''}`;
  wireTabs(box);
  $('#tst').onchange = async e => { try { await save(event, c, { status: e.target.value }); } catch (err) { toast(`That did not work: ${err.message}`); } redo(); };
  $('#tdo').onclick = () => { closeModal(); drillBig(event, [id]); };
  const goTo = next => { S.modalKey = ['bigbld', next]; panel(event, next); box.scrollTop = 0; };
  box.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => goTo(ids[(at + +b.dataset.step + ids.length) % ids.length]); });
  box.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => goTo(b.dataset.to); });
  box.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyText(algs[+b.dataset.copy].alg, b); });
  box.querySelectorAll('[data-use]').forEach(b => { b.onclick = async () => { await save(event, c, { active_alg: algs[+b.dataset.use].key }); redo(); }; });
  $('#mtrial')?.addEventListener('click', () => {
    const tab = S.tab, sub = S.sub; closeModal(false);
    startTrial({ key: `${event}:${id}`, title: fullName(c), algs: algs.map((x, i) => ({ alg: x.alg, html: written(x), moves: movesWord(x.length), now: i === use, use: () => save(event, c, { active_alg: x.key }) })),
      back: [`Back to ${fullName(c)}`, async () => { await switchTab(tab, sub); openCase(event, id); }] });
  });
  box.querySelectorAll('[data-remove]').forEach(b => { b.onclick = async () => {
    await api(`/api/${event}/alg`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ case: id, alg: algs[+b.dataset.remove].text }) });
    await load(event); await redo(); toast('Alg removed');
  }; });
  box.querySelectorAll('[data-watch]').forEach(b => { b.onclick = () => {
    const host = box.querySelector(`[data-under="${b.dataset.watch}"]`), again = !!host.innerHTML, x = algs[+b.dataset.watch];
    box.querySelectorAll('[data-under]').forEach(h => { h.innerHTML = ''; h.className = ''; }); if (again) return;
    host.className = 'panel under';
    // these move pieces outside the case too, or name none, so they show every colour
    const all = c.set === 'r2' || c.id === 'cpar-4';
    mountBig(host, n, { setup: `${holdTurn(n)} ${invert(x.alg)}`.trim(), alg: x.alg, size: 220, ...(all ? {} : { paint: only(cellsOf(c, BB.setup, n)), note: 'Only the pieces that matter are coloured. At the end they are home.' }) }).play();
    host.scrollIntoView({ block: 'nearest' });
  }; });
  $('#tadd').onclick = async () => {
    try { await post(`/api/${event}/alg`, { case: id, alg: $('#town').value }); await load(event); await redo(); toast('Checked and added'); }
    catch (err) { if ($('#tmsg')) $('#tmsg').textContent = err.message; }
  };
}

// ---- alg practice: do the alg on your own cube and say how it went. That decides when the case comes back.
export async function renderDrill(event) {
  const gen = S.gen, key = `${event}Ids`, picked = S[key]; S[key] = null;
  $('#view').innerHTML = `<div class="page">${head(`${EVENT[event].name}: algs`, '<button data-to="library">Library</button><button data-to="plan">Study plan</button>')}<div class="panel drill ftask" id="bbdr"><p class="muted">One moment</p></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-to]'); if (b) switchTab(event, b.dataset.to); };
  const d = await load(event); if (gen !== S.gen) return;
  const n = EVENT[event].n, el = $('#bbdr');
  const queue = (picked || d.cases.filter(c => isDue(event, c.id)).map(c => c.id)).filter(i => d.by[i]).sort(() => Math.random() - .5), total = queue.length;
  let off = null, turnNo = 0;
  if (!total) { el.innerHTML = '<p>No case is due. Choose cases in the library or the study plan, then drill them.</p>'; return; }
  let loading = false;
  const next = async () => {
    if (loading) return;                                       // a second click while the next case is on its way
    off?.(); turnNo++;
    if (!queue.length) { el.innerHTML = `<h3>Done</h3><p class="muted">${total} ${total === 1 ? 'case' : 'cases'} practised.</p>`; return; }
    const c = d.by[queue.shift()];
    const mine = turnNo; let r; loading = true; try { r = await api(`/api/${event}/drill?case=${c.id}`); } catch (e) { if (gen === S.gen) el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    loading = false; if (gen !== S.gen) return;
    // the clock is the same choice as in the other events, off unless you turn it on
    const ask = () => {
    const timing = store.getItem('drillClock') === '1', usual = usualMs(state(event, c.id)); let began = 0, took = null;
    el.innerHTML = `<p class="muted">${total - queue.length} of ${total}</p><p class="muted">Start from a solved cube, held as you memorise it, and do these moves.</p><div class="scrline alg">${esc(r.scramble)}</div>
      <div class="bnet">${markedNet(r.state, { width: 260, label: 'The cube after these moves' })}</div>
      <p>Now solve it: <b>${esc(fullName(c))}</b></p><p class="muted">${esc(where(c))}</p><p class="row center" data-ask>${timing ? '<button class="primary" data-clock>Start the clock</button>' : ''}<button ${timing ? '' : 'class="primary"'} data-show>Show the alg</button><button data-skip>Skip</button></p><div data-out></div>
      <div class="muted" data-timing>${timing ? '<p data-clocksay aria-live="polite">Scramble it and look at the case. Space starts the clock, and stops it when you are done.</p>' : ''}<label><input type="checkbox" data-timed ${timing ? 'checked' : ''}> Time it</label></div>
      `;
    let saving = false;
    const clock = () => {
      if (!began) { began = performance.now(); el.querySelector('[data-clock]').textContent = 'Done'; el.querySelector('[data-clocksay]').textContent = 'The clock is running.'; return; }
      took = performance.now() - began; show();
    };
    const show = () => {
      if (!el.querySelector('[data-show]')) return;
      const a = activeFor(event, c);
      el.querySelector('[data-timing]').innerHTML = took === null ? '' : `<p><b>${(took / 1000).toFixed(2)} s</b>${usual ? `, usually ${(usual / 1000).toFixed(2)} s` : ''}</p>`;
      el.querySelector('[data-out]').innerHTML = `<div class="bigalg">${written(a)}</div>${a.notation ? `<div class="alg muted">${esc(a.alg)}</div>` : ''}`;
      el.querySelector('[data-ask]').innerHTML = `<span class="muted">How did it go?</span>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-rate="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}<button class="ghost" data-open>Open the case</button>`;
      el.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => rate(+b.dataset.rate); });
      el.querySelector('[data-open]').onclick = () => openCase(event, c.id);
    };
    const rate = async v => {
      if (saving || mine !== turnNo) return; saving = true;
      try { await post('/api/review', { stage: c.stage, case_id: c.id, rating: v, ...(took !== null && v > 1 ? { exec_ms: Math.round(took) } : {}) }); d.states = await api(`/api/${event}/states`); } catch (e) { saving = false; return toast(`That did not work: ${e.message}`); }
      if (gen !== S.gen) return;
      if (v === 1) queue.push(c.id);
      next();
    };
    el.querySelector('[data-show]').onclick = show; el.querySelector('[data-skip]').onclick = next;
    el.querySelector('[data-timed]').onchange = e => { store.setItem('drillClock', e.target.checked ? '1' : '0'); if (mine !== turnNo) return; off(); ask(); };
    if (timing) el.querySelector('[data-clock]').onclick = e => { e.currentTarget.blur(); clock(); };
    off = onViewKey(e => {
      if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); if (timing && took === null && el.querySelector('[data-clock]')) { if (!e.repeat) clock(); } else show(); } else if (el.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); }
    });
    };
    ask();
  };
  next();
}
