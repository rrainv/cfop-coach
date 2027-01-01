import { apply as ftoAfter, ftoNet, solved as ftoStart } from './fto3d.js';
import { twoNet } from './two-cube.js';
import { pyraNet } from './pyra3d.js';
import { skewbNet } from './skewb3d.js';
import { apply as sqAfter, solved as sqStart, sqLayers } from './sq3d.js';
import { apply as megaAfter, megaNet, solved as megaStart, whiteTop } from './mega3d.js';
import { apply, netOf, netPic, solved } from './big3d.js';
import { fade } from './motion.js';
import { say } from './schemes.js';
import { showMemo } from './bld-suggest.js';
import { request } from './net.js';
import { store } from './store.js';
// Timer tools, after csTimer's tool panel: scramble picture, cross solutions, BLD memo, metronome.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const get = u => request(u).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.detail); return b; });
const q = encodeURIComponent;

/** `over`: extra marks by square, for example { U5: { text: "B", ring: "on" } }. */
export function netSvg(net, width = 260, over = {}) {
  const at = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  const s = 10, face = 3 * s + 3;
  const cells = Object.entries(at).flatMap(([f, [fx, fy]]) => [...net[f]].map((c, i) =>
    `<rect x="${fx * face + (i % 3) * s}" y="${fy * face + Math.floor(i / 3) * s}" width="${s - .8}" height="${s - .8}" rx="1.4" class="ncell" fill="var(--c-${c})"/>`));
  const marks = Object.entries(over).map(([sq, m]) => {
    const [fx, fy] = at[sq[0]], i = +sq[1], x = fx * face + (i % 3) * s, y = fy * face + Math.floor(i / 3) * s;
    const ring = cls => `<rect class="nring ${cls}" x="${x + .4}" y="${y + .4}" width="${s - 1.6}" height="${s - 1.6}" rx="1.2"/>`;
    return `${m.ring ? ring('halo') + ring(m.ring) : ''}${m.text ? `<text class="nlet${'BR'.includes(net[sq[0]][i]) ? ' light' : ''}" x="${x + s / 2 - .4}" y="${y + s / 2 + 1.5}">${m.text}</text>` : ''}`;
  });
  return `<svg width="${width}" viewBox="0 0 ${4 * face - 3} ${3 * face - 3}" role="img" aria-label="Unfolded cube">${cells.join('')}${marks.join('')}</svg>`;
}

let audio = null, beat = 0;
export function stopMetronome() { clearInterval(beat); beat = 0; audio?.close(); audio = null; }
function startMetronome(bpm) {
  stopMetronome(); audio = new AudioContext();
  const tick = () => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.frequency.value = 1100; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .05); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .06); };
  tick(); beat = setInterval(tick, 60000 / bpm);
}

// which pair sits in which slot, holding the cross on the bottom and green in front
export const PAIR_COLOURS = { white: { FR: 'green-orange', FL: 'green-red', BL: 'blue-red', BR: 'blue-orange' },
  yellow: { FR: 'green-red', FL: 'green-orange', BL: 'blue-orange', BR: 'blue-red' } };
export const pairsUrl = (scramble, held, color, slot) => `/api/tools/pairs?scramble=${q(scramble)}&held=${held}&color=${color}${slot ? '&slot=' + slot : ''}`;
export const pairRows = (r, color) => r.slots.map(s => `<div class="pairrow"><b>${s.colours || PAIR_COLOURS[color][s.slot]} pair</b><span class="muted">${s.length === null ? 'none found in time' : s.length + ' moves, ' + s.slot}</span>
  ${s.solutions.map(x => `<div class="alg">${esc(x) || '(already done)'}</div>`).join('')}</div>`).join('');

const solve = (event, cur) => request(`/api/${event}/solve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scramble: cur.scramble }) }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.detail); return b; });
/** The colours after a scramble, without solving it: the pictures must not wait for a solver. */
const net = (event, cur) => get(`/api/tools/net?event=${event}&scramble=${q(cur.scramble)}`);
const two = cur => solve('two', cur), pyra = cur => solve('pyra', cur), skewb = cur => solve('skewb', cur);
/** Waits for an answer with the button saying so. What went wrong is written on it. */
async function shown(button, answer) {
  button.disabled = true; button.blur(); button.textContent = 'Searching...';
  try { return await answer; } catch (e) { button.disabled = false; button.textContent = e.message; return null; }
}
const CROSS = [['white', 'White', 'W'], ['yellow', 'Yellow', 'Y'], ['green', 'Green', 'G'], ['blue', 'Blue', 'B'], ['red', 'Red', 'R'], ['orange', 'Orange', 'O']];
const crossColour = () => { const c = store.getItem('crossColor'); return CROSS.some(x => x[0] === c) ? c : 'white'; };
/** Six buttons, one for each cross. `all`: how many moves each needs. */
const coloursHtml = (now, all) => `<div class="seg crosses" role="group" aria-label="Colour of the cross">${CROSS.map(([c, name, letter]) => `<button data-c="${c}" class="${c === now ? 'on' : ''}" aria-pressed="${c === now}" title="${name} cross" aria-label="${name} cross${all ? `, ${all[c]} moves` : ''}"><i style="background:var(--c-${letter})"></i>${all ? all[c] : ''}</button>`).join('')}</div>`;
const wireColours = (el, again) => { el.querySelector('.crosses').onclick = e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c) { store.setItem('crossColor', c); again(); } }; };
export const TOOLS = {
  pictureF: { label: 'Picture', async render(el, cur) { el.innerHTML = `${ftoNet(ftoAfter(ftoStart(), cur.scramble))}<div class="muted">White top, green below it</div>`; } },
  pictureP: { label: 'Picture', async render(el, cur) { el.innerHTML = `${pyraNet(await net('pyra', cur))}<div class="muted">Yellow at the bottom, green in front</div>`; } },
  shortP: { label: 'Shortest', async render(el, cur) {
    el.innerHTML = '<button data-show>Show the shortest solution</button>';
    el.firstChild.onclick = async e => { const r = await shown(e.currentTarget, pyra(cur)); if (r) el.innerHTML = `<p class="muted">${r.moves} moves${r.tips ? ' and the tips' : ''}. Yellow at the bottom, green in front.</p><div class="sols">${r.solutions.slice(0, 6).map(s => `<div>${esc(`${s} ${r.tips}`.trim())}</div>`).join('')}</div>`; }; } },
  pictureM: { label: 'Picture', async render(el, cur) { el.innerHTML = `${megaNet(whiteTop(megaAfter(megaStart(), cur.scramble)))}<div class="muted">White top, green front. On the right is the bottom.</div>`; } },
  pictureS: { label: 'Picture', async render(el, cur) { el.innerHTML = `${sqLayers(sqAfter(sqStart(), cur.scramble), { size: 130 })}<div class="muted">${say('sq', 'Yellow top')}, red front. The second picture is the bottom, seen from below with the front up.</div>`; } },
  pictureK: { label: 'Picture', async render(el, cur) { el.innerHTML = `${skewbNet(await net('skewb', cur))}<div class="muted">White top, green front</div>`; } },
  shortK: { label: 'Shortest', async render(el, cur) {
    el.innerHTML = '<button data-show>Show the shortest solution</button>';
    el.firstChild.onclick = async e => { const r = await shown(e.currentTarget, skewb(cur)); if (r) el.innerHTML = `<p class="muted">${r.moves} moves in the letters of the algs. White top, green front.</p><div class="sols">${r.solutions.slice(0, 6).map(s => `<div>${esc(s)}</div>`).join('')}</div>`; }; } },
  // the name of the event says how big the cube is
  pictureN: { label: 'Picture', async render(el, cur) { const n = +cur.event[0]; el.innerHTML = `${netPic(netOf(apply(solved(n), `${cur.top === 'Y' ? '' : 'z2 '}${cur.scramble}`, n)))}<div class="muted">${cur.top === 'Y' ? 'Yellow' : 'White'} top, green front</div>`; } },
  picture2: { label: 'Picture', async render(el, cur) { el.innerHTML = `${twoNet(cur.top === 'Y' ? netOf(apply(solved(2), cur.scramble, 2)) : await net('2x2', cur))}<div class="muted">${cur.top === 'Y' ? 'Yellow' : 'White'} top, green front</div>`; } },
  short2: { label: 'Shortest', async render(el, cur) {
    el.innerHTML = '<button data-show>Show the shortest solution</button>';
    el.firstChild.onclick = async e => { const r = await shown(e.currentTarget, two(cur)); if (r) el.innerHTML = `<p class="muted">${r.moves} moves. White top, green front.</p><div class="sols">${r.solutions.slice(0, 6).map(s => `<div>${esc(s)}</div>`).join('')}</div>`; }; } },
  picture: { label: 'Picture', async render(el, cur) {
    el.innerHTML = `${netSvg(await get(`/api/tools/draw?scramble=${q(cur.scramble)}&top=${cur.top}`))}<div class="muted">${{ W: 'White top, green front', BLD: 'Scramble with white on top and green in front. Then hold it as in this picture, the way you memorise.' }[cur.top] || 'Yellow top, green front'}</div>`; } },
  cross: { label: 'Cross', async render(el, cur) {
    const color = crossColour(), r = await get(`/api/tools/cross?scramble=${q(cur.scramble)}&color=${color}&held=${cur.top === 'Y' ? 'Y' : 'W'}`);
    el.innerHTML = `${coloursHtml(color, r.all)}
      <p class="muted">${esc(r.hold)}.</p><details ${cur.open || el.dataset.open ? 'open' : ''}><summary>Show solutions</summary><div class="sols">${r.solutions.map(s => `<div>${esc(s) || '(already solved)'}</div>`).join('')}</div></details>`;
    wireColours(el, () => { if (el.querySelector('details').open) el.dataset.open = '1'; this.render(el, cur); }); } },
  pairs: { label: 'Cross + pair', async render(el, cur) {
    const color = crossColour(), box = document.createElement('div');
    box.innerHTML = `${coloursHtml(color)}
      <p class="muted">The shortest way to build the cross and a first pair together.</p><button data-find>Find them</button><div class="found"></div>`;
    el.replaceChildren(box);                  // a slow answer for an old scramble lands in a box that is no longer shown
    wireColours(box, () => this.render(el, cur));
    box.querySelector('[data-find]').onclick = async e => {
      e.target.disabled = true; e.target.blur(); e.target.textContent = 'Searching...';
      try { const r = await get(pairsUrl(cur.scramble, cur.top, color));
        box.querySelector('.found').innerHTML = `<p class="muted">${esc(r.hold)}.</p>${pairRows(r, color)}`; e.target.remove(); }
      catch (err) { e.target.textContent = err.message; } }; } },
  memo: { label: 'Memo', async render(el, cur) {
    el.innerHTML = '<button data-show>Show memo</button>';
    el.firstChild.onclick = async e => { const m = await shown(e.currentTarget, get(`/api/bld/memo?scramble=${q(cur.scramble)}`)); if (!m) return;
      el.innerHTML = `<div class="muted">Corners</div><div class="memo" data-c></div><div class="muted">Edges</div><div class="memo" data-e></div><div class="muted">${m.parity ? 'Parity' : 'No parity'}</div>`;
      showMemo(el.querySelector('[data-c]'), m.corners.join(''), { empty: 'solved' }); showMemo(el.querySelector('[data-e]'), m.edges.join(''), { empty: 'solved' }); }; } },
  metronome: { label: 'Metronome', async render(el) {
    const bpm = +store.getItem('bpm') || 100;
    el.innerHTML = `<div class="row center"><input type="range" min="60" max="240" step="5" value="${bpm}" aria-label="Beats per minute"><output>${bpm} BPM</output><button data-play>${beat ? 'Stop' : 'Start'}</button></div><p class="muted">One turn per beat for pause-free F2L.</p>`;
    const [range, out, play] = [el.querySelector('input'), el.querySelector('output'), el.querySelector('[data-play]')];
    range.oninput = () => { out.textContent = range.value + ' BPM'; store.setItem('bpm', range.value); if (beat) startMetronome(+range.value); };
    play.onclick = () => { if (beat) stopMetronome(); else startMetronome(+range.value); play.textContent = beat ? 'Stop' : 'Start'; }; } },
};

const OWN_PICTURE = { '2x2': 'picture2', pyra: 'pictureP', skewb: 'pictureK', megaminx: 'pictureM', square1: 'pictureS', fto: 'pictureF' };
/** [the tool that draws a scramble of this event, how the cube is held for it]. Nothing for events without a scramble. */
export function pictureOf(event) {
  if (['free', 'bld-memo', 'mbld', 'relay'].includes(event)) return [];
  if (/^[4-7](x|bld)/.test(event)) return ['pictureN', event === '4x4-ll' ? 'Y' : 'W'];
  return [OWN_PICTURE[event] || (event.startsWith('2x2-') ? 'picture2' : event.startsWith('pyra-') ? 'pictureP' : event.startsWith('square1-') ? 'pictureS' : 'picture'), event === '3bld' ? 'BLD' : ['3x3', '3x3-oh', '2x2', 'easycross', 'corners', 'edges'].includes(event) ? 'W' : 'Y'];
}

/** csTimer-style panel under the timer. Remembers which tool is open, per event. */
export function mountTools(root, event, ids, kind = 'tool') {
  const key = `${kind}:${event}`;                      // 'second': the tool under the first one
  let open = store.getItem(key) ?? ids[kind === 'tool' ? 0 : 1], cur = null, asked = 0;
  if (open && !ids.includes(open)) open = ids[0];
  root.innerHTML = `<div class="seg">${ids.map(i => `<button data-tool="${i}">${TOOLS[i].label}</button>`).join('')}<button data-tool="">Off</button></div><div class="tool-body"></div>`;
  const body = root.querySelector('.tool-body');
  async function draw(chosen) {
    root.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === open));
    const mine = ++asked;                    // an answer for an older scramble or another tool that comes late is thrown away
    if (!open) return body.replaceChildren();
    if (!cur || open === 'metronome' && !chosen && body.firstChild) return;       // the metronome does not care about the scramble
    const fresh = document.createElement('div'); fresh.className = 'tool-in';
    try { await TOOLS[open].render(fresh, cur); }
    catch (e) { fresh.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    if (mine !== asked) return;
    body.replaceChildren(fresh); if (chosen) fade(body);
  }
  root.querySelector('.seg').onclick = e => { if (e.target.dataset.tool === undefined) return; if (open === 'metronome') stopMetronome(); open = e.target.dataset.tool; store.setItem(key, open); draw(true); };
  draw();
  return { update(scramble, top, extra) { cur = { scramble, top, event, extra }; draw(); }, destroy() { asked++; stopMetronome(); } };
}
