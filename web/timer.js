// Timer core shared by Timer / Cross Lab / BLD. Own implementation; csTimer (GPLv3) was only a source of ideas.
import { callOut, hush, wakeVoice } from './calls.js';
import { request } from './net.js';
import { mountTools, TOOLS } from './tools.js';
import { place, isShown, USUAL } from './timer-panels.js';
import { STEPS, stripHtml } from './steps.js';
import { relayNames } from './relay.js';
import { store } from './store.js';
import { cut } from './html.js';
import { pulse, settle, fade } from './motion.js';
import { ask, blocked, pressesButton } from './dialog.js';
import { effective, possible, needed, newBests } from './solve-stats.js';
import { fmt, single, solveStr, running, step, farOff } from './clock-text.js';
import { timerKeys } from './timer-keys.js';
import { chooseMat, hasMat, matFor, timeBy } from './mat-input.js';
import { typedTime } from './typed-time.js';
import { longest, steady } from './steady.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const api = (u, o) => request(u, o).then(r => r.ok ? r.json() : r.json().catch(() => ({})).then(e => Promise.reject(new Error(typeof e.detail === 'string' ? e.detail : `the request failed (${r.status})`))));
const send = (m, u, b) => api(u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

export { fmt };
const zero = () => fmt(0);

/** The names of the steps of a saved relay, when its times fit them. */
const relaySteps = x => Array.isArray(x.extra?.relay) && x.splits.length === x.extra.relay.length ? relayNames(x.extra.relay) : null;

/** Mounts a timer in `root`. opts: {event, steps({kind, names, strip}|null: press Space after each; `strip` shows them without a kind), done: async(solve)=>what that strip shows afterwards, warm(bool), inspection(bool), scramble: async()=>({scramble,extra,html}), after: async(solve)=>html}
 *  Returns {destroy()}; destroy cancels every rAF loop and key listener. */
const heights = {};                                         // how tall the scramble of each event has been, by width: known before the first one is there
const under = best => Math.round(best / step()) * step() - step() / 2 - .01;              // what an average has to be so that it reads lower than this one
const WAYS = { space: 'Space bar', type: 'Typing', mat: 'Stackmat' };

export function mountTimer(root, opts) {
  const names = opts.steps?.names || [], more = () => st.splits.length < names.length - 1;       // is another step still to come?
  const st = { state: 'idle', raf: 0, t0: 0, splits: [], cur: null, insp0: 0, armTimer: 0, holdAt: 0, dead: false, dropped: 0, lock: false, session: opts.session || 'main' };
  let by = timeBy();
  const size = opts.scrambleSize || 'normal';
  root.innerHTML = `<div class="timer by-${by} scr-${size}${opts.event === 'relay' ? ' relay' : ''}${{ '5x5': ' tlong', '6x6': ' tlong tmore', '7x7': ' tlong tmore' }[opts.event] || ''}">
    <div class="tcol tmid">
    <div class="thow"><label class="tinsp"><input type="checkbox" id="tInsp" ${opts.inspection ? 'checked' : ''}> 15 s inspection</label><div class="seg" id="tBy" role="group" aria-label="How you time">${Object.entries(WAYS).map(([k, l]) => `<button data-by="${k}" class="${k === by ? 'on' : ''}" aria-pressed="${k === by}">${l}</button>`).join('')}</div>
      <span class="tsteps">${opts.how || ''}</span></div>
    <div class="scr alg" id="tScr">…</div><div class="muted" id="tExtra">${opts.first || ''}</div>
    <div class="row center scr-nav"><button class="ghost sm" id="tPrev">Previous</button><button class="ghost sm" id="tCopy">Copy</button><button class="ghost sm" id="tNew">Next scramble</button><button class="ghost sm" id="tLock" aria-pressed="false" title="Keep this scramble for every solve until you press it again">Repeat it</button></div>
    <div class="tface"><div class="clock" id="tClock" tabindex="0" role="button" aria-label="timer">${zero()}</div>
      <div class="tfield"><input id="tField" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="Your time" placeholder="${zero()}"></div></div>
    <span class="said" id="tSaid" aria-live="polite"></span>
    <div class="tlast muted" id="tLast" aria-live="polite"></div>
    <div id="tSteps"></div><div class="tsay"><div class="muted" id="tHint"></div><div class="muted" id="tRead" aria-live="polite"></div></div>
    <p class="muted twarm" role="status" style="visibility:${opts.warm ? 'visible' : 'hidden'}">Warm-up: these solves count in no average or record.</p>
    <div class="tbar"><button id="tPlus">+2</button><button id="tDnf">DNF</button><button id="tPic" title="A picture of this result, to save or to copy">Picture</button><button id="tDel" class="danger">Delete</button></div>
    <div class="tcable"><span class="muted" id="tMat"></span> <button class="ghost sm" id="tMatSet">Stackmat input</button></div>${opts.below || ''}
    <div id="tMissed"></div><div id="tAfter"></div></div>
    <div class="tcol tleft"><section class="tpanel" data-panel="times"><h2>Times</h2><div id="tStats" class="tstats"></div></section><section class="tpanel" data-panel="next"><div id="tNext" class="tstats tnext"></div></section><section class="tpanel" data-panel="list"><div id="tList" class="tlist"></div></section></div>
    <div class="tcol tright"><section class="tpanel" data-panel="tools"><h2>Tools</h2><div id="tTools" class="tools"></div></section><section class="tpanel" data-panel="more"><div id="tTools2" class="tools"></div></section></div></div>`;
  const $ = s => root.querySelector(s); const usual = opts.usualPanels ? USUAL : undefined; place($('.timer'), usual);
  const clock = $('#tClock'), hint = $('#tHint');
  // the clock is a button, so a screen reader hears its name and not what stands in it
  const sayTime = text => { $('#tSaid').textContent = text; clock.setAttribute('aria-label', `timer: ${text}`); };
  // the tools that are shown; one that is put away asks for nothing
  const tools = {}, second = (opts.tools || []).filter(id => id !== 'metronome');
  function setTools(layout = usual) {
    for (const [id, host, ids, key] of [['tools', '#tTools', opts.tools || []], ['more', '#tTools2', second.length > 1 ? second : [], 'second']]) {
      const wanted = !!ids.length && isShown(id, layout); if (wanted === !!tools[id]) continue;
      if (!wanted) { tools[id].destroy(); delete tools[id]; $(host).replaceChildren(); continue; }
      tools[id] = mountTools($(host), opts.event, ids, key); if (st.cur) tools[id].update(st.cur.scramble, opts.top || 'W', st.cur.extra);
    }
  }
  setTools();
  const history = [];
  // `keep` leaves the last result on the clock while the next scramble is already up
  const show = (cur, keep) => { st.cur = cur; $('#tScr').textContent = cur.scramble; $('#tScr').classList.toggle('scrlines', cur.scramble.includes('\n')); holdScr(); $('#tExtra').innerHTML = cur.html || ''; if (!keep) { $('#tAfter').innerHTML = ''; clock.textContent = zero(); clock.className = 'clock'; st.result = null; } st.state = 'idle'; setHint(); if (!keep) strip(); fade($('#tScr')); Object.values(tools).forEach(t => t.update(cur.scramble, opts.top || 'W', cur.extra)); };
  // The clock does not jump when the next scramble has a line less or a hint is shorter: the places for them only grow
  const holdScr = steady($('#tScr'), heights[`${opts.event} ${size} ${opts.heightKey || ''}`] ||= {}, () => longest(st.cur?.scramble)), holdSay = steady(root.querySelector('.tsay')), holdLast = steady($('#tLast'));
  const setHint = () => { hint.textContent = ({
    idle: by === 'mat' ? 'Start with the Stackmat. Space works too.' : `${$('#tInsp').checked ? 'Press Space and look at the puzzle for 15 seconds. Then hold' : 'Hold'} Space until green, release to start. ${names.length ? `Press Space after each ${opts.steps.strip ? 'puzzle' : 'step'}${opts.steps.kind ? ', twice if there is nothing to do for the next one' : ''}.` : 'Press Space to stop.'}`,
    arming: 'Keep holding…', ready: 'Release to start', inspecting: 'Inspection. Hold Space and release to start',
    running: more() ? `${names[st.splits.length]}. Press Space when it is done` : st.mat ? `${names.length ? `${names.at(-1)}. ` : ''}Stop with the Stackmat` : names.length ? `${names.at(-1)}. Press Space to stop` : 'Press Space to stop', done: ''
  })[st.state] || ''; holdSay(); };
  const sayCall = () => { if (st.call && st.insp0) hint.textContent = `${st.call} seconds. ${hint.textContent}`; };
  const durations = () => st.splits.map((v, i, a) => i ? v - a[i - 1] : v);
  // the steps under the clock: filled in while you solve
  const strip = () => {
    const run = st.state === 'running', done = run ? null : st.result;
    $('#tSteps').innerHTML = opts.steps?.kind ? stripHtml(names, run ? durations() : [], { now: run ? st.splits.length : -1 })
      : opts.steps?.strip ? `${stripHtml(names, run ? durations() : done?.splits || [], { now: run ? st.splits.length : -1, usual: done?.usual || [] })}<p class="muted trelayline">${done?.line || '&nbsp;'}</p>` : '';
  };
  /** A relay that is over: its times stay under the clock until the next one starts. */
  const showDone = solve => {
    if (!opts.done) return;
    st.result = { splits: solve.splits }; strip();
    opts.done(solve).then(x => { if (!st.dead && st.last?.id === solve.id && !['running', 'inspecting'].includes(st.state)) { st.result = x; strip(); } }, () => {});
  };

  let making = 0;                                          // the request the page says it is waiting for
  let wanted = 0;                                          // the newest request for a scramble; starting a solve drops it, so the clock keeps the scramble it began with
  async function newScramble(keep) {
    const mine = ++wanted; let next;
    if (st.lock && st.cur) { show(st.cur, keep); return; }
    const slow = setTimeout(() => { if (!st.dead && mine === wanted && !st.lock && ['idle', 'done'].includes(st.state)) { if (st.cur) history.push(st.cur); st.cur = null; making = mine; $('#tScr').textContent = 'Making a random position…'; } }, 700);
    try { next = await opts.scramble(); }
    catch (e) { if (st.dead || mine !== wanted) return; st.cur = null; $('#tScr').textContent = e.message; $('#tScr').classList.remove('scrlines'); st.state = 'idle'; return; } finally { clearTimeout(slow); if (making === mine) making = 0; }
    if (st.dead || mine !== wanted) return;
    if (st.lock && st.cur) { show(st.cur, keep); return; }                  // locked while the next one was on its way
    if (st.cur) history.push(st.cur);
    show(next, keep);
  }
  const loop = fn => { const tick = () => { if (st.dead) return; fn(); st.raf = requestAnimationFrame(tick); }; tick(); };
  const stopLoop = () => cancelAnimationFrame(st.raf);

  function startRun() { hush(); $('#tSaid').textContent = ''; clock.setAttribute('aria-label', 'timer'); $('#tMissed').innerHTML = ''; $('#tLast').textContent = '';
    wanted++; stopLoop(); st.state = 'running'; st.t0 = performance.now(); st.splits = []; st.result = null; clock.className = 'clock run'; setHint(); strip(); opts.watch?.('run');
    loop(() => { clock.textContent = running(performance.now() - st.t0, opts.running); });
  }
  function startInspection() {
    wakeVoice(); wanted++; st.state = 'inspecting'; st.insp0 = performance.now(); st.call = 0; setHint();
    loop(() => {
      const left = 15 - (performance.now() - st.insp0) / 1000;
      const call = left <= 3 ? 12 : left <= 7 ? 8 : 0;
      if (opts.calls && call > st.call) { st.call = call; setHint(); sayCall(); callOut(call); }
      clock.textContent = opts.running === 'nothing' ? 'inspect' : left > 0 ? Math.ceil(left) : left > -2 ? '+2' : 'DNF'; clock.className = 'clock insp' + (left < 3 ? ' warn' : '');
    });
  }
  // after a cancelled run or a failed save there is no "solve you just did": the one before must not be changed for it
  const dropLast = () => { st.last = null; st.dropped++; ['#tPlus', '#tDnf', '#tPic', '#tDel'].forEach(k => { $(k).disabled = true; }); };
  /** `given`: the time on a Stackmat. It counts, not the clock of the page. */
  async function finish(given) {
    if (st.mat) { st.mat = false; left = true; }              // stopped by hand while the Stackmat gave no sign: its time comes too late
    let total = given ?? performance.now() - st.t0;
    const whole = given === undefined || !names.length || !more();      // its stop may come before every step was pressed
    stopLoop(); st.state = 'saving'; st.stopped = st.t0 + total;
    let penalty = '';
    if (st.insp0) { const over = (st.t0 - st.insp0) / 1000 - 15; penalty = over > 2 ? 'DNF' : over > 0 ? '+2' : ''; }
    total = Math.floor(total + 1e-6);                          // whole thousandths, as a Stackmat gives them, and never rounded up
    opts.watch?.('stop', { t0: st.t0, total });
    st.insp0 = 0; clock.textContent = single(total); clock.className = 'clock'; settle(clock);
    st.splits.push(total);
    const at = st.splits.map(Math.round), splits = names.length && whole ? at.map((v, i) => i ? v - at[i - 1] : v) : [];
    const body = { event: opts.event, session: st.session, scramble: st.cur?.scramble, time_ms: Math.round(total), penalty, splits, extra: { ...st.cur?.extra, ...(opts.steps?.kind && whole ? { steps: opts.steps.kind } : {}) } };
    let r; const before = st.stats;
    try { r = await send('POST', '/api/solves', body); }
    catch (e) { st.state = 'idle'; st.splits = []; dropLast(); setHint(); strip(); $('#tAfter').innerHTML = `<p class="bad">That time was not saved: ${esc(e.message)}</p>`; return; }
    if (body.penalty !== 'DNF') opts.solved?.(body.extra); st.last = { id: r.id, ...body }; st.before = before; clock.textContent = solveStr(body); sayTime(clock.textContent);
    strip(); showDone(st.last); $('#tAfter').innerHTML = '';
    if (['3bld', '4bld', '5bld'].includes(opts.event) && splits.length === 2) $('#tAfter').innerHTML = `<div class="panel">Memo <b>${fmt(splits[0])}</b>, execution <b>${fmt(splits[1])}</b> (${Math.round(100 * splits[0] / total)}% memo)</div>`;
    if (opts.lookBack || opts.steps?.kind) lookBack(st.last, 'The solve you just did');       // in other events only the steps
    let next = null;
    try {
      const more = opts.after && st.cur ? await opts.after(st.last, st.cur) : '';
      if (more && st.last?.id === r.id) $('#tAfter').innerHTML += more;          // not when it was deleted while this was worked out
      if (!st.dead) next = newScramble(true);        // ready before you reach for the cube, whatever the list takes
      await refreshList();
    } catch (e) { if (!st.dead) $('#tAfter').innerHTML += `<p class="bad">The time is saved, but the list could not be loaded: ${esc(e.message)}</p>`; }
    if (!st.dead) await (next || newScramble(true));
  }
  /** The solve you just did was deleted: the clock and everything about it go too. Answers what puts them back. */
  function forget(id) {
    const box = $('#tAfter'), about = box.querySelector('.lookback'), free = () => !st.dead && ['idle', 'done', 'saving'].includes(st.state);
    if (st.dead) return () => {};
    const time = clock.textContent, kept = about && +about.dataset.id !== id ? null : [...box.childNodes];     // an older solve you are looking at stays
    if (kept) box.replaceChildren();
    if (!free()) return () => {};                              // the clock belongs to the next solve already
    const result = st.result;
    clock.textContent = zero(); st.result = null; strip();
    const cur = st.cur;
    return () => { if (!free() || st.cur !== cur) return; clock.textContent = time; st.result = result; strip(); if (kept) box.replaceChildren(...kept); };
  }
  // ---- a solve that is over: its steps, and the shortest cross for its scramble. The scramble on top is already the next one.
  function lookBack(x, title) {
    const box = $('#tAfter'), kind = STEPS[x.extra?.steps], cur = { scramble: x.scramble, top: opts.top || 'W', open: true };
    const wanted = store.getItem('lookTool') || '';
    box.innerHTML = `<section class="panel lookback" data-id="${x.id}"><div class="row"><b>${esc(title)}</b><span class="alg" data-time>${solveStr(x)}</span><div class="grow"></div><button class="ghost sm" data-look="close">Close</button></div>
      ${kind && x.splits.length ? `${stripHtml(kind.names, x.splits, { usual: x.id === st.last?.id ? st.usual?.[x.extra.steps] : null })}<p class="muted">${x.id === st.last?.id && st.usual?.[x.extra.steps] ? 'The second line is the difference to your usual time. ' : ''}<button class="ghost sm" data-look="steps">I missed a press, remove the steps</button></p>` : ''}
      ${x.scramble && opts.lookBack ? `<div class="muted scrline">${esc(x.scramble)}</div><div class="seg">${[['cross', 'Shortest cross'], ['pairs', 'Cross with a pair'], ['mine', 'Your moves'], ['cases', 'Your cases'], ['', 'Off']].map(([v, l]) => `<button data-look-tool="${v}">${l}</button>`).join('')}</div><div class="tool-body"></div>` : ''}</section>`;
    const body = box.querySelector('.tool-body'); let asked = 0;
    const open = async tool => {
      const mine = ++asked;
      box.querySelectorAll('[data-look-tool]').forEach(b => b.classList.toggle('on', b.dataset.lookTool === tool));
      if (!body) return;
      if (!tool) { body.innerHTML = ''; return; }
      const fresh = document.createElement('div');
      if (tool === 'mine') { body.replaceChildren(fresh); (await import('./my-solve.js')).mountSolution(fresh, x); return; }
      if (tool === 'cases') { x.event ??= opts.event; body.replaceChildren(fresh); (await import('./met-cases.js')).mountMet(fresh, x); return; }
      try { await TOOLS[tool].render(fresh, cur); } catch (e) { fresh.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
      if (mine === asked) body.replaceChildren(fresh);
    };
    box.firstChild.onclick = async e => {
      const { look, lookTool } = e.target.dataset;
      if (lookTool !== undefined) { store.setItem('lookTool', lookTool); open(lookTool); }
      else if (look === 'close') box.innerHTML = '';
      else if (look === 'steps') { await send('PATCH', `/api/solves/${x.id}`, { splits: [] }); if (st.dead) return; x.splits = []; delete x.extra.steps; lookBack(x, title); await refreshList(); }
    };
    open(wanted);
  }
  /** Under the clock: how the solve you just did compares with the one before, and what it made better. */
  function lastLine(rows, s) {
    if (!st.last || rows[0]?.id !== st.last.id) return '';
    const [now, was] = rows.map(effective), out = [], usual = opts.steps?.strip ? null : farOff(now, rows.slice(1).map(effective));      // relays differ in what is in them
    if (usual) return `<span>Far from your usual ${fmt(usual)}.</span> <span>If it was no real solve, press Delete.</span>`;
    if (now != null && was != null) { const d = now - was; out.push(`<span>${d ? `${d < 0 ? '−' : '+'}${fmt(Math.abs(d))} to the solve before` : 'The same as the solve before'}</span>`); }
    if (!opts.warm && st.before && s.count === st.before.count + 1) for (const b of newBests(st.before, s, step())) out.push(`<span><b>New best ${b.name} ${(b.name === 'single' ? single : fmt)(b.now)}</b>, ${fmt(b.was - b.now)} faster</span>`);
    return out.join(' ');
  }
  async function loadUsual() {
    if (!opts.steps?.kind) return;
    const r = await api(`/api/solves/steps?event=${opts.event}&session=${encodeURIComponent(st.session)}`);
    st.usual = r.count >= 5 ? r.usual : null;                 // fewer than that is not "usual" yet
  }
  async function refreshList() {
    const r = await api(`/api/solves?event=${opts.event}&session=${encodeURIComponent(st.session)}&limit=30`), s = r.stats;
    if (st.dead) return;
    st.stats = s;
    $('#tStats').innerHTML = [['best', s.best], ['ao5', s.ao5], ['ao12', s.ao12], ['ao100', s.ao100], ['mean', s.mean]].map(([k, v]) => `<span><b>${k}</b> ${(k === 'best' ? single : fmt)(v)}</span>`).join('') + `<span class="muted">${s.count} ${s.count === 1 ? 'solve' : 'solves'}</span>`;
    const times = r.solves.map(effective).reverse(), show = v => v == null ? 'DNF' : fmt(v);
    const ahead = [5, 12].map(n => [possible(times, n), s[`best_ao${n}`] == null ? null : needed(times, n, under(s[`best_ao${n}`]), step(), true)]);
    const row = (name, title, cell) => `<b title="${title}">${name}</b>${ahead.map(a => `<i title="${title}">${cell(a)}</i>`).join('')}`;
    $('#tNext').innerHTML = `<b>Next solve</b><span>ao5</span><span>ao12</span>${row('At best', 'The average if the next solve is as fast as it can be', ([p]) => p ? show(p.best) : '—')}${row('At worst', 'The average if the next solve is a DNF', ([p]) => p ? show(p.worst) : '—')}
      ${row('For a record', 'The time the next solve needs for a new best average', ([, x]) => opts.warm || !x || x.kind === 'none' ? '—' : x.kind === 'any' ? 'DNF' : single(x.ms))}`;
    if (!['running', 'inspecting', 'arming', 'ready'].includes(st.state)) { $('#tLast').innerHTML = lastLine(r.solves, s); holdLast(); }
    ['#tPlus', '#tDnf', '#tPic', '#tDel'].forEach(k => { $(k).disabled = !st.last; });      // they act on the solve you just did
    $('#tList').innerHTML = r.solves.map((x, i) => `<button class="tchip ${x.penalty === 'DNF' ? 'bad' : ''}" data-solve="${x.id}" title="${x.note ? 'Details, has a comment' : 'Details'}"><small>${s.count - i}</small>${solveStr(x)}${x.note ? '<sup>*</sup>' : ''}${x.splits.length === 2 ? ` <i>(${fmt(x.splits[0])}/${fmt(x.splits[1])})</i>` : ''}</button>`).join('');
    st.rows = r.solves; await loadUsual();
    const looked = $('.lookback');                          // the solve being looked at may just have been deleted or given a penalty
    if (looked) { const row = r.solves.find(x => x.id === +looked.dataset.id); if (row) looked.querySelector('[data-time]').textContent = solveStr(row); else looked.remove(); }
    opts.listed?.(r, times);
  }

  // --- input: hold-to-arm like a real timer ---
  const down = () => {
    const at = clock.getBoundingClientRect?.(); if (at && (at.bottom > innerHeight || at.top < 0)) clock.scrollIntoView({ block: 'end' });       // a small window
    if (!st.cur && st.state === 'idle') return;
    if (st.state === 'running') {
      if (more()) { st.splits.push(performance.now() - st.t0); setHint(); strip(); return; }
      if (st.mat && mat.alive()) { hint.textContent = 'The Stackmat stops the clock.'; return; }
      finish(); return;
    }
    if (st.state === 'idle' || st.state === 'inspecting' || st.state === 'done') {
      if (st.state === 'done') { newScramble(); return; }
      if (st.state === 'idle' && $('#tInsp').checked && !st.insp0) { startInspection(); return; }
      const prev = st.state; st.prev = prev; st.state = 'arming'; clock.className = 'clock arm'; setHint(); sayCall();
      const hold = opts.hold ?? 250;
      st.armTimer = setTimeout(() => { if (st.state === 'arming') { st.state = 'ready'; clock.className = 'clock go'; setHint(); sayCall(); } }, hold);
    }
  };
  const up = () => {
    clearTimeout(st.armTimer);
    if (st.state === 'ready') { startRun(); pulse(clock); }
    else if (st.state === 'arming') { st.state = st.prev; clock.className = 'clock' + (st.prev === 'inspecting' ? ' insp' : ''); setHint(); sayCall(); }
  };
  const abort = () => { opts.watch?.('cancel'); if (st.mat) { st.mat = false; left = true; } stopLoop(); dropLast(); st.state = 'idle'; st.insp0 = 0; st.splits = []; st.result = null; clock.textContent = zero(); clock.className = 'clock'; setHint(); strip(); };
  // --- a Stackmat: it starts and stops by itself, and its time is the one that is saved ---
  let left = false;                                        // a run you gave up here: the mat goes on, and is not listened to before it is back at zero
  const open = () => st.state === 'idle' || st.state === 'inspecting' || st.state === 'arming' || st.state === 'ready';
  const mat = matFor({
    run(ms) {
      if (st.mat || left) return;
      if (st.state === 'running') { left = true; return; }                       // the same solve, started with the keyboard: one of the two counts
      if (!st.cur || !open() || blocked()) return;
      clearTimeout(st.armTimer); st.mat = true; startRun(); st.t0 -= ms;
    },
    stop(ms) {
      if (st.mat && st.state === 'running') { st.mat = false; finish(ms); }
      else if (!left) $('#tMissed').innerHTML = `<p class="bad">The Stackmat shows ${single(ms)}. This time was not saved, because the timer was not free when the solve began. You can type it in.</p>`;
    },
    hands() { left = false; if (open() && !blocked()) clock.className = 'clock go'; },
    reset() { left = false; if (st.mat) { st.mat = false; if (st.state === 'running') abort(); } else if (st.state === 'idle' && clock.className === 'clock go') clock.className = 'clock'; },
  }, text => { $('#tMat').textContent = text; });
  // on these, Space keeps its usual job
  const ownSpace = e => e.target.matches?.('input,select,textarea,summary,button:not(.tchip)') || pressesButton(e);
  const kd = e => {
    if (blocked()) return;
    if (e.key === 'Escape' && (st.state === 'running' || st.state === 'inspecting')) { e.preventDefault(); abort(); return; }     // cancel: nothing is saved
    if (by === 'type' || e.code !== 'Space' || e.repeat || (st.state === 'running' ? e.target.matches?.('input:not([type=checkbox]),textarea') : ownSpace(e))) return; e.preventDefault(); down();
  };
  // click a time to see its scramble, change its penalty or delete it
  $('#tList').onclick = async e => {
    const id = e.target.closest('[data-solve]')?.dataset.solve, x = st.rows?.find(r => String(r.id) === id); if (!x) return;
    if (e.detail) e.target.closest('button').blur();
    const pick = await ask({ title: solveStr(x), body: `<div${x.scramble?.includes('\n') ? ' class="scrbox"' : ''}><div class="alg${x.scramble?.includes('\n') ? ' scrlines' : ''}">${esc(x.scramble || 'typed time')}</div></div>${STEPS[x.extra.steps] && x.splits.length ? stripHtml(STEPS[x.extra.steps].names, x.splits) : relaySteps(x) ? stripHtml(relaySteps(x), x.splits) : ''}${x.note ? `<p class="scrlines">Comment: ${esc(x.note)}</p>` : ''}`,
      actions: [...(opts.lookBack && x.scramble ? [{ label: 'Look back at it', value: 'look' }] : []), { label: x.penalty === '+2' ? 'Remove +2' : '+2', value: '+2' }, { label: x.penalty === 'DNF' ? 'Remove DNF' : 'DNF', value: 'DNF' }, { label: x.note ? 'Edit comment' : 'Comment', value: 'note' }, ...(x.note ? [{ label: 'Remove comment', value: 'nonote' }] : []), { label: 'Picture', value: 'picture' }, { label: 'Delete', value: 'delete', kind: 'danger' }, { label: 'Close', value: null, kind: 'primary' }] });
    if (!pick || st.dead) return;
    if (pick === 'picture') return picture(x);
    if (x.id !== st.last?.id) st.before = null;                  // what was best before the last solve may change now
    if (pick === 'look') { lookBack(x.id === st.last?.id ? Object.assign(st.last, { penalty: x.penalty }) : x, 'Looking back'); $('#tAfter').scrollIntoView({ block: 'nearest' }); return; }
    if (pick === 'note' || pick === 'nonote') {
      const note = pick === 'nonote' ? '' : await ask({ title: 'Comment on this solve', input: x.note || '' });
      if (note === null || st.dead) return;
      await send('PATCH', `/api/solves/${x.id}`, { note: cut(note, 2000) });
    }
    else if (pick === 'delete') return noKeys.remove(x);
    else await send('PATCH', `/api/solves/${x.id}`, { penalty: x.penalty === pick ? '' : pick });
    await refreshList();
  };
  const ku = e => { if (e.code !== 'Space') return; up(); if (!blocked() && !ownSpace(e)) e.preventDefault(); };       // preventing it would stop a button being pressed
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  $('#tInsp').onchange = e => { store.setItem(`inspect:${opts.event}`, e.target.checked ? '1' : '0'); setHint(); };
  clock.addEventListener('pointerdown', e => { e.preventDefault(); down(); }); clock.addEventListener('pointerup', up);

  $('#tPlus').onclick = () => penal(st.last?.penalty === '+2' ? '' : '+2');
  const picture = async x => (await import('./result-picture.js')).sharePicture({ event: opts.event, session: st.session, rows: [x] });
  $('#tPic').onclick = () => { if (st.last && !['running', 'inspecting', 'saving'].includes(st.state)) picture(st.last); };
  $('#tDnf').onclick = () => penal(st.last?.penalty === 'DNF' ? '' : 'DNF');
  async function penal(p) { const x = st.last; if (!x) return; await send('PATCH', `/api/solves/${x.id}`, { penalty: p }); x.penalty = p; if (st.state !== 'running' && st.state !== 'inspecting') { clock.textContent = solveStr(x); showDone(x); } await refreshList(); }
  const free = () => st.state === 'idle' || st.state === 'inspecting';
  const setLock = on => { st.lock = on; $('#tLock').setAttribute('aria-pressed', String(on)); $('#tLock').classList.toggle('on', on); ['#tNew', '#tPrev'].forEach(k => { $(k).disabled = on; }); };
  $('#tLock').onclick = () => { if (st.cur) setLock(!st.lock); };
  $('#tNew').onclick = () => { if (!free() || st.lock) return; if (st.state === 'inspecting') abort(); newScramble(); };
  $('#tPrev').onclick = () => { if (free() && !st.lock && history.length) { wanted++; stopLoop(); st.insp0 = 0; show(history.pop()); } };
  $('#tCopy').onclick = () => st.cur && navigator.clipboard?.writeText(st.cur.scramble).catch(() => {});
  // ---- a time you type: Enter saves it, and the field waits for the next one
  const field = $('#tField'), read = $('#tRead');
  const SAYS = 'Type your time and press Enter.';
  const wake = () => { if (by === 'type' && !blocked()) field.focus({ preventScroll: true }); };
  field.oninput = () => {
    const t = typedTime(field.value); read.classList.remove('bad');
    read.textContent = !field.value.trim() ? SAYS : t ? `Reads as ${solveStr({ time_ms: t.ms, penalty: t.penalty })}` : '';
  };
  field.onkeydown = async e => {
    if (e.key === 'Escape') { field.value = ''; field.oninput(); return; }
    if (e.key !== 'Enter' || e.repeat) return;
    e.preventDefault(); if (st.state === 'running' || st.state === 'saving') return;
    const t = typedTime(field.value);
    if (!t) { read.classList.add('bad'); read.textContent = 'Use something like 14.52, 1:02.30, 14.52+ or DNF.'; return; }
    if (making && making === wanted) { read.classList.add('bad'); read.textContent = 'The next scramble is still being made. Press Enter again in a moment.'; return; }
    stopLoop(); clearTimeout(st.armTimer); st.insp0 = 0;                          // an inspection that was running is over
    const body = { event: opts.event, session: st.session, scramble: st.cur?.scramble, time_ms: t.ms, penalty: t.penalty, splits: [], extra: { ...st.cur?.extra, typed: true } };
    let r; const before = st.stats; st.state = 'saving'; wanted++;                       // a Stackmat that starts now has to wait
    try { r = await send('POST', '/api/solves', body); }
    catch (err) { st.state = 'idle'; dropLast(); read.classList.add('bad'); read.textContent = `That time was not saved: ${err.message}`; return; }
    if (body.penalty !== 'DNF') opts.solved?.(body.extra); st.last = { id: r.id, ...body }; st.before = before; field.value = ''; field.placeholder = clock.textContent = solveStr(body); sayTime(clock.textContent);
    $('#tMissed').innerHTML = ''; $('#tAfter').innerHTML = ''; showDone(st.last); if (opts.lookBack && t.ms) lookBack(st.last, 'The solve you just did');
    const more = opts.after && st.cur ? await Promise.resolve(opts.after(st.last, st.cur)).catch(() => '') : '';
    if (more && st.last?.id === r.id) $('#tAfter').innerHTML += more;
    await refreshList(); if (!st.dead) { await newScramble(true); read.textContent = SAYS; }
  };
  /** Another way of timing. It counts for every event until you change it. */
  const chooseWay = async way => {
    if (way === by || !free()) return;
    if (st.state === 'inspecting') abort();
    if (way === 'mat') { mat.pause(); if (!hasMat() && await chooseMat() !== 'on') return st.dead || mat.open(); }
    if (st.dead) return;
    by = way; store.setItem('timeBy', way);
    const box = root.querySelector('.timer'); Object.keys(WAYS).forEach(k => box.classList.toggle(`by-${k}`, k === way));
    root.querySelectorAll('[data-by]').forEach(b => { b.classList.toggle('on', b.dataset.by === way); b.setAttribute('aria-pressed', String(b.dataset.by === way)); });
    setHint(); mat.open(); wake();
  };
  $('#tBy').onclick = e => { const b = e.target.closest('[data-by]'); if (b) chooseWay(b.dataset.by); };
  $('#tMatSet').onclick = async () => {
    if (!free()) return;
    mat.pause(); const did = await chooseMat(); if (st.dead) return;
    if (did === 'off') await chooseWay('space'); mat.open();
  };
  read.textContent = SAYS; wake();
  // a clicked button must not keep the keyboard, or the next Space presses it instead of starting the timer
  const letGo = e => { if (e.detail && !e.target.closest?.('#tTools,#tAfter,.tbelow')) { e.target.closest?.('button,summary,input[type=checkbox]')?.blur(); wake(); } else if (e.detail) e.target.closest?.('button,summary,input[type=checkbox]')?.blur(); };
  root.addEventListener('click', letGo);
  const hold = () => { holdScr(); holdSay(); holdLast(); };
  const sizes = new AbortController(); addEventListener('resize', hold, { signal: sizes.signal }); hold(); newScramble(); refreshList();
  // what the keys and the additions around the clock work with
  const timer = { setTools, state: () => st.state, stopped: () => st.stopped ?? -1e9, last: () => st.last, setLast: x => { st.last = x; }, forget, mat, dropped: () => st.dropped, rows: () => st.rows || [], press: down, refresh: refreshList, hold, unlock: () => setLock(false) };
  const noKeys = timerKeys(timer, root, opts);
  return { timer, destroy() { sizes.abort(); noKeys(); mat.destroy(); Object.values(tools).forEach(t => t.destroy()); st.dead = true; root.removeEventListener('click', letGo); stopLoop(); clearTimeout(st.armTimer); hush(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
}
