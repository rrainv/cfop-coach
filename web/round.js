// A competition round: fixed scrambles, inspection, waiting, one go at each attempt. The rules are in round-rules.js.
// It has a clock of its own, because the timer in timer.js lets you repeat, delete and skip.
import { callOut, hush, wakeVoice } from './calls.js';
import { $, S, api, post, head, cancelTimers, esc } from './core.js';
import { officialScramble } from './timer-events.js';
import { store } from './store.js';
import { ask, blocked } from './dialog.js';
import { chooseMat, matFor, wantsMat } from './mat-input.js';
import { fmt as written2, running } from './clock-text.js';
import { switchTab } from './app.js';
import { timerOf } from './today-event.js';
import { isMine } from './myevents.js';
import { compare, lineOf, readLine, written } from './round-share.js';
import { copyText } from './browse.js';
import { FEWEST, expect, makesCutoff, percent, under, within } from './expect-rules.js';
import { EVENTS, SESSION, DEFAULT_LIMIT, countOf, cutoffAttempts, inspectionPenalty, truncate, attempt, standing, possible, parseTime, usual, againstPractice } from './round-rules.js';

const FORMAT = { ao5: 'Average of 5', mo3: 'Mean of 3', bo5: 'Best of 5', bo3: 'Best of 3' };
const fmt = ms => written2(ms, 2);                                               // a competition counts in hundredths
const limitWords = ms => ms ? `Time limit ${fmt(ms)}.` : 'No time limit.';        // 0 is none
const HOLD = 300;
const read = (key, fallback) => { try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; } };
// The store takes short values only, so each scramble has a key of its own.
const loadRound = () => { const r = read('roundLive', null); return r && EVENTS[r.event] ? { ...r, scrambles: Array.from({ length: countOf(r.event) }, (_, i) => store.getItem('roundScr' + i) || '') } : null; };
const saveRound = r => { const { scrambles, ...rest } = r; store.setItem('roundLive', JSON.stringify(rest)); };
const dropRound = () => { store.removeItem('roundLive'); for (let i = 0; i < 5; i++) store.removeItem('roundScr' + i); };
const show = v => v == null ? 'DNF' : fmt(v);
const shown = r => r.penalty === 'DNF' ? 'DNF' : fmt(r.result) + (r.pluses ? '+' : '');
const times = r => r.results.map(x => x.result);                  // the rules take the numbers alone, null for DNF
const by = d => d === 0 ? 'the same as practice' : `${fmt(Math.abs(d))} ${d > 0 ? 'slower' : 'faster'} than practice`;
const overall = over => `Over your last ${over.rounds} rounds with a result: on average ${by(over.diff)}.`;
const stands = r => standing(r.event, times(r), r.cutoff);

export function renderRound() {
  cancelTimers();
  $('#view').innerHTML = `${head('Competition round', '<button id="rWeek" class="ghost">Competition week plan</button><button id="rJudge" class="ghost">You are the judge</button><button id="rHow" class="ghost">What happens there</button><button id="rBack" class="ghost">Back to the timer</button>')}<div id="rmount"></div>`;
  $('#rWeek').onclick = () => switchTab('compweek'); $('#rJudge').onclick = () => switchTab('judging');
  $('#rBack').onclick = () => switchTab('timer'); $('#rHow').onclick = () => switchTab('lessons', 'guide:competition');
  S.mounted = mountRound($('#rmount'));
}

export function mountRound(root) {
  let round = loadRound(), dead = false, raf = 0, tick = 0, arm = 0;
  // the clock: 'off', 'idle' (before inspection), 'inspect', 'arming', 'ready', 'run'
  let clockState = 'off', t0 = 0, insp0 = 0, call = 0, insp = '';
  let mat = null, timed = false, left = false;             // a Stackmat, listened to only during an attempt; is the time from it; is its run not for this attempt

  const stop = () => { cancelAnimationFrame(raf); clearInterval(tick); clearTimeout(arm); };
  const q = s => root.querySelector(s);

  // ---------- the form before a round ----------
  function setup(problem = '', code = '') {
    stop(); mat?.pause(); clockState = 'off';
    const all = read('roundCfg', {}), first = timerOf(), ev = EVENTS[all.event] ? all.event : !isMine('333') && EVENTS[first] ? first : '3x3';
    root.innerHTML = `<div class="timer">
      <section class="panel"><div class="filters center">
        <label>Event <select id="rEvent">${Object.entries(EVENTS).map(([k, v]) => `<option value="${k}" ${k === ev ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
      </div><p class="muted" id="rFormat"></p>
      <div class="filters center keep" id="rCutRow"><label>Cutoff <input id="rCut" size="7" inputmode="decimal" placeholder="none"></label>
        <label>in the first <select id="rCutN"></select></label></div>
      <div class="filters center"><label>Time limit for each attempt <input id="rLimit" size="7"></label>
        <label>Seconds of waiting between attempts <input id="rWait" type="number" min="0" max="1800" style="width:90px"></label></div>
      <p class="muted">Times are in seconds or m:ss. A cutoff left empty means none. An attempt can be taken once, and there is no skipping the wait.</p>
      <details class="roundshare"${code ? ' open' : ''}><summary>The same scrambles as a friend</summary>
        <p class="muted">A code gives the same scrambles on every computer with this app. Make one and send it, or type the one you got. Nothing goes over the internet. The 3x3, blindfolded and Square-1 get random moves here instead of a random position.</p>
        <div class="filters center"><label>Code <input id="rCode" size="10" maxlength="12" placeholder="none" autocomplete="off" spellcheck="false" value="${esc(code)}"></label>
          <button id="rMake">Make a code</button><button class="keep" id="rCopy"${code ? '' : ' hidden'}>Copy</button></div></details>
      <div class="row center"><button id="rToday">Scrambles of the day</button></div>
      <p class="muted">The same scrambles for everyone with this version of the app today. Nothing is sent anywhere.</p>
      <div class="row center"><button class="primary" id="rStart">Start the round</button><button class="ghost" id="rMatSet">Stackmat</button></div>
      <p class="bad" id="rErr">${esc(problem)}</p></section><div id="rExpect"></div><div id="rPast"></div></div>`;
    const fill = () => {
      const k = q('#rEvent').value, c = read('roundCfg', {})[k] || {}, most = cutoffAttempts(k);
      q('#rFormat').textContent = `${FORMAT[EVENTS[k].format]}. ${EVENTS[k].noInspection ? 'No inspection: memorising is part of the time.' : '15 seconds of inspection.'}`;
      q('#rCutRow').hidden = !most;                             // no cutoff format for this event
      q('#rCut').value = most ? c.cut ?? '' : '';
      q('#rCutN').innerHTML = Array.from({ length: most }, (_, i) => `<option value="${i + 1}" ${(c.cutN ?? most) === i + 1 ? 'selected' : ''}>${i ? i + 1 + ' attempts' : '1 attempt'}</option>`).join('');
      q('#rLimit').value = c.limit ?? (EVENTS[k].noLimit ? '' : '10:00'); q('#rLimit').placeholder = EVENTS[k].noLimit ? 'none' : '10:00';
      q('#rWait').value = c.wait ?? 60;
      past(k); ahead(k);
    };
    q('#rCut').oninput = q('#rCutN').onchange = chances; q('#rLimit').onchange = foresee;
    q('#rEvent').onchange = () => { fill(); q('#rCode').value = ''; q('#rCopy').hidden = true; };          // a code belongs to one event
    q('#rMake').onclick = async () => {
      try { const got = await api('/api/shared-round/new?event=' + q('#rEvent').value); if (dead || q('#rEvent')?.value !== got.event) return; q('#rCode').value = written(got.code); q('#rCopy').hidden = false; q('#rErr').textContent = ''; }
      catch (e) { if (!dead && q('#rErr')) q('#rErr').textContent = e.message; }
    };
    q('#rToday').onclick = async () => {                                  // the day's code, then as if you had typed it and started
      const event = q('#rEvent').value;
      try {
        const got = await api(`/api/shared-round/today?event=${event}&day=${new Date().toLocaleDateString('en-CA')}`);
        if (dead || q('#rEvent')?.value !== event) return;
        q('#rCode').value = written(got.code); q('#rCopy').hidden = false; await start();
      } catch (e) { if (!dead && q('#rErr')) q('#rErr').textContent = e.message; }
    };
    q('#rCopy').onclick = e => copyText(q('#rCode').value.trim(), e.target);
    q('#rCode').oninput = e => { q('#rCopy').hidden = !e.target.value.trim(); };
    q('#rCode').onchange = async e => {                                     // the code knows its event
      const typed = e.target.value.trim(); if (!typed) return;
      try { const got = await api('/api/shared-round?code=' + encodeURIComponent(typed)); if (dead || q('#rCode')?.value.trim() !== typed) return; if (q('#rEvent').value !== got.event) { q('#rEvent').value = got.event; fill(); } q('#rCode').value = written(got.code); q('#rErr').textContent = ''; }
      catch (err) { if (!dead && q('#rErr')) q('#rErr').textContent = err.message; }
    };
    q('#rStart').onclick = start; q('#rMatSet').onclick = chooseMat;
    fill();
  }
  // what your last solves say about a round, and about the cutoff typed above
  let seen = null, latest = null;
  async function ahead(event) {
    seen = latest = null; const box = q('#rExpect');
    try { latest = { event, times: (await api('/api/solve-list/latest?n=50&event=' + event)).times }; } catch { if (!dead && box.isConnected) box.innerHTML = ''; return; }
    if (!dead && box.isConnected && q('#rEvent')?.value === event) foresee();
  }
  function foresee() {
    if (!latest || q('#rEvent')?.value !== latest.event) return;
    const { event } = latest, box = q('#rExpect'), word = { ao5: 'average', mo3: 'mean' }[EVENTS[event].format], typed = q('#rLimit').value.trim(), goal = q('#rUnder')?.value || '';
    const times = within(latest.times, (typed ? parseTime(typed) : 0) || (EVENTS[event].noLimit ? 0 : DEFAULT_LIMIT)), e = expect(event, times), what = word ? `${word}s` : 'results';
    if (!e) { box.innerHTML = `<h3>What to expect</h3><p class="muted">This needs ${FEWEST} practice solves of this event. You have ${times.length}.</p>`; return; }
    seen = { event, times, e }; const over = againstPractice(read('roundHistory', []).filter(h => h.event === event));
    box.innerHTML = `<h3>What to expect</h3><p class="muted">From your last ${e.n} practice solves, drawn at random into 10000 rounds.</p>
      <table class="table rexp"><tr><td>Half of the ${what}</td><td>${e.low === null ? 'DNF' : e.high === null ? `${show(e.low)} or slower` : `${show(e.low)} to ${show(e.high)}`}</td></tr>
        <tr><td>One in ten is better than</td><td>${e.lucky === null ? '—' : show(e.lucky)}</td></tr><tr><td>${word ? `The ${word} is a DNF` : 'No success at all'}</td><td>${percent(e.dnf)}</td></tr>
        ${cutoffAttempts(event) ? '<tr><td>You make the cutoff typed above</td><td id="rMakes"></td></tr>' : ''}
        <tr><td><label>${word ? `The ${word}` : 'The result'} is under <input id="rUnder" size="7" inputmode="decimal" placeholder="0.00" value="${esc(goal)}"></label></td><td id="rGoal"></td></tr></table>
      <p class="muted">It takes your solves as they are at home. Nerves can make you slower there. ${over && over.rounds > 1 ? overall(over) : 'Your rounds on this page show by how much.'}</p>`;
    q('#rUnder').oninput = chances; chances();
  }
  function chances() {
    if (!seen || !q('#rGoal')) return;
    const cut = parseTime(q('#rCut').value), goal = parseTime(q('#rUnder').value);
    if (q('#rMakes')) q('#rMakes').textContent = cut > 0 ? percent(makesCutoff(seen.times, { attempts: +q('#rCutN').value, time: cut })) : '—';
    q('#rGoal').textContent = goal > 0 ? percent(under(seen.e, goal)) : '—';
  }
  function past(event) {
    const rows = read('roundHistory', []).filter(r => r.event === event);
    q('#rPast').innerHTML = rows.length ? `<h3>Your last rounds</h3><table class="table"><tr><th>Date</th><th>Result</th><th>Usual in practice then</th></tr>${rows.slice(-5).reverse().map(r => `<tr><td>${esc(r.at)}</td><td>${r.average === undefined || ['bo3', 'bo5'].includes(EVENTS[r.event].format) ? `best ${show(r.best)}` : show(r.average)}</td><td>${r.usual == null ? 'not known' : fmt(r.usual)}</td></tr>`).join('')}</table>` : '';
  }
  async function start() {
    const typed = q('#rCode').value.trim(); let shared = null;
    if (typed) {
      try { shared = await api('/api/shared-round?code=' + encodeURIComponent(typed)); } catch (e) { if (!dead) q('#rErr').textContent = e.message; return; }
      if (dead || !q('#rEvent')) return;
      if (q('#rEvent').value !== shared.event) { q('#rEvent').value = shared.event; q('#rEvent').onchange(); q('#rCode').value = written(shared.code); }
    }
    const event = q('#rEvent').value, cut = q('#rCut').value.trim(), limit = q('#rLimit').value.trim(), cutN = +q('#rCutN').value, wait = Math.min(1800, Math.max(0, Math.round(+q('#rWait').value || 0)));
    const cutMs = parseTime(cut), limitMs = limit ? parseTime(limit) : EVENTS[event].noLimit ? 0 : DEFAULT_LIMIT;
    if (Number.isNaN(cutMs) || Number.isNaN(limitMs)) { q('#rErr').textContent = 'That is not a time. Use something like 45, 1:30 or 10:00.'; return; }
    store.setItem('roundCfg', JSON.stringify({ ...read('roundCfg', {}), event, [event]: { cut, cutN, limit, wait } }));
    const button = q('#rStart'); button.disabled = true; button.textContent = 'Making the scrambles…';
    let scrambles;
    try {
      scrambles = shared ? shared.scrambles : [];
      for (let i = scrambles.length; i < countOf(event); i++) scrambles.push((await officialScramble(event, 'round')).scramble);
    } catch (e) { if (!dead) setup(e.message, typed); return; }
    if (dead) return;
    round = { ...(shared ? { code: shared.code } : {}), id: Date.now().toString(36), event, limit: limitMs, wait, cutoff: cutMs ? { attempts: cutN, time: cutMs } : null, results: [], phase: 'ready', until: 0, scrambles };
    scrambles.forEach((s, i) => store.setItem('roundScr' + i, s));
    saveRound(round); draw();
  }

  // ---------- the round ----------
  const number = () => round.results.length + 1;
  const table = () => round.results.length ? `<table class="table"><tr><th>Attempt</th><th>Result</th><th>Scramble</th></tr>${round.results.map((r, i) => `<tr><td>${i + 1}</td><td class="alg">${shown(r)}</td><td class="muted scrline" style="white-space:pre-line">${esc(round.scrambles[i])}</td></tr>`).join('')}</table>` : '';
  function sofar() {
    const p = possible(round.event, times(round));
    if (!p) return '';
    const s = stands(round), word = ['mo3', 'bo3'].includes(EVENTS[round.event].format) ? 'mean' : 'average';
    return `<p>Best single so far ${show(s.best)}. Best ${word} still possible: <b>${p.best === 0 ? 'still open' : show(p.best)}</b>, worst: <b>${show(p.worst)}</b>.${s.cutoff === 'open' ? ` The cutoff of ${fmt(round.cutoff.time)} is not made yet.` : ''}</p>`;
  }
  const frame = body => {
    const n = countOf(round.event);
    root.innerHTML = `<div class="timer"><p class="muted"><span>${EVENTS[round.event].name}</span>: <span>${FORMAT[EVENTS[round.event].format]}</span>. ${round.cutoff ? `<span>Cutoff ${fmt(round.cutoff.time)} in the first ${round.cutoff.attempts === 1 ? 'attempt' : round.cutoff.attempts + ' attempts'}.</span> ` : ''}<span>${limitWords(round.limit)}</span>${round.results.length < n ? ` <span>Attempt ${number()} of ${n}.</span>` : ''}</p>${body}
      <div class="row center"><button class="ghost sm" id="rLeave">Give up this round</button></div></div>`;
    q('#rLeave').onclick = async () => {
      if (clockState === 'run' || clockState === 'inspect') return;
      if (await ask({ title: 'Give up this round?', body: 'The attempts you have confirmed stay in the history. The round itself cannot be taken up again.', actions: [{ label: 'Give up', value: true, kind: 'danger' }, { label: 'Keep it', value: null }] }) && !dead) { dropRound(); round = null; setup(); }
    };
  };

  function draw() {
    stop(); mat?.pause(); clockState = 'off';
    if (!round) return setup();
    if (stands(round).over) return finished();
    if (round.phase === 'ready') return waiting();
    if (round.phase === 'scramble') return solving();
    // left in the middle of an attempt: it was started, so it counts
    if (round.phase === 'attempt') { round.phase = 'pending'; round.pending = { time: 0, insp: 'DNF', plus2: false, dnf: true, left: true }; saveRound(round); }
    pending();
  }
  function waiting() {
    frame(`${sofar()}${table()}<div class="clock keep" id="rWaitClock"></div><p class="muted" id="rWaitText"></p><div class="row center"><button class="primary keep" id="rShow" hidden>Show scramble ${number()}</button></div>`);
    const paint = () => {
      const left = Math.ceil((round.until - Date.now()) / 1000);
      q('#rWaitClock').hidden = left <= 0; q('#rShow').hidden = left > 0;
      q('#rWaitClock').textContent = fmt(Math.max(0, left) * 1000).replace(/\.00$/, '');
      q('#rWaitText').textContent = left > 0 ? 'Waiting, as at a competition. Your cube stays covered.' : 'You are called. The scramble appears when you press the button.';
      if (left <= 0) clearInterval(tick);
    };
    q('#rShow').onclick = () => { if (Date.now() < round.until) return; round.phase = 'scramble'; saveRound(round); draw(); };
    tick = setInterval(paint, 200); paint();
  }
  function solving() {
    const scr = round.scrambles[round.results.length], blind = EVENTS[round.event].noInspection;
    frame(`<div class="scr alg${scr.includes('\n') ? ' scrlines' : ''}" id="rScr">${esc(scr)}</div>
      <div class="clock" id="rClock" tabindex="0" role="button" aria-label="timer">${blind ? '0.00' : '15'}</div>
      <div id="rCall" class="bad" aria-live="assertive"></div><div class="muted" id="rHint"></div><div class="muted" id="rMat"></div>`);
    clockState = 'idle'; insp = ''; insp0 = 0; timed = false;
    if (mat) mat.open(); else mat = matFor(onMat, text => { const at = q('#rMat'); if (at) at.textContent = text; });
    q('#rHint').textContent = blind ? 'Scramble your cube without looking ahead. Hold Space until green, release to start. Memorising counts. Press Space to stop.'
      : 'Scramble your cube. Then press Space or tap the clock to begin inspection.';
    const clock = q('#rClock');
    clock.addEventListener('pointerdown', e => { e.preventDefault(); down(); });
    clock.addEventListener('pointerup', up); clock.addEventListener('pointercancel', up);
  }
  const started = () => { round.phase = 'attempt'; saveRound(round); };

  function inspect() {
    started(); wakeVoice(); clockState = 'inspect'; insp0 = performance.now(); call = 0;
    q('#rScr').style.visibility = 'hidden';                                  // the cube is in your hands now
    q('#rHint').textContent = wantsMat() ? 'Inspection. Start with the Stackmat, or hold Space until green and release.' : 'Inspection. Hold Space until green, release to start.';
    const loop = () => {
      if (dead) return;
      const used = performance.now() - insp0, clock = q('#rClock');
      const next = used >= 12000 ? 12 : used >= 8000 ? 8 : 0;
      if (next > call) { call = next; q('#rCall').textContent = `${call} seconds`; callOut(call); }
      const late = inspectionPenalty(used);
      clock.textContent = late || Math.max(1, Math.ceil(15 - used / 1000));
      if (clockState === 'inspect') clock.className = 'clock insp' + (used >= 12000 ? ' warn' : '');
      raf = requestAnimationFrame(loop);
    };
    loop();
  }
  /** `since`: how long a Stackmat has been running already. */
  function run(since = 0) {
    cancelAnimationFrame(raf); t0 = performance.now() - since;
    insp = insp0 ? inspectionPenalty(t0 - insp0) : '';
    hush(); started(); clockState = 'run';
    const clock = q('#rClock'); clock.className = 'clock run';
    q('#rScr').style.visibility = 'hidden'; q('#rCall').textContent = ''; q('#rLeave').style.visibility = 'hidden';
    q('#rHint').textContent = timed ? 'Stop with the Stackmat' : 'Press Space to stop.';
    const loop = () => {
      if (dead) return;
      const t = performance.now() - t0;
      if (round.limit && t >= round.limit) { finish(round.limit, true); return; }            // A1a4: the judge stops the solve
      clock.textContent = running(t, S.settings?.running_clock);
      raf = requestAnimationFrame(loop);
    };
    loop();
  }
  function finish(time, overLimit = false) {
    stop(); clockState = 'off';
    round.phase = 'pending'; round.pending = { time: truncate(time), insp, plus2: false, dnf: overLimit, over: overLimit };
    saveRound(round); draw();
  }

  // ---------- penalties, given before the attempt is final ----------
  function scored() { const p = round.pending; return attempt({ time: p.time, inspection: p.insp, plus2: p.plus2, dnf: p.dnf, limit: round.limit }); }
  function pending(problem = '') {
    const p = round.pending, r = scored(), fixed = p.left || p.over || p.insp === 'DNF';
    const why = [p.left && 'You left while this attempt was under way, so it is a DNF.', p.over && 'The time limit was reached, so the solve was stopped.',
      !p.left && p.insp === 'DNF' && 'Inspection went to 17 seconds: DNF.', p.insp === '+2' && 'Inspection went over 15 seconds: +2.', !p.over && r.late && 'With the penalty the time is not under the limit.'].filter(Boolean);
    frame(`<div class="clock" id="rResult">${shown(r)}</div><p class="muted rwhy">${why.join(' ')}</p>
      ${fixed ? '' : `<div class="tbar"><label><input type="checkbox" id="rPlus" ${p.plus2 ? 'checked' : ''}> +2 (not fully turned at the end)</label><label><input type="checkbox" id="rDnf" ${p.dnf ? 'checked' : ''}> DNF (not solved)</label></div>`}
      <div class="row center"><button class="primary" id="rOk">Confirm attempt ${number()}</button></div><p class="bad">${esc(problem)}</p>`);
    if (!fixed) {
      q('#rPlus').onchange = e => { p.plus2 = e.target.checked; saveRound(round); pending(); q('#rPlus')?.focus(); };
      q('#rDnf').onchange = e => { p.dnf = e.target.checked; saveRound(round); pending(); q('#rDnf')?.focus(); };
    }
    q('#rOk').onclick = confirm;
  }
  async function confirm() {
    const r = scored(), now = round, i = now.results.length;
    q('#rOk').disabled = true;
    try {
      await post('/api/solves', { event: now.event, session: SESSION, scramble: now.scrambles[i], time_ms: r.time_ms, penalty: r.penalty, splits: [], extra: { round: now.id, attempt: i + 1 } });
    } catch (e) { if (!dead) pending(`That time was not saved: ${e.message}. Try again.`); return; }
    // saved: the round moves on even if this page has been left in the meantime
    if (store.getItem('roundLive') == null) return;
    now.results.push({ penalty: r.penalty, result: r.result, pluses: r.pluses });
    now.phase = 'ready'; delete now.pending; now.until = Date.now() + now.wait * 1000;
    saveRound(now);
    if (!dead) { round = now; draw(); }
    else if (stands(now).over) await close(now);
  }

  // ---------- the result ----------
  async function practice(event) {
    const sessions = (await api('/api/sessions?event=' + event)).sessions.filter(s => s.name !== SESSION && s.name !== 'warm-up' && s.name !== 'on-screen cube' && s.count);     // latest used first
    if (!sessions.length) return null;
    const rows = (await api(`/api/solves?event=${event}&session=${encodeURIComponent(sessions[0].name)}&limit=80`)).solves;
    return usual(rows);
  }
  async function close(done) {
    let usually = null;
    try { usually = await practice(done.event); } catch { }              // the round counts without the comparison
    const history = read('roundHistory', []);
    if (!history.some(h => h.id === done.id)) {
      const s = stands(done);
      history.push({ id: done.id, at: new Date().toLocaleDateString('en-CA'), event: done.event, average: s.average, best: s.best, usual: usually });
      store.setItem('roundHistory', JSON.stringify(history.slice(-16)));
    }
    return usually;
  }
  function bothHtml(done, text) {
    if (!text.trim()) return '';
    const got = readLine(text, lineOf(done), done.code);
    if (!got) return '<p class="bad">There are no results in this text. Paste the whole line that begins with Cubing Atlas.</p>';
    if (got.code !== done.code) return `<p class="bad">These results belong to the round ${written(got.code)}, with other scrambles.</p>`;
    const c = compare(done.event, done.results, got.results), last = c.byBest ? 'Best' : FORMAT[EVENTS[done.event].format];
    return `<table class="table"><tr><th>Attempt</th><th>You</th><th>Your friend</th></tr>${c.rows.map(([a, b], i) => `<tr><td>${i + 1}</td><td class="alg">${a}</td><td class="alg">${b}</td></tr>`).join('')}
      ${c.totals ? `<tr><td><b>${last}</b></td><td class="alg"><b>${c.totals[0]}</b></td><td class="alg"><b>${c.totals[1]}</b></td></tr>` : ''}</table>
      <p>${{ me: 'Your result is the better one.', them: 'Your friend has the better result.', same: 'Both results are the same.', '': 'One of you did not finish all attempts, so only the single times can be compared.' }[c.ahead]}</p>`;
  }
  async function finished() {
    const done = round, s = stands(done), format = EVENTS[done.event].format, word = ['mo3', 'bo3'].includes(format) ? 'Mean' : 'Average';
    let headline;
    if (s.cutoff === 'missed') headline = `Best ${show(s.best)}`;
    else if (format === 'bo5' || format === 'bo3') headline = `Best ${show(s.best)}`;
    else headline = `${word} ${show(s.average)}`;
    // in an average of 5 the best and the worst do not count, so they are bracketed
    const order = done.results.map((r, i) => [r.result ?? Infinity, i]).sort((a, b) => a[0] - b[0]);
    const trimmed = !['mo3', 'bo3'].includes(format) && s.average !== undefined ? [order[0][1], order.at(-1)[1]] : [];
    const list = done.results.map((r, i) => trimmed.includes(i) ? `(${shown(r)})` : shown(r)).join('  ');
    stop(); clockState = 'off';
    root.innerHTML = `<div class="timer"><p class="muted">${EVENTS[done.event].name}, ${FORMAT[format].toLowerCase()}. The round is over.</p>
      <div class="clock" id="rFinal" style="font-size:clamp(30px,9vw,64px)">${headline}</div>
      <p class="alg">${list}</p>
      <p class="muted">${s.cutoff === 'missed' ? `The cutoff of ${fmt(done.cutoff.time)} was not made, so there is no ${word.toLowerCase()}.` : format === 'bo3' ? `Mean of 3: ${show(s.average)}. The round is ranked by the best; the mean is shown beside it.` : format === 'bo5' ? `Average of 5: ${show(s.average)}. The round is ranked by the best; the average is recorded beside it.${trimmed.length ? ' The times in brackets are not in the average.' : ''}` : s.average === null ? `The ${word.toLowerCase()} is DNF: ${format === 'ao5' ? 'two or more attempts' : 'one attempt or more'} did not finish.` : format === 'ao5' ? 'The times in brackets do not count.' : `Best single ${show(s.best)}.`}</p>
      <p id="rCompare" class="muted">Looking at your practice times…</p>${table()}
      ${done.code ? `<section class="panel roundfriend"><h3>With your friend</h3><p class="muted">Round ${written(done.code)}. Send your results, and paste the line you get back.</p>
        <div class="row center"><button id="rSend">Copy my results</button><label>Their results <input id="rTheirs" size="30" autocomplete="off" spellcheck="false" placeholder="Paste the line here"></label></div>
        <div id="rBoth" aria-live="polite"></div></section>` : ''}
      <div class="row center"><button class="primary" id="rAgain">New round</button></div></div>`;
    if (done.code) {
      q('#rSend').onclick = e => copyText(lineOf(done), e.target);
      q('#rTheirs').oninput = e => { q('#rBoth').innerHTML = bothHtml(done, e.target.value); };
    }
    q('#rAgain').onclick = () => { dropRound(); round = null; setup(); };
    const usually = await close(done);
    if (dead || round !== done || !q('#rCompare')) return;
    const rounds = read('roundHistory', []).filter(h => h.event === done.event), over = againstPractice(rounds);
    const lines = [];
    if (usually == null) lines.push('No practice average to compare with yet: it takes 5 finished solves in the timer.');
    else {
      lines.push(`Your usual average in practice is ${fmt(usually)}.`);
      if (s.average != null) lines.push(`This round was ${by(s.average - usually)}.`);
    }
    if (over && over.rounds > 1) lines.push(overall(over));
    q('#rCompare').textContent = lines.join(' ');
  }

  // ---------- keys, the same hold to start as the timer ----------
  function down() {
    if (clockState === 'run' && timed && mat.alive()) { q('#rHint').textContent = 'The Stackmat stops the clock.'; return; }
    if (clockState === 'run') { if (timed) left = true; return finish(performance.now() - t0); }
    const blind = round && EVENTS[round.event].noInspection;
    if (clockState === 'idle' && !blind) return inspect();
    if (clockState === 'inspect' || clockState === 'idle') {
      const from = clockState; clockState = 'arming'; q('#rClock').className = 'clock arm';
      arm = setTimeout(() => { if (clockState === 'arming') { clockState = 'ready'; q('#rClock').className = 'clock go'; } }, HOLD);
      down.from = from;
    }
  }
  function up() {
    clearTimeout(arm);
    if (clockState === 'ready') run();
    else if (clockState === 'arming') { clockState = down.from; q('#rClock').className = 'clock' + (clockState === 'inspect' ? ' insp' : ''); }
  }
  // ---------- a Stackmat: it starts and stops by itself, and its time counts ----------
  const onMat = {
    run(ms) {
      if (left || (timed && clockState === 'run')) return;
      if (clockState === 'run' || clockState === 'off') { left = true; return; }      // the same solve started with the keyboard, or no attempt under way
      if (blocked()) return;
      clearTimeout(arm); timed = true; run(ms);
    },
    stop(ms) {
      if (!timed || clockState !== 'run') return;
      if (round.limit && ms >= round.limit) finish(round.limit, true); else finish(ms);
    },
    hands() { left = false; if (['idle', 'inspect'].includes(clockState) && !blocked()) q('#rClock').className = 'clock go'; },
    reset() {
      left = false;
      if (timed && clockState === 'run') { timed = false; q('#rHint').textContent = 'The Stackmat was reset. The clock here goes on. Press Space to stop.'; }
    },
  };
  const active = () => clockState !== 'off';
  const ownSpace = e => e.target.matches?.('input,select,textarea,summary,button');
  const kd = e => { if (e.code !== 'Space' || blocked() || !active() || (clockState !== 'run' && ownSpace(e))) return; e.preventDefault(); if (!e.repeat) down(); };
  const ku = e => { if (e.code !== 'Space' || !active()) return; up(); if (!blocked() && !ownSpace(e)) e.preventDefault(); };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  // a clicked button must not keep the keyboard
  const letGo = e => { if (e.detail) e.target.closest?.('button')?.blur(); };
  root.addEventListener('click', letGo);
  draw();
  return { mat: () => mat, destroy() { dead = true; stop(); mat?.destroy(); root.removeEventListener('click', letGo); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
}
