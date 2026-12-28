// Today: your level per skill, the check-up that measures it, and the session built from it.
import { waitText } from './plan.js';
import { store } from './store.js';
import { $, esc, api, post, S, startTimer, cancelTimers, onViewKey, head, toast } from './core.js';
import { chunksHtml, applyFocus } from './cases.js';
import { label } from './browse.js';
import { switchTab } from './app.js';
import { startDrill } from './practice-screens.js';
import { keyName } from './picker.js';

const CONFIDENCE = { none: 'not measured', rough: 'rough, under 5 tries', measured: '' };
const WHAT = { cross: 'Solve only the cross.', f2l: 'Solve the front-right pair.', oll: 'Orient the last layer.', pll: 'Permute the last layer and line it up.' };
const secs = v => v == null ? '—' : `${v.toFixed(v < 10 ? 1 : 0)} s`;

function skillRows(p) {
  const top = Math.max(.1, ...p.skills.map(s => s.cost || 0));
  return `<table class="table skills"><tr><th>Skill</th><th>You</th><th>Target</th><th>Worked</th><th>Costs you per solve</th></tr>${p.skills.map(s => `<tr>
    <td><b>${s.name}</b>${s.coverage == null ? '' : `<div class="muted">${Math.round(s.coverage * 100)}% of cases marked known</div>`}</td>
    <td>${secs(s.seconds)}<div class="muted">${CONFIDENCE[s.confidence]}</div></td><td>${secs(s.target)}</td>
    <td>${s.success == null ? '—' : Math.round(s.success * 100) + '%'}</td>
    <td>${s.cost == null ? '—' : `<div class="cost"><i style="width:${Math.round(100 * s.cost / top)}%"></i></div>${s.cost ? secs(s.cost) : 'on target'}`}</td></tr>`).join('')}</table>`;
}

export async function renderCoach() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Today')}</div>`;
  const [p, plan, review, today, learn, study] = await Promise.all([api('/api/coach/profile'), api('/api/coach/plan'), api('/api/session'), api('/api/today'), api('/api/lessons'), api('/api/plan')]);
  const lesson = learn.lessons.find(l => l.id === learn.next);
  if (gen !== S.gen) return;
  const measured = p.skills.some(s => s.confidence !== 'none'), worst = [...p.skills].filter(s => s.cost).sort((a, b) => b.cost - a.cost)[0];
  const cases = review.filter(i => i.stage !== 'cross'), fresh = cases.filter(i => i.kind === 'new'), level = store.getItem('level');
  // someone who just set up starts with a guide or their first cases; measuring makes sense once there is something to measure
  const guide = { new: ['route', 'From your first solve to CFOP', 'One step at a time, on your own cube.'], beginner: ['guide:two-look', '2-look last layer', 'What to look for, and the 16 algs in one place.'] }[level];
  const starting = !measured && !Object.values(S.user).some(s => s.reps) && (guide || fresh.length);
  const first = !starting ? '' : `<div class="panel first"><h3 style="margin-top:0">Start here</h3>
    ${guide ? `<p><b>${guide[1]}</b><br><span class="muted">${guide[2]}</span></p>` : ''}
    ${level !== 'new' && fresh.length ? `<p><b>Your first cases: ${fresh.map(i => esc(keyName(`${i.stage}:${i.case_id}`))).join(', ')}</b><br><span class="muted">You see the alg first and try it on your cube as often as you like. Then you are timed.</span></p>` : ''}
    <p class="row">${level !== 'new' && fresh.length ? '<button class="primary" id="firstcases">Learn them now</button>' : ''}${guide ? `<button ${level === 'new' ? 'class="primary"' : ''} id="firstguide">Open the guide</button>` : ''}</p></div>`;
  $('#view').innerHTML = `<div class="page">${head('Today', measured ? '<button id="check">Run check-up</button><button class="primary" id="train">Start session</button>' : `<button ${starting ? '' : 'class="primary"'} id="check">Start check-up</button>`)}
    ${first}<p>${p.current ? `Your recent solves are around <b>${p.current} s</b>. Next goal: <b>sub-${p.goal}</b>.` : `No solve times yet, so targets assume a ${p.goal} s goal.`}
    ${measured ? (worst ? `Most time to gain: <b>${worst.name}</b>.` : 'Every measured skill is on target.') : ''}</p>
    ${measured ? skillRows(p) : `<div class="panel"><p>The check-up measures your cross, pairs, OLL and PLL separately, so practice can go where the time is. It takes about 15 minutes with your cube, and you can stop at any point; what you have done is kept.</p></div>`}
    ${lesson ? `<h3>Next lesson</h3><div class="session-item"><b>${esc(lesson.title)}</b><span class="muted">${lesson.done} of ${lesson.total} cases solved</span><div class="grow"></div><button id="lesson">Open lesson</button></div>` : ''}
    ${plan.length ? `<h3>In your next session</h3>${plan.map(i => `<div class="session-item"><span class="kind">${label(i.skill === 'cross' ? 'cross' : i.skill.toUpperCase())}</span><b>${esc(i.title)}</b><span class="muted">${esc(i.reason)}</span></div>`).join('')}` : ''}
    <h3>Study plan</h3>
    <p class="muted">${esc(waitText(study))} <button class="ghost sm" id="toplan">Open the plan</button></p>
    <h3>Case reviews without a cube</h3>
    <p class="muted">${today.reviews_today} of ${today.goal} reviews done today. You practised on ${today.days_of_7} of the last 7 days. ${cases.length ? `${cases.length} cases are waiting.` : 'Nothing is waiting.'}</p>
    <p><button id="screen" ${cases.length ? '' : 'disabled'}>Review on screen</button>
    <label><input type="checkbox" id="phys" ${S.physical ? 'checked' : ''}> Drills show a scramble for my cube</label></p></div>`;
  $('#phys').onchange = e => { S.physical = e.target.checked; store.setItem('physical', S.physical ? '1' : ''); };
  $('#firstcases')?.addEventListener('click', () => startDrill(fresh));
  $('#firstguide')?.addEventListener('click', () => switchTab('lessons', guide[0]));
  $('#toplan').onclick = () => switchTab('plan');
  $('#screen').onclick = () => startDrill(cases);
  if (lesson) $('#lesson').onclick = () => switchTab('lessons', lesson.id);
  $('#check').onclick = async () => { const items = await api('/api/coach/checkup'); if (gen === S.gen) run(items, 'checkup'); };
  if ($('#train')) $('#train').onclick = () => plan.length ? run(plan, 'today') : toast('Nothing to train yet.');
}

/** One attempt at a time: apply the scramble, Space, solve that part, Space, say whether it worked. */
export function run(items, source, back = ['session']) {
  cancelTimers();
  const queue = [...items], repeated = new Set();
  let at = 0, done = 0, missed = 0;
  const leave = () => { cancelTimers(); switchTab(...back); };
  const step = () => {
    cancelTimers();
    if (at >= queue.length) {
      $('#view').innerHTML = `<div class="drill"><h3>${{ checkup: 'Check-up done', lesson: 'Practice done' }[source] || 'Session done'}</h3><p class="muted">${done} attempts, ${missed} missed.</p><button class="primary" id="back">${source === 'lesson' ? 'Back to the lesson' : 'See your profile'}</button></div>`;
      $('#back').onclick = leave; return;
    }
    const it = queue[at];
    let phase = 0, timer = null, ms = 0;
    const name = { cross: 'Cross', f2l: 'F2L pair', oll: 'OLL', pll: 'PLL' }[it.skill];      // the case number would give it away
    $('#view').innerHTML = `<div class="drill"><div class="muted">${at + 1} of ${queue.length}. ${name}${source === 'checkup' ? '' : ': ' + esc(it.reason)}</div>
      <div class="scr alg coach-scr">${esc(it.scramble)}</div><div class="muted">${it.hold}. ${WHAT[it.skill]}</div>
      <div class="big" id="clock">0.00</div><div id="hint" class="muted">Apply the scramble, then press Space to start</div>
      <div id="after" class="panel" hidden></div><div class="rate" id="verdict" hidden><button class="primary" data-ok="1">Space: it worked</button><button data-ok="0">N: missed</button><button data-ok="">R: time it again</button></div>
      <p><button id="skip">Skip</button> <button id="quit">Stop here</button></p></div>`;
    const hint = $('#hint');
    const advance = () => {
      if (phase === 0) { phase = 1; timer = startTimer($('#clock')); hint.textContent = 'Press Space when finished'; }
      else if (phase === 1) {
        ms = timer.stop(); phase = 2; hint.textContent = 'Did it work?'; $('#clock').textContent = (ms / 1000).toFixed(2); $('#verdict').hidden = false; $('#after').hidden = false;
        $('#after').innerHTML = it.skill === 'cross' ? `<b>Shortest crosses</b>${it.solutions.map(s => `<div class="alg">${esc(s)}</div>`).join('')}`
          : `<b>${esc(it.title)}</b><div>${chunksHtml({ alg: it.alg })}</div>`;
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
