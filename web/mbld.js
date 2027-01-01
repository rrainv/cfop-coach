// Multi-blind: attempt, lessons, study plan, practice and results.
import { COURSE } from './mbld-course.js';
import { courseLesson, courseList, coursePage } from './course.js';
import { mbldSub } from './subs.js';
import { store } from './store.js';
import { $, esc, api, post, S, cancelTimers, head } from './core.js';
import { switchTab, markTab } from './app.js';
import { bldContext } from './bld.js';
import { clockFor, leaveClock, verdict } from './bld-recall.js';
import { showMemo } from './bld-suggest.js';
import { netSvg } from './tools.js';
import { planOf } from './event-plan.js';
import { STARTS } from './events.js';
import { LESSONS } from './mbld-text.js';
import { mountAttempt, clockText, scoreText } from './mbld-attempt.js';
import { nextCount, perCube, weakPart } from './mbld-rules.js';
import { mountPlaces } from './mbld-places.js';
import { judged } from './judged.js';
import { doneBox, partsHtml } from './lesson-parts.js';
import { addDepth, depthHtml, depthOf, learnLevel, rowsHtml, showDepth } from './lesson-depth.js';
import { BLIND } from './depth-bld-text.js';

addDepth(BLIND);

const TITLES = { attempt: 'attempt', lessons: 'lessons', plan: 'study plan', practice: 'practice', results: 'results' };

export async function renderMbld(arg = S.mbldSub || 'attempt') {
  const [page, more] = arg.split(':'), sub = mbldSub(arg);
  S.mbldSub = S.sub = sub; cancelTimers(); leaveClock(); $('#view').onclick = null; if (S.tab === 'mbld') markTab('mbld');
  if (sub === 'plan') return plan();
  $('#view').innerHTML = `<div class="page">${head('Multi-blind: ' + ({ checkup: 'check-up', stuck: 'stuck?' }[page] || TITLES[sub]))}<div id="mbody"></div></div>`;
  const body = $('#mbody');
  if (page === 'checkup' || page === 'stuck') return coursePage(body, COURSE, page);
  if (sub === 'lessons') return more ? lesson(body, more) : lessons(body);
  if (sub === 'practice') { if (MODES.some(([k]) => k === more)) store.setItem('mbldMode', more); return practice(body); }   // a lesson names its exercise
  if (sub === 'results') return results(body);
  return mountAttempt(body);
}

// ---- lessons
const opened = () => { try { return JSON.parse(store.getItem('mbldCourse') || '{}'); } catch { return {}; } };
function lessons(body) {
  const done = opened(); learnLevel('mbld');
  body.onclick = e => { const b = e.target.closest('[data-go]'); if (b?.dataset.go) switchTab('mbld', b.dataset.go); };
  return courseList(body, COURSE, id => !!done[id]);
}
function lesson(body, id) {
  const i = Math.max(0, LESSONS.findIndex(l => l.id === id)), l = LESSONS[i], next = LESSONS[i + 1];
  store.setItem('mbldCourse', JSON.stringify({ ...opened(), [l.id]: true }));
  $('#main').scrollTop = 0;
  body.innerHTML = `<div class="rlesson"><h2>${i + 1}. ${esc(l.title)}</h2>${depthHtml(`mbld:${l.id}`, rowsHtml(l.text, depthOf(`mbld:${l.id}`).figs))}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('mbld', l.id)}<button data-all>All lessons</button><span class="grow"></span><button class="primary" data-next>${next ? `Next: ${esc(next.title)}` : 'Try an attempt'}</button></p></div>`;
  body.onclick = e => { const b = e.target.closest('[data-go]'); if (b?.dataset.go) switchTab('mbld', b.dataset.go); };   // an exercise button has an empty data-go
  body.querySelector('[data-all]').onclick = () => switchTab('mbld', 'lessons');
  body.querySelector('[data-next]').onclick = () => switchTab('mbld', next ? `lesson:${next.id}` : 'attempt');
  showDepth(body); learnLevel('mbld');
  return courseLesson(COURSE, l);
}

// ---- study plan: each "case" is a goal, known once your results show it
const GOALS = [
  { id: 'recall-2', n: 2, name: 'Recall two cubes', about: 'All letters of two cubes come back in Practice.' },
  ...[2, 3, 4, 5, 6, 8, 10].flatMap(n => [
    { id: `try-${n}`, n, name: `An attempt with ${n} cubes`, about: 'A result that is not a DNF.' },
    { id: `clean-${n}`, n, name: `All ${n} of ${n} solved`, about: 'Every cube solved inside the limit.' }]),
];
const STAGES = [['two', 'Two cubes', 'Keep two cubes apart.', [2], 'two'], ['three', 'Three and four cubes', 'Places in a route start to matter.', [3, 4], 'places'],
  ['six', 'Five and six cubes', 'Reviewing decides the result.', [5, 6], 'review'], ['long', 'Eight cubes and more', 'Long attempts inside one hour.', [8, 10], 'count']];
async function plan() {
  const gen = S.gen; let list = [];
  try { list = (await api('/api/mbld/results')).results; } catch { /* the plan still shows */ }
  if (gen !== S.gen) return;
  const goal = id => GOALS.find(g => g.id === id);
  const known = id => {
    const g = goal(id);
    if (id === 'recall-2') return store.getItem('mbldRecall') === '1' || list.some(r => !r.dnf);
    return list.some(r => !r.dnf && (id.startsWith('clean') ? r.solved === r.attempted && r.attempted >= g.n : r.attempted >= g.n));
  };
  const started = id => !known(id) && id.startsWith('clean') && list.some(r => r.attempted === goal(id).n);
  const go = id => { if (id === 'recall-2') return switchTab('mbld', 'practice'); store.setItem('mbldCount', goal(id).n); switchTab('mbld', 'attempt'); };
  planOf({ event: 'mbld', title: 'Multi-blind study plan', key: 'mbldPlan',
    stages: () => STAGES.map(([id, name, about, ns, l]) => ({ id, name, about, lesson: l, cases: GOALS.filter(g => ns.includes(g.n)).map(g => g.id) })),
    state: id => ({ status: known(id) ? 'mastered' : started(id) ? 'learning' : 'unseen' }), due: () => false, known, name: id => goal(id).name,
    row: id => `<b class="mgoal">${esc(goal(id).name)}</b><span class="body muted">${esc(goal(id).about)}</span>`,
    open: id => go(id), practise: ids => go(ids[0]), touched: () => !STARTS.mbld || list.length > 0,
    first: { title: 'How it works', count: LESSONS.length, about: 'Words, places, reviewing and the rules.', lesson: LESSONS[0].id } }).render();
}

// ---- practice
export const MODES = [['recall', 'Recall several cubes'], ['memo', 'Memo only'], ['delayed', 'Delayed recall'], ['whole', 'Whole attempt'], ['places', 'My routes']];
function practice(body) {
  const mode = store.getItem('mbldMode') || 'recall';
  body.innerHTML = `<div class="seg" id="mmode" style="margin-bottom:16px">${MODES.map(([k, l]) => `<button data-v="${k}" class="${k === mode ? 'on' : ''}">${l}</button>`).join('')}</div><div id="mex"></div>`;
  $('#mmode').onclick = e => { const v = e.target.dataset.v; if (v && v !== mode) { store.setItem('mbldMode', v); renderMbld('practice'); } };
  const el = $('#mex');
  if (mode === 'whole') { el.innerHTML = '<div class="panel center"><p>The whole attempt, with the clock and the marking. It counts in your results.</p><button class="primary">Open the attempt</button></div>'; el.querySelector('button').onclick = () => switchTab('mbld', 'attempt'); return; }
  if (mode === 'places') return mountPlaces(el);
  exercise(el, mode);
}
const THINGS = { edge: 'Edges', corner: 'Corners' };
/** `fixed`: as a round of a lesson, with this many cubes and "Next" at the end. */
export function exercise(el, mode, fixed = 0) {
  const gen = S.gen, live = () => gen === S.gen && el.isConnected, q = s => el.querySelector(s);
  const delayed = mode === 'delayed', memoOnly = mode === 'memo';
  const frame = html => { el.innerHTML = `<div class="panel center recall">${html}</div>`; };
  const fail = e => { frame(`<p class="bad">${esc(e.message)}</p><button>Try again</button>`); q('button').onclick = setup; };
  function setup() {
    leaveClock();
    const n = store.getItem('mbldSets') || '2';
    const cubes = fixed ? `<span class="muted">${fixed} cubes</span>` : `<label>Cubes <select data-n>${[2, 3, 4, 5, 6, 8].map(k => `<option ${String(k) === n ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`;
    frame(`<p>${memoOnly ? 'Memorise real scrambles, then write every cube down. No turning.' : delayed ? 'Memorise your letters, then other letters. After that, write the first ones down.' : 'Memorise the letters of several cubes, then write them all down.'}</p>
      <p class="row center">${cubes}<button class="primary" data-go>Start</button></p>`);
    q('[data-go]').onclick = e => { e.target.disabled = true; const k = fixed || +q('[data-n]').value; if (!fixed) store.setItem('mbldSets', k); load(k).catch(e => live() && fail(e)); };
  }
  const letters = async () => (await api('/api/bld/recall?size=whole')).parts.filter(p => p.pairs.length);
  async function load(n) {
    const each = Array.from({ length: n });
    if (memoOnly) {
      const ctx = await bldContext();
      const cubes = await Promise.all(each.map(async () => { const sc = (await api('/api/bld/scramble')).scramble; return { sc, net: await api(`/api/tools/draw?scramble=${encodeURIComponent(sc)}&top=BLD`) }; }));
      if (live()) show(cubes, null, ctx);
    } else {
      const cubes = await Promise.all(each.map(async () => ({ parts: await letters() }))), other = delayed ? await Promise.all(each.map(async () => ({ parts: await letters() }))) : null;
      if (live()) show(cubes, other);
    }
  }
  function show(cubes, other, ctx) {
    let at = 0, list = cubes, spent = 0;
    const page = () => {
      const c = list[at], last = list.length - 1;
      frame(`<div class="rclock">0.00</div><h3>${list === other ? 'Other letters. ' : ''}Cube ${at + 1} of ${list.length}</h3>${ctx ? `<div class="scr alg">${esc(c.sc)}</div><div class="bnet">${netSvg(c.net, 330)}</div>` : c.parts.map(p => `<p class="muted">${THINGS[p.kind]}</p><div class="memo" data-part="${p.kind}"></div>`).join('')}
        <p class="row center"><button data-back ${at ? '' : 'disabled'}>Back</button><button data-fwd ${at < last ? '' : 'disabled'}>Next</button></p><p><button class="primary" data-hide>${list === cubes && other ? 'I have them, show the other letters' : 'Hide and write them down'}</button></p>`);
      if (!ctx) c.parts.forEach(p => showMemo(q(`[data-part=${p.kind}]`), p.pairs.join('')));
      const t0 = performance.now(), stop = clockFor(q('.rclock'), () => hidden(performance.now() - t0));
      const move = d => { spent += performance.now() - t0; leaveClock(); at += d; page(); };
      q('[data-back]').onclick = () => move(-1); q('[data-fwd]').onclick = () => move(1); q('[data-hide]').onclick = stop;
    };
    const hidden = ms => { spent += ms; if (list === cubes && other) { list = other; at = 0; page(); } else recall(); };
    const recall = () => {
      frame(`<p>Write every cube down, edges first. Leave a line empty if it is gone.</p>${cubes.map((c, i) => `<h3>Cube ${i + 1}</h3><div class="rlines">${['edge', 'corner'].map(k => `<label>${THINGS[k]} <input class="alg" data-i="${i}" data-kind="${k}" autocomplete="off" spellcheck="false"></label>`).join('')}</div>`).join('')}<p><button class="primary" data-check>Check</button></p>`);
      const inputs = [...el.querySelectorAll('input[data-i]')];
      inputs.forEach((x, n) => x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); inputs[n + 1] ? inputs[n + 1].focus() : check(); } });
      q('[data-check]').onclick = check; inputs[0].focus();
      async function check() {
        const b = q('[data-check]'); if (b.disabled) return; b.disabled = true;
        const typed = (i, k) => inputs.find(x => +x.dataset.i === i && x.dataset.kind === k).value.toUpperCase().replace(/[^A-Z]/g, '');
        try {
          const out = await Promise.all(cubes.map(async (c, i) => {
            if (ctx) return Promise.all(['edge', 'corner'].map(async kind => ({ kind, ...verdict(ctx, { kind, r: await post('/api/bld/trace', { scramble: c.sc, kind, letters: typed(i, kind) }) }) })));
            return Promise.all(c.parts.map(async p => {
              const res = await post('/api/bld/recall', { want: p.pairs, got: typed(i, p.kind).match(/.{1,2}/g) || [] }), right = res.filter(x => x.status === 'right').length;
              return { kind: p.kind, ok: right === res.length, text: right === res.length ? 'everything came back.' : `${right} of ${res.length} pairs. It was ${p.pairs.join(' ')}.` };
            }));
          }));
          if (!live()) return;
          const whole = out.filter(parts => parts.every(p => p.ok)).length, clean = whole === cubes.length;
          if (clean && cubes.length >= 2 && !ctx) store.setItem('mbldRecall', '1');
          frame(`<h3 class="${clean ? 'good' : ''}">${whole} of ${cubes.length} cubes without a mistake</h3><p class="muted">You looked for ${clockText(spent)}.</p>${out.map((parts, i) => parts.map(p => `<p class="${p.ok ? 'good' : 'bad'}">Cube ${i + 1}, ${THINGS[p.kind].toLowerCase()}: ${esc(p.text)}</p>`).join('')).join('')}${fixed ? '<button class="primary" data-next>Next</button>' : '<button class="primary" data-again>Again</button>'}`);
          judged(el, clean);
          if (!fixed) q('[data-again]').onclick = setup;
        } catch (e) { b.disabled = false; fail(e); }
      }
    };
    page();
  }
  setup();
}

// ---- results
async function results(body) {
  const gen = S.gen; body.innerHTML = '<p class="muted center">Loading…</p>';
  let r;
  try { r = await api('/api/mbld/results'); } catch (e) { if (gen === S.gen) body.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
  if (gen !== S.gen) return;
  if (!r.results.length) { body.innerHTML = '<div class="panel center"><p>No attempts yet.</p><button class="primary">Start an attempt</button></div>'; body.querySelector('button').onclick = () => switchTab('mbld', 'attempt'); return; }
  const best = r.results.find(x => x.id === r.best), each = perCube(r.results.slice(0, 5)), notes = [nextCount(r.results)?.text, weakPart(r.results)?.text, each && `In your last ${r.results.length > 1 ? `${Math.min(5, r.results.length)} attempts` : 'attempt'} a cube took ${clockText(each.memo)} to memorise, with its reviews, and ${clockText(each.exec)} to solve.`].filter(Boolean);
  const cubes = x => `<tr data-cubes="${x.id}" hidden><td colspan="5"><div class="tablebox"><table class="table"><tr><th>Cube</th><th>Memo</th><th>Solving</th><th>Result</th></tr>${x.cubes.map((c, i) => `<tr><td>${i + 1}</td><td>${clockText(c.memo_ms || 0)}</td><td>${clockText(c.exec_ms || 0)}</td><td class="${c.ok ? '' : 'bad'}">${c.ok ? c.plus2 ? 'Solved, +2' : 'Solved' : 'Not solved'}</td></tr>`).join('')}</table></div></td></tr>`;
  body.innerHTML = `${best ? `<p>Best result: <b>${scoreText(best)}</b>, ${best.points} points.</p>` : ''}${notes.map(t => `<p>${t}</p>`).join('')}<div class="tablebox"><table class="table mres"><tr><th>Date</th><th>Result</th><th>Points</th><th>Memo</th><th></th></tr>${r.results.map(x => `<tr><td>${esc((x.ts || '').slice(0, 10))}</td><td><b>${scoreText(x)}</b></td><td>${x.points}</td><td class="muted">${clockText(x.cubes.reduce((n, c) => n + (c.memo_ms || 0), 0))}</td><td><button class="ghost sm" data-see="${x.id}" aria-expanded="false">Cubes</button><button class="ghost sm" data-del="${x.id}">Delete</button></td></tr>${cubes(x)}`).join('')}</table></div>`;
  body.onclick = async e => {
    const see = e.target.closest('[data-see]');
    if (see) { const row = body.querySelector(`[data-cubes="${see.dataset.see}"]`); row.hidden = !row.hidden; see.setAttribute('aria-expanded', String(!row.hidden)); return; }
    const b = e.target.closest('[data-del]'); if (!b) return;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Click again to delete'; return; }
    await api('/api/solves/' + b.dataset.del, { method: 'DELETE' }); if (gen === S.gen) results(body);
  };
}
