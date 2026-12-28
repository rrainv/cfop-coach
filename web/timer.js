// Timer core shared by Timer / Cross Lab / BLD. Own implementation; csTimer (GPLv3) was only a source of ideas.
import { request } from './net.js';
import { mountTools } from './tools.js';
import { pulse } from './motion.js';
import { ask, blocked } from './dialog.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const api = (u, o) => request(u, o).then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.detail || r.status))));
const send = (m, u, b) => api(u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

export const fmt = ms => {
  if (ms == null) return '—';
  const s = ms / 1000; if (s < 60) return s.toFixed(2);
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
};
const solveStr = s => s.penalty === 'DNF' ? 'DNF' : fmt(s.time_ms + (s.penalty === '+2' ? 2000 : 0)) + (s.penalty === '+2' ? '+' : '');

/** Mounts a timer in `root`. opts: {event, phases(1|2), inspection(bool), scramble: async()=>({scramble,extra,html}), after: async(solve)=>html}
 *  Returns {destroy()}; destroy cancels every rAF loop and key listener. */
export function mountTimer(root, opts) {
  const st = { state: 'idle', raf: 0, t0: 0, splits: [], cur: null, insp0: 0, armTimer: 0, holdAt: 0, dead: false, session: opts.session || 'main' };
  root.innerHTML = `<div class="timer">
    <div class="scr alg" id="tScr">…</div><div class="muted" id="tExtra"></div>
    <div class="row center scr-nav"><button class="ghost sm" id="tPrev">Previous</button><button class="ghost sm" id="tCopy">Copy</button><button class="ghost sm" id="tNew">Next scramble</button></div>
    <div class="clock" id="tClock" tabindex="0" role="button" aria-label="timer">0.00</div>
    <div class="muted" id="tHint"></div>
    <div class="tbar"><button id="tPlus">+2</button><button id="tDnf">DNF</button><button id="tDel" class="danger">Delete</button><button id="tType" class="ghost">Type a time</button>
    <label><input type="checkbox" id="tInsp" ${opts.inspection ? 'checked' : ''}> 15 s inspection</label></div>
    <div id="tAfter"></div><div id="tStats" class="tstats"></div><div id="tList" class="tlist"></div><div id="tTools" class="tools"></div></div>`;
  const $ = s => root.querySelector(s);
  const clock = $('#tClock'), hint = $('#tHint');
  const tools = opts.tools?.length ? mountTools($('#tTools'), opts.event, opts.tools) : null;
  const history = [];
  // `keep` leaves the last result on the clock while the next scramble is already up
  const show = (cur, keep) => { st.cur = cur; $('#tScr').textContent = cur.scramble; $('#tExtra').innerHTML = cur.html || ''; if (!keep) { $('#tAfter').innerHTML = ''; clock.textContent = '0.00'; clock.className = 'clock'; } st.state = 'idle'; setHint(); tools?.update(cur.scramble, opts.top || 'W'); };
  const setHint = () => hint.textContent = ({
    idle: `Hold Space until green, release to start${opts.phases === 2 ? ' · Space = memo done · Space = solved' : ' · Space = stop'}`,
    arming: 'Keep holding…', ready: 'Release to start', inspecting: 'Inspection — hold Space and release to start',
    running: opts.phases === 2 && st.splits.length === 0 ? 'MEMO — press Space when memo is done' : 'Press Space to stop', done: ''
  })[st.state] || '';

  async function newScramble(keep) {
    let next;
    try { next = await opts.scramble(); }
    catch (e) { if (st.dead) return; st.cur = null; $('#tScr').textContent = e.message; st.state = 'idle'; return; }
    if (st.dead) return;
    if (st.cur) history.push(st.cur);
    show(next, keep);
  }
  const loop = fn => { const tick = () => { if (st.dead) return; fn(); st.raf = requestAnimationFrame(tick); }; tick(); };
  const stopLoop = () => cancelAnimationFrame(st.raf);

  function startRun() {
    stopLoop(); st.state = 'running'; st.t0 = performance.now(); st.splits = []; clock.className = 'clock run'; setHint();
    loop(() => { clock.textContent = fmt(performance.now() - st.t0).replace(/(\.\d)\d$/, '$1'); });
  }
  function startInspection() {
    st.state = 'inspecting'; st.insp0 = performance.now(); setHint();
    loop(() => {
      const left = 15 - (performance.now() - st.insp0) / 1000;
      clock.textContent = left > 0 ? Math.ceil(left) : left > -2 ? '+2' : 'DNF'; clock.className = 'clock insp' + (left < 3 ? ' warn' : '');
    });
  }
  async function finish() {
    const total = performance.now() - st.t0; stopLoop(); st.state = 'saving';
    let penalty = '';
    if (st.insp0) { const over = (st.t0 - st.insp0) / 1000 - 15; penalty = over > 2 ? 'DNF' : over > 0 ? '+2' : ''; }
    st.insp0 = 0; clock.textContent = fmt(total); clock.className = 'clock'; pulse(clock);
    const splits = st.splits.concat(total).map((v, i, a) => i ? v - a[i - 1] : v); // phase durations
    const body = { event: opts.event, session: st.session, scramble: st.cur?.scramble, time_ms: Math.round(total), penalty, splits: splits.map(Math.round), extra: st.cur?.extra || {} };
    const r = await send('POST', '/api/solves', body); st.last = { id: r.id, ...body };
    if (opts.phases === 2 && splits.length === 2) $('#tAfter').innerHTML = `<div class="panel">Memo <b>${fmt(splits[0])}</b> · Execution <b>${fmt(splits[1])}</b> (${Math.round(100 * splits[0] / total)}% memo)</div>`;
    if (opts.after && st.cur) $('#tAfter').innerHTML += await opts.after(st.last, st.cur);
    await refreshList();
    if (!st.dead) await newScramble(true);            // the next scramble is ready before you reach for the cube
  }
  async function refreshList() {
    const r = await api(`/api/solves?event=${opts.event}&session=${encodeURIComponent(st.session)}&limit=12`), s = r.stats;
    if (st.dead) return;
    $('#tStats').innerHTML = [['best', s.best], ['ao5', s.ao5], ['ao12', s.ao12], ['ao100', s.ao100], ['mean', s.mean]].map(([k, v]) => `<span><b>${k}</b> ${fmt(v)}</span>`).join('') + (s.count ? `<span class="muted">${s.count} ${s.count === 1 ? 'solve' : 'solves'}</span>` : '');
    ['#tPlus', '#tDnf', '#tDel'].forEach(k => { $(k).disabled = !s.count; });
    $('#tList').innerHTML = r.solves.map(x => `<button class="tchip ${x.penalty === 'DNF' ? 'bad' : ''}" data-solve="${x.id}" title="Details">${solveStr(x)}${x.splits.length > 1 ? ` <i>(${fmt(x.splits[0])}/${fmt(x.splits[1])})</i>` : ''}</button>`).join('');
    st.rows = r.solves;
  }

  // --- input: hold-to-arm like a real timer ---
  const down = () => {
    if (!st.cur && st.state === 'idle') return;
    if (st.state === 'running') {
      if (opts.phases === 2 && st.splits.length === 0) { st.splits.push(performance.now() - st.t0); setHint(); return; }
      finish(); return;
    }
    if (st.state === 'idle' || st.state === 'inspecting' || st.state === 'done') {
      if (st.state === 'done') { newScramble(); return; }
      if (st.state === 'idle' && $('#tInsp').checked && !st.insp0) { startInspection(); return; }
      const prev = st.state; st.prev = prev; st.state = 'arming'; clock.className = 'clock arm'; setHint();
      const hold = opts.hold ?? 250;
      st.armTimer = setTimeout(() => { if (st.state === 'arming') { st.state = 'ready'; clock.className = 'clock go'; setHint(); } }, hold);
    }
  };
  const up = () => {
    clearTimeout(st.armTimer);
    if (st.state === 'ready') { startRun(); pulse(clock); }
    else if (st.state === 'arming') { st.state = st.prev; clock.className = 'clock' + (st.prev === 'inspecting' ? ' insp' : ''); setHint(); }
  };
  const abort = () => { stopLoop(); st.state = 'idle'; st.insp0 = 0; st.splits = []; clock.textContent = '0.00'; clock.className = 'clock'; setHint(); };
  const kd = e => {
    if (blocked()) return;
    if (e.key === 'Escape' && (st.state === 'running' || st.state === 'inspecting')) { e.preventDefault(); abort(); return; }     // cancel: nothing is saved
    if (e.code !== 'Space' || e.repeat || e.target.matches?.('input,select,textarea,button:not(.tchip)')) return; e.preventDefault(); down();
  };
  // click a time to see its scramble, change its penalty or delete it
  $('#tList').onclick = async e => {
    const id = e.target.closest('[data-solve]')?.dataset.solve, x = st.rows?.find(r => String(r.id) === id); if (!x) return;
    e.target.closest('button').blur();
    const pick = await ask({ title: solveStr(x), body: `<div class="alg">${esc(x.scramble || 'typed time')}</div>`,
      actions: [{ label: x.penalty === '+2' ? 'Remove +2' : '+2', value: '+2' }, { label: x.penalty === 'DNF' ? 'Remove DNF' : 'DNF', value: 'DNF' }, { label: 'Delete', value: 'delete', kind: 'danger' }, { label: 'Close', value: null, kind: 'primary' }] });
    if (!pick || st.dead) return;
    if (pick === 'delete') { await send('DELETE', `/api/solves/${x.id}`); if (st.last?.id === x.id) st.last = null; }
    else await send('PATCH', `/api/solves/${x.id}`, { penalty: x.penalty === pick ? '' : pick });
    await refreshList();
  };
  const ku = e => { if (e.code !== 'Space') return; e.preventDefault(); up(); };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  clock.addEventListener('pointerdown', e => { e.preventDefault(); down(); }); clock.addEventListener('pointerup', up);

  $('#tPlus').onclick = () => penal(st.last?.penalty === '+2' ? '' : '+2');
  $('#tDnf').onclick = () => penal(st.last?.penalty === 'DNF' ? '' : 'DNF');
  async function penal(p) { if (!st.last) return; await send('PATCH', `/api/solves/${st.last.id}`, { penalty: p }); st.last.penalty = p; await refreshList(); }
  $('#tDel').onclick = async () => { if (!st.last) return; await send('DELETE', `/api/solves/${st.last.id}`); st.last = null; await refreshList(); };
  const free = () => st.state === 'idle' || st.state === 'inspecting';
  $('#tNew').onclick = () => { if (!free()) return; stopLoop(); st.insp0 = 0; newScramble(); };
  $('#tPrev').onclick = () => { if (free() && history.length) { stopLoop(); st.insp0 = 0; show(history.pop()); } };
  $('#tCopy').onclick = () => st.cur && navigator.clipboard?.writeText(st.cur.scramble).catch(() => {});
  $('#tType').onclick = async () => {
    const v = await ask({ title: 'Add a time', body: 'Seconds, or m:ss.cc', input: '' }); if (!v) return;
    const m = v.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); if (!m) return ask({ title: 'That is not a time', body: 'Use something like 14.52 or 1:02.30.', actions: [{ label: 'OK', value: true, kind: 'primary' }] });
    const ms = Math.round(((+(m[1] || 0)) * 60 + +m[2]) * 1000);
    const body = { event: opts.event, session: st.session, scramble: st.cur?.scramble, time_ms: ms, penalty: '', splits: [], extra: { typed: true } };
    const r = await send('POST', '/api/solves', body); st.last = { id: r.id, ...body }; await refreshList(); newScramble();
  };
  newScramble(); refreshList();
  return { destroy() { tools?.destroy(); st.dead = true; stopLoop(); clearTimeout(st.armTimer); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
}
