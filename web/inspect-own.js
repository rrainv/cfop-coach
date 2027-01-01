// The inspection trainer: fifteen seconds to make your own plan. Then the picture is covered, you write the plan down and say where
// some pieces end up, and your own moves are played to see whether that is so.
import { $, S, api, esc, post } from './core.js';
import { store } from './store.js';
import { netSvg } from './tools.js';
import { mountPlayer } from './cube3d.js';
import { followed, inspectionLeft, named, ended } from './openings.js';

export const LEVELS = [['one', 'One edge', 'Plan how one cross edge goes home.'], ['two', 'Two edges', 'Plan two cross edges, so that the second does not break the first.'],
  ['cross', 'Whole cross', 'Plan all four cross edges.'], ['corner', 'Cross and a corner', 'Plan the cross, and follow one corner through it.'], ['pair', 'Cross and a pair', 'Plan the cross, and follow the corner and the edge of one pair through it.']];
const LAST = 10, ENOUGH = 8;
/** How your last tries went at each level: { level: '1101' }, the newest at the end. */
export const readPlans = text => { try { const x = JSON.parse(text || '{}') || {}; return Object.fromEntries(LEVELS.map(([id]) => [id, /^[01]*$/.test(x[id] || '') ? String(x[id] || '').slice(-LAST) : ''])); } catch { return Object.fromEntries(LEVELS.map(([id]) => [id, ''])); } };
const rights = s => [...s].filter(x => x === '1').length;
/** What your last tries say, and the next level once this one goes well. */
export function wordOn(level, plans) {
  const s = plans[level], i = LEVELS.findIndex(l => l[0] === level), next = LEVELS[i + 1];
  if (!s) return '';
  return `${rights(s)} of your last ${s.length} ${s.length === 1 ? 'plan' : 'plans'} right.${s.length === LAST && rights(s) >= ENOUGH && next ? ` Ready for the next level: ${next[1]}.` : ''}`;
}

export async function ownPlan(el, { colours, seg, setCross, colour }, redraw, gen) {
  const level = LEVELS.some(l => l[0] === store.getItem('ownLevel')) ? store.getItem('ownLevel') : 'one', n = +(store.getItem('planMoves') || 5), clock = store.getItem('planClock') !== '0', whole = !['one', 'two'].includes(level);
  el.innerHTML = `<div class="fbar">${seg('ownlevel', LEVELS, level, 'Level')}</div><div class="fbar">${colours}<label>Cross moves <select id="ownn" ${whole ? '' : 'disabled'}>${[3, 4, 5, 6, 7].map(v => `<option ${v === n ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    ${seg('ownclock', [['1', '15 seconds'], ['0', 'No clock']], clock ? '1' : '0', 'Clock')}<div class="grow"></div><button class="primary" id="ownnew">New scramble</button></div>
    <p><span>${LEVELS.find(l => l[0] === level)[2]}</span> <span>Do not turn the cube while you plan. Then the picture is covered and you write your moves down from memory.</span></p><p class="muted ownword" id="ownword"></p><div id="owntask" aria-live="polite"></div>`;
  const word = () => { $('#ownword').textContent = wordOn(level, readPlans(store.getItem('ownPlans'))); }; word();
  const on = (id, key) => { $(id).onclick = e => { if (e.target.dataset.v) { store.setItem(key, e.target.dataset.v); redraw(); } }; };
  on('#ownlevel', 'ownLevel'); on('#ownclock', 'planClock');
  $('#plcolour').onclick = e => { if (e.target.dataset.v) { setCross({ face: e.target.dataset.v }); redraw(); } };
  $('#ownn').onchange = () => { store.setItem('planMoves', $('#ownn').value); redraw(); };
  let tick = 0;
  $('#ownnew').onclick = async () => {
    clearInterval(tick); const more = $('#ownnew'); let t; more.disabled = true;
    try { t = await api(`/api/inspect/own?color=${colour()}&level=${level}&n=${n}`); } finally { more.disabled = false; }
    if (gen !== S.gen) return; clearInterval(tick);
    const names = t.edges.map(e => named(e.name));
    $('#owntask').innerHTML = `<div class="panel"><div class="alg opscr">${esc(t.scramble)}</div><p class="muted">${esc(t.hold)}</p>
        <p>${whole ? 'Plan the whole cross.' : `To solve: ${names.join(' and ')}.`}${t.ask.length ? ` To follow: ${t.ask.map(a => named(a.name)).join(' and ')}.` : ''}</p></div>
      <div class="opgrid"><figure><div id="ownnet">${netSvg(t.net, 320)}</div></figure>
      <div>${clock ? '<div class="opclock" id="ownclk" role="timer">15</div>' : ''}<button id="owncover">I have my plan</button>
        <form id="ownform" hidden><label>Your moves <input id="ownmoves" autocomplete="off" spellcheck="false" placeholder="R U' F"></label>
          ${t.ask.map((a, i) => `<label>${a.kind === 'corner' ? 'The corner' : 'The edge'} ${named(a.name)} <span>ends</span> <select data-where="${i}"><option value="">Choose a place</option>${(a.kind === 'corner' ? t.corners : t.places).map(p => `<option>${p}</option>`).join('')}</select></label>`).join('')}
          <button class="primary">Check</button><button type="button" id="ownnone">I had no plan</button></form><p class="bad" id="ownsay"></p>
        <div id="ownres"></div></div></div>`;
    const cover = () => {
      clearInterval(tick); if (gen !== S.gen) return;
      $('#ownnet').innerHTML = '<div class="opcover">Covered</div>'; $('#owncover').hidden = true; if (clock) $('#ownclk').hidden = true;
      $('#ownform').hidden = false; $('#ownmoves').focus?.();
    };
    $('#owncover').onclick = cover;
    if (clock) {
      const start = Date.now();
      tick = setInterval(() => { if (gen !== S.gen) return clearInterval(tick); const left = inspectionLeft(start, Date.now()); $('#ownclk').textContent = left; if (!left) cover(); }, 200);
    }
    let done = false;
    const check = async moves => {
      if (done) return; const said = t.ask.map((a, i) => $(`[data-where="${i}"]`).value);
      if (moves === null ? false : !moves.trim()) { $('#ownsay').textContent = 'Write down the moves you planned.'; return; }
      if (moves !== null && said.some(v => !v)) { $('#ownsay').textContent = 'Choose where each piece ends.'; return; }
      done = true; let r;
      try { r = await post('/api/inspect/own', { scramble: t.scramble, color: t.color, moves: moves || '', edges: t.edges.map(e => e.colours), ask: t.ask.map(a => a.colours) }); }
      catch (err) { done = false; $('#ownsay').textContent = err.message; return; }
      if (gen !== S.gen) return;
      const solved = r.edges.every(e => e.home), right = moves !== null && solved && r.ask.every((a, i) => a.at === said[i]), plans = readPlans(store.getItem('ownPlans'));
      plans[level] = (plans[level] + (right ? '1' : '0')).slice(-LAST); store.setItem('ownPlans', JSON.stringify(plans)); word();
      $('#ownsay').textContent = ''; $('#ownform').hidden = true; $('#ownnet').innerHTML = netSvg(t.net, 320);
      const count = k => `${k} ${k === 1 ? 'move' : 'moves'}`, open = r.edges.filter(e => !e.home);
      $('#ownres').innerHTML = `${moves === null ? '' : `<p class="${solved ? 'good' : 'bad'}">${solved ? `Your plan works, in ${count(r.moves)}.` : 'Your plan does not get there yet.'}</p>${solved ? '' : `<p><span>Not home:</span> ${open.map(e => named(e.name)).join('; ')}</p>`}
          ${r.ask.map((a, i) => `<p class="${a.at === said[i] ? 'good' : 'bad'}">${ended(a, a.at === said[i], 'After your moves:')}</p>`).join('')}`}
        <p><span>Shortest:</span> <b class="alg">${esc(r.shortest)}</b> <span class="muted">${count(r.length)}</span></p>
        <p class="row">${moves ? '<button data-play="mine">Play my moves</button>' : ''}<button data-play="best">Play the shortest</button></p><div id="ownplay"></div>`;
      const play = alg => mountPlayer($('#ownplay'), { setup: t.setup, alg, size: 220, paint: followed({ down: t.down, also: t.ask }) }).play();
      $('#ownres').onclick = e => { const k = e.target.dataset?.play; if (k) play(k === 'mine' ? moves : r.shortest); };
    };
    $('#ownform').onsubmit = e => { e.preventDefault(); return check($('#ownmoves').value); };
    $('#ownnone').onclick = () => check(null);
  };
}
