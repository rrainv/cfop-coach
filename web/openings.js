// The start of a solve, beside the Cross page: EOLine and EOCross, the inspection planner, and the lesson on bad edges.
import { $, esc, api, post, S, cancelTimers, head } from './core.js';
import { store } from './store.js';
import { netSvg } from './tools.js';
import { mountPlayer } from './cube3d.js';
import { t as say } from './lang.js';
import { renderMySolve } from './my-solve.js';
import { renderFirstSteps } from './first-steps.js';

export const MODES = [['', 'Cross'], ['eo', 'EOLine and EOCross'], ['inspect', 'Inspection planner'], ['lesson', 'Bad edges lesson'], ['solve', 'My solve'], ['first', 'First steps solver']];
const seg = (id, list, now, label) => `<div class="seg" id="${id}" role="group" aria-label="${label}">${list.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${l}</button>`).join('')}</div>`;
export const modeSeg = now => seg('opmode', MODES, now, 'Trainer');
/** `redraw` draws the Cross page again in the mode that was picked. */
export const wireModes = redraw => { $('#opmode').onclick = e => { const v = e.target.dataset.v; if (v === undefined) return; store.setItem('crossPage', v); redraw(); }; };

// the cross colour is the Cross page's own setting; "dual" picks one for each scramble
const crossCfg = () => { const c = { n: 4, face: 'D', plus1: false, ...JSON.parse(store.getItem('crossCfg') || '{}') }; return ['D', 'U', 'dual'].includes(c.face) ? c : { ...c, face: 'D' }; };      // the trainer has more colours than these pages
const setCross = patch => store.setItem('crossCfg', JSON.stringify({ ...crossCfg(), ...patch }));
export const colourOf = face => (face === 'dual' ? ['D', 'U'][Math.floor(Math.random() * 2)] : face) === 'U' ? 'yellow' : 'white';
const COLOURS = [['D', 'White'], ['U', 'Yellow'], ['dual', 'Dual']];

const marks = squares => Object.fromEntries(squares.map(s => [s, { ring: 'on' }]));
const sayBad = n => n === 1 ? '1 bad edge' : `${n} bad edges`;

export async function renderOpening(mode, redraw) {
  cancelTimers();
  $('#view').onclick = $('#view').onchange = null;
  $('#view').innerHTML = `${head('Cross', modeSeg(mode))}<div class="page openings"><div id="opbody"></div></div>`;
  wireModes(redraw);
  await ({ eo: eoTrainer, inspect: planner, lesson, solve: renderMySolve, first: renderFirstSteps }[mode] || lesson)($('#opbody'), redraw, S.gen);
}

// ---------- EOLine and EOCross ----------
const KINDS = [['line', 'EOLine'], ['cross', 'EOCross']];
const GOAL = { line: 'Make all twelve edges good and put the front and back cross edges in place.', cross: 'Make all twelve edges good and solve the whole cross.' };

async function eoTrainer(el, redraw, gen) {
  const kind = store.getItem('eoKind') === 'cross' ? 'cross' : 'line', face = crossCfg().face;
  el.innerHTML = `<div class="fbar">${seg('eokind', KINDS, kind, 'Step')}${seg('eocolour', COLOURS, face, 'Cross colour')}<div class="grow"></div><button id="eonew">Next scramble</button></div>
    <p>${GOAL[kind]} Green stays in front.</p><div id="eotask"></div>`;
  $('#eokind').onclick = e => { if (e.target.dataset.v) { store.setItem('eoKind', e.target.dataset.v); redraw(); } };
  $('#eocolour').onclick = e => { if (e.target.dataset.v) { setCross({ face: e.target.dataset.v }); redraw(); } };
  const next = async () => {
    const t = await api(`/api/eo/task?color=${colourOf(face)}`);
    if (gen !== S.gen) return;
    show(t);
  };
  const show = t => {
    const box = $('#eotask');
    box.innerHTML = `<div class="panel"><div class="alg opscr">${esc(t.scramble)}</div><p class="muted">${esc(t.hold)}</p></div>
      <div class="opgrid"><figure><div id="eonet">${netSvg(t.net, 320)}</div><label><input type="checkbox" id="eomark"> Mark the bad edges</label></figure>
      <div><form id="eocount" class="row"><label for="eon">How many bad edges?</label><input id="eon" type="number" min="0" max="12" autocomplete="off"><button>Check</button></form><p id="eosay" aria-live="polite"></p>
        <form id="eomoves" class="row"><label for="eoin">Your moves</label><input id="eoin" autocomplete="off" spellcheck="false" placeholder="R U' F"><button>Check</button></form><div id="eodone" aria-live="polite"></div>
        <p><button id="eoshow">Show the shortest</button></p><div id="eosols" aria-live="polite"></div></div></div>`;
    $('#eomark').onchange = e => { $('#eonet').innerHTML = netSvg(t.net, 320, e.target.checked ? marks(t.squares) : {}); };
    $('#eocount').onsubmit = e => {
      e.preventDefault();
      const n = $('#eon').value;
      $('#eosay').innerHTML = n === '' ? '' : +n === t.bad ? `<span class="good">Right: ${sayBad(t.bad)}.</span>` : `<span class="bad">Wrong. There ${t.bad === 1 ? 'is' : 'are'} ${sayBad(t.bad)}.</span>`;
    };
    $('#eomoves').onsubmit = async e => {
      e.preventDefault();
      const out = $('#eodone');
      try {
        const r = await post('/api/eo/check', { scramble: t.scramble, color: t.color, kind, moves: $('#eoin').value });
        out.innerHTML = `<p class="${r.done ? 'good' : 'bad'}">${r.done ? `Done in ${r.moves} ${r.moves === 1 ? 'move' : 'moves'}.` : `Not done after ${r.moves} ${r.moves === 1 ? 'move' : 'moves'}: ${sayBad(r.bad)}, ${r.placed} of ${r.wanted} cross edges in place.`}</p>
          <div class="opafter">${netSvg(r.net, 200, $('#eomark').checked ? marks(r.squares) : {})}</div>`;
      } catch (err) { out.innerHTML = `<p class="bad">${esc(err.message)}</p>`; }
    };
    $('#eoshow').onclick = async e => {
      const out = $('#eosols'); e.target.disabled = true; out.innerHTML = '<p class="muted">Searching...</p>';
      try {
        const r = await api(`/api/eo/solve?scramble=${encodeURIComponent(t.scramble)}&color=${t.color}&kind=${kind}`);
        out.innerHTML = r.length === null ? '<p class="muted">Nothing found in the time allowed.</p>'
          : `<p class="muted">${r.length} ${r.length === 1 ? 'move' : 'moves'} is the shortest.</p><div class="sols">${r.solutions.map(s => `<div>${esc(s) || '(already done)'}</div>`).join('')}</div>`;
      } catch (err) { e.target.disabled = false; out.innerHTML = `<p class="bad">${esc(err.message)}</p>`; }
    };
  };
  $('#eonew').onclick = next;
  await next();
}

// ---------- the inspection planner ----------
export const inspectionLeft = (start, now) => Math.max(0, Math.ceil(15 - (now - start) / 1000));

const PLANS = [['own', 'Plan it yourself'], ['given', 'Follow given moves']];
async function planner(el, redraw, gen) {
  const way = store.getItem('planWay') === 'given' ? 'given' : 'own';
  el.innerHTML = `<div class="fbar">${seg('plway', PLANS, way, 'What you do')}</div><div id="plbody"></div>`;
  $('#plway').onclick = e => { if (e.target.dataset.v) { store.setItem('planWay', e.target.dataset.v); redraw(); } };
  if (way === 'given') return follow($('#plbody'), redraw, gen);
  const m = await import('./inspect-own.js'); if (gen === S.gen) return m.ownPlan($('#plbody'), { colours: seg('plcolour', COLOURS, crossCfg().face, 'Cross colour'), seg, setCross, colour: () => colourOf(crossCfg().face) }, redraw, gen);
}
async function follow(el, redraw, gen) {
  const face = crossCfg().face, n = +(store.getItem('planMoves') || 5), clock = store.getItem('planClock') !== '0';
  el.innerHTML = `<div class="fbar">${seg('plcolour', COLOURS, face, 'Cross colour')}<label>Cross moves <select id="pln">${[3, 4, 5, 6, 7].map(v => `<option ${v === n ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    ${seg('plclock', [['1', '15 seconds'], ['0', 'No clock']], clock ? '1' : '0', 'Clock')}<div class="grow"></div><button class="primary" id="plnew">New scramble</button></div>
    <p>Read the cross moves and follow one corner and one edge through them in your head. Then the picture is covered and you say where they end up.</p><div id="pltask" aria-live="polite"></div>`;
  $('#plcolour').onclick = e => { if (e.target.dataset.v) { setCross({ face: e.target.dataset.v }); redraw(); } };
  $('#plclock').onclick = e => { if (e.target.dataset.v) { store.setItem('planClock', e.target.dataset.v); redraw(); } };
  $('#pln').onchange = () => { store.setItem('planMoves', $('#pln').value); redraw(); };
  let tick = 0;
  $('#plnew').onclick = async () => {
    clearInterval(tick);
    const box = $('#pltask'), more = $('#plnew'); let t;
    more.disabled = true;                                 // a second click while it loads would start a second clock
    try { t = await api(`/api/inspect/task?color=${colourOf(face)}&n=${n}`); } finally { more.disabled = false; }
    if (gen !== S.gen) return;
    clearInterval(tick);
    const options = list => `<option value="">Choose a place</option>${list.map(p => `<option>${p}</option>`).join('')}`;
    box.innerHTML = `<div class="panel"><div class="alg opscr">${esc(t.scramble)}</div><p class="muted">${esc(t.hold)}</p>
        <p>Cross: <b class="alg">${esc(t.solution)}</b></p>
        <p>Follow the <b>${esc(t.corner.name)}</b> corner and the <b>${esc(t.edge.name)}</b> edge.</p></div>
      <div class="opgrid"><figure><div id="plnet">${netSvg(t.net, 320)}</div></figure>
      <div>${clock ? '<div class="opclock" id="plclk" role="timer">15</div>' : ''}<button id="plcover">Cover it now</button>
        <form id="plform" hidden><label>The ${esc(t.corner.name)} corner ends <select id="plc">${options(t.corners)}</select></label>
          <label>The ${esc(t.edge.name)} edge ends <select id="ple">${options(t.edges)}</select></label><button class="primary">Check</button></form>
        <div id="plres"></div></div></div>`;
    const cover = () => {
      clearInterval(tick);
      if (gen !== S.gen) return;
      $('#plnet').innerHTML = '<div class="opcover">Covered</div>';
      $('#plcover').hidden = true; if (clock) $('#plclk').hidden = true;
      $('#plform').hidden = false; $('#plc').focus?.();
    };
    $('#plcover').onclick = cover;
    if (clock) {
      const start = Date.now();
      tick = setInterval(() => {
        if (gen !== S.gen) return clearInterval(tick);
        const left = inspectionLeft(start, Date.now());
        $('#plclk').textContent = left;
        if (!left) cover();
      }, 200);
    }
    $('#plform').onsubmit = e => {
      e.preventDefault();
      const said = [['corner', $('#plc').value], ['edge', $('#ple').value]];
      if (said.some(([, v]) => !v)) return;
      $('#plnet').innerHTML = netSvg(t.net, 320);
      $('#plres').innerHTML = said.map(([k, v]) => `<p class="${v === t[k].at ? 'good' : 'bad'}">${ended(t[k], v === t[k].at, 'It ends:')}</p>`).join('')
        + '<p class="muted">Only the cross and your two pieces are coloured. Drag the cube to look behind it.</p><div id="plplay"></div>';
      mountPlayer($('#plplay'), { setup: t.setup, alg: t.solution, size: 220, paint: followed(t) }).play();
    };
  };
}

/** A piece by its colours, and where it ended, in the language of the app. */
export const named = name => `<b data-raw>${esc(name.split(', ').map(t => say(t)).join(', '))}</b>`;
export const ended = (x, right, word) => `<span data-raw>${esc(`${x.name.split(', ').map(t => say(t)).join(', ')}: ${say(right ? 'that is right' : 'that is wrong')}. ${say(word)} ${say(x.at)}. ${say('It started:')} ${say(x.from)}.`)}</span>`;
/** Greys every piece but the centres, the cross edges and the two that are followed. */
export const followed = t => stickers => {
  const pieces = new Map();
  for (const [p, , c] of stickers) pieces.set(String(p), [...(pieces.get(String(p)) || []), c]);
  const keep = colours => colours.length === 1 || (colours.length === 2 && colours.includes(t.down))
    || (t.also || [t.corner, t.edge]).some(x => x.colours.length === colours.length && x.colours.every(c => colours.includes(c)));
  return stickers.map(s => keep(pieces.get(String(s[0]))) ? s : [s[0], s[1], 'X']);
};

// ---------- the lesson ----------
async function lesson(el, redraw, gen) {
  const steps = await api('/api/eo/lesson');
  if (gen !== S.gen) return;
  el.innerHTML = `<p class="muted">How to see the edges that stop you from solving with R, L, U and D. Green is in front.</p>
    ${steps.map((s, i) => `<section class="gstep"><h2>${i + 1}. ${esc(s.t)}</h2><p>${esc(s.p)}</p>${s.alg ? `<p class="muted">${sayBad(s.bad[0])} at the start, ${sayBad(s.bad[1])} at the end.</p><div data-step="${i}"></div>` : ''}</section>`).join('')}
    <p><button class="primary" id="eotry">Try it on a scramble</button></p>`;
  el.querySelectorAll('[data-step]').forEach(d => mountPlayer(d, { ...steps[+d.dataset.step], size: 200 }));
  $('#eotry').onclick = () => { store.setItem('crossPage', 'eo'); redraw(); };
}
