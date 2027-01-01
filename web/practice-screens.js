// Recognition quiz and case drills.
import { noteLines } from './case-notes.js';
import { store } from './store.js';
import { appear, fade } from './motion.js';
import { $, esc, api, post, S, caseOf, stateOf, startTimer, cancelTimers, onViewKey, head, toast, intoPage } from './core.js';
import { topFirst, turnsTo } from './reading.js';
import { activeAlg, turnOf, SLOTS, slotNow, slotOf, chunksHtml, applyFocus, diagram, practiceDiagram, recognition } from './cases.js';
import { label } from './browse.js';
import { switchTab } from './app.js';
import { angleOf, loadSlow, pickTurn } from './angles.js';
import { mountPlayer, playback } from './cube3d.js';
import { OFTEN, nextCase } from './case-choice.js';
import { comesBack, comeAgain, oncemore } from './event-data.js';
import { SIDE_ROUND, firstTurn, keepSide, sideRound, startAngle, usualSide } from './practice.js';
import { mirrorAlg, rightHanded, triggers } from './triggers.js';

// ---------- Recognition quiz (4-choice) feeding the confusion matrix ----------
function caseLabel(stage, c) { return `${stage.toUpperCase()} ${c.id}${String(c.name) !== String(c.id) ? ' · ' + c.name : ''}`; }
let quizLeft = [], quizLast = null, quizOf = '';
function pickQuizCase(stage, ids) {
  let pool = S.data.stages[stage].filter(c => stateOf(stage, c.id).status !== 'suspended' && (!ids || ids.includes(String(c.id))));
  if (pool.length < 4) pool = S.data.stages[stage].filter(c => stateOf(stage, c.id).status !== 'suspended');
  const how = store.getItem('quizOften'); if (quizOf !== stage) { quizOf = stage; quizLeft = []; quizLast = null; }        // OLL and F2L use the same numbers
  if (OFTEN.some(x => x[0] === how)) { const x = nextCase(pool.map(c => ({ id: String(c.id), weight: c.weight })), { how, left: quizLeft, last: quizLast }); quizLeft = x.left; quizLast = x.id; return pool.find(c => String(c.id) === x.id); }
  const w = pool.map(c => { const s = stateOf(stage, c.id).status; return (c.weight || 1) * ({ shaky: 4, learning: 3, unseen: 2, comfortable: 1, mastered: .5 }[s] || 1); });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[0];
}
export function startQuiz(stage, forcedPair, withAuf = false, ids = null, back = null) {      // back: see startDrill
  const leave = back ? back[1] : () => switchTab(S.tab);
  withAuf = withAuf && stage === 'oll';
  cancelTimers();
  let done = 0, right = 0; loadSlow();
  const score = () => done ? `${right} of ${done} correct` : 'Which case is this?';
  const next = () => {
    const c = forcedPair ? caseOf(stage, forcedPair[Math.floor(Math.random() * 2)]) : pickQuizCase(stage, ids);
    const sameGroup = S.data.stages[stage].filter(x => x.id !== c.id && x.group === c.group);
    const others = S.data.stages[stage].filter(x => x.id !== c.id && x.group !== c.group).sort(() => Math.random() - .5);
    const pool = forcedPair ? [caseOf(stage, forcedPair.find(i => String(i) !== String(c.id)))] : [];
    const distract = [...pool, ...sameGroup.sort(() => Math.random() - .5), ...others].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    const choices = [c, ...distract].sort(() => Math.random() - .5);
    const a = activeAlg(stage, c), rot = pickTurn(stage, c, a);
    const svg = practiceDiagram(stage, c, a, 190, rot, Math.floor(Math.random() * 4));
    $('#view').innerHTML = `<div class="drill"><div class="muted"><span id="qscore">${score()}</span></div>${svg}
      <div class="clock" style="font-size:34px;padding:6px" id="qclock">0.00</div>
      <div class="rate quiz" id="qch">${choices.map((x, i) => `<button data-id="${esc(x.id)}"><kbd>${i + 1}</kbd> ${esc(caseLabel(stage, x))}</button>`).join('')}</div>
      <div class="dbar" id="qbar"><button class="ghost dend" id="qquit">${back ? esc(back[0]) : 'End quiz'}</button>${forcedPair ? '' : `<label class="muted">Cases come <select id="qoften"><option value="">Weak ones more often</option>${OFTEN.map(([v, l]) => `<option value="${v}" ${v === store.getItem('quizOften') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}</div><div id="qres" class="panel" hidden></div></div>`;
    fade($('#view .drill > svg'));
    const often = $('#qoften'); if (often) often.onchange = () => { store.setItem('quizOften', often.value); quizLeft = []; often.blur(); };
    const timer = startTimer($('#qclock')); let answered = false;
    const AUFS = [['', 'none'], ['U', 'U'], ["U'", "U'"], ['U2', 'U2']];
    // the picture shows `rot` clockwise U turns, so undo them; a case that looks the same after a half turn has two right answers
    const needed = withAuf ? turnsTo((a.recog || c.algs[0].recog).land.find(p => p.r.includes(rot)).r) : [];
    let off, shown = false, stage2 = false, caseOk = false, recogMs = 0, caseChoice = null;
    const finalize = async (aufOk) => {
      const ok = caseOk && aufOk; done++; if (ok) right++; $('#qscore').textContent = score();
      const mine = S.gen; try { S.user[`${stage}:${c.id}`] = await post('/api/review', { quiz: true, stage, case_id: c.id, rating: !caseOk ? 1 : !aufOk ? 2 : (recogMs < 1500 ? 4 : 3), recog_ms: recogMs, angle: angleOf(stage, c, a, rot), auf_ok: aufOk ? 1 : 0, confused_with: caseOk ? null : caseChoice }); } catch (e) { toast(`That was not saved: ${e.message}`); }
      if (mine !== S.gen) return;
      $('#qres').hidden = false;
      const r = recognition(stage, c, a), secs = (recogMs / 1000).toFixed(2);
      $('#qres').innerHTML = `<b class="${ok ? 'good' : 'bad'}">${!caseOk ? `✗ It was ${esc(caseLabel(stage, c))}` : aufOk ? `✓ Right, in ${secs} s` : `✗ Right case, but the top turn was ${needed.map(t => t || 'none').join(' or ')}`}</b><div>${chunksHtml(a)}</div>
        <dl class="recog">${r.rows.slice(0, 2).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      $('#qbar').insertAdjacentHTML('afterbegin', '<button class="primary" id="qnext">Next <kbd>Space</kbd></button>');
      appear($('#qres')); applyFocus($('#qres')); $('#qnext').onclick = () => { off(); next(); };
      shown = true;
    };
    const answer = async id => {
      if (answered) return;
      if (stage2) { stage2 = false; answered = true; return finalize(needed.includes(id)); }
      answered = true; recogMs = timer.stop(); caseChoice = id; caseOk = String(id) === String(c.id);
      $('#qch').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('yes', String(b.dataset.id) === String(c.id)); b.classList.toggle('no', !caseOk && b.dataset.id === String(id)); });
      if (withAuf && caseOk) {
        answered = false; stage2 = true;
        $('#qbar').insertAdjacentHTML('afterend', `<div class="muted" id="qa">Which turn of the top brings it to the angle your alg starts from?</div><div class="rate" id="qauf">${AUFS.map(([v, l], i) => `<button data-auf="${v}">${i + 1} ${l}</button>`).join('')}</div>`);
        $('#qauf').onclick = e => { if (e.target.dataset.auf !== undefined && stage2) { $('#qauf').remove(); $('#qa').remove(); answer(e.target.dataset.auf); } };
        return;
      }
      await finalize(true);
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); off(); cancelTimers(); return leave(); }
      if (answered && !stage2) { if (shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); off(); next(); } return; }
      const i = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'asdf'.indexOf(e.key.toLowerCase());
      if (stage2) { if (i >= 0 && AUFS[i]) { $('#qauf')?.remove(); $('#qa')?.remove(); answer(AUFS[i][0]); } return; }
      if (i >= 0 && choices[i]) answer(choices[i].id);
    };
    off = onViewKey(onKey);
    $('#qch').onclick = e => { const b = e.target.closest('[data-id]'); if (b) answer(b.dataset.id); };
    $('#qquit').onclick = () => { off(); cancelTimers(); leave(); };
  };
  next();
}

// ---------- drill / session ----------
/** A case you picked yourself. Only one you do not know yet is shown as new, with the alg to study first. */
export function pick(stage, id, reason = 'your pick') {
  const st = stateOf(stage, id);
  return { kind: st.reps || !['unseen', 'learning'].includes(st.status) ? 'review' : 'new', stage, case_id: String(id), reason };
}
/** The next step after a round: what else is due in the same sets, or the next case not yet started, in plan order. [words, items] or null. */
export function afterDrill(done) {
  const stages = [...new Set(done.map(x => x[0]))], had = new Set(done.map(([st, id]) => `${st}:${id}`)), cases = st => S.data.stages[st] || [];
  const due = stages.flatMap(st => cases(st).filter(c => { const s = stateOf(st, c.id); return !had.has(`${st}:${c.id}`) && s.due && !['unseen', 'suspended'].includes(s.status) && new Date(s.due) <= new Date(); }).map(c => pick(st, c.id, 'due')));
  if (due.length) return [`${due.length} more ${due.length === 1 ? 'is' : 'are'} due`, due.slice(0, 10)];
  const plan = (S.plan?.stages || []).flatMap(s => s.cases), order = [...plan, ...stages.flatMap(st => cases(st).map(c => `${st}:${c.id}`))];
  const key = order.find(k => { const [st, id] = k.split(':'); return stages.includes(st) && !had.has(k) && stateOf(st, id).status === 'unseen' && caseOf(st, id); });
  if (!key) return null;
  const [st, id] = key.split(':');
  return [`Next: ${st.toUpperCase()} ${id}`, [pick(st, id, 'next in line')]];
}
export function startDrill(items, back = null) {      // back = [label, function] for a drill started from a case panel
  const leave = back ? back[1] : () => switchTab(S.tab);
  cancelTimers();
  const queue = items.filter(i => i.stage !== 'cross'), warm = items.some(i => i.stage === 'cross'); let idx = 0; const reviewed = new Map(), returns = new Map();
  if (!queue.length) return warm ? switchTab('cross') : toast('Nothing to drill right now.');
  loadSlow(); intoPage();
  const step = async () => {
    if (idx >= queue.length) {
      const cases = [...reviewed.values()], done = cases.length, first = cases.map(([st, id]) => S.user[`${st}:${id}`]?.due).filter(Boolean).sort()[0], name = ([st, id]) => `${st.toUpperCase()} ${id}`;
      const after = warm || !done ? null : afterDrill(cases), again = items.length === 1 ? 'Same case again' : back ? 'Once more' : '';
      $('#view').innerHTML = `<div class="drill"><h3>Done</h3><p class="muted">${done} ${done === 1 ? 'case' : 'cases'} reviewed.${first ? ` ${done === 1 ? `${esc(name(cases[0]))} comes` : 'The first of them comes'} back ${comesBack(first)}.` : ''}</p>${warm ? '<p><button class="primary" id="wu">Start the 5-minute Cross warm-up</button></p>' : ''}<p class="row center">${after ? `<button class="primary" id="nextstep">${esc(after[0])}</button>` : ''}${again ? `<button id="again">${again}</button>` : ''}<button ${warm || after ? '' : 'class="primary"'} id="home">${back ? esc(back[0]) : 'Back'}</button></p></div>`;
      $('#again')?.addEventListener('click', () => startDrill(items, back));
      $('#nextstep')?.addEventListener('click', () => startDrill(after[1], back));
      $('#wu')?.addEventListener('click', () => switchTab('cross')); $('#home').onclick = leave; return;
    }
    const it = queue[idx], stage = it.stage, c = caseOf(stage, it.case_id), st = stateOf(stage, c.id);
    const slot = stage !== 'f2l' ? undefined : slotOf(c, store.getItem('f2lAny') === '1' ? SLOTS[Math.floor(Math.random() * 4)][0] : slotNow());
    const a = activeAlg(stage, c, slot), study = it.kind === 'new' && !st.reps;
    const spin = study ? 0 : Math.floor(Math.random() * 4);               // the first time, the picture is the cube of the player below it: same angle, same colours
    const scrambleUrl = `/api/scramble?event=${stage}&case=${encodeURIComponent(c.id)}${slot ? '&turn=' + c.slots[slot].k : ''}`;
    const rot = study ? startAngle(stage, a) : pickTurn(stage, c, a), first = stage === 'f2l' ? '' : firstTurn(stage, c, a, rot);
    const physical = !!S.physical && ['oll', 'pll', 'f2l'].includes(stage);
    const gen = S.gen;
    const scr = physical ? await api(scrambleUrl).catch(() => null) : null;
    if (gen !== S.gen) return;
    const svg = physical && scr ? `<div class="scr alg" style="font-size:22px;margin:14px 0">${esc(scr.scramble)}</div>` : practiceDiagram(stage, c, a, 170, rot, spin, slot);
    let phase = (physical && scr) || study ? -1 : 0, recog = 0, exec = 0, timer = null;
    const idle = study ? 'Watch the alg, then do it on your cube until it goes three times without looking. Start when you want to be timed.' : 'Do the scramble on your cube, then start.';
    const HINT = ['Which case is it? Stop the clock as soon as you know.', 'Now do the alg.'], GO = ['I know it', 'Done'];
    $('#view').innerHTML = `<div class="drill"><div class="muted">${queue.length > 1 ? `${idx + 1} of ${queue.length}. ` : ''}${['new', 'overdue'].includes(it.kind) ? `<span class="kind kind-${it.kind}">${it.kind === 'new' ? 'New' : 'Overdue'}</span>` : `<span class="why">${esc(it.reason)}</span>`}</div>
      ${svg}<div class="big" id="clock">0.00</div><div id="hint" class="muted">${phase === -1 ? idle : HINT[0]}</div><div class="forcube"></div>
      <div class="dbar"><div class="dmain"><div class="row go"><button class="primary" id="go">${phase === -1 ? 'Start' : GO[0]} <kbd>Space</kbd></button></div>
      <div class="rate" id="rate" hidden>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}</div></div>
      <div class="dkeep"><button class="ghost" id="peek" ${study ? 'hidden' : ''}>Show the alg <kbd>H</kbd></button> ${queue.length > 1 ? '<button class="ghost" id="skip">Skip</button> ' : ''}<button class="ghost" id="quit">${back ? esc(back[0]) : 'End session'}</button></div></div><div id="reveal" class="panel" hidden></div></div>`;
    fade($('#view .drill > svg'));
    const began = performance.now(), whole = () => !(S.cut > began);      // the window was not hidden in between
    const startClock = () => { timer = startTimer($('#clock')); };
    if (phase === 0) startClock();
    if (!physical && ['oll', 'pll', 'f2l'].includes(stage)) api(scrambleUrl).then(r => { const h = $('.drill .forcube'); if (h && gen === S.gen && queue[idx] === it) h.insertAdjacentHTML('beforeend', `<details class="muted"><summary>Scramble for your cube</summary><span class="alg">${esc(r.scramble)}</span></details>`); }).catch(() => {});
    // what is about the picture may show while the alg is timed; the alg itself only afterwards, or when asked for
    const held = `${(stage === 'oll' || stage === 'pll') && !physical ? `${topFirst(first)}` : ''}${physical && scr && stage === 'f2l' ? `${topFirst(scr.first, a.pre_auf)}. ` : ''}${slot ? `Slot: ${SLOTS.find(x => x[0] === slot)[1].toLowerCase()}` : ''}`;
    const reveal = (full = true) => { $('#reveal').hidden = !full && !held; $('#reveal').innerHTML = `${full ? `<b>${stage.toUpperCase()} ${esc(c.id)}</b> ${esc(c.group)}<div>${chunksHtml(a)}</div>${noteLines(stage, c.id, a.alg)}` : ''}<div class="muted">${held}</div>`; applyFocus($('#reveal')); appear($('#reveal')); };
    let peeked = null;                  // the part of the try you looked at the alg in
    const peek = () => { if (peeked !== null || phase === 2 || study && phase === -1) return; peeked = phase; $('#peek').hidden = true; reveal(); };
    if (study) {
      reveal();
      if (!physical) { $('#reveal').classList.add('study'); $('#reveal').insertAdjacentHTML('beforeend', '<div id="studycube"></div>'); mountPlayer($('#studycube'), { ...(slot ? playback(c.slots[slot].setup, a, a.pre_auf || '') : playback(c.fixed_setup, a)), size: 180 }); }
    }
    let off, rated = false;
    const finish = async rating => {
      if (rated || peeked !== null && rating > 2) return;                 // a second key or click while saving
      rated = true;
      // a time with the alg in view is not a time from memory, so it is not kept
      const known = (peeked === null || peeked === 1) && whole(), timed = peeked === null && whole();
      try {
      S.user[`${stage}:${c.id}`] = await post('/api/review', { stage, case_id: c.id, rating, recog_ms: known ? recog : null, exec_ms: timed ? exec : null, total_ms: timed ? recog + exec : null, angle: physical || study ? null : angleOf(stage, c, a, rot) });
      } catch (e) { rated = false; return toast(`That was not saved: ${e.message}`); }
      off();
      if (gen !== S.gen) return;
      reviewed.set(`${stage}:${c.id}`, [stage, c.id]);
      // a new case comes in a block: straight away once more, then again after others. Alone in the drill it is not repeated
      const again = { ...it, kind: 'review', reason: rating === 1 ? 'missed earlier' : 'new today', block: study && queue.length - idx > 1 };
      if (again.block && rating < 4) comeAgain(queue, again, returns, `${stage}:${c.id}`, idx + 1, 0);
      else if (it.block && rating < 4 || oncemore(rating, false, queue.length - idx - 1)) comeAgain(queue, again, returns, `${stage}:${c.id}`, idx + 1);
      idx++; step();
    };
    const label = l => { $('#go').innerHTML = `${l} <kbd>Space</kbd>`; };
    const advance = () => {
      if (phase === -1) { phase = 0; $('#studycube')?.remove(); if (study) $('#reveal').hidden = true; $('#peek').hidden = peeked !== null; startClock(); $('#hint').textContent = HINT[0]; label(GO[0]); }
      else if (phase === 0) { recog = timer.stop(); phase = 1; startClock(); $('#hint').textContent = HINT[1]; label(GO[1]); reveal(peeked !== null); }
      else if (phase === 1) {
        exec = timer.stop(); phase = 2; $('#rate').hidden = false; $('.drill .go').style.visibility = 'hidden';      // the four answers stand in its place
        $('#clock').textContent = ((recog + exec) / 1000).toFixed(2);
        reveal(); $('#peek').hidden = true;
        $('#rate').innerHTML = [['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-r="${k}" ${peeked !== null && k > 2 ? 'disabled' : ''}><kbd>${k}</kbd> ${l}</button>`).join('');
        $('#hint').textContent = `${(recog / 1000).toFixed(2)} s to recognise, ${(exec / 1000).toFixed(2)} s for the alg. ${peeked !== null ? 'You looked at the alg, so only Again or Hard. ' : ''}How did it go?`;
      }
    };
    const onKey = e => {
      if (e.target.matches?.('input,select,textarea')) return;
      if (e.key === ' ') { e.preventDefault(); if (!e.repeat) advance(); }
      else if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); peek(); }
      else if (phase === 2 && '1234'.includes(e.key) && e.key) finish(+e.key);
      else if (e.key === 'Escape') { e.preventDefault(); off(); cancelTimers(); leave(); }
    };
    $('#go').onclick = e => { e.currentTarget.blur(); advance(); };
    $('#peek').onclick = e => { e.currentTarget.blur(); peek(); };
    off = onViewKey(onKey);
    $('#rate').onclick = e => { const b = e.target.closest('[data-r]'); if (b) finish(+b.dataset.r); };
    $('#skip')?.addEventListener('click', () => { off(); [...S.timers].forEach(h => h.stop()); idx++; step(); });
    $('#quit').onclick = () => { off(); cancelTimers(); leave(); };
  };
  step();
}

// ---------- left hand and back slots ----------
const SIDES = [['TL', 'Triggers, left hand'], ['FL', 'Pairs, front left'], ['BL', 'Pairs, back left'], ['BR', 'Pairs, back right'],
  ['TR', 'Triggers, right hand'], ['FR', 'Pairs, front right']];
const sideName = k => SIDES.find(x => x[0] === k)[1];
const readStore = (key, otherwise) => { try { return JSON.parse(store.getItem(key)) || otherwise; } catch { return otherwise; } };
const chosenSides = () => { const k = readStore('sidesKinds', null)?.filter(x => SIDES.some(s => s[0] === x)); return k?.length ? k : SIDES.map(s => s[0]); };
const usualText = times => { const ms = usualSide(times); return ms === null ? 'not timed yet' : `${(ms / 1000).toFixed(2)} s`; };
/** The first screen: which sides the round is made of. */
export function startSides() {
  cancelTimers();
  const on = new Set(chosenSides()), chip = ([k, name]) => `<button class="sidechip" data-kind="${k}" aria-pressed="${on.has(k)}">${name}</button>`;
  $('#view').innerHTML = `<div class="page">${head('Left hand and back slots')}
    <p class="muted">${SIDE_ROUND} in a round. Do each one on your cube and press Space. The times show which side is behind. Nothing here counts as a review.</p>
    <div class="row sidechips">${SIDES.slice(0, 4).map(chip).join('')}</div>
    <p class="muted">To compare with:</p><div class="row sidechips">${SIDES.slice(4).map(chip).join('')}</div>
    <div class="row"><button class="primary" id="sidego">Start</button><button class="ghost" id="sideback">Back</button></div></div>`;
  $('#view').querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
    const k = b.dataset.kind;
    if (on.has(k) && on.size === 1) return toast('Keep at least one.');
    on.has(k) ? on.delete(k) : on.add(k);
    b.setAttribute('aria-pressed', String(on.has(k)));
    store.setItem('sidesKinds', JSON.stringify([...on]));
  });
  $('#sidego').onclick = () => runSides(SIDES.map(s => s[0]).filter(k => on.has(k)));
  $('#sideback').onclick = () => switchTab('practice');
}
function runSides(chosen) {
  const hand = rightHanded(triggers()), kinds = hand.length ? chosen : chosen.filter(k => k[0] !== 'T');
  if (!kinds.length) return toast('No trigger for this. Add one with R moves under Settings.');
  const cases = S.data.stages.f2l.filter(c => stateOf('f2l', c.id).status !== 'suspended');
  const bag = list => { let left = []; return () => { if (!left.length) left = [...list].sort(() => Math.random() - .5); return left.pop(); }; };
  const nextCaseOf = bag(cases.length ? cases : S.data.stages.f2l), nextTrigger = bag(hand);
  const items = sideRound(kinds).map(kind => kind[0] === 'T' ? { kind, t: nextTrigger() } : { kind, c: nextCaseOf() });
  let idx = 0;
  const step = () => {
    if (idx >= items.length) return doneSides(kinds, chosen);
    const { kind, t, c } = items[idx], left = kind === 'TL';
    let picture, after;
    if (t) {
      const moves = left ? mirrorAlg(t.moves) : t.moves;
      picture = `<div><b>${esc(t.name)}</b><div class="alg sidemoves">${esc(moves)}</div></div>`;
      after = left ? `<p class="muted">With the right hand this is <span class="alg">${esc(t.moves)}</span></p>` : '';
    } else {
      const a = activeAlg('f2l', c, kind), turn = turnOf('f2l', c, a);
      picture = `<div class="sidefr">${diagram('f2l', c, a, 170, 'top', 0, kind)}<span class="sidef">F</span><span class="sider">R</span></div>`;
      after = `<p><b>F2L ${esc(c.id)}</b></p><div class="bigalg">${turn ? `<span class="pre">${esc(turn)}</span> ` : ''}${chunksHtml(a)}</div>`;
    }
    $('#view').innerHTML = `<div class="drill sides"><div class="muted">${idx + 1} of ${items.length}</div><p>${sideName(kind)}</p>
      <div class="sidepic">${picture}</div><div class="big" id="clock">0.00</div>
      <div class="row center"><button class="primary sidego" id="go">Done <kbd>Space</kbd></button><button class="ghost" id="quit">Stop</button></div>
      <div class="sideafter" id="reveal">${c ? `<details class="muted"><summary>Scramble for your cube</summary><span class="alg">${esc(c.slots[kind].setup)}</span></details>` : ''}</div></div>`;
    const began = performance.now(), timer = startTimer($('#clock'));
    let done = false, off;
    const advance = () => {
      if (done) { off(); idx++; return step(); }
      done = true;
      const ms = timer.stop();
      if (!(S.cut > began)) store.setItem('sidesTimes', JSON.stringify(keepSide(readStore('sidesTimes', {}), kind, Math.round(ms))));
      $('#reveal').innerHTML = after; applyFocus($('#reveal')); appear($('#reveal'));
      $('#go').innerHTML = 'Next <kbd>Space</kbd>';
    };
    const stop = () => { off(); cancelTimers(); startSides(); };
    off = onViewKey(e => {
      if (e.key === ' ') { e.preventDefault(); if (!e.repeat) advance(); }
      else if (e.key === 'Escape') { e.preventDefault(); stop(); }
    });
    $('#go').onclick = e => { e.currentTarget.blur(); advance(); };
    $('#quit').onclick = stop;
  };
  step();
}
/** The usual time of each side, beside the front right or the right hand. */
function doneSides(kinds, chosen) {
  const kept = readStore('sidesTimes', {});
  const rows = kinds.map(k => {
    const other = k === 'TL' ? 'TR' : ['FL', 'BL', 'BR'].includes(k) ? 'FR' : null;
    return `<tr><th scope="row">${sideName(k)}</th><td>${usualText(kept[k])}</td><td>${other ? `${sideName(other)}: ${usualText(kept[other])}` : ''}</td></tr>`;
  });
  $('#view').innerHTML = `<div class="drill sides"><h3>Done</h3><p class="muted">The usual time of each, over your last 30 tries.</p>
    <table class="sidetable">${rows.join('')}</table>
    <p class="row center"><button class="primary" id="again">Another round</button><button id="home">Back</button></p></div>`;
  $('#again').onclick = () => runSides(chosen);
  $('#home').onclick = () => startSides();
}
