// A speed round for a case you know but turn slowly: slow, then fast with the alg in view, then from memory among other cases.
// Its times are saved apart from the drills and it never changes when the case comes back.
import { store } from './store.js';
import { appear, fade } from './motion.js';
import { $, esc, post, S, caseOf, stateOf, startTimer, cancelTimers, onViewKey, toast } from './core.js';
import { activeAlg, SLOTS, slotNow, slotOf, chunksHtml, applyFocus, practiceDiagram } from './cases.js';
import { switchTab } from './app.js';
import { firstTurn, startAngle } from './practice.js';
import { SLOW_TRIES, FAST_TRIES, pickOthers, dealSpeed, speedSummary } from './speed-rules.js';

const secs = ms => `${(ms / 1000).toFixed(2)} s`;

export function startSpeedRound(stage, id, back = null) {      // back: see startDrill
  const leave = () => { cancelTimers(); back ? back[1]() : switchTab(S.tab); };
  cancelTimers();
  id = String(id);
  const gen = S.gen, c = caseOf(stage, id);
  const deal = dealSpeed(id, pickOthers(stage, id, S.data.stages[stage].map(x => x.id), S.user));
  const steps = SLOW_TRIES + FAST_TRIES + deal.length, fast = [], own = [];
  let at = 0, keys = {};                                        // at = steps behind you; keys = what the screen on show answers to

  const slotFor = (x, chosen) => stage !== 'f2l' ? undefined : slotOf(x, chosen);
  const slotName = slot => slot ? `Slot: ${SLOTS.find(x => x[0] === slot)[1].toLowerCase()}` : '';
  const screen = (body, buttons) => {
    $('#view').innerHTML = `<div class="drill"><div class="muted">Speed round, ${stage.toUpperCase()} ${esc(id)}. ${at + 1} of ${steps}</div><div class="sbody">${body}</div>
      <div class="dbar"><div class="row go">${buttons}</div><button class="ghost dend" id="quit">${back ? esc(back[0]) : 'End round'}</button></div></div>`;
    $('#quit').onclick = leave;
    keys = {};
  };
  const button = (sel, key, fn) => { keys[key] = fn; $(sel).onclick = e => { e.currentTarget.blur(); fn(); }; };
  const go = (words, fn) => { $('#go').innerHTML = `${words} <kbd>Space</kbd>`; button('#go', ' ', fn); };
  const GO = '<button class="primary" id="go"></button>';
  const times = () => fast.length ? `<p class="muted">Your fast tries: ${fast.map(secs).join(', ')}</p>` : '';

  // parts one and two: the alg is on the screen
  const shown = (text, more = '') => {
    const slot = slotFor(c, slotNow()), a = activeAlg(stage, c, slot);
    screen(`${practiceDiagram(stage, c, a, 170, startAngle(stage, a), 0, slot)}<div class="panel">${chunksHtml(a)}<div class="muted">${slotName(slot)}</div></div>${more}<p class="muted" id="hint">${text}</p>`, GO);
    applyFocus($('#view')); fade($('#view .sbody > svg'));
  };
  const slow = () => {
    shown('Do it slowly and without a pause.');
    go('Done', () => { at++; at < SLOW_TRIES ? slow() : quick(); });
  };
  const quick = () => {
    shown('As fast as you can. A mistake is fine here.', `<div class="big" id="clock">0.00</div>${times()}`);
    go('Start', () => {
      const timer = startTimer($('#clock'));
      go('Done', () => { fast.push(timer.stop()); at++; fast.length < FAST_TRIES ? quick() : ready(); });
    });
  };

  // part three: from memory, the case among a few others
  const ready = () => {
    screen(`<div class="big" id="clock">0.00</div>${at === SLOW_TRIES + FAST_TRIES ? times() : ''}<p class="muted" id="hint">Get your hands ready. When the picture shows, stop the clock as soon as you know the case, then do the alg.</p>`, GO);
    go('Start', timed);
  };
  const timed = () => {
    const x = caseOf(stage, deal[at - SLOW_TRIES - FAST_TRIES]);
    const slot = slotFor(x, store.getItem('f2lAny') === '1' ? SLOTS[Math.floor(Math.random() * 4)][0] : slotNow());
    const a = activeAlg(stage, x, slot), spin = Math.floor(Math.random() * 4), rot = Math.floor(Math.random() * 4);
    screen(`${practiceDiagram(stage, x, a, 170, rot, spin, slot)}<div class="big" id="clock">0.00</div><div id="hint" class="muted">Which case is it? Stop the clock as soon as you know.</div>
`, GO);
    $('#view .dbar').insertAdjacentHTML('afterend', '<div id="reveal" class="panel" hidden></div>');
    fade($('#view .sbody > svg'));
    let timer = startTimer($('#clock'));
    go('I know it', () => {
      const recog = timer.stop();
      timer = startTimer($('#clock'));
      $('#hint').textContent = 'Now do the alg.';
      go('Done', () => answer(x, a, slot, rot, recog, timer.stop()));
    });
  };
  const answer = (x, a, slot, rot, recog, exec) => {
    const first = stage === 'f2l' ? '' : firstTurn(stage, x, a, rot), turn = stage === 'f2l' ? slotName(slot) : first ? `Turn the top ${first} first` : 'No turn of the top needed first';
    $('#clock').textContent = ((recog + exec) / 1000).toFixed(2);
    $('#hint').textContent = `${secs(recog)} to recognise, ${secs(exec)} for the alg. Did it work?`;
    $('#reveal').hidden = false;
    $('#reveal').innerHTML = `<b>${stage.toUpperCase()} ${esc(x.id)}</b> ${esc(x.group)}<div>${chunksHtml(a)}</div><div class="muted">${turn}</div>`;
    applyFocus($('#reveal')); appear($('#reveal'));
    $('#view .row.go').innerHTML = '<button class="primary" id="worked">It worked <kbd>Space</kbd></button><button id="wrong">It went wrong <kbd>X</kbd></button>';
    keys = {};
    let rated = false;
    const rate = ok => {
      if (rated) return;                                        // a second click while the round is saved
      rated = true;
      if (String(x.id) === id) own.push({ ok, ms: exec });
      at++;
      at < steps ? ready() : finish();
    };
    button('#worked', ' ', () => rate(true));
    button('#wrong', 'x', () => rate(false));
  };

  const finish = async () => {
    keys = {};                                                  // a second press while saving
    const s = speedSummary(own, stateOf(stage, id).telemetry?.exec_ms || []);
    let last = null;
    try {
      last = (await post('/api/rounds', { kind: 'speed', stage, ids: [id], tries: s.tries, wrong: s.wrong, ms: s.ms })).last;
    } catch { toast('That round could not be saved'); }
    if (gen !== S.gen) return;
    const before = last ? `<p class="muted">Last round, ${esc(new Date(last.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }))}: ${last.ms != null ? secs(last.ms) : `no time, ${last.tries - last.wrong} of ${last.tries} worked`}.</p>` : '';
    $('#view').innerHTML = `<div class="drill"><h3>Round done</h3><p class="muted">${stage.toUpperCase()} ${esc(id)}</p>
      ${s.ms != null ? `<p>Turning time: <b>${secs(s.ms)}</b>, the middle of the tries that worked. ${s.worked} of ${s.tries} worked.</p>`
        : `<p>${s.worked} of ${s.tries} worked. The speed was too high. Do the next round a little slower.</p>`}
      ${s.usual != null ? `<p class="muted">Usually ${secs(s.usual)} in drills.</p>` : ''}${before}
      <p class="muted">A speed round does not change when the case comes back, and its times are kept apart from your drills.</p>
      <p class="row center"><button class="primary" id="again">Another round</button><button id="home">${back ? esc(back[0]) : 'Back'}</button></p></div>`;
    $('#again').onclick = () => startSpeedRound(stage, id, back);
    $('#home').onclick = leave;
  };

  onViewKey(e => {
    if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); return leave(); }
    const fn = keys[e.key.toLowerCase()];
    if (fn) { e.preventDefault(); if (!e.repeat) fn(); }
  });
  slow();
}
