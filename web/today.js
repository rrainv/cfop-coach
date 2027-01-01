// Today: up to three things to practise, each with the numbers behind it. You can turn any of them down and say why;
// the app remembers. The rules are in app/suggest.py. Nothing here changes your plan, your algs or a case's status.
import { $, esc, api, post, S, caseOf, chooseSession, head, toast } from './core.js';
import { EVENTS } from './solve-list.js';
import { store } from './store.js';
import { zoomNow } from './textsize.js';
import { activeAlg, diagram } from './cases.js';
import { waitText } from './plan.js';
import { switchTab } from './app.js';
import { startDrill } from './practice-screens.js';
import { startLookalikes } from './lookalikes.js';
import { startSpeedRound } from './speed-round.js';
import { openCase } from './modal.js';
import { run, skillRows } from './coach.js';
import { keyName } from './picker.js';
import { appear } from './motion.js';
import { fmt } from './timer.js';
import { compNow, compQuery, homeHtml, wireHome, mineLeft } from './home.js';
import { dueSkills, runningWeeks } from './skills.js';
import { newEvents, renderEventToday } from './today-event.js';
import { isMine } from './myevents.js';
import { startFirstSolve } from './first-solve.js';
import { fitsFirst, startFirstCase } from './first-case.js';
import { leftAt } from './atlas-guide.js';
import { atlas } from './atlas.js';
import { shown } from './atlas-prefs.js';
import { has, routeRows } from './route.js';
import { FIRST } from './route-text.js';
import { drawFigs } from './lesson-figs.js';
import { mountCoachNotes } from './coach-panel.js';

const HOME = ['Back to Today', () => switchTab('session')];
const GO = { drill: 'Start', look: 'Start', speed: 'Start', coach: 'Start', known: 'Mark what you know', checkup: 'Start the timed check-up', lesson: 'Open lesson', timer: 'Open timer', stuck: 'Open the page', round: 'Open a round', attempt: 'Start' };
const NO = [['today', 'Not today', 'Back tomorrow'], ['weeks', 'I know this well enough', 'Back in two weeks'], ['kind', 'I do not want this', 'Stays away until you bring it back']];
const LEVEL = { new: ['route', 'From your first solve to CFOP', 'One step at a time, on your own cube.'], beginner: ['guide:two-look', '2-look last layer', 'What to look for, and the 16 algs in one place.'] };
const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function ago(ts, now = new Date()) {
  const n = Math.round((day(now) - day(new Date(ts))) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}
/** What a choice looks like: the cases it is about, and your numbers drawn. */
function picture(c, lead) {
  const size = !lead ? 60 : c.cases.length > 3 ? 64 : 92, cases = c.cases.slice(0, lead ? 6 : 4), left = c.cases.length - cases.length;
  const pics = cases.map(k => { const [stage, id] = k.split(':'), x = caseOf(stage, id); return x ? `<button class="tcase" data-open="${esc(k)}" title="${esc(keyName(k))}">${diagram(stage, x, activeAlg(stage, x), size, 'top')}<span>${esc(id)}</span></button>` : ''; }).join('');
  const top = Math.max(...(c.bars || []).map(b => b.value));
  return `${pics ? `<div class="tcases">${pics}${left > 0 ? `<span class="muted">and ${left} more</span>` : ''}</div>` : ''}
    ${c.marks ? `<div class="tmarks" role="img" aria-label="${c.marks.filter(Boolean).length} right, ${c.marks.filter(m => !m).length} wrong, latest last">${c.marks.map(m => `<i class="${m ? 'yes' : 'no'}"></i>`).join('')}</div>` : ''}
    ${c.bars ? `<div class="tbars">${c.bars.map((b, i) => `<span>${esc(b.label)}</span><div><i class="${i ? '' : 'you'}" style="width:${Math.max(3, 100 * b.value / top)}%"></i></div><b>${b.value.toFixed(1)} s</b>`).join('')}</div>` : ''}`;
}
const card = (c, i) => `<article class="panel tcard ${i ? '' : 'lead'}" data-card="${esc(c.id)}"><div class="tshow">${picture(c, !i).trim()}</div>
  <div class="ttext"><h2>${esc(c.title)}</h2>${c.why.map(w => `<p>${esc(w)}</p>`).join('')}
    <div class="row"><button class="${i ? '' : 'primary'}" data-start="${i}">${GO[c.action.type]}</button><button class="ghost" data-no="${i}" aria-expanded="false">Not this</button><span class="muted tmin">About ${c.minutes} min</span></div>
    <div data-why="${i}"></div></div></article>`;
const asideHtml = list => !list.length ? '' : `<details class="taside"><summary>Set aside (${list.length})</summary>${list.map((n, i) => `<div class="session-item"><b>${esc(n.title)}</b>
  <span class="muted">${esc(n.words || NO.find(x => x[0] === n.how)[1])}. ${n.until ? `Back on ${new Date(n.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : 'Away until you bring it back'}</span><div class="grow"></div><button class="sm" data-back="${i}">Bring back</button></div>`).join('')}</details>`;
const leftHtml = left => `${left.map((l, i) => `<div class="session-item">${l.type === 'fmc'
  ? '<b>Fewest moves</b><span class="muted">An attempt is waiting for you.</span>'
  : l.type === 'mbld' ? '<b>Multi-blind</b><span class="muted">An attempt is waiting for you.</span>'
  : `<b>${l.event === '3x3' ? 'Timer' : `Timer, ${/^\dbld$/.test(l.event) ? l.event.toUpperCase() : l.event === 'll' ? 'last layer' : /^\dx\d$/.test(l.event) ? l.event : l.event === '3x3-oh' ? 'one-handed' : l.event === 'pyra' ? 'Pyraminx' : l.event === 'skewb' ? 'Skewb' : l.event === 'megaminx' ? 'Megaminx' : l.event === 'square1' ? 'Square-1' : l.event === 'fto' ? 'FTO' : EVENTS[l.event] || l.event.toUpperCase()}`}</b><span class="muted">${l.session === 'main' ? '' : `Session ${esc(l.session)}. `}${l.count} ${l.count === 1 ? 'solve' : 'solves'}, the last one ${l.penalty === 'DNF' ? 'a DNF' : fmt(l.time_ms + (l.penalty === '+2' ? 2000 : 0))} ${ago(l.ts)}.</span>`}<div class="grow"></div><button class="sm" data-left="${i}">Go on</button></div>`).join('')}`;

export async function renderToday() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Today')}</div>`;
  const goOn = left => $('#view').querySelectorAll('[data-left]').forEach(b => b.onclick = () => {
    const l = left[+b.dataset.left]; if (l.type === 'fmc') return switchTab('fmc', 'attempts');
    if (l.type === 'mbld') return switchTab('mbld', 'attempt');
    chooseSession(l.event, l.session); switchTab('timer', l.event);
  });
  if (!isMine('333')) {                        // no 3x3 in your events: nothing of it is asked for or shown
    const left = (await api('/api/suggest')).left.filter(mineLeft); if (gen !== S.gen) return;
    return renderEventToday(leftHtml(left), () => goOn(left));
  }
  const [sug, p, review, today, study, events, skills, weeks] = await Promise.all([api('/api/suggest' + compQuery()), api('/api/coach/profile'), api('/api/session'), api('/api/today'), api('/api/plan'), api('/api/due'), dueSkills().catch(() => []), runningWeeks().catch(() => [])]);
  if (gen !== S.gen) return;
  sug.left = sug.left.filter(mineLeft);
  const measured = p.skills.some(s => s.confidence !== 'none'), checked = p.skills.some(s => s.attempts), level = store.getItem('level'), guide = LEVEL[level];
  const firsts = review.filter(i => i.kind === 'new' && i.stage !== 'cross');
  // someone who just set up starts with a guide or their first cases; there is nothing to weigh yet
  // (a beginner keeps the steps after the first timed solves too; a dozen of them without the lessons, and the cube is solved without us)
  const learning = level === 'new' && p.solves < 12 && !FIRST.every(has);
  const starting = sug.on && !measured && (!p.solves || learning) && !Object.values(S.user).some(s => s.reps) && (guide || firsts.length);
  const withAtlas = starting && level !== 'new' && leftAt('first-case') !== 'done' && fitsFirst(firsts);
  const offer = `<div class="panel tcard lead gofer"><div class="tshow">${shown() ? atlas('speak', true) : picture({ cases: firsts.map(i => `${i.stage}:${i.case_id}`) }, true)}</div><div class="ttext"><h2>Your first case</h2>
    <p>Atlas shows you the first one, step by step, on your own cube or on the screen. It takes about five minutes.</p>
    <p class="row"><button class="primary" id="withatlas">${leftAt('first-case') ? 'Go on with Atlas' : 'Start with Atlas'}</button><button id="firstcases">Learn it without him</button></p>
    ${guide ? `<p><b>${guide[1]}</b><br><span class="muted">${guide[2]}</span></p><p class="row"><button id="firstguide">Open the guide</button></p>` : ''}</div></div>`;
  const solving = leftAt('first-solve'), solveOffer = `<div class="panel tcard lead gofer"><div class="tshow">${shown() ? atlas('speak', true) : ''}</div><div class="ttext"><h2>Your first solve</h2>
    <p>Atlas solves one cube with you on the screen, from the first piece to the last. You need nothing for it. It takes about ten minutes.</p>
    <p class="row"><button class="primary" id="solveatlas">${solving ? 'Go on with Atlas' : 'Start with Atlas'}</button></p>
    ${guide ? `<p><b>${guide[1]}</b><br><span class="muted">${guide[2]}</span></p><p class="row"><button id="firstguide">Open the lessons</button></p>` : ''}</div></div>`;
  const start = level === 'new' && solving !== 'done' ? solveOffer : withAtlas ? offer : `<div class="panel tcard lead"><div class="tshow">${level === 'new' ? '' : picture({ cases: firsts.map(i => `${i.stage}:${i.case_id}`) }, true)}</div><div class="ttext"><h2>${level !== 'new' && firsts.length ? (Object.values(S.user).some(s => s.status !== 'unseen') ? 'Your next cases' : 'Your first cases') : 'Start here'}</h2>
    ${level !== 'new' && firsts.length ? '<p>You see the alg first and try it on your cube as often as you like. Then you are timed.</p><p class="row"><button class="primary" id="firstcases">Learn them now</button></p>' : ''}
    ${guide ? `<p><b>${guide[1]}</b><br><span class="muted">${guide[2]}</span></p><p class="row"><button ${level === 'new' ? 'class="primary"' : ''} id="firstguide">Open the guide</button></p>` : ''}</div></div>`;
  // somebody who cannot solve it yet has no parts to time and no case waiting: the steps of the first solve stand there instead
  const early = starting && level === 'new' && !FIRST.every(has);      // all steps ticked: you can solve it, so the rest of the page is for you too
  const none = sug.aside.length ? 'Nothing else to suggest. What you set aside is below.' : 'Nothing needs you today. Solve for fun, or look something up.';
  const draw = r => {
    const box = $('#tchoices'); if (!box) return;
    box.innerHTML = starting ? start : !r.on ? '' : `${r.choices.length ? `<p class="muted trule">${esc(r.rule)} Pick one, or do something else.</p><div class="tgrid">${r.choices.map(card).join('')}</div>` : `<p>${none}</p>`}${asideHtml(r.aside)}`;
    wire(r);
  };
  $('#view').innerHTML = `<div class="page today">${head('Today', '<button id="totimer">Timer</button>')}<p class="muted" id="newsline" hidden></p><div id="tchoices" data-tour="today"></div><div id="tothers"></div>${early && !sug.left.length && !weeks.length ? '' : homeHtml(events.events, leftHtml(sug.left), skills, weeks)}
    ${early ? `<h3>The first solve, step by step</h3><p class="muted">The same steps as lessons, to read again or to do with your own cube.</p>${routeRows(FIRST.map(l => l.id))}<p class="muted tend"><button class="ghost sm" data-features>What can it do?</button></p></div>` : `<h3>Your parts, one by one</h3>${measured ? skillRows(p) : '<p class="muted">Not measured yet. The timed check-up times your cross, pairs, OLL and PLL apart. It takes about 15 minutes with your cube, and you can stop at any point.</p><div data-coachnotes></div>'}
    <p class="row"><button id="check">${checked ? 'Run the timed check-up again' : 'Start the timed check-up'}</button>${measured ? '<button id="train">Mixed session</button><span class="muted">All parts in one go, about 15 minutes</span>' : ''}</p>
    <h3>Study plan</h3><p class="muted">${esc(waitText(study))} <button class="ghost sm" id="toplan">Open the plan</button></p>
    <p class="muted tend">${today.reviews_today} ${today.reviews_today === 1 ? 'review' : 'reviews'} done today. <button class="ghost sm" data-features>What can it do?</button> <label><input type="checkbox" id="phys" ${S.physical ? 'checked' : ''}> Drills show a scramble for my cube</label>
      <label><input type="checkbox" id="sugon" ${sug.on ? 'checked' : ''}> Suggest what to practise</label></p></div>`}`;
  drawFigs($('#view'));
  newEvents($('#tothers')).catch(() => {});
  const checkup = async () => { const items = await api('/api/coach/checkup'); if (gen === S.gen) run(items, 'checkup'); };
  const begin = {
    drill: a => startDrill(a.items, HOME), look: a => startLookalikes(a.stage, a.ids, a.name, HOME), speed: a => startSpeedRound(a.stage, a.case_id, HOME), lesson: a => switchTab('lessons', a.id), timer: () => switchTab('timer', '3x3'), stuck: () => switchTab('lessons', 'stuck'), known: () => switchTab('known', 'session'), checkup,
    round: a => { let cfg = {}; try { cfg = JSON.parse(store.getItem('roundCfg')) || {}; } catch { /* as if none was kept */ } store.setItem('roundCfg', JSON.stringify({ ...cfg, event: a.event })); switchTab('round'); },
    attempt: a => a.event === 'mbld' ? switchTab('mbld', 'attempt') : switchTab('fmc', 'attempts'),
    coach: async a => { const items = await api(`/api/coach/plan?only=${a.skill}`); if (gen !== S.gen) return; items.length ? run(items, 'today') : toast('No case of this part is marked as known yet.'); },
  };
  function wire(r) {
    const box = $('#tchoices');
    $('#firstcases')?.addEventListener('click', () => startDrill(firsts, HOME));
    $('#solveatlas')?.addEventListener('click', () => startFirstSolve());
    $('#withatlas')?.addEventListener('click', () => startFirstCase());
    $('#firstguide')?.addEventListener('click', () => switchTab('lessons', guide[0]));
    box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openCase(...b.dataset.open.split(':')));
    box.querySelectorAll('[data-start]').forEach(b => b.onclick = () => { const a = r.choices[+b.dataset.start].action; begin[a.type](a); });
    box.querySelectorAll('[data-back]').forEach(b => b.onclick = async () => draw(await api('/api/suggest/no' + compQuery(), { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: r.aside[+b.dataset.back].id }) })));
    box.querySelectorAll('[data-no]').forEach(b => b.onclick = () => {
      const c = r.choices[+b.dataset.no], host = $(`[data-why="${b.dataset.no}"]`, box), open = !!host.innerHTML;
      box.querySelectorAll('[data-why]').forEach(h => h.innerHTML = ''); box.querySelectorAll('[data-no]').forEach(x => x.setAttribute('aria-expanded', 'false'));
      if (open) return;
      b.setAttribute('aria-expanded', 'true');
      host.innerHTML = `<div class="tno"><label>Why not? <input maxlength="200" placeholder="In your own words, if you like"></label><div class="tnos">${NO.map(([k, l, then]) => `<button data-how="${k}">${l}<small>${then}</small></button>`).join('')}</div></div>`;
      host.querySelectorAll('[data-how]').forEach(h => h.onclick = async () => {
        try { draw(await post('/api/suggest/no' + compQuery(), { id: c.id, group: c.group, title: c.title, how: h.dataset.how, words: $('input', host).value.trim() })); toast('Noted. It is under Set aside.'); }
        catch (e) { toast(e.message); }
      });
      appear(host);
    });
  }
  draw(sug); wireHome($('#view'), events.events);
  if (!early) import('./news.js').then(m => m.newsLine($('#newsline'), starting)).catch(() => {});
  $('#totimer').onclick = () => switchTab('timer', '3x3'); goOn(sug.left);
  const all = $('#view [data-features]'); if (all) all.onclick = () => switchTab('features');
  if (early) return $('#view').querySelectorAll('[data-route]').forEach(b => { b.onclick = () => switchTab('lessons', `route:${b.dataset.route}`); });
  if (!measured) mountCoachNotes($('[data-coachnotes]')).catch(() => {});
  $('#toplan').onclick = () => switchTab('plan'); $('#check').onclick = checkup;
  $('#phys').onchange = e => { S.physical = e.target.checked; store.setItem('physical', S.physical ? '1' : ''); };
  $('#sugon').onchange = async e => { const at = e.target.getBoundingClientRect().top; S.settings = await api('/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ suggest: e.target.checked }) }); if (gen !== S.gen) return; await renderToday(); const now = $('#sugon'); if (now) $('#main').scrollTop += (now.getBoundingClientRect().top - at) / zoomNow(); };      // not over the page you went to
  $('#train')?.addEventListener('click', async () => { const items = await api('/api/coach/plan' + (compNow()?.left >= 0 ? '?new=false' : '')); if (gen === S.gen) items.length ? run(items, 'today') : toast('Nothing to train yet.'); });
}
