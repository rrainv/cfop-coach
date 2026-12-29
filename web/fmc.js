// Fewest moves: lessons, attempts with a draft the app follows line by line, and what else a scramble had.
import { $, esc, api, post, put, S, cancelTimers, head, toast } from './core.js';
import { LESSONS } from './fmc-text.js';
import { mountPlayer } from './cube3d.js';
import { netSvg } from './tools.js';
import { ask } from './dialog.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { nextLesson, mountStart } from './events.js';
import { renderLevels } from './levels.js';
import { EO_SIDES, undo, movesOf, mono, startsHtml, showChain, insertionsHtml, lookBack, plays } from './fmc-show.js';
import { fmcData } from './fmc-data.js';
import { renderFmcLib } from './fmc-lib.js';
import { fmcPlan } from './fmc-plan.js';
import { renderFmcPractice } from './fmc-practice.js';
import { renderFinder } from './fmc-finder.js';
import { doneBox, isDone, partsHtml, textHtml } from './lesson-parts.js';

const HOUR = 3600e3, WARN = 3300e3;
const go = (arg = '') => switchTab('fmc', arg);
const back = (label = 'All lessons') => `<button id="fback">${label}</button>`;
const opened = () => (store.getItem('fmcOpened') || '').split(',').filter(Boolean);
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const took = ms => ms < 60e3 ? 'under a minute' : `${Math.round(ms / 60e3)} min`;

/** Which entry of the menu a page belongs to. */
export const fmcSub = (arg = '') => /^(attempt|result)/.test(arg) ? 'attempts' : arg.startsWith('practice') ? 'practice' : ['library', 'plan', 'levels', 'finder'].includes(arg) ? arg : 'lessons';
export function renderFmc(arg = '') {
  cancelTimers(); $('#view').onclick = null; $('#main').scrollTop = 0;
  const lesson = arg.startsWith('lesson:') && LESSONS.find(l => l.id === arg.slice(7));
  if (lesson) return renderLesson(lesson);
  if (arg === 'levels') return renderLevels('fmc');
  if (['library', 'plan', 'finder'].includes(arg) || arg.startsWith('practice')) return renderCases(arg);
  if (arg === 'attempt') return renderAttempt();
  if (arg.startsWith('result:')) return renderResult(+arg.slice(7));
  return arg === 'attempts' ? renderHome() : renderLessons();
}

// ---- library, plan, practice and finder: the pages that need the cases
async function renderCases(arg) {
  const gen = S.gen; $('#view').innerHTML = `<div class="page"><p class="muted">Loading</p></div>`; await fmcData(); if (gen !== S.gen) return;
  if (arg === 'plan') return fmcPlan();
  const [title, draw] = { library: ['Fewest moves library', renderFmcLib], finder: ['Fewest moves finder', renderFinder] }[arg] || ['Fewest moves practice', host => renderFmcPractice(host, arg.split(':')[1])];
  $('#view').innerHTML = `<div class="page">${head(title)}<div id="fmc"></div></div>`; draw($('#fmc'));
}

// ---- the lessons, in order
function renderLessons() {
  const next = nextLesson('fmc', LESSONS, id => opened().includes(id)); let level = '';
  $('#view').innerHTML = `<div class="page">${head('Fewest moves: lessons')}<p>One scramble, and the shortest solution you can find. No finger speed needed, only ideas.</p><div id="fstart"></div>
    ${LESSONS.map(l => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${l === next ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${LESSONS.indexOf(l) + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${isDone('fmc', l.id) ? 'Done' : opened().includes(l.id) ? 'Opened' : l === next ? 'Up next' : ''}</span></button>`).join('')}</div>`;
  mountStart($('#fstart'), 'fmc', () => go('lessons'));
  $('#view').onclick = e => { const to = e.target.closest('[data-go]'); if (to) go(to.dataset.go); };
}

// ---- the way in
async function renderHome() {
  const gen = S.gen, [now, r] = await Promise.all([api('/api/fmc/current'), api('/api/fmc/attempts')]);
  if (gen !== S.gen) return;
  $('#view').innerHTML = `<div class="page">${head('Fewest moves: attempts')}
    <p>One scramble, and the shortest solution you can find. No finger speed needed, only ideas.</p>
    ${now.scramble ? `<div class="panel along"><div><b>You are in the middle of an attempt</b><p class="muted">${now.clock ? `<span id="fleft"></span>` : 'Without the clock.'} Your draft is kept.</p></div><button class="primary" data-go="attempt">Carry on</button></div>`
    : `<div class="choices"><button class="choice" data-start="0"><b>Take your time</b><span class="muted">No clock. The app tells you what every line of your draft has done, and helps when you ask.</span></button>
      <button class="choice" data-start="1"><b>As in a competition</b><span class="muted">60 minutes. No help until you hand in.</span></button></div>`}
    ${r.attempts.length ? `<h2>Your attempts</h2><p>${[['Best', r.best], ['Mean of your last three', r.mean], ['Best mean of three', r.best_mean]].filter(x => x[1] !== null).map(([t, n]) => `<span class="ffact">${t} <b>${n}</b></span>`).join('') || '<span class="muted">A result appears here once a solution works.</span>'}</p>
      <div class="wide"><table class="table fhist"><tr><th>Result</th><th>Date</th><th>Time</th><th>Solution</th></tr>${r.attempts.map(a => `<tr data-go="result:${a.id}" tabindex="0"><td><b>${a.moves ?? 'DNF'}</b></td><td class="muted">${new Date(a.ts).toLocaleDateString()}</td><td class="muted">${a.clock ? took(a.time_ms) : 'no clock'}</td><td class="alg">${esc(a.solution) || '<span class="muted">None</span>'}</td></tr>`).join('')}</table></div>` : ''}</div>`;
  if (now.clock) { const show = () => { const left = HOUR - (Date.now() - now.started); if ($('#fleft')) $('#fleft').textContent = left > 0 ? `${clock(left)} left.` : 'The hour is over.'; }; show(); every(show); }
  $('#view').onclick = async e => {
    const to = e.target.closest('[data-go]'), start = e.target.closest('[data-start]');
    if (to) return go(to.dataset.go);
    if (!start) return;
    $('#view').querySelectorAll('[data-start]').forEach(b => { b.disabled = true; }); start.querySelector('.muted').textContent = 'Making a scramble';
    try {
      const { scramble } = await api('/api/fmc/scramble');
      await put('/api/fmc/current', { scramble, draft: '', solution: '', clock: start.dataset.start === '1', started: Date.now() });
      if (gen === S.gen) go('attempt');
    } catch (err) { if (gen === S.gen) { renderHome(); toast(`That did not work: ${err.message}`); } }
  };
  $('#view').onkeydown = e => { const row = e.key === 'Enter' && e.target.closest('tr[data-go]'); if (row) go(row.dataset.go); };
}
/** Runs until you leave the page, also while the window is in the background. */
const every = fn => { const t = setInterval(fn, 500); S.scope.signal.addEventListener('abort', () => clearInterval(t)); };

// ---- one lesson
function renderLesson(l) {
  const next = LESSONS[LESSONS.indexOf(l) + 1];
  if (!opened().includes(l.id)) store.setItem('fmcOpened', [...opened(), l.id].join(','));
  $('#view').innerHTML = `<div class="page rlesson">${head(`${LESSONS.indexOf(l) + 1}. ${esc(l.title)}`, back())}${textHtml(l.text)}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div></section>`).join('')}
    ${l.tail ? `<p>${esc(l.tail)}</p>` : ''}${l.note ? `<p class="muted">${esc(l.note)} <a href="https://www.worldcubeassociation.org/regulations/" target="_blank" rel="noreferrer">WCA regulations</a></p>` : ''}
    ${partsHtml(l)}
    <p class="row rfoot">${doneBox('fmc', l.id)}${l.practice ? `<button data-go="practice:${l.practice}">Practise this</button>` : '<button data-go="attempts">Try it on a scramble</button>'}<span class="grow"></span>${next ? `<button class="primary" data-go="lesson:${next.id}">Next: ${LESSONS.indexOf(next) + 1}. ${esc(next.title)}</button>` : ''}</p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case]; mountPlayer(el, { setup: `z2 ${c.setup}`, alg: c.alg, size: 210 }); });
  $('#fback').onclick = () => go('lessons');
  $('#view').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
}

// ---- an attempt
/** What a line of the draft has done, in words. */
function told(x) {
  if (x.solved) return '<b>Solved</b>';
  if (x.left) return [x.best && `<b>${esc(x.best)}</b>`, esc(x.left)].filter(Boolean).join('. ');
  const good = Object.keys(EO_SIDES).filter(a => x.eo[a] === 0).map(a => EO_SIDES[a]);
  const out = [x.best && `<b>${esc(x.best)}</b>`, x.htr ? '<b>Half turns are enough now</b>' : x.dr.length ? `<b>Domino reduction</b> to ${x.dr.map(a => EO_SIDES[a]).join(', ')}` : good.length ? `All edges good for ${good.join(', ')}` : ''];
  if (!x.htr && !x.dr.length && !good.length) out.push(`<span class="muted">Bad edges: ${Object.entries(EO_SIDES).map(([a, t]) => `${x.eo[a]} for ${t}`).join(', ')}</span>`);
  return out.filter(Boolean).join('. ');
}

async function renderAttempt() {
  const gen = S.gen, now = await api('/api/fmc/current');
  if (gen !== S.gen) return;
  if (!now.scramble) return go('attempts');
  let inverse = false, reply = null, line = 0, asked = 0, dirty = 0, over = false, done = false;
  $('#view').innerHTML = `<div class="page fmc">${head(now.clock ? '<span id="fclock" role="timer"></span>' : 'Your attempt', back('Attempts'))}
    <div class="panel fscr"><div class="row"><b id="fside"></b><span class="grow"></span><button class="sm" id="fflip"></button></div><div class="scrline" id="fscr"></div></div>
    <div class="fwork"><div>
        <label class="fl" for="fdraft">Draft <span class="muted">One step per line. Moves for the inverse scramble go in brackets, and anything after // is a note.</span></label>
        <textarea id="fdraft" class="alg" rows="9" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="D' R B'  // block"></textarea>
        <ol id="flines" class="flines"></ol></div>
      <figure><div id="fcube"></div><div id="fnet"></div><figcaption class="muted" id="fcap"></figcaption></figure></div>
    <label class="fl" for="fsol">Your solution</label>
    <textarea id="fsol" class="alg" rows="2" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
    <p id="fsay" class="muted" aria-live="polite"></p>
    <p class="row"><button class="primary" id="fdone">Hand in</button><button id="ftake">Copy from the draft</button><span class="grow"></span><button class="ghost" id="fquit">Stop this attempt</button></p>
    ${now.clock ? '' : `<section class="gstep"><h2>Stuck?</h2><div class="row"><button data-help="start">Show short ways to start</button><button data-help="insert">Find insertions for the draft</button></div><div id="fhelp"></div></section>`}</div>`;
  const draft = $('#fdraft'), sol = $('#fsol'); draft.value = now.draft || ''; sol.value = now.solution || '';

  // keeping: a moment after the last key, and always when you leave
  const keep = () => { clearTimeout(dirty); dirty = 0; if (done) return; Object.assign(now, { draft: draft.value, solution: sol.value }); return put('/api/fmc/current', now).catch(() => {}); };
  const later = () => { clearTimeout(dirty); dirty = setTimeout(keep, 500); };
  S.scope.signal.addEventListener('abort', () => { if (dirty) keep(); });

  const scr = () => {
    $('#fside').textContent = inverse ? 'Inverse scramble' : 'Scramble'; $('#fflip').textContent = inverse ? 'Show the scramble' : 'Show the inverse';
    $('#fscr').textContent = inverse ? undo(now.scramble) : now.scramble;
  };
  let shown = null;
  const picture = () => {
    const rows = reply?.lines || []; let i = Math.min(line, rows.length - 1);
    while (i >= 0 && (rows[i].empty || rows[i].error)) i--;
    const cube = i >= 0 ? rows[i].cube : now.scramble, moves = `z2 ${inverse ? undo(cube) : cube}`.trim();
    $('#fcap').textContent = `${inverse ? 'The inverse side' : 'The cube'} ${i >= 0 ? `after line ${i + 1}` : 'after the scramble'}. White on top, green in front.`;
    $('#flines').querySelectorAll('li').forEach(li => li.classList.toggle('now', +li.dataset.i === i));
    if (moves === shown) return; shown = moves;
    mountPlayer($('#fcube'), { setup: moves, alg: '', bare: true, size: 190 });
    const mine = moves; api(`/api/tools/draw?top=Y&scramble=${encodeURIComponent(moves)}`).then(net => { if (mine === shown && $('#fnet')) $('#fnet').innerHTML = netSvg(net, 200); }).catch(() => {});
  };
  const lines = () => {
    $('#flines').innerHTML = (reply?.lines || []).map((x, i) => x.empty ? '' : `<li data-i="${i}"><span class="muted">${i + 1}</span>${x.error ? `<span class="bad">${esc(x.error)}</span>`
      : `<b class="fn">${x.total}</b><span>${now.clock ? '' : told(x)}${x.note ? `<span class="muted fnote">${esc(x.note)}</span>` : ''}</span>`}</li>`).join('');
    $('#ftake').disabled = !reply?.moves;
  };
  const read = async () => {
    const n = ++asked;
    try { const r = await post('/api/fmc/draft', { scramble: now.scramble, draft: draft.value }); if (gen !== S.gen || n !== asked) return; reply = r; lines(); picture(); } catch { /* the connection has its own notice */ }
  };
  let checks = 0, verdict = null;
  const check = async () => {
    const n = ++checks, text = sol.value.trim();
    if (!text) { verdict = null; $('#fsay').textContent = over ? 'No solution was written down.' : 'Write it out in one line, or copy it from your draft.'; return null; }
    const r = await post('/api/fmc/check', { scramble: now.scramble, solution: text });
    if (gen !== S.gen || n !== checks) return r;
    verdict = r;
    $('#fsay').innerHTML = `${r.ok ? `<b>${movesOf(r.moves)}. It solves the cube.</b>` : esc(r.why)}${r.shorter ? ` Some turns cancel: ${mono(r.shorter.solution)} has ${r.shorter.moves}.` : ''}${r.warning ? ` ${esc(r.warning)}` : ''}`;
    return r;
  };
  let wait = 0, waitSol = 0;
  draft.oninput = () => { later(); clearTimeout(wait); wait = setTimeout(read, 180); where(); };
  sol.oninput = () => { later(); clearTimeout(waitSol); waitSol = setTimeout(() => check().catch(() => {}), 250); };
  const where = () => { const at = draft.value.slice(0, draft.selectionStart).split('\n').length - 1; if (at !== line) { line = at; picture(); } };
  draft.onkeyup = draft.onclick = where;
  $('#flines').onclick = e => { const li = e.target.closest('li'); if (li) { line = +li.dataset.i; picture(); } };
  $('#fflip').onclick = () => { inverse = !inverse; scr(); picture(); };
  $('#ftake').onclick = async () => { await read(); if (gen !== S.gen || !reply?.solution) return; sol.value = reply.solution; later(); check().catch(() => {}); };
  $('#fback').onclick = () => go('attempts');

  const finish = async (solution) => {
    done = true; clearTimeout(dirty); dirty = 0;
    const spent = Date.now() - now.started;
    try {
      const r = await post('/api/fmc/attempts', { scramble: now.scramble, solution, draft: draft.value, time_ms: now.clock ? Math.min(spent, HOUR) : spent, clock: now.clock });
      await put('/api/fmc/current', {});
      if (gen === S.gen) go(`result:${r.id}`);
    } catch (e) { done = false; if (gen === S.gen) toast(`That did not work: ${e.message}`); }
  };
  $('#fdone').onclick = async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const r = await check(); if (gen !== S.gen) return;
      if (!r?.ok && !over) {
        const yes = await ask({ title: r ? 'This does not solve the cube' : 'There is no solution yet', body: `${r ? esc(r.why) : 'Write it down first.'} Handed in like this, the attempt does not count.`, actions: [{ label: 'Keep working', value: null, kind: 'primary' }, { label: 'Hand in anyway', value: true }] });
        if (!yes || gen !== S.gen) return;
      }
      await finish(sol.value.trim());
    } catch (err) { if (gen === S.gen) toast(`That did not work: ${err.message}`); } finally { b.disabled = false; }
  };
  $('#fquit').onclick = async () => {
    const what = await ask({ title: 'Stop this attempt?', body: 'You can keep it as an attempt without a result and see what the scramble had, or throw it away.', actions: [{ label: 'Keep working', value: null, kind: 'primary' }, { label: 'Stop and look', value: 'keep' }, { label: 'Throw it away', value: 'drop' }] });
    if (!what || gen !== S.gen) return;
    if (what === 'keep') return finish('');
    done = true; clearTimeout(dirty); dirty = 0; await put('/api/fmc/current', {}); if (gen === S.gen) go('attempts');
  };
  if (now.clock) {
    const tick = () => {
      const left = HOUR - (Date.now() - now.started), el = $('#fclock'); if (!el) return;
      el.textContent = left > 0 ? clock(left) : 'Time is up'; el.classList.toggle('late', left <= HOUR - WARN);
      if (left <= HOUR - WARN && left > HOUR - WARN - 1500) toast('5 minutes left');
      if (left <= 0 && !over) { over = true; draft.readOnly = sol.readOnly = true; $('#ftake').disabled = true; $('#ftake').hidden = true; $('#fdone').textContent = 'Hand in what is written'; if (!sol.value.trim()) $('#fsay').textContent = 'No solution was written down.'; if (dirty) keep(); }
    };
    tick(); every(tick);
  } else {
    $('#view').onclick = async e => {
      const b = e.target.closest('[data-help]'); if (!b) return;
      const box = $('#fhelp'); box.innerHTML = '<p class="muted">Looking. The first time takes a few seconds.</p>';
      try {
        if (b.dataset.help === 'start') { const r = await post('/api/fmc/review', { scramble: now.scramble }); if (gen === S.gen) box.innerHTML = startsHtml(r); }
        else { await read(); const html = await insertionsHtml(now.scramble, draft.value); if (gen === S.gen) { box.innerHTML = html || '<p>Get your draft to six unsolved pieces or fewer first. Three corners is the best end.</p>'; plays(box, now.scramble); } }
      } catch (err) { if (gen === S.gen) box.innerHTML = `<p class="muted">That did not work: ${esc(err.message)}</p>`; }
    };
  }
  scr(); picture(); if (draft.value.trim()) read(); else lines(); check().catch(() => {});
}

// ---- what else there was
async function renderResult(id) {
  const gen = S.gen, { attempts, best } = await api('/api/fmc/attempts'), a = attempts.find(x => x.id === id);
  if (gen !== S.gen) return;
  if (!a) return go('attempts');
  $('#view').innerHTML = `<div class="page">${head(a.moves === null ? 'No result' : movesOf(a.moves), back('Attempts'))}
    <p class="muted">${new Date(a.ts).toLocaleDateString()}, ${a.clock ? took(a.time_ms) : 'without the clock'}.${a.moves !== null && a.moves === best && attempts.length > 1 ? ' Your shortest so far.' : ''}</p>
    <p>Scramble: ${mono(a.scramble)}</p>
    ${a.solution ? `<div class="panel" id="fmine"></div>` : ''}<p id="fnote"></p>
    ${a.draft.trim() ? `<details><summary>Your draft</summary><pre class="alg">${esc(a.draft)}</pre></details>` : ''}
    <div id="fsteps"></div><div id="fins"></div><div id="frev"><h2>What else was there</h2><p class="muted">Looking. The first time takes a few seconds.</p></div>
    <p class="row rfoot"><button class="primary" id="fagain">Back to fewest moves</button><span class="grow"></span><button class="ghost" id="fdel">Delete this attempt</button></p></div>`;
  $('#fback').onclick = $('#fagain').onclick = () => go('attempts');
  $('#fdel').onclick = async () => {
    if (!await ask({ title: 'Delete this attempt?', body: 'It disappears from your results.', actions: [{ label: 'Delete', value: true }, { label: 'Keep it', value: null, kind: 'primary' }] })) return;
    await api(`/api/solves/${id}`, { method: 'DELETE' }); if (gen === S.gen) go('attempts');
  };
  if (a.solution) {
    const r = await post('/api/fmc/check', { scramble: a.scramble, solution: a.solution }); if (gen !== S.gen) return;
    if (r.moves) mountPlayer($('#fmine'), { setup: `z2 ${a.scramble}`, alg: a.solution, size: 210 }); else $('#fmine').innerHTML = mono(a.solution);
    $('#fnote').innerHTML = [r.ok ? '' : esc(r.why), r.shorter ? `Some turns cancel: ${mono(r.shorter.solution)} has ${r.shorter.moves}.` : '', r.warning ? esc(r.warning) : ''].filter(Boolean).join(' ');
  }
  const failed = '<p class="muted">That did not work. Open this attempt again to retry.</p>';
  if (a.draft.trim()) try { const html = await insertionsHtml(a.scramble, a.draft); if (gen !== S.gen) return; if (html) { $('#fins').innerHTML = `<h2>Insertions into your draft</h2>${html}`; plays($('#fins'), a.scramble); } } catch { if (gen === S.gen) $('#fins').innerHTML = failed; }
  let r; try { r = await post('/api/fmc/review', { scramble: a.scramble }); } catch { if (gen === S.gen) $('#frev').innerHTML = `<h2>What else was there</h2>${failed}`; return; }
  if (gen !== S.gen) return;
  $('#frev').innerHTML = `<h2>What else was there</h2><p>The app looked for short starts on both sides. Pick one and see where it takes you.</p>${startsHtml(r)}<div id="fchain"></div>`;
  showChain($('#fchain'), a.scramble, r.chain);
  if (a.draft.trim() || a.solution) await lookBack($('#fsteps'), a, r.chain, () => gen === S.gen).catch(() => { if (gen === S.gen) $('#fsteps').innerHTML = `<h2>Your steps</h2>${failed}`; });
}
