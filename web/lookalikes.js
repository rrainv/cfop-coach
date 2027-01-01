// Lookalike drills: a few cases that are easy to mix up, from every side, until you can tell them apart.
import { $, esc, api, post, S, caseOf, startTimer, cancelTimers, onViewKey, head, toast } from './core.js';
import { activeAlg, algsOf, chunksHtml, applyFocus, tokenize, recognition, landed } from './cases.js';
import { dealRound, twinTurn, sameStart, turnsTo, turnWord } from './reading.js';
import { mostMixed } from './coach-notes.js';
import { rotateMask } from './svg.js';
import { appear } from './motion.js';
import { openCase, openCompare } from './modal.js';
import { switchTab } from './app.js';

const secs = ms => `${(ms / 1000).toFixed(1)} s`;
const middle = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const caseName = (stage, id) => { const c = caseOf(stage, id); return `${stage.toUpperCase()} ${id}${String(c.name) !== String(id) ? `, ${c.name}` : ''}`; };
const WHY = { mixed: 'Cases you mix up', back: 'Due again', learning: 'With a case you are learning', rest: 'All the others' };
const also = p => p.also ? `<span class="muted">${esc(p.also[0].toUpperCase() + p.also.slice(1))}</span>` : '';   // what settles it from this side
const record = s => s.tries ? `${s.wrong ? `${s.wrong} of your last ${s.tries} wrong` : `Last ${s.tries} all right`}${s.ms ? `, usually ${secs(s.ms)}` : ''}` : s.why === 'mixed' ? 'Mixed up in a quiz' : 'Not tried yet';
const onDay = d => new Date(`${d}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const returns = s => s.back && s.why !== 'back' ? `. Back on ${onDay(s.back)}` : '';

export async function renderLookalikes(stage = S.lookStage || 'oll') {
  S.lookStage = stage;
  const gen = S.gen, sets = (await api('/api/lookalikes')).filter(s => s.stage === stage);
  if (gen !== S.gen) return;
  const back = `<button id="lback">Back to ${stage.toUpperCase()}</button>`;
  $('#view').innerHTML = `<div class="page">${head(`${stage.toUpperCase()} lookalikes`, back)}
    <p>Pick a set. You see each case from all four sides, in the top, front and right view, and say which one it is. This does not change when a case comes up for review. A set you once mixed up comes back on Today 1, 4 and 14 days after rounds that go well.</p>
    ${Object.entries(WHY).map(([why, title]) => { const mine = sets.filter(s => s.why === why); return mine.length ? `${mine.length < sets.length || why !== 'rest' ? `<h3>${title}</h3>` : ''}${mine.map(s => `<div class="session-item"><b>${esc(s.name)}</b><span class="muted">${s.ids.map(esc).join(', ')}</span><span class="muted">${record(s)}${returns(s)}</span><div class="grow"></div>
      <button class="ghost sm" data-cmp="${esc(s.id)}">Compare</button><button class="sm" data-go="${esc(s.id)}">Drill</button></div>`).join('')}` : ''; }).join('')}</div>`;
  $('#lback').onclick = () => switchTab(stage);
  $('#view').onclick = e => {
    const { go, cmp } = e.target.dataset, s = sets.find(x => x.id === (go || cmp)); if (!s) return;
    if (go) startLookalikes(stage, s.ids, s.name); else openCompare(stage, s.name, s.ids);
  };
}

/** One round. `back` = [button text, function] when it was started from somewhere else than the list. */
export function startLookalikes(stage, ids, name, back = ['Other sets', () => switchTab('lookalikes', stage)]) {
  ids = ids.map(String);
  const deal = dealRound(ids), log = [], leave = () => { cancelTimers(); back[1](); };
  $('#view').onclick = null;
  const alg = id => activeAlg(stage, caseOf(stage, id)), maskOf = id => alg(id).exec_mask || caseOf(stage, id).canonical_mask;
  const pic = (id, r, size, mark, spin = 0) => landed(stage, caseOf(stage, id), alg(id), r, { size, mark, spin });
  const step = () => {
    cancelTimers();
    if (log.length === deal.length) return finish();
    const { id, r } = deal[log.length], spin = Math.floor(Math.random() * 4), gen = S.gen; let answered = false, waiting = false;
    $('#view').innerHTML = `<div class="drill"><div class="muted">${esc(name)}. ${log.length + 1} of ${deal.length}</div>${pic(id, r, 190, false, spin)}
      <div class="clock" style="font-size:34px;padding:6px" id="lclock">0.00</div>
      <div class="rate quiz still" id="lch">${ids.map((x, i) => `<button data-id="${esc(x)}"><kbd>${i + 1}</kbd> ${esc(caseName(stage, x))}</button>`).join('')}</div>
      <div class="dbar" id="lbar"><button class="ghost dend" id="lquit">${esc(back[0])}</button></div><div id="lres" class="panel" hidden></div></div>`;
    const timer = startTimer($('#lclock'));
    const answer = said => {
      if (answered) return; answered = true;
      const ms = timer.stop(), ok = said === id; log.push({ id, said, ms });
      post('/api/lookalikes', { stage, shown: id, said, ms }).catch(() => toast('That answer could not be saved'));
      $('#lch').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('yes', b.dataset.id === id); b.classList.toggle('no', !ok && b.dataset.id === said); });
      if (ok) return setTimeout(() => { if (gen === S.gen) step(); }, 450);
      waiting = true;
      const rec = recognition(stage, caseOf(stage, id), alg(id)), way = rec.land.find(p => p.r.includes(r));
      const other = stage === 'oll' ? twinTurn(rotateMask(maskOf(id), r), maskOf(said)) : r;
      $('#lres').hidden = false;
      $('#lres').innerHTML = `<b class="bad">It was ${esc(caseName(stage, id))}</b>
        <div class="landrow two"><figure>${pic(id, r, 130, true, spin)}<b>${stage.toUpperCase()} ${esc(id)}</b><figcaption><span>F: ${esc(way.front)}</span><span>R: ${esc(way.right)}</span>${also(way)}<span>Turn to your alg: <b class="alg">${turnsTo(way.r, stage === 'pll' ? alg(id).pre_auf || '' : '').map(turnWord).join(' or ')}</b></span></figcaption></figure>
        ${sideBySide(said, other, spin)}</div><p class="cmprule">${tokenize(rec.check)}</p>`;
      $('#lbar').insertAdjacentHTML('afterbegin', '<button class="primary" id="lnext">Next <kbd>Space</kbd></button>');
      applyFocus($('#lres')); appear($('#lres')); $('#lnext').onclick = step;
    };
    const sideBySide = (x, k, sp) => { const w = recognition(stage, caseOf(stage, x), alg(x)).land.find(p => p.r.includes(k)); return `<figure>${pic(x, k, 130, true, sp)}<b>${stage.toUpperCase()} ${esc(x)}</b><figcaption><span>F: ${esc(w.front)}</span><span>R: ${esc(w.right)}</span>${also(w)}</figcaption></figure>`; };
    $('#lch').onclick = e => { const b = e.target.closest('button'); if (b) answer(b.dataset.id); };
    $('#lquit').onclick = leave;
    onViewKey(e => {
      if (e.key === 'Escape') { e.preventDefault(); return leave(); }
      if (waiting) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); step(); } return; }
      const i = '123456'.indexOf(e.key); if (!e.repeat && i >= 0 && ids[i]) answer(ids[i]);
    });
  };
  const finish = () => {
    const gen = S.gen, right = log.filter(x => x.said === x.id);
    post('/api/rounds', { kind: 'look', stage, ids, tries: log.length, wrong: log.length - right.length, ms: right.length ? middle(right.map(x => x.ms)) : null })
      .then(r => { const h = $('#lback2'); if (h && gen === S.gen && r.back) h.textContent = `This set comes back on Today on ${onDay(r.back)}.`; }).catch(() => toast('That round could not be saved'));
    const rows = ids.map(id => { const mine = log.filter(x => x.id === id), good = mine.filter(x => x.said === id), said = [...new Set(mine.filter(x => x.said !== id).map(x => x.said))];
      return `<tr><td><button class="ghost sm" data-open="${esc(id)}">${esc(caseName(stage, id))}</button></td><td>${good.length} of ${mine.length}</td><td>${good.length ? secs(middle(good.map(x => x.ms))) : ''}</td><td>${said.map(esc).join(', ')}</td></tr>`; }).join('');
    $('#view').innerHTML = `<div class="page">${head('Round done')}<p class="muted">${esc(name)}. The time is your usual one when you were right.</p>
      <table class="table"><tr><th>Case</th><th>Right</th><th>Time</th><th>Taken for</th></tr>${rows}</table>${mixedTip(stage, log)}<p class="muted" id="lback2"></p>${alignTip(stage, ids)}
      <p class="row"><button class="primary" id="lagain">Another round <kbd>Space</kbd></button><button id="lquit">${esc(back[0])}</button></p></div>`;
    applyFocus($('#view'));
    const again = () => startLookalikes(stage, ids, name, back);
    $('#lagain').onclick = again; $('#lquit').onclick = leave;
    $('#view').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openCase(stage, b.dataset.open); };
    onViewKey(e => { if (e.key === 'Escape') { e.preventDefault(); leave(); } else if (e.key === ' ') { e.preventDefault(); again(); } });
  };
  step();
}

/** The pair to sort out before another round, with what settles it. */
function mixedTip(stage, log) {
  const m = mostMixed(log);
  if (!m) return log.every(x => x.said === x.id) ? '<p>All right this round.</p>' : '';
  const [a, b] = m.ids;
  return `<div class="panel"><p>You took ${esc(caseName(stage, a))} and ${esc(caseName(stage, b))} for each other ${m.times} times. Look for this first:</p><p class="cmprule">${tokenize(recognition(stage, caseOf(stage, a), activeAlg(stage, caseOf(stage, a))).check)}</p></div>`;
}

/** Two OLLs whose algs start from different positions: another alg may let you turn while you look. Only a suggestion. */
function alignTip(stage, ids) {
  if (stage !== 'oll' || ids.length !== 2) return '';
  const [a, b] = ids.map(id => activeAlg('oll', caseOf('oll', id)));
  if (!a.exec_mask || !b.exec_mask || a.exec_mask.slice(0, 9) === b.exec_mask.slice(0, 9)) return '';
  for (const [mine, id] of [[a, ids[1]], [b, ids[0]]]) {
    const others = algsOf('oll', caseOf('oll', id)).filter(x => x.exec_mask), i = sameStart(mine.exec_mask, others.map(x => x.exec_mask));
    if (i >= 0) return `<div class="panel"><p>Your two algs start from different positions, so you have to decide before you turn. OLL ${esc(id)} also has an alg that starts where your other one does. With it you could turn while you look.</p><div>${chunksHtml(others[i])}</div><p><button data-open="${esc(id)}">Open OLL ${esc(id)}</button></p></div>`;
  }
  return '';
}
