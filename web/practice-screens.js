// Recognition quiz, drills and the daily session.
import { store } from './store.js';
import { appear } from './motion.js';
import { $, esc, api, post, S, caseOf, stateOf, startTimer, cancelTimers, onViewKey, head, toast } from './core.js';
import { activeAlg, SLOTS, slotNow, slotOf, chunksHtml, applyFocus, diagram, practiceDiagram, recognition } from './cases.js';
import { label } from './browse.js';
import { switchTab } from './app.js';

// ---------- Recognition quiz (4-choice) feeding the confusion matrix ----------
function caseLabel(stage, c) { return `${stage.toUpperCase()} ${c.id}${String(c.name) !== String(c.id) ? ' · ' + c.name : ''}`; }
function pickQuizCase(stage, ids) {
  let pool = S.data.stages[stage].filter(c => stateOf(stage, c.id).status !== 'suspended' && (!ids || ids.includes(String(c.id))));
  if (pool.length < 4) pool = S.data.stages[stage].filter(c => stateOf(stage, c.id).status !== 'suspended');
  const w = pool.map(c => { const s = stateOf(stage, c.id).status; return (c.weight || 1) * ({ shaky: 4, learning: 3, unseen: 2, comfortable: 1, mastered: .5 }[s] || 1); });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[0];
}
export function startQuiz(stage, forcedPair, withAuf = false, ids = null) {
  withAuf = withAuf && stage === 'oll';
  cancelTimers();
  let streak = 0, done = 0, right = 0;
  const next = () => {
    const c = forcedPair ? caseOf(stage, forcedPair[Math.floor(Math.random() * 2)]) : pickQuizCase(stage, ids);
    const sameGroup = S.data.stages[stage].filter(x => x.id !== c.id && x.group === c.group);
    const others = S.data.stages[stage].filter(x => x.id !== c.id && x.group !== c.group).sort(() => Math.random() - .5);
    const pool = forcedPair ? [caseOf(stage, forcedPair.find(i => String(i) !== String(c.id)))] : [];
    const distract = [...pool, ...sameGroup.sort(() => Math.random() - .5), ...others].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    const choices = [c, ...distract].sort(() => Math.random() - .5);
    const a = activeAlg(stage, c), rot = Math.floor(Math.random() * 4);
    const svg = practiceDiagram(stage, c, a, 190, rot, Math.floor(Math.random() * 4));
    $('#view').innerHTML = `<div class="drill"><div class="muted">${stage.toUpperCase()} recognition · ${right}/${done} correct · streak ${streak} · keys A S D F or 1–4 · Esc to exit</div>${svg}
      <div class="clock" style="font-size:34px;padding:6px" id="qclock">0.00</div>
      <div class="rate" id="qch" style="flex-wrap:wrap">${choices.map((x, i) => `<button data-id="${esc(x.id)}" style="min-width:180px">${i + 1} ${esc(caseLabel(stage, x))}</button>`).join('')}</div>
      <div id="qres" class="panel" hidden></div><p><button id="qquit">End quiz</button></p></div>`;
    const timer = startTimer($('#qclock')); let answered = false;
    const AUFS = [['', 'none'], ['U', 'U'], ["U'", "U'"], ['U2', 'U2']];
    const needed = ['', "U'", 'U2', 'U'][rot];        // diagram shows k clockwise U turns, so undo them
    let stage2 = false, caseOk = false, recogMs = 0, caseChoice = null;
    const finalize = async (aufOk) => {
      const ok = caseOk && aufOk; done++; ok ? (right++, streak++) : (streak = 0);
      S.user[`${stage}:${c.id}`] = await post('/api/review', { stage, case_id: c.id, rating: !caseOk ? 1 : !aufOk ? 2 : (recogMs < 1500 ? 4 : 3), recog_ms: recogMs, auf_ok: aufOk ? 1 : 0, confused_with: caseOk ? null : caseChoice });
      $('#qres').hidden = false;
      $('#qres').innerHTML = `${caseOk ? '✓ Case correct' : '✗ It was ' + esc(caseLabel(stage, c))} in ${(recogMs / 1000).toFixed(2)} s${withAuf && caseOk ? (aufOk ? ' · ✓ AUF correct' : ` · ✗ AUF was ${needed || 'none'}`) : ''}<div>${chunksHtml(a)}</div><div class="muted">${esc(recognition(stage, c, a).spot)} ${esc(recognition(stage, c, a).apart)}</div><button class="primary" id="qnext">Next (Space)</button>`;
      applyFocus($('#qres')); $('#qnext').onclick = () => { document.removeEventListener('keydown', onKey); next(); };
      answered = true;
    };
    const answer = async id => {
      if (answered) return;
      if (stage2) { stage2 = false; answered = true; $('#qch').innerHTML = ''; answered = false; return finalize(AUFS.find(x => x[0] === id)[0] === needed); }
      answered = true; recogMs = timer.stop(); caseChoice = id; caseOk = String(id) === String(c.id);
      $('#qch').querySelectorAll('button').forEach(b => { b.disabled = true; b.style.borderColor = String(b.dataset.id) === String(c.id) ? 'var(--ok)' : (b.dataset.id === String(id) ? 'var(--bad)' : ''); });
      if (withAuf && caseOk) {
        answered = false; stage2 = true;
        $('#qch').insertAdjacentHTML('afterend', `<div class="muted" id="qa">Which AUF brings this to the diagram's alg angle?</div><div class="rate" id="qauf">${AUFS.map(([v, l], i) => `<button data-auf="${v}">${i + 1} ${l}</button>`).join('')}</div>`);
        $('#qauf').onclick = e => { if (e.target.dataset.auf !== undefined && stage2) { $('#qauf').remove(); $('#qa').remove(); answer(e.target.dataset.auf); } };
        return;
      }
      await finalize(true);
    };
    const onKey = e => {
      if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); cancelTimers(); return switchTab(S.tab); }
      if (answered && !stage2) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); document.removeEventListener('keydown', onKey); next(); } return; }
      const i = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'asdf'.indexOf(e.key.toLowerCase());
      if (stage2) { if (i >= 0 && AUFS[i]) { $('#qauf')?.remove(); $('#qa')?.remove(); answer(AUFS[i][0]); } return; }
      if (i >= 0 && choices[i]) answer(choices[i].id);
    };
    onViewKey(onKey);
    $('#qch').onclick = e => e.target.dataset.id && answer(e.target.dataset.id);
    $('#qquit').onclick = () => { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); };
  };
  next();
}

// ---------- drill / session ----------
export function startDrill(items) {
  cancelTimers();
  const queue = items.filter(i => i.stage !== 'cross'), warm = items.some(i => i.stage === 'cross'); let idx = 0, done = 0;
  if (!queue.length) return warm ? switchTab('cross') : toast('Nothing to drill right now.');
  const step = async () => {
    if (idx >= queue.length) {
      $('#view').innerHTML = `<div class="drill"><h3>Session complete 🎉</h3><p class="muted">${done} cases reviewed.</p>${warm ? '<p><button class="primary" id="wu">Start the 5-minute Cross warm-up</button></p>' : ''}<p><button id="home">Back</button></p></div>`;
      $('#wu')?.addEventListener('click', () => switchTab('cross')); $('#home').onclick = () => switchTab(S.tab === 'session' ? 'session' : S.tab); return;
    }
    const it = queue[idx], stage = it.stage, c = caseOf(stage, it.case_id), st = stateOf(stage, c.id);
    const slot = stage !== 'f2l' ? undefined : slotOf(c, store.getItem('f2lAny') === '1' ? SLOTS[Math.floor(Math.random() * 4)][0] : slotNow());
    const a = activeAlg(stage, c, slot), spin = Math.floor(Math.random() * 4);
    const scrambleUrl = `/api/scramble?event=${stage}&case=${encodeURIComponent(c.id)}${slot ? '&turn=' + c.slots[slot].k : ''}`;
    const rot = Math.floor(Math.random() * 4);
    const physical = !!S.physical && ['oll', 'pll', 'f2l'].includes(stage), study = it.kind === 'new' && !st.reps;
    const gen = S.gen;
    const scr = physical ? await api(scrambleUrl).catch(() => null) : null;
    if (gen !== S.gen) return;
    const svg = physical && scr ? `<div class="scr alg" style="font-size:22px;margin:14px 0">${esc(scr.scramble)}</div>` : practiceDiagram(stage, c, a, 170, rot, spin, slot);
    let phase = (physical && scr) || study ? -1 : 0, recog = 0, exec = 0, timer = null;
    const idle = study ? 'NEW CASE — study the alg below, practise it slowly on your cube, then press Space to be timed' : 'Apply the scramble on your cube, then press Space to start recognising';
    $('#view').innerHTML = `<div class="drill"><div class="muted">${idx + 1}/${queue.length} · <span class="kind kind-${it.kind}">${it.kind}</span> ${esc(it.reason)}${physical ? ' · physical cube' : ''}</div>
      ${svg}<div class="big" id="clock">0.00</div><div id="hint" class="muted">${phase === -1 ? idle : 'Space = recognised → Space = finished executing'}</div>
      <div id="reveal" class="panel" hidden></div><div class="rate" id="rate" hidden>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}">${k} ${l}</button>`).join('')}</div>
      <p><button id="skip">Skip</button> <button id="quit">End session</button></p></div>`;
    const startClock = () => { timer = startTimer($('#clock')); };
    if (phase === 0) startClock();
    if (!physical && ['oll', 'pll', 'f2l'].includes(stage)) api(scrambleUrl).then(r => { const h = $('#hint'); if (h) h.insertAdjacentHTML('afterend', `<details class="muted"><summary>Physical cube scramble</summary><span class="alg">${esc(r.scramble)}</span></details>`); }).catch(() => {});
    const reveal = () => { $('#reveal').hidden = false; $('#reveal').innerHTML = `<b>${stage.toUpperCase()} ${esc(c.id)}</b> ${esc(c.group)}<div>${chunksHtml(a)}</div><div class="muted">${(stage === 'oll' || stage === 'pll') && !physical ? `Top turn to reach the diagram angle: ${['none', "U'", 'U2', 'U'][rot]}` : ''}${slot ? `Slot: ${SLOTS.find(x => x[0] === slot)[1].toLowerCase()}` : ''}</div>`; applyFocus($('#reveal')); appear($('#reveal')); };
    if (study) reveal();
    const finish = async rating => {
      document.removeEventListener('keydown', onKey);
      S.user[`${stage}:${c.id}`] = await post('/api/review', { stage, case_id: c.id, rating, recog_ms: recog, exec_ms: exec, total_ms: recog + exec });
      if (gen !== S.gen) return;
      idx++; done++; step();
    };
    const onKey = e => {
      if (e.target.matches?.('input,select,textarea')) return;
      if (e.key === ' ') { e.preventDefault();
        if (phase === -1) { phase = 0; startClock(); $('#hint').textContent = 'Space = recognised → Space = finished executing'; }
        else if (phase === 0) { recog = timer.stop(); phase = 1; startClock(); $('#hint').textContent = 'Execute… Space when finished'; reveal(); }
        else if (phase === 1) { exec = timer.stop(); phase = 2; $('#rate').hidden = false; $('#hint').textContent = `Recog ${(recog / 1000).toFixed(2)}s · Exec ${(exec / 1000).toFixed(2)}s — rate 1–4`; } }
      else if (phase === 2 && '1234'.includes(e.key) && e.key) finish(+e.key);
      else if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); }
    };
    onViewKey(onKey);
    $('#rate').onclick = e => e.target.dataset.r && finish(+e.target.dataset.r);
    $('#skip').onclick = () => { document.removeEventListener('keydown', onKey); [...S.timers].forEach(h => h.stop()); idx++; step(); };
    $('#quit').onclick = () => { document.removeEventListener('keydown', onKey); cancelTimers(); switchTab(S.tab); };
  };
  step();
}
export async function renderSession() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Today')}</div>`;
  const [items, today] = await Promise.all([api('/api/session'), api('/api/today')]);
  if (gen !== S.gen) return;
  $('#view').innerHTML = `<div class="page">${head('Today', '<button class="primary" id="go">Start drilling</button>')}
    <p class="muted">${today.reviews_today} of ${today.goal} reviews done. ${today.streak}-day streak.</p>
    <p><label><input type="checkbox" id="phys" ${S.physical ? 'checked' : ''}>Use my real cube: show a scramble and time recognition and execution</label></p>
    ${items.map(i => `<div class="session-item"><span class="kind kind-${i.kind}">${label(i.kind)}</span><b>${i.stage === 'cross' ? 'Cross warm-up' : i.stage.toUpperCase() + ' ' + esc(i.case_id)}</b><span class="muted">${esc(i.reason)}</span></div>`).join('') || '<div class="empty">Nothing is due. Mark a case as learning or shaky and it appears here.</div>'}</div>`;
  $('#phys').onchange = e => { S.physical = e.target.checked; store.setItem('physical', S.physical ? '1' : ''); };
  $('#go').onclick = () => startDrill(items);
}
