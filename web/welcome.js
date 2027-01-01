// The first start: where you are, what you know, how you turn, and then a plan. Every step can be skipped.
import { $, esc, api, post, put, S, cancelTimers, toast } from './core.js';
import { chunksHtml, diagram, applyFocus } from './cases.js';
import { caseOf } from './core.js';
import { mountPicker, knownNow, handsHtml, prefsOf, keyName } from './picker.js';
import { ask } from './dialog.js';
import { switchTab } from './app.js';
import { store } from './store.js';
import { STARTS, setStart, startOf, averageOf } from './events.js';
import { LANGS, langNow, setLang } from './lang.js';
import { LADDER, LEVELS as STEPS, levelFor } from './level-text.js';
import { readAverage, showAverage } from './levels.js';
import { FIGURE } from './logo.js';
import { askMine, picked, setMine } from './myevents.js';
import { startTour } from './tour.js';
import { menuTab } from './places.js';

const LEVELS = [
  ['new', 'I cannot solve it on my own yet', 'You start with a route that takes you to your first solve, on your own cube.', []],
  ['beginner', 'I can solve it with a beginner method', 'You start with 2-look: 16 algs that finish every cube.', []],
  ['twolook', 'I know 2-look OLL and PLL, or most of it', 'You tick what is missing and go on to the full sets.', ['oll-2look', 'pll-2look']],
  ['some', 'I know part of full OLL or PLL', 'You tick what you know and get a plan for the rest.', ['oll-2look', 'pll-2look']],
  ['all', 'I know all of OLL and PLL', 'No plan needed. Reviews, timing and the solver are ready.', ['oll-full', 'pll-full']],
  ['other', 'I am here for another event', 'Such as one-handed, 2x2, 4x4 to 7x7, Pyraminx, Skewb, Megaminx, Square-1, FTO, blindfolded or fewest moves. Nothing about the 3x3 changes.', []],
];
const HOME = { oh: ['oh', 'plan'], two: ['two', 'plan'], four: ['four', 'plan'], five: ['five', 'plan'], six: ['six', 'plan'], seven: ['seven', 'plan'], pyra: ['pyra', 'plan'], skewb: ['skewb', 'plan'], mega: ['mega', 'plan'], sq: ['sq', 'plan'], fto: ['fto', 'plan'], fourbld: ['fourbld', 'plan'], fivebld: ['fivebld', 'plan'], bld: ['bld', 'course'], mbld: ['mbld', 'plan'], fmc: ['fmc', 'plan'] };        // where each event starts
const PACE = [[1, 'One at a time', 'Calm. A new case only once the last one holds.'], [2, 'Two at a time', 'Good for most people.'], [4, 'Four at a time', 'If you practise every day.']];

export async function renderWelcome(again = false) {
  cancelTimers(); const gen = S.gen;
  const { presets } = await api('/api/welcome'); if (gen !== S.gen) return;
  document.documentElement.classList.add('welcoming');
  // the menu is hidden here, so its shortcuts must not switch pages behind it
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && /^[0-9k]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); } }, { capture: true, signal: S.scope.signal });
  const known = new Set(), answer = { level: null, prefs: null, first: 'pll', pace: 2, averages: Object.fromEntries(Object.keys(LADDER).map(e => [e, averageOf(e)])), events: Object.fromEntries(Object.keys(STARTS).map(e => [e, startOf(e)])) };
  let step = 0, program = null, loading = false;
  const leave = async (tab, arg, skipped = false) => {
    if (!skipped) Object.entries(answer.averages).forEach(([e, v]) => { if (v) store.setItem(`avg:${e}`, v); });
    await api('/api/welcome/done', { method: 'POST' }).catch(() => {});
    if (!again) import('./news.js').then(m => m.newsRead()).catch(() => {});
    let tour = false;
    // someone who cannot solve a cube yet has no events to choose from: the menu begins with the 3x3, the rest is under More events
    if (!skipped && answer.level === 'new') { if (!picked()) setMine(['333']); } else if (!skipped) {
      const gen = S.gen, chosen = Object.keys(STARTS).filter(e => answer.events[e] || answer.averages[e]);
      tour = await askMine($('#view'), answer.level === 'other' ? chosen : ['333', ...chosen]); if (gen !== S.gen) return;
    }
    S.user = await api('/api/state'); S.plan = await api('/api/plan'); S.settings = await api('/api/settings');
    document.documentElement.classList.remove('welcoming'); await switchTab(tab, arg);
    if (tour) startTour();
  };
  // 1 where are you, 2 what you know, 3 how you turn, 4 the plan, 5 the other events. People without any case go from 1 to 3.
  const path = () => answer.level === 'new' ? [0] : ['all', 'other'].includes(answer.level) ? [0, 4] : answer.level === 'beginner' ? [0, 2, 3, 4] : [0, 1, 2, 3, 4];
  const frame = (title, note, body, next, back = true) => {
    const steps = path(), n = steps.indexOf(step);
    $('#view').innerHTML = `<div class="welcome">${step === 0 && !again ? `<div class="hello">${FIGURE}<b>Cubing Atlas</b><div class="seg" id="hellolang" role="group" aria-label="Language">${LANGS.map(([k, l]) => `<button data-lang="${k}" data-raw lang="${k}" class="${k === langNow() ? 'on' : ''}" aria-pressed="${k === langNow()}">${l}</button>`).join('')}</div></div>` : ''}<h1 tabindex="-1">${title}</h1><p class="muted">${note}</p>${body}
      <div class="row wfoot">${back ? '<button data-w="back">Back</button>' : ''}${next ? `<button class="primary" data-w="next">${next}</button>` : ''}<div class="grow"></div>
      ${answer.level && steps.length > 1 ? `<span class="muted">Step ${n + 1} of ${steps.length}</span>` : ''}<button class="ghost" data-w="skip">${again ? 'Cancel' : 'Skip setup'}</button></div></div>`;
    $('#main').scrollTop = 0; $('.welcome h1').focus({ preventScroll: true });
    $('#view').onclick = async e => {
      const lang = e.target.closest('[data-lang]')?.dataset.lang; if (lang) { if (lang !== langNow()) setLang(lang); return; }
      const w = e.target.closest('[data-w]')?.dataset.w; if (!w || e.detail > 1 || loading && w !== 'skip') return;      // a double click must not run past a step
      if (w === 'skip') return leave(again ? 'settings' : 'session', undefined, true);      // Cancel goes back to where you came from
      const all = path(), i = all.indexOf(step);
      if (w === 'back') { step = all[i - 1]; return draw(); }
      if (step === 2) { answer.prefs = prefsOf($('.welcome')); }
      if (step === 4) return finish();
      step = all[i + 1]; draw();
    };
  };
  /** The answer that usually goes with the time you typed is marked; you still choose yourself. */
  function likely() {
    const v = answer.averages[333], id = !v ? answer.level : v >= 60 ? 'beginner' : v >= 30 ? 'twolook' : v >= 16 ? 'some' : 'all';
    document.querySelectorAll('.choices [data-level]').forEach(b => b.classList.toggle('on', b.dataset.level === id));
  }
  /** The average fields of this step: what you typed, and the level it stands for. */
  function averages() {
    document.querySelectorAll('[data-avg]').forEach(x => {
      const e = x.dataset.avg, show = () => { const v = readAverage(x.value), n = levelFor(e, v); answer.averages[e] = v; document.querySelector(`[data-lvl="${e}"]`).textContent = v ? `Level ${n + 1}, ${STEPS[n]}` : x.value.trim() ? 'Type it like 24.5 or 1:20' : ''; };
      x.oninput = () => { show(); if (e === '333') likely(); }; show(); if (e === '333') likely();
    });
  }
  let busy = false;
  /** One save at a time: a second click while it runs would save the plan twice, and lose the one you had before. */
  const once = work => async (...a) => { if (busy) return; busy = true; try { return await work(...a); } finally { busy = false; } };
  const choose = once(async id => {
    if (answer.level !== id) { answer.level = id; known.clear(); const marked = again && ['twolook', 'some'].includes(id) ? [...knownNow()] : [];
      (marked.length ? marked : LEVELS.find(l => l[0] === id)[3].flatMap(p => presets.find(x => x.id === p).cases)).forEach(k => known.add(k)); }
    if (id === 'new') return await save({ first: 'pll' }) && leave('lessons', 'route');
    step = path()[1]; draw();
  });
  const finish = once(async () => {
    const other = answer.level === 'other', chosen = Object.keys(STARTS).filter(e => answer.events[e] || answer.averages[e]);
    if (other && !chosen.length) return toast('Choose where you are in at least one event, or type your average');
    if (!other && !await save(answer.level === 'all' ? {} : { ...answer.prefs, first: answer.first })) return;
    if (!other && answer.level !== 'all') await put('/api/settings', { new_per_day: answer.pace });
    try { for (const [event, level] of Object.entries(answer.events)) if (level) await setStart(event, level); } catch (e) { return toast(e.message); }
    if (!other) return leave('session');
    if (['oh', 'two', 'four', 'five', 'six', 'seven', 'pyra', 'skewb', 'mega', 'sq', 'fto'].includes(chosen[0]) && answer.events[chosen[0]] === 'new') return leave(chosen[0], 'lessons');
    leave(...HOME[chosen[0]]);
  });
  /** Saves what you know and the plan for it. Never drops cases you already marked without asking. */
  async function save(prefs) {
    const lost = [...knownNow()].filter(k => !known.has(k));
    if (lost.length && !await ask({ title: `${lost.length} known ${lost.length === 1 ? 'case becomes' : 'cases become'} unseen`, body: `You marked ${lost.length === 1 ? 'it' : 'them'} as known before, and this setup does not include ${lost.length === 1 ? 'it' : 'them'}. Your times are kept, but the dates for repeating are cleared.`, actions: [{ label: 'Continue', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] })) return false;
    try { await post('/api/program', { known: [...known], prefs }); store.setItem('level', answer.level); return true; }
    catch (e) { toast(e.message); return false; }
  }
  async function draw() {
    if (step === 0) {
      frame(again ? 'Set up again' : 'Welcome. How far are you with the 3x3?', again ? 'Your times and reviews are kept. What you tick here replaces which cases count as known.' : 'Your answer decides where you start. You can change everything later.',
        `<label class="evq"><span><b>Your average</b><br><span class="muted">If you know it. It tells you your level.</span></span><span><input data-avg="333" inputmode="decimal" autocomplete="off" placeholder="such as 24.5" value="${esc(answer.averages[333] && showAverage(answer.averages[333]))}"> <span class="muted" data-lvl="333"></span></span></label>
         <div class="choices">${LEVELS.map(([id, title, text]) => `<button class="choice ${answer.level === id ? 'on' : ''}" data-level="${id}"><b>${title}</b><span class="muted">${text}</span></button>`).join('')}</div>
         ${again ? '' : '<p class="muted">Already used this app, perhaps when it was still called CFOP Coach? Skip this and restore your backup under Settings, Your data. Your solves from csTimer or another timer come in later, from the Timer page.</p>'}`, '', false);
      averages(); $('.choices').onclick = e => { const id = e.target.closest('[data-level]')?.dataset.level; if (id) choose(id); };
    } else if (step === 1) {
      frame('What do you know already?', 'Only what you can do without looking it up. Tap a set to tick all of it, then untick what is missing.', '<div id="wknown"></div>', 'Next');
      const buttons = $('#view').onclick; mountPicker($('#wknown'), presets, known); $('#view').onclick = buttons;
    } else if (step === 2) {
      const pll = presets.filter(x => x.puzzle === 'pll').flatMap(x => x.cases); if (!answer.chose) answer.first = pll.length && pll.every(k => known.has(k)) ? 'oll' : 'pll';      // nothing left to finish there
      const first = answer.level !== 'beginner';
      frame('How do you like to turn?', 'Most cases have several algs. Untick what you would rather avoid, and you get one without it wherever it exists.',
        `<div class="panel">${handsHtml}</div>
         ${first ? `<h2>Finish first</h2><div class="seg" data-first>${[['pll', 'PLL (21 cases, saves the most early on)'], ['oll', 'OLL (57 cases)']].map(([v, l]) => `<button data-v="${v}" class="${answer.first === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
         <h2>New cases learned at once</h2><div class="choices small" data-pace>${PACE.map(([n, l, t]) => `<button class="choice ${answer.pace === n ? 'on' : ''}" data-v="${n}"><b>${l}</b><span class="muted">${t}</span></button>`).join('')}</div>`, 'Show my plan');
      if (answer.prefs) $('.welcome').querySelectorAll('[data-pref]').forEach(x => { x.checked = answer.prefs[x.dataset.pref]; });
      const pick = (sel, set) => { const el = $(sel); if (el) el.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; set(b.dataset.v); el.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b)); }; };
      pick('[data-first]', v => { answer.first = v; answer.chose = true; }); pick('[data-pace]', v => { answer.pace = +v; });
    } else if (step === 4) {
      frame(answer.level === 'other' ? 'Which events do you want to learn?' : 'Do you solve anything else?', 'Every event has its own group in the menu. Your answer decides where you start in each one. You can change it there at any time.',
        Object.entries(STARTS).map(([e, v]) => `<label class="evq"><b>${esc(v.name)}</b><select data-event-level="${e}"><option value="">Not now</option>${v.levels.map(([id, t]) => `<option value="${id}" ${answer.events[e] === id ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><span class="evavg">${LADDER[e] ? `<input data-avg="${e}" inputmode="decimal" autocomplete="off" aria-label="${esc(v.name)}: ${LADDER[e].ask}" placeholder="${e === 'fmc' ? 'Moves' : 'Average'}, if you know it" value="${esc(answer.averages[e] && showAverage(answer.averages[e]))}"> <span class="muted" data-lvl="${e}"></span>` : ''}</span></label>`).join(''), 'Finish'); averages();
      $('.welcome').onchange = e => { const s = e.target.closest('[data-event-level]'); if (s) answer.events[s.dataset.eventLevel] = s.value; };
    } else {
      const gen2 = S.gen; loading = true;
      try { program = await post('/api/program/preview', { known: [...known], prefs: { ...answer.prefs, first: answer.first } }); }
      catch (e) { if (gen2 === S.gen) { step = 2; toast(e.message); } return; } finally { loading = false; }
      if (gen2 !== S.gen) return;
      const total = program.stages.reduce((n, s) => n + s.cases.length, 0), first = program.stages[0];
      frame(total ? 'Your plan' : 'Nothing left to learn', total ? `${total} cases in ${program.stages.length} stages. You can move any of them later.` : 'You ticked every case, so the app will just keep them fresh.',
        first ? `<h2>First: ${esc(first.name)}</h2><div class="firsts">${first.cases.slice(0, 3).map(key => { const [p, id] = key.split(':'), c = caseOf(p, id), a = c.algs[program.algs[key]];
          return `<div class="panel">${diagram(p, c, a, 96, 'top')}<b>${esc(keyName(key))}</b><div>${chunksHtml(a)}</div><div class="muted why">${esc(program.why[key])}</div></div>`; }).join('')}</div>
          <h2>Then</h2><ol class="then" start="2">${program.stages.slice(1).map(s => `<li>${esc(s.name)} <span class="muted">${s.cases.length} cases</span></li>`).join('')}</ol>` : '', 'Use this plan');
      applyFocus($('#view'));
    }
  }
  draw();
}

// ---------- quiet dots ----------
// A dot on sections a new user has never opened. No counts and no score; people who already used the app never see them.
export function startDots() { if (store.getItem('seen') === null) store.setItem('seen', 'cases'); }
export function markSeen(tab) {
  const seen = store.getItem('seen');
  if (seen !== null && !seen.split(',').includes(tab)) store.setItem('seen', `${seen},${tab}`);
  const now = store.getItem('seen');
  document.querySelectorAll('#tabs button[data-tab]:not([data-sub])').forEach(b => b.classList.toggle('new', now !== null && !now.split(',').some(t => menuTab(t) === b.dataset.tab)));
}
