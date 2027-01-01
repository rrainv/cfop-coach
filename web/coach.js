// The coach's rounds on your own cube: the check-up, a session, a lesson's practice. The page that offers them is today.js.
import { $, esc, post, startTimer, cancelTimers, onViewKey, toast } from './core.js';
import { chunksHtml, applyFocus } from './cases.js';
import { switchTab } from './app.js';
import { topFirst } from './reading.js';
import { openCase } from './modal.js';
import { roundSummary } from './coach-notes.js';
import { mountCoachNotes } from './coach-panel.js';

const PART = { cross: 'Cross', f2l: 'F2L pair', oll: 'OLL', pll: 'PLL' };
const WHAT = { cross: 'Solve only the cross.', f2l: 'Solve the front-right pair.', oll: 'Orient the last layer.', pll: 'Permute the last layer and line it up.' };
const secs = v => v == null ? '—' : `${v.toFixed(v < 10 ? 1 : 0)} s`;

export function skillRows(p) {
  const top = Math.max(.1, ...p.skills.map(s => s.cost || 0));
  setTimeout(() => { const host = document.querySelector('[data-coachnotes]'); if (host) mountCoachNotes(host).catch(() => {}); });
  const guess = p.solves >= 5 ? '' : `<p class="muted">The targets assume a sub-${p.goal} solve. The app has ${p.solves ? `only ${p.solves}` : 'none'} of your timed solves, so treat them as a guess until it has five.</p>`;
  return `<table class="table skills"><tr><th>Skill</th><th>You</th><th>Target</th><th>Worked</th><th>Costs you per solve</th></tr>${p.skills.map(s => `<tr>
    <td><b>${s.name}</b>${s.coverage == null ? '' : `<div class="muted">${Math.round(s.coverage * 100)}% of cases marked known</div>`}</td>
    <td>${secs(s.seconds)}<div class="muted">${s.from ? `in your last ${s.from} solves timed in steps` : s.attempts ? `${s.attempts} ${s.attempts === 1 ? 'try' : 'tries'}${s.confidence === 'rough' ? ', too few to be sure' : ''}` : 'not measured'}</div></td><td>${secs(s.target)}</td>
    <td>${s.success == null ? '—' : Math.round(s.success * 100) + '%'}</td>
    <td>${s.cost == null ? '—' : `<div class="cost"><i style="width:${Math.round(100 * s.cost / top)}%"></i></div>${s.cost ? secs(s.cost) : 'on target'}`}</td></tr>`).join('')}</table>${p.skills.some(s => s.from) ? '<p class="muted">These times come from the steps of your solves, so looking is included, in the targets too. The check-up times each part on its own.</p>' : ''}${guess}<div data-coachnotes></div>`;
}

function summaryHtml({ parts, missed }) {
  if (!parts.length) return '';
  return `<table class="table"><tr><th>Part</th><th>Worked</th><th>Usual time</th></tr>${parts.map(x => `<tr><td>${PART[x.skill]}</td><td>${x.right} of ${x.tries}</td><td>${x.ms == null ? '—' : secs(x.ms / 1000)}</td></tr>`).join('')}</table>
    ${missed.length ? `<p>Look at these once more before you stop. You know they are fixed if they work first time in your next session.</p><p class="row">${missed.map(m => `<button class="sm" data-missed="${m.stage}:${esc(m.case_id)}">${PART[m.stage]} ${esc(m.case_id)}</button>`).join('')}</p>` : ''}`;
}

/** One attempt at a time: apply the scramble, Space, solve that part, Space, say whether it worked. */
export function run(items, source, back = ['session']) {
  cancelTimers();
  const queue = [...items], repeated = new Set(), log = [];
  let at = 0, done = 0, missed = 0;
  const leave = () => { cancelTimers(); switchTab(...back); };
  const step = () => {
    cancelTimers();
    if (at >= queue.length) {
      $('#view').innerHTML = `<div class="drill"><h3>${{ checkup: 'Check-up done', lesson: 'Practice done' }[source] || 'Session done'}</h3><p class="muted">${done} ${done === 1 ? 'attempt' : 'attempts'}, ${missed} missed.</p>${summaryHtml(roundSummary(log))}<button class="primary" id="back">${source === 'lesson' ? 'Back to the lesson' : 'Back to Today'}</button></div>`;
      $('#back').onclick = leave;
      $('#view').querySelectorAll('[data-missed]').forEach(b => b.onclick = () => openCase(...b.dataset.missed.split(':')));
      return;
    }
    const it = queue[at];
    let phase = 0, timer = null, ms = 0;
    const name = { cross: 'Cross', f2l: 'F2L pair', oll: 'OLL', pll: 'PLL' }[it.skill];      // the case number would give it away
    $('#view').innerHTML = `<div class="drill"><div class="muted"><span>${at + 1} of ${queue.length}.</span> <span>${name}</span>${source === 'checkup' ? '' : `: <span>${esc(it.reason)}</span>`}</div>
      <div class="scr alg coach-scr">${esc(it.scramble)}</div><div class="muted">${it.hold}. ${WHAT[it.skill]}</div>
      <div class="big" id="clock">0.00</div><div id="hint" class="muted">Apply the scramble, then press Space to start</div>
      <div class="dbar"><div class="dmain dkeep"><div class="rate" id="verdict" hidden><button class="primary" data-ok="1">Space: it worked</button><button data-ok="0">N: missed</button><button data-ok="">R: time it again</button></div></div>
      <button id="skip">Skip</button><button id="quit">Stop here</button></div><div id="after" class="panel" hidden></div></div>`;
    const hint = $('#hint');
    const advance = () => {
      if (phase === 0) { phase = 1; timer = startTimer($('#clock')); hint.textContent = 'Press Space when finished'; }
      else if (phase === 1) {
        ms = timer.stop(); phase = 2; hint.textContent = 'Did it work?'; $('#clock').textContent = (ms / 1000).toFixed(2); $('#verdict').hidden = false; $('#after').hidden = false;
        $('#after').innerHTML = it.skill === 'cross' ? `<b>Shortest crosses</b>${it.solutions.map(s => `<div class="alg">${esc(s)}</div>`).join('')}`
          : `<b>${esc(it.title)}</b>${'first' in it ? `<div class="muted">${topFirst(it.first, it.pre)}</div>` : ''}<div>${chunksHtml({ alg: it.alg })}</div>`;
        applyFocus($('#after'));
      }
    };
    const judge = async ok => {
      if (phase !== 2) return;
      if (ok === '') return step();                                            // same item, timed afresh
      phase = 3;
      try { await post('/api/coach/attempt', { skill: it.skill, case_id: it.case_id, time_ms: Math.round(ms), ok: ok === '1', source }); }
      catch (e) { phase = 2; return toast('Not saved: ' + e.message); }
      done++;
      log.push({ skill: it.skill, case_id: it.case_id, ms: Math.round(ms), ok: ok === '1' });
      if (ok === '0') { missed++; const key = it.skill + it.case_id; if (!repeated.has(key)) { repeated.add(key); queue.push({ ...it, reason: 'missed earlier in this session' }); } }
      at++; step();
    };
    onViewKey(e => {
      if (e.key === 'Escape') return leave();
      if (e.repeat) return;
      if (e.key === ' ') { e.preventDefault(); phase === 2 ? judge('1') : advance(); }
      else if (e.key.toLowerCase() === 'n') judge('0');
      else if (e.key.toLowerCase() === 'r') judge('');
    });
    $('#clock').onclick = advance;
    $('#verdict').onclick = e => e.target.dataset.ok !== undefined && judge(e.target.dataset.ok);
    $('#skip').onclick = () => { at++; step(); };
    $('#quit').onclick = leave;
  };
  step();
}
