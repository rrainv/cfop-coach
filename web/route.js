// From a mixed-up cube to CFOP: the lessons, practice for one step, and solving your own cube along with the app.
import { $, esc, api, post, put, S, cancelTimers, head, onViewKey, toast } from './core.js';
import { FIRST, THEN, LESSONS, SHEET } from './route-text.js';
import { NEUTRAL } from './neutral-text.js';
import { mountPlayer } from './cube3d.js';
import { STAGES, only } from './step-paint.js';
import { chunksHtml } from './cases.js';
import { openCase } from './modal.js';
import { mountOwnCube } from './own-cube.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { doneBox, introHtml, textHtml, partsHtml } from './lesson-parts.js';
import { loadTries, stateFor } from './skills.js';
import { dots, inShort } from './skill-rounds.js';
import { courseLesson } from './course.js';
import { COURSE } from './start-course.js';

const go = (tab, arg) => switchTab(tab, arg), route = (id = '') => go('lessons', id ? `route:${id}` : 'route');
export const ticked = () => (store.getItem('routeDone') || '').split(',').filter(Boolean);
/** Where the rounds of a lesson stand; null for a lesson without rounds. */
const roundsOf = l => COURSE.rounds[l.id] ? stateFor('333', { id: l.id, bar: COURSE.rounds[l.id].bar }) : null;
export const has = l => ticked().includes(l.id) || !!roundsOf(l)?.passed;
const upNext = () => LESSONS.find(l => !has(l));
const stateHtml = (l, next) => { const s = roundsOf(l); return s?.rounds ? `${s.passed && !s.isDue ? '' : dots(s)}<span>${inShort(s)}</span>` : ticked().includes(l.id) ? 'I can do this' : l === next ? 'Up next' : ''; };
const gentle = () => store.getItem('routeGentle') === '1';
const lessonOf = stage => FIRST.find(l => l.stage === stage);

/** The cube with its moves, and next to it how it has to look afterwards. */
function withAfter(el, setup, alg, { size = 230, below = false } = {}) {
  el.className = 'rboth'; el.innerHTML = '<div></div><figure><div></div><figcaption></figcaption></figure>';
  const [now, fig] = el.children;
  mountPlayer(now, { setup, alg, size }); mountPlayer(fig.firstChild, { setup: `${setup} ${alg}`, alg: '', bare: true, size: 150, below });
  fig.lastChild.textContent = below ? 'Afterwards, seen from below' : 'Afterwards';
}
const SIDE = { R: 'right side', L: 'left side', U: 'top', D: 'bottom', F: 'front', B: 'back' };
const WHOLE = { y: 'turn the whole cube so that the right side comes to the front', "y'": 'turn the whole cube so that the left side comes to the front', y2: 'turn the whole cube so that the back comes to the front' };
/** Moves in words, for people who have only just met the letters. */
const inWords = alg => alg === 'z2' ? 'z2: turn the whole cube over, like a wheel seen from the front. The front stays in front.' : alg.split(' ').map(m => `${m}: ${m[0] === 'y' ? WHOLE[m] : `the ${SIDE[m[0]]}, ${m[1] === '2' ? 'a half turn' : m[1] === "'" ? 'a quarter turn anticlockwise' : 'a quarter turn clockwise'}`}`).join('. ') + '. As if you were looking straight at that side.';
const goalPicture = (el, l, size) => mountPlayer(el, { setup: l.stage === 'cross' ? 'z2' : '', alg: '', bare: true, size, below: l.below, paint: only(l.stage) });

// the lessons that are not about one step of the first solve: what is finished on their picture
const SHOWS = [[/^cube$/, 'centres'], [/^(real-cross|cross-)/, 'cross'], [/^(pairs|f2l-|next-pair$)/, 'middle'], [/^two-look$/, 'top'], [/^(alone|full)$/, STAGES.at(-1)]];
const middlesOnly = list => list.map(([p, n, c]) => [p, n, p.filter(Boolean).length === 1 ? c : 'X']);
function thumb(el, l) {
  if (l.stage) return goalPicture(el, l, 64);
  const stage = SHOWS.find(([re]) => re.test(l.id))?.[1]; if (stage) mountPlayer(el, { setup: '', alg: '', bare: true, size: 64, paint: stage === 'centres' ? middlesOnly : only(stage) });
}

// ---- the way there
export function routeRow() {
  const l = upNext(), n = ticked().length;
  return `<button class="lesson-row plain bare next" data-guide="first-solve"><span class="t"><b>From your first solve to CFOP</b><span class="muted">Start with a mixed-up cube. No experience needed.</span></span>
    <span class="p muted">${l ? n ? `Next: ${esc(l.title)}` : '' : 'All ticked'}</span></button>`;
}
/** Rows for some of the lessons, for the Lessons page. */
export const routeRows = ids => ids.map((id, i) => { const l = [...LESSONS, ...NEUTRAL].find(x => x.id === id); return `<button class="lesson-row plain" data-route="${l.id}"><span class="n">${i + 1}</span><span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${stateHtml(l)}</span></button>`; }).join('');
export async function renderRoute(id) {
  cancelTimers(); $('#view').onclick = null; $('#main').scrollTop = 0;
  if (id === 'solve') return renderSolve();
  const l = [...LESSONS, ...NEUTRAL].find(x => x.id === id);
  if (l) return renderLesson(l);
  const gen = S.gen; await loadTries('333').catch(() => {}); if (gen !== S.gen) return;
  const next = upNext(), kept = saved();
  const rows = list => list.map(x => `<button class="lesson-row rrow${x === next ? ' next' : ''}" data-l="${x.id}"><span class="n">${LESSONS.indexOf(x) + 1}</span><span class="thumb" data-thumb="${x.id}"></span>
    <span class="t"><b>${esc(x.title)}</b><span class="muted">${esc(x.about)}</span></span><span class="p muted">${stateHtml(x, next)}</span></button>`).join('');
  $('#view').innerHTML = `<div class="page">${head('From your first solve to CFOP', '<button id="rback">All lessons</button>')}
    <p>First you learn to solve the cube with a few algs. Then you replace one part at a time with a faster one, so nothing you learn is wasted.</p>
    <div class="panel along"><div><b>Solve it together</b><p class="muted">Take a mixed-up cube and follow along. The app tells you what to look for and shows every move, and you check your cube against the picture.</p></div>
      <button class="ghost" data-atlas>No cube at hand? Solve one on the screen</button><button class="primary" data-l="solve">${kept ? 'Carry on with your solve' : 'Start solving'}</button></div>
    <h2>Your first solve</h2>${rows(FIRST)}
    <h2>From there to CFOP</h2><p class="muted">Take these in order, whenever you feel like more. You can solve the cube at every point on the way.</p>${rows(THEN)}</div>`;
  $('#view').querySelectorAll('[data-thumb]').forEach(el => thumb(el, LESSONS.find(x => x.id === el.dataset.thumb)));
  $('#rback').onclick = () => go('lessons');
  $('#view').onclick = e => { if (e.target.closest('[data-atlas]')) return open('atlas:first-solve'); const b = e.target.closest('[data-l]'); if (b) route(b.dataset.l); };
}

// ---- one lesson
const LINKS = { timer: ['timer', '3x3'], cross: ['cross'], f2l: ['f2l'], lessons: ['lessons'], plan: ['plan'], type: ['type'], thread: ['thread'], pll: ['pll'], round: ['round'], judging: ['judging'] };
/** Where a "Now do it" button leads: `guide:x`, `route:x`, `lesson:x` (an F2L group), `cross` or `cross:mode`, or a page of LINKS. */
export function open(to) {
  const [kind, arg] = to.split(':');
  if (kind === 'guide' || kind === 'route') return go('lessons', to);
  if (kind === 'atlas') return import('./guide-list.js').then(m => m.startLearning(arg));
  if (kind === 'lesson') return go('lessons', arg);
  if (kind === 'flash' || kind === 'lookalikes') return go(kind, to.slice(kind.length + 1));
  if (kind === 'anycolour') {
    store.setItem('crossPage', ''); store.setItem('crossCfg', JSON.stringify({ n: 4, plus1: false, ...JSON.parse(store.getItem('crossCfg') || '{}'), face: 'any' }));
    return go('cross');
  }
  if (kind === 'cross') {   // the Cross page keeps the mode that was last open, so say which
    store.setItem('crossPage', arg === 'plus1' ? '' : arg || '');
    if (arg === 'plus1') { const c = { n: 4, face: 'D', ...JSON.parse(store.getItem('crossCfg') || '{}'), plus1: true }; store.setItem('crossCfg', JSON.stringify({ ...c, face: c.face === 'best' ? 'D' : c.face })); }
    return go('cross');
  }
  return go(...LINKS[to]);
}
/** Only the centres, the cross and one pair, so the eye goes to the pieces the lesson is about. */
export const onlyPair = pair => stickers => {
  const pieces = {}; for (const [p, , c] of stickers) (pieces[p] ||= []).push(c);
  return stickers.map(s => { const cs = pieces[s[0]], rest = cs.filter(c => c !== 'W').sort().join('');
    return cs.length === 1 || (cs.length === 2 && cs.includes('W')) || rest === [...pair].sort().join('') ? s : [s[0], s[1], 'X']; });
};
function renderLesson(l) {
  const list = NEUTRAL.includes(l) ? NEUTRAL : LESSONS, next = list[list.indexOf(l) + 1];
  $('#view').innerHTML = `<div class="page rlesson">${head(`${list.indexOf(l) + 1}. ${esc(l.title)}`, `<button id="rback">${list === NEUTRAL ? 'All lessons' : 'The whole route'}</button>`)}
    ${l.goal ? `<div class="rtop"><div><p>${esc(l.about)}</p>${textHtml(l.text)}</div>
      <figure class="panel"><div id="rgoal"></div><figcaption><b>When this step is done</b><br>${esc(l.goal)}</figcaption></figure></div>` : introHtml({ ...l, text: [l.about, ...l.text] })}
    ${l.sheet ? sheet() : ''}
    ${(l.cases || []).map((c, i) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${i}"></div>${c.lib ? `<p class="row inlib" data-lib="${c.lib}"></p>` : ''}</section>`).join('')}
    ${partsHtml(l)}
    ${l.links ? `<p class="row">${l.links.map(([to, t]) => `<button data-to="${to}">${esc(t)}</button>`).join('')}</p>` : ''}
    <p class="row rfoot">${doneBox('333', l.id)}<span class="grow"></span>
      ${next ? `<button class="primary" id="rnext">Next: ${esc(next.title)}</button>` : ''}</p></div>`;
  if (l.goal) goalPicture($('#rgoal'), l, 170);
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = l.cases[+el.dataset.case], stage = l.stage || c.stage; mountPlayer(el, { ...c, size: 190, paint: c.keep ? onlyPair(c.keep) : stage ? only(stage) : s => s, below: false }); });
  $('#rback').onclick = () => list === NEUTRAL ? go('lessons') : route();
  if (next) $('#rnext').onclick = () => route(next.id);
  $('#view').querySelectorAll('[data-lib]').forEach(inLibrary);
  $('#view').onclick = e => { const b = e.target.closest('[data-to],[data-go]'), to = b?.dataset.to || b?.dataset.go; if (to) open(to); };
  return courseLesson(COURSE, l);
}
/** An alg of the first solve is a case of the library too. Only you say that you know it, and then the study plan leaves it out. */
function inLibrary(el) {
  const key = el.dataset.lib, [stage, id] = key.split(':'), name = `${stage.toUpperCase()} ${id}`, known = ['comfortable', 'mastered'].includes(S.user[key]?.status);
  el.innerHTML = `<span class="muted">In the library: ${name}</span><button class="ghost sm" data-open>Open the case</button>${known ? '<span class="muted">Marked as known</span>' : '<button class="ghost sm" data-know>I know this alg by heart</button>'}`;
  el.querySelector('[data-open]').onclick = () => openCase(stage, id);
  const b = el.querySelector('[data-know]'); if (b) b.onclick = async () => {
    b.disabled = true;
    try { S.user[key] = await put(`/api/state/${stage}/${id}`, { status: 'comfortable' }); inLibrary(el); el.querySelector('[data-open]').focus({ preventScroll: true }); } catch (e) { b.disabled = false; toast(e.message); }
  };
}
const sheet = () => `<div class="wide"><table class="table"><tr><th>Step</th><th>When</th><th>Moves</th></tr>${SHEET.map(([n, w, a, extra]) => `<tr><td>${esc(n)}</td><td class="muted">${esc(w)}${extra ? '. You can do without it' : ''}</td><td>${chunksHtml({ alg: a })}</td></tr>`).join('')}</table></div>`;


// ---- solving along. What is kept is only where the cube came from and how far you are; the steps are computed again.
const saved = () => { try { return JSON.parse(store.getItem('routeSolve') || 'null'); } catch { return null; } };
const keep = x => x ? store.setItem('routeSolve', JSON.stringify(x)) : store.removeItem('routeSolve');
async function renderSolve() {
  const kept = saved(); if (kept) { const gen = S.gen; try { const r = await post('/api/beginner/walk', kept.from); if (gen !== S.gen) return; if (r.steps && kept.at <= r.steps.length) return follow(r, kept); } catch { if (gen !== S.gen) return; } }
  $('#view').innerHTML = `<div class="page">${head('Solve it together', '<button id="rback">The whole route</button>')}
    <h2 class="first">What does your cube look like now?</h2>
    <div class="choices"><button class="choice" data-how="own"><b>It is mixed up</b><span class="muted">Enter its colours, and the app solves exactly your cube with you. Takes about three minutes.</span></button>
      <button class="choice" data-how="scramble"><b>It is solved</b><span class="muted">You get a scramble to do first.</span></button></div>
    <label><input type="checkbox" id="rgentle" ${gentle() ? 'checked' : ''}> Keep it to the fewest algs: only one U perm for the last edges, repeated</label></div>`;
  $('#rback').onclick = () => route();
  $('#rgentle').onchange = e => store.setItem('routeGentle', e.target.checked ? '1' : '0');
  $('#view').onclick = async e => {
    const how = e.target.closest('[data-how]')?.dataset.how; if (!how) return;
    $('#view').onclick = null;
    if (how === 'own') return ownCube();
    const gen = S.gen, { scramble } = await api('/api/scramble'); if (gen !== S.gen) return;
    $('#view').innerHTML = `<div class="page">${head('Solve it together', '<button id="rback">Back</button>')}<h2 class="first">Scramble your cube</h2><p>Hold it with yellow on top and green in front, and do these moves. Afterwards it has to look like the picture on the right.</p>
      <div class="panel"><div id="rpic"></div></div><p class="row"><button class="primary" id="rgo">It looks like this</button><button data-to="guide:moves">How are moves written?</button></p></div>`;
    withAfter($('#rpic'), '', scramble);
    $('#rback').onclick = () => route('solve');
    $('#view').onclick = x => { if (x.target.dataset.to) go('lessons', x.target.dataset.to); };
    $('#rgo').onclick = () => begin({ scramble, gentle: gentle() });
  };
}
function ownCube() {
  $('#view').innerHTML = `<div class="page">${head('The colours of your cube', '<button id="rback">Back</button>')}<div id="own"></div></div>`;
  $('#rback').onclick = () => route('solve');
  mountOwnCube($('#own'), faces => begin({ faces, gentle: gentle() }));
}
/** Starts a solve; gives back what is wrong with the cube, if anything is. */
async function begin(from) {
  const gen = S.gen, r = await post('/api/beginner/walk', from);
  if (gen !== S.gen || r.problem) return r;
  const now = { from, at: 0 }; if (r.steps.length) keep(now); follow(r, now);
}
function follow(r, now) {
  const { steps } = r, starts = steps.reduce((all, s) => [...all, `${all.at(-1)} ${s.alg}`], [r.setup]);
  const move = d => { now.at = Math.max(0, Math.min(steps.length, now.at + d)); keep(now.at < steps.length ? now : null); draw(); $('#main').scrollTop = 0; };
  const stop = () => { keep(null); route('solve'); };
  const draw = () => {
    const s = steps[now.at], stage = s?.stage, here = steps.filter(x => x.stage === stage), at = s ? here.indexOf(s) + 1 : 0, l = s && lessonOf(stage);
    const lastOne = s && at === here.length, present = STAGES.filter(x => steps.some(y => y.stage === x));
    const bar = `<ol class="rbar">${present.map(x => `<li class="${!s || present.indexOf(x) < present.indexOf(stage) ? 'done' : x === stage ? 'now' : ''}">${esc(lessonOf(x).title.replace(/^The /, '').replace(/^./, c => c.toUpperCase()))}</li>`).join('')}</ol>`;
    const top = head('Solve it together', '<button id="rback">The whole route</button><button id="rstop">Start over</button>');
    if (!s) {
      $('#view').innerHTML = `<div class="page">${top}${bar}<h2>Your cube is solved</h2><p>That was the whole method. Do it a few more times with the app, and try to see what comes next before you read it.</p>
        <p class="row"><button class="primary" id="ragain">Solve another one</button><button id="rlearn">Read the lessons</button><button class="ghost" data-move="-1">One step back</button></p></div>`;
      $('#ragain').onclick = stop; $('#rlearn').onclick = () => { keep(null); route(); };
    } else {
      const hide = store.getItem('routeTry') === '1';
      $('#view').innerHTML = `<div class="page">${top}${bar}<h2>${esc(l.title)}${here.length > 1 ? ` <span class="muted">${at} of ${here.length}</span>` : ''}</h2>
        <p class="muted"><span>${esc(l.about)}</span> <button class="ghost sm" data-l="${l.id}">Open the lesson</button></p>
        <div class="panel"><div id="rsay"></div><div id="rplay"></div></div>
        <p id="rcmp">${s.over ? 'Turn your cube the same way, then compare it with the picture.' : lastOne ? `<b>This finishes the step.</b> ${esc(l.goal)}` : 'Do the moves on your cube, then compare it with the picture.'}</p>
        <p class="row"><button data-move="-1" ${now.at ? '' : 'disabled'}>Back</button><button class="primary" data-move="1">Mine looks like this</button><button class="ghost" id="roff">Mine looks different</button>
          <span class="grow"></span><label><input type="checkbox" id="rtryfirst" ${hide ? 'checked' : ''}> Let me try first</label></p><div id="rhelp"></div></div>`;
      const reveal = () => { $('#rsay').innerHTML = `<p>${esc(s.say)}</p>${stage === 'cross' ? `<p class="muted"><span>${esc(inWords(s.alg))}</span> <button class="ghost sm" data-guide="moves">More about the letters</button></p>` : ''}`; withAfter($('#rplay'), starts[now.at], s.alg, { below: l.below }); };
      if (hide) { $('#rsay').innerHTML = '<p>This is your cube now. What would you do?</p>'; mountPlayer($('#rplay'), { setup: starts[now.at], alg: '', bare: true, size: 230 });
        const b = document.createElement('button'); b.textContent = 'Show me'; b.dataset.show = ''; $('#rsay').append(b);
        const cmp = $('#rcmp').innerHTML; $('#rcmp').textContent = 'Decide on your moves, then press Show me and do the ones you see there. That way your cube and the app stay together.';
        $('#view [data-move="1"]').hidden = true; b.onclick = () => { $('#rcmp').innerHTML = cmp; $('#view [data-move="1"]').hidden = false; reveal(); }; } else reveal();
      $('#rtryfirst').onchange = e => { store.setItem('routeTry', e.target.checked ? '1' : '0'); draw(); };
      $('#roff').onclick = () => { $('#rhelp').innerHTML = `<div class="panel"><p>Usually one move went the other way. Undo the moves of this step if you still know them, or go one step back and compare again.</p><p>If you are lost, enter the colours your cube has now. You carry on from there, and nothing you did is wasted.</p><p class="row"><button id="rown">Enter my cube</button></p></div>`; $('#rown').onclick = ownCube; $('#rhelp').scrollIntoView({ block: 'nearest' }); };
    }
    $('#rback').onclick = () => route(); $('#rstop').onclick = stop;
    $('#view').onclick = e => { const { move: m, l: id, guide } = e.target.dataset; if (guide) go('lessons', `guide:${guide}`); else if (m) { e.target.blur(); move(+m); } else if (id) route(id); };
    cancelTimers(); onViewKey(e => { if (e.target.closest?.('input,select')) return; if (e.key === 'ArrowRight' && s) $('#rsay button[data-show]') ? $('#rsay button[data-show]').click() : move(1); else if (e.key === 'ArrowLeft' && now.at) move(-1); });
  };
  draw();
}
