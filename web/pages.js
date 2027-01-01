// Statistics, timer, cross trainer and solve history.
import { pairsUrl, pairRows } from './tools.js';
import { renderOpening, modeSeg, wireModes } from './openings.js';
import './pair-search.js';
import { store } from './store.js';
import { triggers } from './triggers.js';
import { ask } from './dialog.js';
import { mountTimer } from './timer.js';
import { fmt, single } from './clock-text.js';
import { own as ownAverages, nameOf } from './own-averages.js';
import { timerMore } from './timer-more.js';
import { takeOwn } from './own-scrambles.js';
import { stepsHtml, EVENT_STEPS, timerSteps, chooseSteps, stepSelect } from './steps.js';
import { takeScramble, sessionLabel, EVENTS as SOLVE_EVENTS } from './solve-list.js';
import { mixName, mixOf, relayNames } from './relay.js';
import { trendChart } from './charts.js';
import { histogram, records, trend, spread } from './solve-stats.js';
import { histogramSvg, trendSvg, short } from './solve-charts.js';
import { cut } from './html.js';
import { $, esc, api, post, S, caseOf, stateOf, cancelTimers, chooseSession, head, toast } from './core.js';
import { activeAlg, SLOTS, chunksHtml, diagram, recognition } from './cases.js';
import { label, setStatus } from './browse.js';
import { openCase } from './modal.js';
import { switchTab } from './app.js';
import { startQuiz, startDrill } from './practice-screens.js';
import { startLookalikes } from './lookalikes.js';
import { bldScrambleUrl, mountConditions, bldContext } from './bld.js';
import { mountAcross } from './all-sessions.js';
import { isNeutral, modeOptions, colourBoxes, wireBoxes, neutralScramble, mountTimes } from './neutral-trainer.js';
import { mountForecast } from './forecast.js';
import { mountSittings } from './sittings.js';
import { mountCompare } from './compare-sessions.js';
import { mountCalendar } from './practice-calendar.js';
import { optionsHtml, relayMix, relayResult, casesLine, wireCases as wireChoice, isPart, heldTop, caseSolved, waitingHtml, timerScramble, officialScramble } from './timer-events.js';
import { mountFinder } from './bld-solve.js';
import { filmPanel } from './film.js';
import { mountScreen } from './screen-timer.js';
import { SCREEN, screenAsked } from './screen-rules.js';
import { weekHtml } from './progress.js';
import { casesHtml, wireCases, firstTimed } from './stats-cases.js';

/** How much there is in the app, only for fun. The file is written by `python -m pipeline.counts`. */
async function atlasCounts() {
  const t = await api('/counts.json'), n = x => x.toLocaleString('en-US');
  return `<h3>Everything in the atlas</h3><div class="atlascount"><div><b>${n(t.algs)}</b><span>different algs</span></div><div><b>${n(t.cases)}</b><span>cases</span></div></div>
    <p class="muted">Two algs for the same case count as two. The same turns count once, however many cases they solve.</p>
    <details class="fold"><summary><h3>By event</h3></summary><table class="table"><tr><th></th><th>Cases</th><th>Algs</th></tr>${t.events.map(([e, c, a]) => `<tr><th>${e}</th><td>${c ? n(c) : 'those of the 3x3'}</td><td>${n(a)}</td></tr>`).join('')}</table>
    <p class="muted">Some 3x3 algs are in more than one row. The total counts them once.</p></details>`;
}
export async function renderStats() {
  const gen = S.gen; $('#view').innerHTML = head('Statistics');
  const [s, { week }, events] = await Promise.all([api('/api/stats'), api('/api/progress'), api('/api/events/overview')]);
  if (gen !== S.gen) return;
  $('#view').innerHTML = `${head('Statistics')}<p class="muted">Your solve times, what you practised and which cases you know.</p><h3>Solve history</h3><div id="hist"></div><div id="fore"></div><div id="sits"></div><div id="across"></div><div id="cmp"></div><div id="met"></div><div id="calendar"></div>${casesHtml(events)}${weekHtml(week)}<h3>Your last layer, on average</h3><table class="table"><tr><th>OLL</th><td>${s.E_T_oll.toFixed(2)} s</td></tr><tr><th>PLL</th><td>${s.E_T_pll.toFixed(2)} s</td></tr></table>
    <p class="muted">An estimate: how often each case comes up, times how long it takes you. Cases you have no times for count with the targets and two-look times from Settings.</p>
    <h3>Cases you mix up</h3><div id="conf" class="muted">loading…</div>
    <h3>Where learning saves the most</h3><table class="table"><tr><th>Case</th><th>Saved per solve</th><th>Weight</th></tr>
    ${s.top_roi.map(r => `<tr><td><span class="ref" tabindex="0" data-ref="${r.stage.toUpperCase()}:${esc(r.case_id)}">${r.stage.toUpperCase()} ${esc(r.case_id)}</span></td><td>${(r.gain_ms / 1000).toFixed(2)} s</td><td>${r.priority}</td></tr>`).join('')}</table>`;
  atlasCounts().then(html => { if (gen === S.gen) $('#view').insertAdjacentHTML('beforeend', html); }).catch(() => {});
  mountCalendar($('#calendar')).catch(() => {}); renderHistory($('#hist'), S.histEvent || firstTimed()); wireCases($('#view'));
  $('#view').onclick = e => { const b = e.target.closest('[data-case]'); if (b) openCase(...b.dataset.case.split(':')); };
  api('/api/confusions').then(rows => { if (gen !== S.gen) return; $('#conf').innerHTML = rows.length ? `<table class="table"><tr><th>Pair</th><th>Mix-ups</th><th></th></tr>${rows.map(r => `<tr><td>${r.stage.toUpperCase()} ${esc(r.a)} ↔ ${esc(r.b)}</td><td>${r.count}</td><td><button data-pair="${r.stage}|${esc(r.a)}|${esc(r.b)}">Drill these two</button></td></tr>`).join('')}</table>` : 'No mix-ups yet. The recognition quiz finds them.';
    $('#conf').onclick = e => { const p = e.target.dataset.pair?.split('|'); if (p) p[0] === 'f2l' ? startQuiz(p[0], [p[1], p[2]]) : startLookalikes(p[0], [p[1], p[2]], `${p[0].toUpperCase()} ${p[1]} and ${p[2]}`, ['Back to Statistics', () => switchTab('stats')]); }; });
}

// ---------- Timer (3x3 / OLL / PLL / F2L / 3BLD with memo+exec split) ----------
const timerPrefs = () => ({ calls: !!S.settings?.inspection_calls, running: S.settings?.running_clock, anyKey: !!S.settings?.any_key_stop, hold: S.settings?.hold_ms ?? 0, scrambleSize: S.settings?.scramble_size });
const timerTools = ev => ev === 'relay' ? ['metronome'] : ev === 'fto' ? ['pictureF', 'metronome'] : ev === 'square1' ? ['pictureS', 'metronome'] : ev.startsWith('square1-') ? ['pictureS'] : ev === 'megaminx' ? ['pictureM', 'metronome'] : /^[4-7](x|bld)/.test(ev) ? ['pictureN', 'metronome'] : ev === '2x2' ? ['picture2', 'short2']
  : ev.startsWith('2x2') ? ['picture2'] : ev === 'pyra' ? ['pictureP', 'shortP'] : ev.startsWith('pyra') ? ['pictureP'] : ev === 'skewb' ? ['pictureK', 'shortK'] : ev === '3bld' ? ['picture', 'memo'] : ['3x3', '3x3-oh', 'easycross'].includes(ev) ? ['picture', 'cross', 'pairs', 'metronome']
  : ev === 'f2l' || isPart(ev) ? ['picture', 'metronome'] : ['picture'];
export function renderTimer(ev = S.timerEvent || '3x3') {
  S.timerEvent = ev; cancelTimers();
  S.timerSession = S.timerSession || {}; S.warm = S.warm || {};
  if (S.timerSession[ev] === 'warm-up') { delete S.timerSession[ev]; S.warm[ev] = true; }        // warm-up is never kept as your session
  if (ev === '3x3' && screenAsked(S)) return renderScreen();
  const mix = ev === 'relay' ? relayMix(S.timerSession[ev]) : null; if (mix) S.timerSession[ev] = mixName(mix);
  const warm = !!S.warm[ev], cur = warm ? 'warm-up' : S.timerSession[ev] || 'main', steps = mix ? { names: relayNames(mix), strip: true } : timerSteps(store, ev, cur);
  const names = JSON.stringify(Object.fromEntries(Object.entries(S.timerSession).filter(([, n]) => n && n !== 'main' && n !== 'warm-up'))); if ((store.getItem('timerSession') || '{}') !== names) store.setItem('timerSession', names);
  $('#view').innerHTML = `${head('Timer', `<select id="tev" aria-label="Event">${optionsHtml(ev)}</select>
    <label>Session <select id="tsess"></select></label><span class="headacts"><button id="tscreen" class="ghost" ${ev === '3x3' ? '' : 'disabled style="visibility:hidden"'} aria-pressed="false" title="Solve the cube on the screen. These times have a session of their own">On-screen cube</button><button id="tnew" class="ghost" title="Start a new session" ${mix ? 'disabled style="visibility:hidden"' : ''}>New</button><button id="twarmup" class="ghost" aria-pressed="${warm}" title="Solves that count in no average or record">Warm-up</button><button id="tall" class="ghost">All solves</button><button id="tround" class="ghost">Competition round</button></span>`)}<div id="tmount"></div>`;
  // under the clock, so that the clock stays where it is when you change the event or turn steps on
  const choice = casesLine(ev), below = choice ? `<div class="tbelow">${choice}</div>` : /^\dbld$/.test(ev) || steps && !mix ? `<div class="tbelow"><p class="muted">${/^\dbld$/.test(ev) ? `${steps ? 'Press Space when your memo is done, and again at the end. ' : ''}Mark DNF if the solve failed.` : `${ev === '3x3' ? `Steps are on for the session ${esc(cur)} only.` : 'Steps stay on for this event until you turn them off.'} The extra presses cost a little time, so a session of its own is a good idea.`}</p>${ev === '3bld' ? '<div id="tcond"></div>' : ''}</div>` : '';
  $('#tev').onchange = e => renderTimer(e.target.value); $('#tround').onclick = () => switchTab('round'); $('#tall').onclick = () => switchTab('solves', { event: ev, session: cur });
  const gen = S.gen; api('/api/sessions?event=' + ev).then(r => { if (gen !== S.gen) return; const names = [...new Set([cur, ...mix ? [mixName(mix)] : [], ...r.sessions.map(x => x.name)])].filter(n => !mix || n === 'warm-up' || mixOf(n)); $('#tsess').innerHTML = names.map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(sessionLabel(n))}</option>`).join(''); });
  $('#tscreen').onclick = () => { S.screen = true; renderTimer(ev); };
  const pickSession = n => { chooseSession(ev, n); renderTimer(ev); };
  $('#tsess').onchange = e => pickSession(e.target.value);
  $('#twarmup').onclick = () => { S.warm[ev] = !warm; renderTimer(ev); };
  $('#tnew').onclick = async () => { const n = await ask({ title: 'New session', input: '' }); if (n) pickSession(cut(n, 40)); };
  // a failed blindfolded solve can be read back
  const why = ev !== '3bld' ? {} : { after: last => `<div id="twhy"><button class="ghost" data-why="${esc(last.scramble || '')}">Not solved? Find the mistake</button></div>` };
  if (ev === '3bld') $('#tmount').addEventListener('click', async e => { const b = e.target.closest('[data-why]'); if (!b?.closest('#twhy')) return; b.disabled = true; const ctx = await bldContext(); if (b.isConnected) mountFinder($('#twhy'), { ctx, scramble: b.dataset.why }); });
  const more = timerMore(ev, cur), inspects = store.getItem(`inspect:${ev}`);       // what you chose last for this event
  const film = filmPanel();
  S.mounted = mountTimer($('#tmount'), { ...why, ...more.opts, watch: film.watch, below, how: stepSelect(ev, steps && (steps.kind || 'memo')), ...timerPrefs(), session: cur, event: ev, steps, lookBack: ['3x3', '3x3-oh'].includes(ev), inspection: inspects ? inspects === '1' : ['3x3', '3x3-oh', '2x2', 'pyra', 'skewb', 'megaminx', 'square1', 'fto', 'relay', ...BIG].includes(ev), warm,
    ...mix ? { heightKey: mixName(mix), done: x => relayResult(x, cur) } : {},
    top: ev === '3bld' ? 'BLD' : heldTop(ev), first: waitingHtml(ev), solved: x => caseSolved(ev, x), tools: timerTools(ev),
    scramble: async () => {
      const old = takeScramble(S, ev) || takeOwn(ev); if (old) return old;
      if (ev !== '3bld') return timerScramble(ev);
      let r = await api(bldScrambleUrl()); if (!r.random_state && !bldScrambleUrl().split('?')[1]) r = await officialScramble(ev);       // with conditions only the server can choose
      return { scramble: r.scramble, extra: { case: null, oll: null, pll: null, random_state: r.random_state }, html: r.random_state ? '' : '<span class="pill">random moves</span>' };
    } });
  S.mounted = film.attach($('#tmount'), more.attach($('#tmount'), S.mounted)); if (ev === '3bld') mountConditions($('#tcond'), () => renderTimer(ev));
  if (choice) wireChoice($('#tmount'), ev, () => renderTimer(ev));
  if ($('#tsteps')) $('#tsteps').onchange = e => { chooseSteps(store, ev, cur, e.target.value); renderTimer(ev); };
}

/** The 3x3 timer with the cube on the screen in place of one in your hands. */
function renderScreen() {
  $('#view').innerHTML = `${head('Timer', `<select id="tev" aria-label="Event">${optionsHtml('3x3')}</select><button id="tscreen" class="ghost on" aria-pressed="true" title="The timer for the cube in your hands">Back to your own cube</button><button id="tall" class="ghost">All solves</button>`)}<div id="tmount"></div>`;
  $('#tev').onchange = e => renderTimer(e.target.value); $('#tscreen').onclick = () => { S.screen = false; renderTimer('3x3'); }; $('#tall').onclick = () => switchTab('solves', { event: '3x3', session: SCREEN });
  const inspects = store.getItem('inspect:3x3');
  S.mounted = mountScreen($('#tmount'), { ...timerPrefs(), inspection: inspects ? inspects === '1' : true, scramble: async () => takeScramble(S, '3x3') || takeOwn('3x3') || timerScramble('3x3') });
}

// ---------- Cross Lab ----------
export function renderCross() {
  cancelTimers();
  const mode = store.getItem('crossPage');
  if (mode) return renderOpening(mode, renderCross);
  const cfg = JSON.parse(store.getItem('crossCfg') || '{"n":4,"face":"D","plus1":false}');
  $('#view').innerHTML = `${head('Cross', modeSeg(''))}<div class="filters crossbar">
    <label>Optimal moves <select id="cn" ${cfg.face === 'best' ? 'disabled' : ''}>${[3, 4, 5, 6, 7, 8].map(n => `<option ${n === cfg.n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Cross <select id="cf"><option value="D" ${cfg.face === 'D' ? 'selected' : ''}>White (D)</option><option value="U" ${cfg.face === 'U' ? 'selected' : ''}>Yellow (U)</option><option value="dual" ${cfg.face === 'dual' ? 'selected' : ''}>Dual (random)</option>${modeOptions(cfg.face)}</select></label>${colourBoxes(cfg.face)}
    <label><input type="checkbox" id="cp" ${cfg.plus1 ? 'checked' : ''} ${cfg.face === 'best' ? 'disabled' : ''}> Cross+1 (add a pair)</label></div><p class="muted">Practise the cross on scrambles whose shortest cross has the number of moves you choose.</p><div id="tmount"></div><div id="nctimes"></div>`;
  wireBoxes($('#view'), renderCross); mountTimes($('#nctimes'));
  const save = () => store.setItem('crossCfg', JSON.stringify({ n: +$('#cn').value, face: $('#cf').value, plus1: $('#cp').checked }));
  wireModes(renderCross);
  ['cn', 'cf', 'cp'].forEach(i => $('#' + i).onchange = () => { save(); renderCross(); });
  // pair colours as held: white cross is solved yellow side up (orange on the right), yellow cross white side up (red there)
  const SLOTS = { D: [['FR', 'green-orange'], ['FL', 'green-red'], ['BR', 'blue-orange'], ['BL', 'blue-red']],
                  U: [['FR', 'green-red'], ['FL', 'green-orange'], ['BR', 'blue-red'], ['BL', 'blue-orange']] };
  S.mounted = mountTimer($('#tmount'), { ...timerPrefs(), event: 'cross', usualPanels: true, inspection: store.getItem('inspect:cross') !== '0', top: 'Y', tools: ['picture', 'deep', 'metronome'],
    scramble: async () => {
      if (isNeutral(cfg.face)) return neutralScramble(cfg, cfg.plus1);
      const face = cfg.face === 'dual' ? ['D', 'U'][Math.floor(Math.random() * 2)] : cfg.face;
      const [r] = await api(`/api/cross/scramble?n=${cfg.n}&face=${face}`);
      const slot = cfg.plus1 ? SLOTS[face][Math.floor(Math.random() * 4)] : null;
      return { scramble: r.scramble, extra: { n: r.length, face, solutions: r.solutions, plus1: slot && slot[0] },
        html: `<span class="pill">${face === 'D' ? 'white' : 'yellow'} cross · ${r.length} moves optimal</span>${slot ? ` <span class="pill">add the ${slot[1]} pair (${slot[0]} slot)</span>` : ''}` };
    },
    after: async (solve, cur) => {
      const { plus1, face, n } = cur.extra, color = cur.extra.colour || (face === 'D' ? 'white' : 'yellow');
      mountTimes($('#nctimes'));
      let both = '';
      if (plus1) {
        const r = await api(pairsUrl(cur.scramble, 'Y', color, plus1)).catch(() => null);   // never block the next scramble
        if (r) both = `<div class="sols"><b>Cross and that pair together:</b><p class="muted">${esc(r.hold)}.</p>${pairRows(r, color)}</div>`;
      }
      const which = cur.extra.colour ? `<p><span class="pill">${cur.extra.colour} cross · ${n} moves optimal</span> <span class="muted">${esc(cur.extra.hold)}.</span></p>` : '';
      return `<div class="panel">${which}<div>Your cross move count: <input id="um" type="number" min="1" max="20" data-opt="${cur.extra.n}" style="width:60px"> <span id="umr"></span></div>
      <div class="sols"><b>Optimal (${cur.extra.n}):</b>${cur.extra.solutions.map(s => `<div>${esc(s)}</div>`).join('')}</div>${both}</div>`; } });
  $('#tmount').addEventListener('change', e => { if (e.target.id === 'um') { const o = +e.target.dataset.opt, u = +e.target.value; $('#umr').textContent = u <= o ? '✓ optimal' : `+${u - o} over optimal`; } });
}

// ---------- Solve history (graphs, sessions, csTimer import) ----------
const BIG = ['4x4', '5x5', '6x6', '7x7'];
const HIST_EVENTS = SOLVE_EVENTS;
const middle = times => { const m = spread(times, 100); return m.ok < 2 ? '' : `<p class="muted">Last ${m.count} ${m.count === 1 ? 'solve' : 'solves'}: median ${short(m.median)}, middle half ${short(m.q1)} to ${short(m.q3)}.</p>`; };
let histAsked = 0;
async function renderHistory(el, ev = S.histEvent || '3x3', session = S.histSession || 'main') {
  S.histEvent = ev; S.histSession = session;
  const gen = S.gen, mine0 = ++histAsked;
  const sess = (await api('/api/sessions?event=' + ev)).sessions; if (!sess.find(x => x.name === session && x.count)) session = (sess.find(x => x.count && x.name !== 'warm-up') || sess.find(x => x.count))?.name || 'main';
  const [s, steps] = await Promise.all([api(`/api/solves/series?event=${ev}&session=${encodeURIComponent(session)}`), EVENT_STEPS[ev] ? api(`/api/solves/steps?event=${ev}&session=${encodeURIComponent(session)}`) : null]), st = s.stats, mine = ownAverages();
  const extra = mine.length && st?.count ? await api('/api/solve-list/averages?' + new URLSearchParams({ event: ev, session, keys: mine.join(',') })) : {};
  if (gen !== S.gen || mine0 !== histAsked) return;
  if ($('#met')) import('./met-cases.js').then(m => gen === S.gen && m.mountMetList($('#met'), ev)).catch(() => {});
  if ($('#across')) mountAcross($('#across'), ev, name => { renderHistory(el, ev, name); el.scrollIntoView({ block: 'start' }); }).catch(() => {});
  if ($('#fore')) mountForecast($('#fore'), ev).catch(() => {});
  if ($('#sits')) mountSittings($('#sits'), ev).catch(() => {});
  if ($('#cmp')) mountCompare($('#cmp'), ev).catch(() => {});
  el.innerHTML = `<div class="filters"><label>Event <select id="he">${Object.entries(HIST_EVENTS).map(([k, v]) => `<option value="${k}" ${k === ev ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Session <select id="hs">${sess.map(x => `<option value="${esc(x.name)}" ${x.name === session ? 'selected' : ''}>${esc(sessionLabel(x.name))} (${x.count})</option>`).join('')}</select></label>
    <button id="hall">All solves</button><button id="himp">Import csTimer / times…</button><input type="file" id="hfile" accept=".json,.txt,.csv" hidden><div class="grow"></div><button id="hdel" class="danger" ${st.count ? '' : 'disabled'}>Delete session</button></div>
    ${s.times.length > 150 ? trendSvg(trend(s.times), records(s.times, 1, s.ts || [])) : trendChart(s)}${middle(s.times)}<div class="hist" ${st.count ? '' : 'hidden'}><div><div class="muted">Distribution</div>${histogramSvg(histogram(s.times), { width: 300 })}</div>
    <table class="table" style="max-width:340px"><tr><th>solves</th><td>${st.count} (${st.dnf} DNF)</td></tr>${['best', 'worst', 'mean', 'mo3', 'ao5', 'ao12', 'ao50', 'ao100', 'best_ao5', 'best_ao12', 'best_ao100'].map(k => `<tr><th>${k.replace('_', ' ')}</th><td>${(['best', 'worst'].includes(k) ? single : fmt)(st[k])}</td></tr>`).join('')}${Object.entries(extra).flatMap(([k, x]) => [[nameOf(k), x.now], [`best ${nameOf(k)}`, x.best]]).map(([k, v]) => `<tr><th>${k}</th><td>${fmt(v)}</td></tr>`).join('')}<tr><th title="How far your solves lie from their mean (standard deviation)">deviation</th><td>${fmt(st.sd)}</td></tr></table>
    <div><div class="muted">PB history</div>${s.pbs.slice(-8).reverse().map(p => `<div class="alg">${single(p.time_ms)} <span class="muted">#${p.number}</span></div>`).join('') || '—'}</div></div>${steps ? `<div id="hsteps">${stepsHtml(steps, ev)}</div>` : ''}`;
  if (steps) $('#hsteps').onclick = e => {
    const { practise: go, stepsOn } = e.target.dataset;
    if (stepsOn !== undefined) { chooseSession(ev, session); switchTab('timer', ev); }
    else if (go === 'ahead|') { store.setItem('f2lMode', 'ahead'); switchTab('f2l'); }
    else if (go) { const [page, arg] = go.split('|'); switchTab(page, arg || undefined); }
  };
  $('#he').onchange = e => renderHistory(el, e.target.value, 'main'); $('#hs').onchange = e => renderHistory(el, ev, e.target.value);
  $('#himp').onclick = () => $('#hfile').click(); $('#hall').onclick = () => switchTab('solves', { event: ev, session });
  $('#hfile').onchange = async e => {
    try { const f = e.target.files[0], text = await f.text(); let data = text; try { data = JSON.parse(text); } catch { }
      const r = await post('/api/import/cstimer', { data, event: typeof data === 'object' ? undefined : ev, session: typeof data === 'object' ? undefined : f.name.replace(/\.\w+$/, '') });
      toast('Imported ' + r.imported.map(x => `${x.count} → ${x.event}/${x.session}`).join(', ') + (r.skipped ? `. ${r.skipped} already there, skipped.` : '')); renderHistory(el, r.imported[0].event, r.imported[0].session); }
    catch (err) { toast('Import failed: ' + err.message); }
    e.target.value = '';
  };
  $('#hdel').onclick = async () => { if (await ask({ title: `Delete "${session}"?`, body: `${st.count === 1 ? 'The 1 solve in it goes' : `All ${st.count} solves in it go`} to the trash, where you can take them back. Its note and goal time are deleted.`, actions: [{ label: 'Delete', value: true, kind: 'danger' }, { label: 'Keep', value: null }] })) { await api(`/api/sessions/${ev}/${encodeURIComponent(session)}`, { method: 'DELETE' }); renderHistory(el, ev, 'main'); } };
}

// ---------- Learn: focus path, coverage, loops, recognition guides, audit ----------
export async function renderLearn() {
  cancelTimers(); const gen = S.gen; $('#view').innerHTML = head('Learn');
  const [f, lp, today] = await Promise.all([api('/api/focus?n=4'), api('/api/loops'), api('/api/today')]);
  if (gen !== S.gen) return;
  const mini = (stage, id, size = 56) => { const c = caseOf(stage, id), a = activeAlg(stage, c); return diagram(stage, c, a, size, '2d'); };
  const chip = id => `<span class="ref" tabindex="0" data-ref="OLL:${id}">OLL ${id}</span>`;
  const act = id => { const c = caseOf('oll', id); return stateOf('oll', id).active_alg; };
  const loopsFor = lp.fidget.filter(l => l.alg === Math.min(stateOf('oll', l.case).active_alg, caseOf('oll', l.case).algs.length - 1) && l.visits.some(v => v.oll && v.oll !== l.case));
  const pairs = lp.inverse_pairs.filter((p, i, a) => a.findIndex(q => q.a === p.a && q.b === p.b) === i);
  $('#view').innerHTML = `${head('Learn')}<p class="muted">The OLL cases worth learning next, and the move groups they are built from.</p>
    <div class="panel"><b>1-look OLL coverage</b> <span class="muted">(cases you rate comfortable/mastered, incl. the 1/216 skip)</span>
      <div class="progress"><i style="width:${f.known_pct}%"></i><i class="next" style="left:${f.known_pct}%;width:${(f.after_pct - f.known_pct).toFixed(1)}%"></i></div>
      <b>${f.known_pct}%</b> now → <b>${f.after_pct}%</b> after the 4 cases below · today ${today.reviews_today}/${today.goal} reviews</div>
    <h3>Learn next <span class="muted" style="font-size:12px">in the order of your study plan</span></h3>
    <div class="grid">${f.cases.map(c => `<article class="case-card" style="cursor:default"><div class="hd"><b>OLL ${c.id}</b><span class="nm">${esc(c.name)}</span><span class="pill">${esc(c.group)}</span></div>
      <div class="mid">${mini('oll', c.id, 84)}<div>${chunksHtml(activeAlg('oll', caseOf('oll', c.id)))}<div class="muted">p ${c.weight}/216 · triggers known ${Math.round(c.readiness * 100)}%</div></div></div>
      <div class="ctl"><button class="primary" data-learn="${c.id}">Start learning</button><button data-open="${c.id}">Details</button></div></article>`).join('') || '<p class="muted">Every OLL case is already being learned or known.</p>'}</div>
    <h3>Progress by stage <span class="muted" style="font-size:12px">change the order under Study plan</span></h3>
    <table class="table">${f.tiers.map(t => `<tr><td>${esc(t.name)}</td><td>${t.known}/${t.cases}</td><td style="width:60%"><div class="progress"><i style="width:${(100 * t.known / t.cases).toFixed(0)}%"></i></div></td></tr>`).join('')}</table>
    <h3>Zero-scramble inverse loops <span class="muted" style="font-size:12px">found by the simulator: doing A then B returns to where you started</span></h3>
    <div class="cmp">${pairs.map(p => `<div class="panel"><div class="row" style="flex-wrap:nowrap">${mini('oll', p.a, 48)}${chip(p.a)} ↔ ${mini('oll', p.b, 48)}${chip(p.b)}</div>
      <div class="alg" style="font-size:11.5px">${esc(caseOf('oll', p.a).algs[p.a_alg].alg)}</div><div class="alg" style="font-size:11.5px">${esc(caseOf('oll', p.b).algs[p.b_alg].alg)}</div></div>`).join('')}</div>
    <h3>Self-resetting loops <span class="muted" style="font-size:12px">repeat your active alg from a solved cube; it walks through these cases and returns to solved</span></h3>
    <table class="table">${loopsFor.map(l => { const c = caseOf('oll', l.case), a = c.algs[l.alg]; return `<tr><td>${mini('oll', l.case, 40)}</td><td>${chip(l.case)}</td><td>${chunksHtml(a)}</td><td><b>×${l.order}</b></td><td>${l.visits.map(v => v.oll ? chip(v.oll) : '·').join(' → ')} → solved</td></tr>`; }).join('') || '<tr><td class="muted">none for your active algs</td></tr>'}</table>
    <h3>Recognition</h3><p class="muted">Every shape, and what tells its cases apart.</p><p><button data-shapes>Open the lesson</button></p>
    <h3>Verification audit</h3><p class="muted">Re-checks every alg in the catalogue with the 3D simulator right now.</p><button id="audit">Run audit</button> <span id="auditres"></span>`;
  $('#view').onclick = async e => {
    const t = e.target;
    if (t.dataset.learn) { await setStatus('oll', t.dataset.learn, 'learning'); startDrill([{ kind: 'new', stage: 'oll', case_id: t.dataset.learn, reason: 'learn next' }]); }
    else if (t.dataset.open) openCase('oll', t.dataset.open);
    else if (t.dataset.shapes !== undefined) switchTab('lessons', 'guide:reading');
    else if (t.id === 'audit') { t.disabled = true; const r = await api('/api/audit'); $('#auditres').innerHTML = r.failures.length ? `<span class="bad">${r.failures.length} FAILED</span>` : `<span class="good">✓ ${r.algs_checked} algs across ${r.cases} cases verified in ${r.seconds}s · ${r.leading_rotations_in_oll_pll} leading rotations</span>`; t.disabled = false; }
  };
}
