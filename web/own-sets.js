// Your own sets: a name and some cases of one library, to practise, to take an exam on, to use in the timer and to give to a friend
// as a small file. In the 3x3 a set may mix OLL, PLL and F2L, so a case is written "oll:21" there.
import { cut } from './html.js';
import { $, S, api, post, put, cancelTimers, esc, head, stateOf, toast } from './core.js';
import { ask } from './dialog.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { activeAlg, practiceDiagram, slotNow, slotOf } from './cases.js';
import { openCase } from './modal.js';
import { pick, startDrill } from './practice-screens.js';
import { renderExam } from './exam.js';
import { keepChoice, choiceOf } from './case-choice.js';
import { CASES, pickCases, three } from './timer-events.js';
import { EVENT } from './progress.js';
import { PACKS, infoOf } from './sets-text.js';
import { loadNotes } from './case-notes.js';
import { countCases, editCase, manyCases, renew } from './own-cases.js';
import { GOALS_OF } from './own-goals.js';

const THREE = ['oll', 'pll', 'f2l'], EVENTS = ['oh', 'two', 'four', 'five', 'six', 'seven', 'pyra', 'skewb', 'mega', 'sq', 'fto'], HUGE = ['1lll'], BIG = ['four', 'five', 'six', 'seven'];
const packOf = src => src.startsWith('sets:') ? src.slice(5) : '';
export const srcName = src => src === '333' ? '3x3: OLL, PLL and F2L' : packOf(src) ? `3x3: ${infoOf(packOf(src))?.name || packOf(src)}` : EVENT[src]?.name || src;
/** Does this version have the library a set is made of? 1LLL has too many cases to choose from, but its own panel can add one. */
const there = src => src === '333' || EVENTS.includes(src) || packOf(src) === 'own' || Object.hasOwn(PACKS, packOf(src));
let made = 0, forPuzzle = '333';                                // how many 3x3 cases you made yourself; the puzzle you make cases for
const casesOf = src => EVENTS.includes(src) ? src : '333';
const SOURCES = () => ['333', ...made ? ['sets:own'] : [], ...Object.keys(PACKS).filter(p => !HUGE.includes(p)).map(p => `sets:${p}`), ...EVENTS];

// ---------- where the cases come from ----------
/** The cases of a library: { all: [{ id, name, group, pic }], status: id => status, D, look }. */
export async function library(src, ids = null) {
  if (src === '333') return { all: THREE.flatMap(st => three(st).all().map(c => ({ ...c, id: `${st}:${c.id}`, group: `${st.toUpperCase()}: ${c.group}` }))), status: id => stateOf(...id.split(':')).status };
  const pack = packOf(src), look = await import(pack ? './sets-data.js' : BIG.includes(src) ? './big-data.js' : `./${src}-data.js`);
  let D;
  if (pack) { look.choose(pack, '', ids); D = look.SD; } else D = BIG.includes(src) ? look.BIG[src].D : Object.values(look).find(x => x?.stage === src && x.load);
  await D.load(); if (!pack) await D.reload();
  const sets = BIG.includes(src) ? look.BIG[src].sets : look.SETS || [], part = c => pack ? c.group : [sets.find(s => s[0] === c.set)?.[1], c.group].filter(Boolean).join(': ');
  return { all: D.cases.map(c => ({ id: c.id, name: c.name, group: part(c), pic: (px = 54) => look.picOf(c, px, BIG.includes(src) ? 'flat' : undefined) })), status: id => D.state(id).status, D, look };
}
let mine = [];
const load = async () => mine = await api('/api/own-sets');

/** What a choice of cases in the timer has in common with a set: [library, what its ids begin with]. */
const ofKey = key => THREE.includes(key.replace('ll-', '')) ? ['333', `${key.replace('ll-', '')}:`] : key.startsWith('2x2-') ? ['two', ''] : key.startsWith('pyra') ? ['pyra', ''] : key.startsWith('square1') ? ['sq', ''] : [`sets:${key}`, ''];
/** Your sets that have cases for this choice of the timer: [{ name, ids }]. */
export async function setsFor(key) {
  const [src, start] = ofKey(key), from = CASES[Object.keys(CASES).find(ev => CASES[ev].some(x => x[0] === key))].find(x => x[0] === key)[2];
  await Promise.all([load(), from.load?.()]); const there = new Set(from.all().map(c => c.id));
  return mine.filter(s => s.src === src).map(s => ({ id: s.id, name: s.name, ids: s.cases.filter(id => id.startsWith(start)).map(id => id.slice(start.length)).filter(id => there.has(id)) })).filter(s => s.ids.length);
}
/** The timer's way to use a set: [event, [[key, ids]], how many cases stay out], or null when the timer has no scrambles for these cases. */
export async function timerWay(set) {
  const keys = Object.values(CASES).flat().map(x => x[0]).filter(k => !k.startsWith('ll-') && ofKey(k)[0] === set.src), fits = [];
  for (const k of keys) { const s = (await setsFor(k)).find(x => x.id === set.id); if (s) fits.push([k, s.ids]); }
  if (!fits.length) return null;
  const has = k => fits.find(f => f[0] === k), out = list => set.cases.length - new Set(list.flatMap(f => f[1].map(id => `${ofKey(f[0])[1]}${id}`))).size;
  if (has('oll') && has('pll')) return ['ll', [['ll-oll', has('oll')[1]], ['ll-pll', has('pll')[1]]], out([has('oll'), has('pll')])];
  const best = fits.sort((a, b) => b[1].length - a[1].length)[0];
  return [best[0], [best], out([best])];
}

// ---------- what you do with one ----------
async function practise(set) {
  const pack = packOf(set.src), back = ['Your own sets', () => switchTab('ownsets')];
  if (set.src === '333') return startDrill(set.cases.map(x => pick(...x.split(':'), `from ${set.name}`)).sort(() => Math.random() - .5), back);
  if (pack) { S.setsIds = [...set.cases]; return switchTab('sets', `due:${pack}`); }
  S[`${set.src}Ids`] = [...set.cases]; switchTab(set.src, 'practice:alg');
}
async function useInTimer(set) {
  const way = await timerWay(set); if (!way) return toast('The timer has no scrambles for these cases.');
  way[1].forEach(([key, ids]) => keepChoice(store, key, { ...choiceOf(store, key), ids, left: [] }));
  S.timerEvent = way[0]; switchTab('timer', way[0]);
  if (way[2]) toast(`${way[2]} ${way[2] === 1 ? 'case of this set stays' : 'cases of this set stay'} out: the timer cannot mix them with the others.`);
}
/** What exam.js needs for a set. Of a mixed 3x3 set each part is an exam of its own, because its reviews are kept apart. */
async function examFor(set) {
  const id = s => `own:${set.id}${s ? `:${s}` : ''}`;
  if (set.src === '333') {
    const parts = THREE.filter(st => set.cases.some(x => x.startsWith(`${st}:`))), stage = s => s.split(':')[2], slot = (st, c) => st === 'f2l' ? slotOf(c, slotNow()) : undefined, turned = () => Math.floor(Math.random() * 4);
    return { event: 'own', wait: id(), sets: parts.map(st => [id(st), parts.length > 1 ? `${set.name}: ${st.toUpperCase()}` : set.name]), cases: s => S.data.stages[stage(s)].filter(c => set.cases.includes(`${stage(s)}:${c.id}`)), stage, state: stateOf, name: c => `${c.stage.toUpperCase()} ${c.id}`,
      keep: (st, states) => { for (const [k, v] of Object.entries(states)) S.user[`${st}:${k}`] = v; }, moves: c => { const a = activeAlg(c.stage, c, slot(c.stage, c)); return a.stm || a.alg.split(' ').length; },
      pic: (c, size) => { const s = slot(c.stage, c), big = size > 100; return practiceDiagram(c.stage, c, activeAlg(c.stage, c, s), size, big ? turned() : 0, big ? turned() : 0, s); }, open: openCase,
      drill: (st, ids) => startDrill(ids.map(x => pick(st, x, 'from the exam')), ['Back to the exam', () => switchTab('ownsets', `exam:${set.id}`)]) };
  }
  const pack = packOf(set.src), { D, look } = await library(set.src, pack ? set.cases : null), at = pack ? 'sets' : set.src;
  return { event: 'own', wait: id(), tail: look.tail?.() || '', sets: [[id(), set.name]], cases: () => D.cases.filter(c => set.cases.includes(c.id)), stage: () => at, state: (st, x) => D.state(x), keep: (st, states) => Object.assign(D.states, states), name: c => c.name,
    moves: c => D.active(c).moves || D.active(c).alg.split(' ').length, pic: (c, size) => look.picOf(c, size, BIG.includes(set.src) ? 'flat' : undefined),
    open: async (st, x) => pack ? (await import('./sets.js')).openSetCase(pack, '', x) : switchTab(set.src, `case:${x}`), drill: (st, ids) => practise({ ...set, cases: ids }) };
}

// ---------- making and changing ----------
const askName = (was = '') => ask({ title: was ? 'Name of this set' : 'Name of the new set', input: was, actions: [{ label: 'Go on', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
async function change(set) {
  const lib = await library(set.src, HUGE.includes(packOf(set.src)) ? set.cases : null), ids = await pickCases({ all: lib.all, on: set.cases, status: lib.status, none: true, title: set.name, yes: set.id ? 'Save the set' : 'Make the set' });
  if (!ids) return false;
  await put('/api/own-sets', { ...set, cases: ids }); toast('Set saved'); return true;
}
/** A set as a file, and back. */
export const fileOf = (set, more = {}) => JSON.stringify({ kind: 'cubing-atlas-set', version: 1, name: set.name, src: set.src, cases: set.cases, ...more });
export function readFile(text) {
  let x = null; try { x = JSON.parse(text); } catch { /* not one of ours */ }
  if (x?.kind !== 'cubing-atlas-set' || !Array.isArray(x.cases)) throw new Error('This file is not a set of cases.');
  return { name: cut(x.name || '', 60), src: x.src, cases: x.cases, ...Object.fromEntries(['own', 'algs', 'notes'].filter(k => x[k] && typeof x[k] === 'object').map(k => [k, x[k]])) };
}
const algsWord = n => `${n} ${n === 1 ? 'alg' : 'algs'}`, notesWord = n => `${n} ${n === 1 ? 'note' : 'notes'}`;
async function send(set) {
  const more = await api(`/api/own-sets/${set.id}/more`), nAlgs = Object.values(more.algs).flat().length, nNotes = more.notes.length, give = { ...more.own.length ? { own: more.own } : {} };
  if (nAlgs || nNotes) {
    const box = (key, n, words) => n ? `<label class="askcheck"><input type="checkbox" data-give="${key}"> <span>${words}</span></label>` : '';
    const answer = ask({ title: 'Save as a file', body: `What goes along with the cases?${box('algs', nAlgs, `The algs you added (${nAlgs})`)}${box('notes', nNotes, `Your notes (${nNotes})`)}`, actions: [{ label: 'Save', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
    const boxes = [...[...document.querySelectorAll('dialog.ask')].at(-1).querySelectorAll('[data-give]')]; if (!await answer) return;
    boxes.filter(b => b.checked).forEach(b => { give[b.dataset.give] = more[b.dataset.give]; });
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([fileOf(set, give)], { type: 'application/json' }));
  a.download = `cubing-atlas-set-${set.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'cases'}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Saved to your downloads. Your friend opens it on this page.');
}
/** Opens a set from the text of a file. Algs and notes in it come in only when you say so. */
async function bring(text) {
  const x = readFile(text), nAlgs = Object.values(x.algs || {}).flat().length, nNotes = Array.isArray(x.notes) ? x.notes.length : 0;
  let extras = false;
  if (nAlgs || nNotes) {
    const say = await ask({ title: 'This file holds more than the cases', body: `${[nAlgs && algsWord(nAlgs), nNotes && notesWord(nNotes)].filter(Boolean).join(' and ')} of the person who made it. Add them to your cases? Every alg is checked first, and a note of yours is never replaced.`, actions: [{ label: 'Add them', value: 'yes', kind: 'primary' }, { label: 'Only the cases', value: 'no' }, { label: 'Cancel', value: null }] });
    if (!say) return false; extras = say === 'yes';
  }
  const got = await post('/api/own-sets/open', { ...x, extras }); if (x.own) await renew(casesOf(x.src));
  const said = [], m = got.made, lost = Math.max(got.left_out, m.bad);
  if (lost) said.push(`${lost} of its cases could not be read and were left out.`);
  if (m.kept) said.push(`${m.kept} of its cases you have already, in another form. Yours stay as they are.`);
  if (got.wrong_algs) said.push(`${got.wrong_algs} of its algs do not do their case and were left out.`);
  if (got.notes && nNotes) await loadNotes();
  if (got.algs && x.src === '333') S.user = await api('/api/state');
  toast(said.join(' ') || 'The set is here'); return true;
}

const SRC = { oll: '333', pll: '333', f2l: '333' };
/** The button of a case panel: in which of your sets is this case? */
export async function addTo(stage, id) {
  let src = SRC[stage] || stage; const x = SRC[stage] ? `${stage}:${id}` : String(id);
  if (stage === 'sets') src = `sets:${(await import('./sets-data.js')).SD.by[id].set}`;
  await load(); const list = mine.filter(s => s.src === src);
  const answer = ask({ title: 'Your own sets', body: `${list.map((s, i) => `<label class="askcheck"><input type="checkbox" data-in="${i}" ${s.cases.includes(x) ? 'checked' : ''}> <span data-raw>${esc(s.name)}</span></label>`).join('')}
    <label class="askphrase"><span>${list.length ? 'Or a new set with this case' : 'A new set with this case'}</span><input data-newset maxlength="60" autocomplete="off" placeholder="Its name"></label>`, actions: [{ label: 'Save', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1);
  if (!await answer) return;
  const name = box.querySelector('[data-newset]').value.trim(); let n = 0;
  for (const [i, s] of list.entries()) {
    const on = box.querySelector(`[data-in="${i}"]`).checked; if (on === s.cases.includes(x)) continue;
    const cases = on ? [...s.cases, x] : s.cases.filter(c => c !== x);
    if (!cases.length) { toast('This is the last case of that set. Delete the set on its page.'); return; }
    await put('/api/own-sets', { ...s, cases }); n++;
  }
  if (name) { await put('/api/own-sets', { name, src, cases: [x] }); n++; }
  toast(n ? 'Your sets are saved' : 'Nothing to save');
}

// ---------- the page ----------
export async function renderOwnSets(arg = '') {
  cancelTimers(); const gen = S.gen, gone = () => gen !== S.gen;
  const [what, id] = String(arg).split(':');
  $('#view').innerHTML = `<div class="page">${head('Your own sets', what === 'exam' ? '<button data-do="back">All your sets</button>' : '<button data-go="practice">3x3 practice</button>')}<div id="osets"></div></div>`;
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) switchTab(b.dataset.go); if (e.target.closest('[data-do="back"]')) switchTab('ownsets'); };
  [, made] = await Promise.all([load(), countCases()]); if (gone()) return;
  const el = $('#osets'), set = mine.find(s => s.id === id);
  if (what === 'exam' && set) { const x = await examFor(set); if (gone()) return; el.className = 'panel drill ftask'; return renderExam(el, x); }
  const count = async () => { const e = forPuzzle, n = await countCases(e), b = el.querySelector('[data-do="cases"]'); if (!b || e !== forPuzzle) return; b.textContent = `Open the cases (${n})`; b.disabled = !n; };
  const draw = () => {
    el.innerHTML = `<p>Put the cases you care about into a set with a name: the ones you mix up, the ones for this week, or what a friend should learn. A set changes nothing in your plan.</p>
      <div class="row osnew"><select data-src aria-label="Where the cases come from">${SOURCES().map(s => `<option value="${s}">${esc(srcName(s))}</option>`).join('')}</select><button class="primary" data-do="new">New set</button><button data-do="open">Open a set from a file</button><input type="file" accept=".json,application/json" hidden></div>
      ${mine.length ? mine.map(s => `<section class="panel oset" data-set="${esc(s.id)}"><div><b data-raw>${esc(s.name)}</b> <span class="muted">${esc(srcName(s.src))}</span><span class="muted">, ${s.cases.length} ${s.cases.length === 1 ? 'case' : 'cases'}</span></div>
        <div class="row">${there(s.src) ? '<button class="primary" data-do="drill">Practise</button><button data-do="exam">Set exam</button><button data-do="timer">Use in the timer</button><button data-do="change">Change the cases</button>' : '<span class="muted">This version of the app does not have these cases.</span>'}<button class="ghost" data-do="name">Rename</button><button class="ghost" data-do="send">Save as a file</button><button class="ghost" data-do="delete">Delete</button></div></section>`).join('')
        : '<p class="muted">You have no sets yet. You can also add a case from its own panel, with the button "Add to a set".</p>'}
      <h3>Your own cases</h3><p>Is a case or an alg set not in the app? Make the cases yourself, for any puzzle with a library here. The app checks every alg, and the cases then drill and come back in reviews like all others.</p>
      <div class="row osown"><select data-puzzle aria-label="Puzzle">${Object.keys(GOALS_OF).map(e => `<option value="${e}" ${e === forPuzzle ? 'selected' : ''}>${EVENT[e]?.name || EVENT[e] || '3x3'}</option>`).join('')}</select><button data-do="case">New case</button><button data-do="many">Several at once</button><button class="ghost" data-do="cases"></button></div>`; count();
  };
  draw();
  const again = async () => { [, made] = await Promise.all([load(), countCases()]); if (!gone()) draw(); };
  el.onchange = async e => {
    if (e.target.matches('[data-puzzle]')) { forPuzzle = e.target.value; return count(); }
    if (e.target.type !== 'file') return; const f = e.target.files[0]; if (!f) return;
    try {
      if (f.size > 2000000) throw new Error('This file is not a set of cases.');
      if (await bring(await f.text())) await again();
    } catch (err) { toast(err.message); }
    e.target.value = '';
  };
  el.onclick = async e => {
    const b = e.target.closest('[data-do]'), what = b?.dataset.do; if (!what) return;
    const s = mine.find(x => x.id === b.closest('[data-set]')?.dataset.set);
    try {
      if (what === 'open') return el.querySelector('input[type=file]').click();
      if (what === 'new') { const src = el.querySelector('[data-src]').value, name = await askName(); if (name && await change({ name: cut(name, 60), src, cases: [] })) await again(); return; }
      if (what === 'drill') return await practise(s);
      if (what === 'exam') return switchTab('ownsets', `exam:${s.id}`);
      if (what === 'timer') return await useInTimer(s);
      if (what === 'send') return await send(s);
      if (what === 'case' || what === 'many') { if (await (what === 'case' ? editCase('', '', forPuzzle) : manyCases('', undefined, forPuzzle))) await again(); return; }
      if (what === 'cases') return forPuzzle === '333' ? switchTab('sets', 'pack:own') : switchTab(forPuzzle, 'library:own');
      if (what === 'change') { if (await change(s)) await again(); return; }
      if (what === 'name') { const name = await askName(s.name); if (name) { await put('/api/own-sets', { ...s, name: cut(name, 60) }); await again(); } return; }
      if (what === 'delete' && await ask({ title: 'Delete this set?', body: `<span data-raw>${esc(s.name)}</span><br>The cases and what you know of them stay.`, actions: [{ label: 'Delete', value: true, kind: 'danger' }, { label: 'Keep it', value: null }] })) { await api(`/api/own-sets/${s.id}`, { method: 'DELETE' }); await again(); }
    } catch (err) { toast(err.message); }
  };
}
