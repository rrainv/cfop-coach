// Blindfolded: memo, moves and letter pairs.
import { mountLetters } from './bld-letters.js';
import { store } from './store.js';
import { appear } from './motion.js';
import { ask } from './dialog.js';
import { mountTools } from './tools.js';
import { $, esc, api, put, post, S, startTimer, cancelTimers, onViewKey, head, toast } from './core.js';
import { label } from './browse.js';
import { switchTab, markTab } from './app.js';
import { bldTrain } from './bld-trace.js';
import { bldCourse, bldCheckup, bldStuck } from './bld-course.js';
import { showMemo, forgetWords } from './bld-suggest.js';
import { movesTable } from './bld-solve.js';
import { bldWords, mountColpi } from './bld-words.js';
import { SB, bldData } from './bld-data.js';
import { renderLib } from './bld-lib.js';
import { floatNote, wireNote } from './bld-float.js';
import { bldPlan } from './bld-plan.js';
import { mountAlgs } from './bld-algs.js';
import { mountTimed } from './bld-timed.js';
import { renderLevels } from './levels.js';

// ---------- BLD scramble conditions (csTimer-style: constrain parity, targets, cycle breaks, flips, twists) ----------
const CONDITIONS = [['edge_targets', 'Edge letters', 14], ['corner_targets', 'Corner letters', 10], ['edge_breaks', 'Edge cycle breaks', 6], ['corner_breaks', 'Corner cycle breaks', 3], ['flips', 'Flipped edges', 6], ['twists', 'Twisted corners', 4]];
const conditions = () => { try { return JSON.parse(store.getItem('bldCond') || '{}'); } catch { return {}; } };
export const bldScrambleUrl = () => '/api/bld/scramble?' + new URLSearchParams(conditions());
export function mountConditions(root, apply) {
  const c = conditions(), n = Object.keys(c).length;
  const num = (k, end, max) => `<select data-c="${k}_${end}" aria-label="${CONDITIONS.find(x => x[0] === k)[1]}, ${end === 'min' ? 'at least' : 'at most'}"><option value="">any</option>${Array.from({ length: max + 1 }, (_, i) => `<option ${String(c[`${k}_${end}`]) === String(i) ? 'selected' : ''}>${i}</option>`).join('')}</select>`;
  const pick = (k, opts) => `<select data-c="${k}" aria-label="${{ pieces: 'Pieces', parity: 'Parity' }[k]}">${opts.map(([v, l]) => `<option value="${v}" ${(c[k] || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  root.innerHTML = `<details class="panel cond" ${root.dataset.open ? 'open' : ''}><summary><b>Scramble conditions</b> <span class="muted">${n ? n + ' set' : 'none'}</span></summary>
    <div class="cgrid"><span>Pieces</span>${pick('pieces', [['', 'Corners and edges'], ['corners', 'Corners only'], ['edges', 'Edges only']])}<span></span>
      <span>Parity</span>${pick('parity', [['', 'Either'], ['yes', 'With parity'], ['no', 'No parity']])}<span></span>
      <span></span><span class="muted">At least</span><span class="muted">At most</span>
      ${CONDITIONS.map(([k, l, max]) => `<span>${l}</span>${num(k, 'min', max)}${num(k, 'max', max)}`).join('')}</div>
    <div class="row"><button class="primary" data-apply>New scramble with these</button><button class="ghost" data-clear>Clear</button></div></details>`;
  root.querySelector('details').ontoggle = e => { root.dataset.open = e.target.open ? '1' : ''; };
  const save = () => store.setItem('bldCond', JSON.stringify(Object.fromEntries([...root.querySelectorAll('[data-c]')].filter(s => s.value !== '').map(s => [s.dataset.c, s.value]))));
  root.querySelector('[data-apply]').onclick = () => { save(); apply(); };
  root.querySelector('[data-clear]').onclick = () => { store.removeItem('bldCond'); apply(); };
}

// ---------- BLD (3BLD memo trainer, letter-pair drill) ----------
const fmtPairs = (cycles, kind) => cycles.map(c => c.length ? c.join('').replace(/(..)/g, '$1 ').trim() : '').filter(Boolean).join('  |  ') || 'all solved';
// a twist or flip away from the buffer is solved by two more letters: shoot into the piece, then where that sticker belongs
const fixText = (pieces, fixes) => !pieces.length ? 'none' : fixes.length ? 'shoot ' + fixes.map(f => f.join('')).join(', ') : 'only the buffer';
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWX', COLS = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange' };
/** The learner's own setup, for the lessons, the exercises and the timer. */
function contextOf(ms) {
  const cfg = ms.setup;
  const scheme = { corner: cfg.bld_corner_scheme, edge: cfg.bld_edge_scheme }, buffer = { corner: cfg.bld_corner_buffer, edge: cfg.bld_edge_buffer };
  const plain = (kind, u) => ALPHA[scheme[kind].indexOf(u)], names = (kind, u) => ms.names[kind][plain(kind, u)];
  const held = cfg.bld_top === 'W' && cfg.bld_front === 'G', uses = m => plain('corner', buffer.corner) === ms.methods[m].corner && plain('edge', buffer.edge) === ms.methods[m].edge;
  return { scheme, buffer, names, place: (kind, u) => names(kind, u).split(' ')[0], cell: (kind, u) => ms.cells[kind][plain(kind, u)], top: cfg.bld_top, front: cfg.bld_front,
    method: held ? ['op', 'm2'].find(uses) : undefined, speffz: scheme.corner === ALPHA && scheme.edge === ALPHA };
}
export const bldContext = async () => contextOf(await api('/api/bld/methods'));
const BLD_PAGES = { library: 'library', course: 'lessons', checkup: 'check-up', stuck: 'when you are stuck', memo: 'memo', train: 'practice', algs: 'practice', timed: 'practice', moves: 'setups', comm: 'commutators for any buffer', pairs: 'letter pairs' };
const BLD_ENTRY = { train: 'algs', timed: 'algs', moves: 'library', comm: 'library', lesson: 'course', checkup: 'course', stuck: 'course' };
/** Which entry of the menu a page belongs to. */
export const bldSub = arg => { const t = (arg || S.bldSub || 'library').split(':')[0]; return BLD_ENTRY[t] || t; };
export async function renderBld(arg = S.bldSub || 'library', id) {
  let [sub, more] = arg.split(':'); if (sub === 'lesson') { sub = 'course'; id = more; }
  if (sub === 'library' && more) store.setItem('bldSet', more); if (sub === 'algs' && more) store.setItem('bldDrill', more);
  S.bldSub = sub; S.sub = bldSub(sub); SB.redraw = null; $('#view').onclick = null; if (S.tab === 'bld') markTab('bld');
  if (sub === 'levels') { cancelTimers(); return renderLevels('bld'); }
  cancelTimers(); forgetWords(); const gen = S.gen; if (!$('#bsetup')) $('#view').innerHTML = `<div class="page">${head('Blindfolded: ' + (BLD_PAGES[sub] || 'study plan'))}</div>`;
  const ms = await api('/api/bld/methods'), cfg = ms.setup;
  if (gen !== S.gen) return;
  const L = (kind, k) => k === 'corner' ? cfg.bld_corner_scheme : cfg.bld_edge_scheme;
  const user = (kind, speffz) => L(null, kind)[ALPHA.indexOf(speffz)];
  const opts = kind => [...L(null, kind)].map((u, i) => `<option value="${u}" ${u === cfg[kind === 'corner' ? 'bld_corner_buffer' : 'bld_edge_buffer'] ? 'selected' : ''}>${u}: ${esc(ms.names[kind][ALPHA[i]])}</option>`).join('');
  $('#view').innerHTML = `<div class="page">${head('Blindfolded: ' + (BLD_PAGES[sub] || 'study plan'))}
    <details class="panel" id="bsetup" style="margin-bottom:16px"><summary><b>Setup</b> <span class="muted">corners buffer ${esc(cfg.bld_corner_buffer)} · edges buffer ${esc(cfg.bld_edge_buffer)} · ${COLS[cfg.bld_top]} top / ${COLS[cfg.bld_front]} front</span></summary>
      <div class="row" style="margin-top:8px"><span class="muted">Presets:</span>${Object.entries(ms.methods).map(([k, v]) => `<button data-preset="${k}">${esc(v.name)}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><label>Corner buffer <select id="bcb">${opts('corner')}</select></label><label>Edge buffer <select id="beb">${opts('edge')}</select></label>
        <label>Top <select id="btop">${Object.entries(COLS).map(([k, v]) => `<option value="${k}" ${k === cfg.bld_top ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Front <select id="bfront">${Object.entries(COLS).map(([k, v]) => `<option value="${k}" ${k === cfg.bld_front ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div id="bnetbox" style="margin-top:12px"></div>
      <div style="margin-top:8px" class="muted">Or type all your letters at once, one for each Speffz position (A…X in order, 24 different letters from A to Z).</div>
      <div class="row" style="margin-top:4px"><label>Corners <input id="bcs" class="alg" style="width:22em" maxlength="24" value="${esc(cfg.bld_corner_scheme)}"></label><label>Edges <input id="bes" class="alg" style="width:22em" maxlength="24" value="${esc(cfg.bld_edge_scheme)}"></label>
        <button id="bsave">Save lettering</button><button id="breset">Reset to Speffz</button></div><div id="bmsg" class="muted"></div></details>
    <div id="bldbody"></div></div>`;
  const save = async obj => { try { await put('/api/settings', obj); renderBld(sub); } catch (e) { $('#bmsg').textContent = '✗ ' + e.message; $('#bsetup').open = true; } };
  document.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { const m = ms.methods[b.dataset.preset]; save({ bld_corner_buffer: user('corner', m.corner), bld_edge_buffer: user('edge', m.edge), bld_method: b.dataset.preset }); });
  $('#bcb').onchange = e => save({ bld_corner_buffer: e.target.value, bld_method: 'custom' }); $('#beb').onchange = e => save({ bld_edge_buffer: e.target.value, bld_method: 'custom' });
  // opposite colours cannot be top and front at once: the other one then takes the colour that was given up, or the next that fits
  const AXIS = { W: 0, Y: 0, G: 1, B: 1, R: 2, O: 2 };
  const turn = (key, v, other) => { const free = [cfg[key], 'W', 'G'].find(c => AXIS[c] !== AXIS[v]); save({ [key]: v, ...(AXIS[v] === AXIS[cfg[other]] ? { [other]: free } : {}) }); };
  $('#btop').onchange = e => turn('bld_top', e.target.value, 'bld_front'); $('#bfront').onchange = e => turn('bld_front', e.target.value, 'bld_top');
  $('#bsave').onclick = () => { const c = $('#bcs').value.toUpperCase(), ed = $('#bes').value.toUpperCase(); if (new Set(c).size !== 24 || new Set(ed).size !== 24 || /[^A-Z]/.test(c + ed)) { $('#bmsg').textContent = '✗ each scheme needs exactly 24 different letters A to Z'; return; }
    const ci = cfg.bld_corner_scheme.indexOf(cfg.bld_corner_buffer), ei = cfg.bld_edge_scheme.indexOf(cfg.bld_edge_buffer);   // keep the same physical buffers
    save({ bld_corner_scheme: c, bld_edge_scheme: ed, bld_corner_buffer: c[ci], bld_edge_buffer: ed[ei] }); };
  $('#breset').onclick = () => save({ bld_corner_scheme: ALPHA, bld_edge_scheme: ALPHA, bld_corner_buffer: ALPHA[cfg.bld_corner_scheme.indexOf(cfg.bld_corner_buffer)], bld_edge_buffer: ALPHA[cfg.bld_edge_scheme.indexOf(cfg.bld_edge_buffer)] });
  // the net is drawn when the panel is first opened
  let net = false;
  $('#bsetup').ontoggle = () => { if (net || !$('#bsetup').open) return; net = true;
    const place = (scheme, buffer) => Math.max(0, scheme.indexOf(buffer));
    mountLetters($('#bnetbox'), { ms, fields: { corner: $('#bcs'), edge: $('#bes') }, buffers: { corner: place(cfg.bld_corner_scheme, cfg.bld_corner_buffer), edge: place(cfg.bld_edge_scheme, cfg.bld_edge_buffer) } }).catch(e => { net = false; $('#bmsg').textContent = e.message; }); };
  const ctx = contextOf(ms);
  ctx.use = async m => { const b = ms.methods[m]; await put('/api/settings', { bld_corner_buffer: user('corner', b.corner), bld_edge_buffer: user('edge', b.edge), bld_method: m }); };
  ctx.reload = id => renderBld('course', id);
  if (['library', 'plan', 'algs', 'timed'].includes(sub)) {
    await bldData(true); if (gen !== S.gen) return;
    if (sub === 'plan') return bldPlan(ctx);
    if (sub === 'library') return renderLib($('#bldbody'), ctx);
  }
  if (['algs', 'timed', 'train'].includes(sub)) {
    $('#bldbody').insertAdjacentHTML('beforebegin', `<div class="seg twomodes" id="bpr">${[['algs', 'Algs'], ['timed', 'Against the clock'], ['train', 'Tracing']].map(([k, l]) => `<button data-v="${k}" class="${k === sub ? 'on' : ''}">${l}</button>`).join('')}</div>`);
    $('#bpr').onclick = e => { const v = e.target.dataset.v; if (v && v !== sub) switchTab('bld', v); };
  }
  if (sub === 'algs') mountAlgs($('#bldbody'), ctx); else if (sub === 'timed') mountTimed($('#bldbody'), ctx).catch(e => { if (gen === S.gen) $('#bldbody').innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }); else if (sub === 'course') bldCourse(ctx, id); else if (sub === 'checkup') bldCheckup(ctx); else if (sub === 'stuck') bldStuck(); else if (sub === 'memo') bldMemo(); else if (sub === 'train') bldTrain(ctx); else if (sub === 'moves') bldMoves(); else if (sub === 'comm') bldComm(cfg, ms.names); else bldPairTabs();
}
// letter pairs: drill the ones that are due, or write and import words for any pair
function bldPairTabs(view = store.getItem('bldPairs') || 'drill') {
  const body = $('#bldbody');
  body.innerHTML = `<div class="seg" id="pv">${[['drill', 'Drill'], ['words', 'My words']].map(([k, l]) => `<button data-v="${k}" class="${k === view ? 'on' : ''}">${l}</button>`).join('')}</div><div id="pcolpi"></div><div id="pairsbody"></div>`;
  if (view !== 'words') mountColpi($('#pcolpi'), () => renderBld('pairs'), true).catch(() => {});
  $('#pv').onclick = e => { const v = e.target.dataset.v; if (v) { store.setItem('bldPairs', v); cancelTimers(); renderBld('pairs'); } };
  if (view === 'words') bldWords(); else bldPairs();
}
async function bldMemo() {
  const body = $('#bldbody'), gen = S.gen; body.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let sc;
  try { sc = await api(bldScrambleUrl()); } catch (e) { if (gen === S.gen) { body.innerHTML = '<div id="mcond"></div>'; mountConditions($('#mcond'), bldMemo); body.insertAdjacentHTML('beforeend', `<p class="bad center">${esc(e.message)}</p>`); } return; }
  if (gen !== S.gen) return;
  body.innerHTML = `<div id="mcond"></div><div class="timer"><div class="scr alg" id="mscr">${esc(sc.scramble)}</div>${sc.random_state ? '' : '<div class="muted">Random-move scramble while the solver tables are being built</div>'}
    <div class="clock" id="mclock" style="font-size:56px">0.00</div>
    <div class="row center" id="mphase"><button class="primary" id="mdone">Start memorising (Space)</button><button class="ghost" id="mnew">New scramble</button></div>
    <div id="mcheck" hidden class="panel" style="text-align:left"><div class="field">Corners <input id="mc" style="width:70%" autocomplete="off"></div><div class="field">Edges <input id="me" style="width:70%" autocomplete="off"></div>
      <div class="row"><button class="primary" id="mchk">Check</button><button id="mnext" hidden>Next scramble (Space)</button><button id="mcube">Show the cube</button><button id="mrev">Reveal memo</button><button class="ghost" id="mmoves">Show the moves</button></div><div id="mres"></div><div id="mrevealed"></div><div id="msol"></div></div><div id="mtools" class="tools"></div></div>`;
  mountConditions($('#mcond'), () => { cancelTimers(); bldMemo(); });
  const tools = mountTools($('#mtools'), 'bld-memo', ['picture']); tools.update(sc.scramble, 'BLD');
  const clock = $('#mclock'); let t = null, ms = 0, off, saved = false;
  // once memorising is over the scramble and the picture go away, or typing the letters would test nothing
  const cube = shown => { $('#mscr').hidden = $('#mtools').hidden = !shown; $('#mcube').textContent = shown ? 'Hide the cube' : 'Show the cube'; };
  const key = e => { if (e.code === 'Space' && !e.repeat && !e.target.matches?.('input,select,textarea')) { e.preventDefault(); advance(); } };
  const advance = () => {
    if (!t) { t = startTimer(clock); $('#mdone').textContent = 'Done memorising (Space)'; return; }
    ms = t.stop(); $('#mphase').hidden = true; $('#mcheck').hidden = false; cube(false); clock.textContent = (ms / 1000).toFixed(2); $('#mc').focus(); off();
  };
  off = onViewKey(key);
  $('#mdone').onclick = e => { e.target.blur(); advance(); };
  const again = () => { cancelTimers(); bldMemo(); };
  $('#mnew').onclick = $('#mnext').onclick = again; $('#mcube').onclick = () => cube($('#mscr').hidden);
  const show = m => {
    const el = document.createElement('div');
    el.innerHTML = `<div>Corners <span class="muted" style="font-size:12px">${esc(fmtPairs(m.corner_cycles))}</span></div><div class="memo" data-c></div><div>Edges <span class="muted" style="font-size:12px">${esc(fmtPairs(m.edge_cycles))}</span></div><div class="memo" data-e></div>
      <div>${m.parity ? '<b class="bad">Parity</b> (odd swap count)' : 'No parity'} · twisted corners: ${fixText(m.corner_twists, m.corner_fixes)} · flipped edges: ${fixText(m.edge_flips, m.edge_fixes)}</div>${floatNote(m.floats)}`;
    wireNote(el); $('#mrevealed').replaceChildren(el);
    showMemo(el.querySelector('[data-c]'), m.corners.join(''), { empty: 'none' }); showMemo(el.querySelector('[data-e]'), m.edges.join(''), { empty: 'none' });
  };
  $('#mmoves').onclick = async () => {
    try {
      const r = await api('/api/bld/solution?scramble=' + encodeURIComponent(sc.scramble));
      $('#msol').innerHTML = movesTable(r.steps);
      appear($('#msol'));
    } catch (e) { $('#msol').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  };
  $('#mrev').onclick = async () => show(await api('/api/bld/memo?scramble=' + encodeURIComponent(sc.scramble)));
  $('#mchk').onclick = async () => {
    if (!$('#mc').value.trim() && !$('#me').value.trim()) return toast('Type your letters first.');
    const r = await post('/api/bld/check', { scramble: sc.scramble, corners: $('#mc').value, edges: $('#me').value });
    const part = (n, x) => `<div class="${x.correct ? 'good' : 'bad'}">${n}: ${x.correct ? '✓ correct' : `✗ first error at letter ${x.first_error + 1}`} <span class="muted memo" style="font-size:14px">${x.correct ? '' : 'expected ' + esc(x.expected.join(' '))}</span></div>`;
    $('#mres').innerHTML = part('Corners', r.corners) + part('Edges', r.edges) + `<div class="muted">${r.twists_flips.parity ? 'Parity ' : ''}${r.twists_flips.corner_twists.length ? 'twists: ' + r.twists_flips.corner_twists.map(x => x.cubie).join(',') + ' ' : ''}${r.twists_flips.edge_flips.length ? 'flips: ' + r.twists_flips.edge_flips.map(x => x.cubie).join(',') : ''}</div>`;
    $('#mnext').hidden = false; $('#mchk').classList.remove('primary'); $('#mnext').classList.add('primary'); $('#mnext').focus();
    if (saved) return;                          // one result for each scramble
    saved = true;
    try { await post('/api/solves', { event: 'bld-memo', time_ms: Math.round(ms), scramble: sc.scramble, penalty: r.all_correct ? '' : 'DNF', extra: { corners_ok: r.corners.correct, edges_ok: r.edges.correct } }); }
    catch (e) { saved = false; return toast(`That did not work: ${e.message}`); }
    toast(r.all_correct ? 'Memo correct.' : 'The memo had errors. Saved as DNF in "BLD memo checks".');
    onViewKey(e => { if (e.code === 'Space' && !e.repeat && !e.target.matches?.('input,select,textarea') && !e.target.closest?.('button')) { e.preventDefault(); again(); } });
  };
}
const MOVE_NOTES = {
  m2: 'M2 edges: set the target up to UB, do M2, undo the setup. UB itself is just M2. The other five stickers in the middle slice (BU, UF, FU, DB, BD) have their own sequences. When a UF or DB sticker is the second letter of a pair, use the other one of those two (they have just traded places).',
  op: 'Old Pochmann: set the target up to the swap spot, do the T permutation (edges, target D) or the Y permutation without its first and last F move (corners, target V), then undo the setup.' };
async function bldMoves(method = store.getItem('bldMoves') || 'm2') {
  const body = $('#bldbody'), gen = S.gen;
  const t = await api('/api/bld/table?method=' + method); if (gen !== S.gen) return;
  const rows = kind => t[kind].map(r => `<tr data-row data-kind="${kind}" data-letter="${esc(r.letter)}" data-setup="${esc(r.setup)}"><th>${esc(r.letter)}</th><td class="muted">${esc(r.piece)}</td><td class="alg setup">${r.setup ? `<span class="muted">${r.mine ? 'your setup' : 'setup'}</span> ${esc(r.setup)}` : ''}</td><td class="alg">${esc(r.alg)}</td><td>${r.editable ? `<button class="ghost" data-edit>Change</button>${r.mine ? '<button class="ghost" data-default>Use default</button>' : ''}` : ''}</td></tr>`).join('');
  const all = [...t.edge.map(r => ({ ...r, kind: 'Edge' })), ...(method === 'op' ? t.corner.map(r => ({ ...r, kind: 'Corner' })) : [])];
  body.innerHTML = `<div class="row" style="justify-content:space-between"><div class="seg" id="mm">${[['m2', 'M2 edges'], ['op', 'Old Pochmann']].map(([k, l]) => `<button data-v="${k}" class="${k === method ? 'on' : ''}">${l}</button>`).join('')}</div><button class="primary" id="mquiz">Practise setups</button></div>
    <p class="muted">${MOVE_NOTES[method]} Buffers: corners ${esc(t.buffers.corner)}, edges ${esc(t.buffers.edge)}. White top, green front. Every sequence here has been run on a simulated cube.</p>
    <div id="mq"></div>
    <h3>Edges</h3><table class="table moves">${rows('edge')}</table>
    <h3>Corners (Old Pochmann)</h3><table class="table moves">${rows('corner')}</table>
    <h3>Parity (odd number of letters)</h3><p class="alg">${esc(t.parity)}</p>`;
  $('#mm').onclick = e => { const v = e.target.dataset.v; if (v) { store.setItem('bldMoves', v); bldMoves(v); } };
  const saveSetup = async (row, setup) => {
    try { await api('/api/bld/setup', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: row.dataset.kind, letter: row.dataset.letter, setup }) });
      const at = scrollY; await bldMoves(method); scrollTo(0, at); }
    catch (e) { row.querySelector('.setuperr').textContent = e.message; }
  };
  body.onclick = e => {
    const row = e.target.closest('tr[data-row]');
    if (!row) return;
    if (e.target.matches('[data-default]')) saveSetup(row, null);
    if (e.target.matches('[data-edit]')) {
      const cell = row.querySelector('.setup');
      cell.innerHTML = `<input class="alg" value="${esc(row.dataset.setup)}" aria-label="Your setup for ${esc(row.dataset.letter)}" placeholder="e.g. L2 D' L2"><button>Save</button><div class="bad setuperr" role="alert"></div>`;
      const input = cell.querySelector('input');
      cell.querySelector('button').onclick = () => saveSetup(row, input.value);
      input.onkeydown = k => { if (k.key === 'Enter') saveSetup(row, input.value); else if (k.key === 'Escape') bldMoves(method); };
      input.focus();
    }
  };
  $('#mquiz').onclick = () => {
    const ask = () => {
      const r = all[Math.floor(Math.random() * all.length)];
      $('#mq').innerHTML = `<div class="panel center"><div class="muted">${r.kind}</div><div class="pairc">${esc(r.letter)}</div><div class="alg" id="ans" hidden>${esc(r.alg)}</div><div class="row center"><button id="show">Show moves</button><button class="primary" id="nxt">Next letter</button></div></div>`;
      $('#show').onclick = () => { $('#ans').hidden = false; appear($('#ans')); };
      $('#nxt').onclick = ask; appear($('#mq'));
    };
    ask();
  };
}
// Commutators: pick a buffer and two targets; the server searches for three-cycles and checks each on its simulator.
function bldComm(cfg, names) {
  const body = $('#bldbody');
  const saved = (() => { try { return JSON.parse(store.getItem('bldComm') || '{}'); } catch { return {}; } })();
  let kind = saved.kind === 'edge' ? 'edge' : 'corner';
  const piece = (scheme, u) => names[kind][ALPHA[scheme.indexOf(u)]];
  const draw = () => {
    const scheme = cfg[`bld_${kind}_scheme`], at = u => piece(scheme, u).split(' ')[0];
    const cubie = u => [...at(u)].sort().join('');
    let buffer = cfg[`bld_${kind}_buffer`], first = '', second = '';
    const free = (...taken) => [...scheme].filter(u => !taken.some(t => cubie(t) === cubie(u)));
    const options = (list, chosen) => list.map(u => `<option value="${u}" ${u === chosen ? 'selected' : ''}>${u}: ${esc(piece(scheme, u))}</option>`).join('');
    body.innerHTML = `<div class="row" style="justify-content:space-between"><div class="seg" id="ck">${[['corner', 'Corners'], ['edge', 'Edges']].map(([k, l]) => `<button data-v="${k}" class="${k === kind ? 'on' : ''}">${l}</button>`).join('')}</div><button id="crand">Random targets</button></div>
      <p class="muted">The piece in the buffer goes to the first target, the piece there to the second, and that one back to the buffer. [A, B] means A B A′ B′; [S: [A, B]] means do S first and undo it afterwards.</p>
      <div class="row"><label>Buffer <select id="cbuf"></select></label><label>First target <select id="cfirst"></select></label><label>Second target <select id="csecond"></select></label></div>
      <div id="cres" aria-live="polite" style="margin-top:14px"></div>`;
    const fill = () => {                              // keep the three letters on three different pieces
      if (!first || cubie(first) === cubie(buffer)) first = free(buffer)[0];
      if (!second || [buffer, first].some(t => cubie(t) === cubie(second))) second = free(buffer, first)[0];
      $('#cbuf').innerHTML = options([...scheme], buffer);
      $('#cfirst').innerHTML = options(free(buffer), first);
      $('#csecond').innerHTML = options(free(buffer, first), second);
    };
    let asked = 0;
    const search = async () => {
      const mine = ++asked, gen = S.gen, res = $('#cres');
      store.setItem('bldComm', JSON.stringify({ kind }));
      res.innerHTML = '<p class="muted">Searching…</p>';
      try {
        const r = await api('/api/bld/commutator?' + new URLSearchParams({ kind, buffer, first, second }));
        if (mine !== asked || gen !== S.gen || !res.isConnected) return;
        res.innerHTML = r.results.length ? `<table class="table comm"><tr><th>Commutator</th><th>Moves to do</th><th>Length</th></tr>${r.results.map(x => `<tr><td class="alg">${esc(x.notation)}</td><td class="alg muted">${esc(x.alg)}</td><td class="muted">${x.length}</td></tr>`).join('')}</table>` : '<p class="muted">No commutator found for this case.</p>';
        appear(res);
      } catch (e) { if (mine === asked && res.isConnected) res.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
    };
    const changed = () => { fill(); search(); };
    $('#cbuf').onchange = e => { buffer = e.target.value; changed(); };
    $('#cfirst').onchange = e => { first = e.target.value; changed(); };
    $('#csecond').onchange = e => { second = e.target.value; changed(); };
    $('#crand').onclick = () => {
      const pick = list => list[Math.floor(Math.random() * list.length)];
      first = pick(free(buffer)); second = pick(free(buffer, first)); changed();
    };
    $('#ck').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; draw(); } };
    changed();
  };
  draw();
}
async function bldPairs() {
  const body = $('#pairsbody'), gen = S.gen; const list = await api('/api/bld/pairs/due?new=8');
  if (gen !== S.gen) return;
  let i = 0, revealed = false;
  const step = () => {
    if (i >= list.length) { body.innerHTML = '<div class="drill"><h3>That was the last pair</h3><button class="primary" id="again">More pairs</button></div>'; $('#again').onclick = bldPairs; return; }
    const p = list[i]; revealed = false;
    body.innerHTML = `<div class="drill"><div class="muted">${i + 1}/${list.length} ${p.due ? '· due for review' : '· new pair'}</div><div class="pairc">${p.pair}</div>
      <div id="prev" class="panel" hidden><div>Your image: <input id="pw" value="${esc(p.word)}" placeholder="type your word/image" style="width:60%"></div></div>
      <div class="muted" id="phint">Think of your image, then press Space</div><div class="rate" id="prate" hidden>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}">${k} ${l}</button>`).join('')}</div>
      <p><button id="pquit">End</button></p></div>`;
    const t0 = performance.now();
    let off, rated = false;
    const rate = async r => { if (rated) return; rated = true; const w = $('#pw').value; try { if (w !== p.word) await put('/api/bld/word/' + p.pair, { word: w }); await post('/api/review', { stage: 'bld', case_id: p.pair, rating: r, total_ms: performance.now() - t0 }); } catch (e) { rated = false; return toast(`That was not saved: ${e.message}`); } off(); i++; step(); };
    const onKey = e => { if (e.target.matches?.('input')) { if (e.key === 'Escape') e.target.blur(); return; }
      if (e.key === ' ' && !revealed) { e.preventDefault(); revealed = true; $('#prev').hidden = false; $('#prate').hidden = false; $('#phint').textContent = 'Rate 1 to 4'; }
      else if (revealed && '1234'.includes(e.key) && e.key) rate(+e.key); else if (e.key === 'Escape') { off(); renderBld('pairs'); } };
    off = onViewKey(onKey);
    $('#prate').onclick = e => e.target.dataset.r && rate(+e.target.dataset.r); $('#pquit').onclick = () => { off(); renderBld('memo'); };
  };
  step();
}
