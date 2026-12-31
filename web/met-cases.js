// Under a solve: which OLL and PLL came up, and how they went. The case is kept with the solve; how it went counts as a review
// of a case you have started (app/met_api.py). For one hand it is the review of that case for one hand.
import { S, api, esc, put, toast, caseOf } from './core.js';
import { activeAlg, diagram } from './cases.js';
import { comesBack } from './event-data.js';
import { pick, startDrill } from './practice-screens.js';
import { switchTab } from './app.js';
import { steady } from './steady.js';

export const HOW = [['fine', 'Fine'], ['think', 'Had to think'], ['wrong', 'Went wrong']];
const SHAPES = ['A dot', 'An L', 'A line', 'A cross'], heights = {};
/** Which edges of the top layer are yellow already: 0 none, 1 an L, 2 a line, 3 all. That is what you see first. */
export function shapeOf(mask) {
  const [back, left, right, front] = [1, 3, 5, 7].map(i => mask[i] === '1'), n = back + left + right + front;
  return n === 0 ? 0 : n === 4 ? 3 : back === front ? 2 : 1;
}
/** [[heading, cases]] in the order the pictures stand in. */
export function rowsOf(stage, cases) {
  if (stage === 'oll') return SHAPES.map((name, i) => [name, cases.filter(c => shapeOf(c.canonical_mask) === i)]);
  return [['Two corners swap', 'Adj Swap'], ['Corners swap across', 'Opp Swap'], ['Only edges', 'EPLL']].map(([name, group]) => [name, cases.filter(c => c.group === group)]);
}
const small = (stage, id, size) => { const c = caseOf(stage, id); return c ? diagram(stage, c, activeAlg(stage, c), size, 'top') : ''; };

/** What the page says after an answer. `state`: the case in your reviews. */
export function after(how, state, hand) {
  if (!how || !state) return '';
  if (['unseen', undefined, 'suspended'].includes(state.status)) return `You have not started this case${hand ? ' for one hand' : ''}, so no review is planned.`;
  if (!state.due) return '';
  const day = d => new Date(d).setHours(0, 0, 0, 0);              // as planned now, whatever you said: it may have been reviewed since
  return day(state.due) <= day(new Date()) ? 'It is in your reviews today.' : `Next review ${comesBack(state.due)}.`;
}

/** `x`: the solve, whose `extra.met` is kept up to date. */
export async function mountMet(host, x) {
  const hand = x.event === '3x3-oh', met = () => Object.fromEntries(Object.entries(x.extra?.met || {}).filter(([, m]) => m.case)), states = {};
  let open = met().oll || met().pll ? null : 'oll', line = Promise.resolve(), busy = 0;
  host.className = 'met';
  const hold = steady(host, heights);
  const say = (stage, id, how = null) => {
    busy++; line = line.then(async () => {
      try {
        const r = await put(`/api/met/${x.id}`, { stage, case: id, how });
        x.extra = { ...x.extra, met: r.met }; states[stage] = r.state;
        if (!hand && r.state) S.user[`${stage}:${id}`] = r.state;
      } catch (e) { toast(e.message); }
      busy--; if (host.isConnected) draw();
    });
  };
  const picker = stage => `<div class="row"><b>${stage === 'oll' ? 'Which OLL came up?' : 'Which PLL came up?'}</b><div class="grow"></div><button class="ghost sm" data-met="skip">It was skipped</button><button class="ghost sm" data-met="">I don't know</button></div>
    ${rowsOf(stage, S.data.stages[stage]).map(([name, cases]) => `<div class="metrow"><span class="muted">${name}</span><div>${cases.map(c => { const words = `${stage.toUpperCase()} ${c.id}`; return `<button data-met="${esc(c.id)}" title="${esc(words)}" aria-label="${esc(words)}">${small(stage, c.id, 36)}</button>`; }).join('')}</div></div>`).join('')}`;
  const result = stage => {
    const m = met()[stage], name = stage.toUpperCase();
    if (!m) return `<div class="metcase"><span class="metpic"></span><div><b>${name}</b><button class="ghost sm" data-open="${stage}">Pick the case</button></div></div>`;
    if (m.case === 'skip') return `<div class="metcase"><span class="metpic"></span><div><b>${name}</b><span>Skipped</span><button class="ghost sm" data-open="${stage}">Change</button></div></div>`;
    const state = states[stage] || (hand ? null : S.user[`${stage}:${m.case}`]), fresh = !hand && ['unseen', undefined].includes(state?.status);
    return `<div class="metcase"><span class="metpic">${small(stage, m.case, 56)}</span><div><b>${name} ${esc(m.case)}</b><div class="seg" role="group" aria-label="How did it go?">${HOW.map(([k, l]) => `<button data-how="${stage}:${k}" class="${m.how === k ? 'on' : ''}" aria-pressed="${m.how === k}">${l}</button>`).join('')}</div>
      ${hand ? '' : `<button class="sm" data-drill="${stage}">${fresh ? 'Learn it' : 'Drill it'}</button>`}<button class="ghost sm" data-open="${stage}">Change</button><p class="muted">${after(m.how, state, hand)}</p></div></div>`;
  };
  const draw = () => { host.innerHTML = open ? picker(open) : result('oll') + result('pll'); hold(); };
  host.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset; if (e.detail) b.blur();                    // the next Space belongs to the clock, not to this button
    if (d.open) { open = d.open; draw(); }
    else if (d.met !== undefined) {
      if (busy) return;                              // a second tap on a picture whose answer is on its way
      const stage = open; open = stage === 'oll' && !met().pll ? 'pll' : null;
      if (d.met || met()[stage]) say(stage, d.met || null); else draw();
    } else if (d.how) { const [stage, how] = d.how.split(':'), m = met()[stage]; if (m) say(stage, m.case, m.how === how ? null : how); }
    else if (d.drill) startDrill([pick(d.drill, met()[d.drill].case, 'from your solve')], ['Back to the timer', () => switchTab('timer')]);
  };
  if (hand) {                                         // these reviews are not among the 3x3 states the page has
    const known = await api('/api/oh/states').catch(() => null);
    for (const stage of ['oll', 'pll']) { const m = met()[stage]; if (m) states[stage] = known?.[`${stage}-${m.case}`.toLowerCase()] || null; }
  }
  draw();
}

/** For the panel of a case: how it went in your solves. Nothing when you never named it. */
export async function metLine(stage, id) {
  const row = (await api('/api/met'))[stage].find(x => x.case === String(id)); if (!row) return '';
  return `Came up in your solves: ${row.times}. Fine: ${row.fine}, had to think: ${row.think}, went wrong: ${row.wrong}.`;
}

const SHOWN = 8;
/** On the Statistics page: the cases of your solves, the hard ones first. */
let turn = 0;
export async function mountMetList(host, event) {
  const mine = ++turn, late = () => mine !== turn || !host.isConnected;
  if (!['3x3', '3x3-oh'].includes(event)) { host.innerHTML = ''; return; }
  const r = await api('/api/met?' + new URLSearchParams({ event })); if (late()) return;
  if (!r.solves) { host.innerHTML = ''; return; }
  const hard = event !== '3x3' ? [] : ['oll', 'pll'].flatMap(s => r[s].filter(x => x.think + x.wrong).map(x => [s, x.case]));
  const table = (stage, all) => {
    const list = all ? r[stage] : r[stage].slice(0, SHOWN), name = stage.toUpperCase();
    return `<div class="tablebox"><table class="table metlist"><tr><th>${name}</th><th>Came up</th><th>Fine</th><th>Had to think</th><th>Went wrong</th></tr>
      ${list.map(x => x.case === 'skip' ? `<tr><td>Skipped</td><td>${x.times}</td><td></td><td></td><td></td></tr>` : `<tr><td><button class="ghost sm" data-case="${stage}:${esc(x.case)}">${small(stage, x.case, 32)} ${name} ${esc(x.case)}</button></td><td>${x.times}</td><td>${x.fine || ''}</td><td>${x.think || ''}</td><td>${x.wrong || ''}</td></tr>`).join('')}</table>
      ${!all && r[stage].length > SHOWN ? `<button class="ghost sm" data-all="${stage}">Show all</button>` : ''}</div>`;
  };
  host.innerHTML = `<h3>Cases in your solves</h3><p class="muted">The ones you named after a solve, the hard ones first.</p><div class="mettables">${['oll', 'pll'].filter(s => r[s].length).map(s => `<div data-stage="${s}">${table(s)}</div>`).join('')}</div>
    ${hard.length ? '<button data-hard>Drill the hard ones</button>' : ''}`;
  host.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.all) host.querySelector(`[data-stage="${b.dataset.all}"]`).innerHTML = table(b.dataset.all, true);
    else if (b.dataset.hard !== undefined) startDrill(hard.slice(0, 20).map(([s, id]) => pick(s, id, 'from your solves')), ['Back to Statistics', () => switchTab('stats')]);
  };
}
