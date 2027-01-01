// Flash recognition, for the case sets of every event: a case shows for a short time, then you name it.
// The times, the mix-ups and the names are in flash-rules.js.
import { $, esc, S, caseOf, stateOf, cancelTimers, onViewKey, head } from './core.js';
import { store } from './store.js';
import { mine } from './myevents.js';
import { activeAlg, recognition } from './cases.js';
import { openCase } from './modal.js';
import { ollSvg, viewSvg, topSvg, rotateMask } from './svg.js';
import { turnFace } from './practice.js';
import { mountPlayer } from './cube3d.js';
import { OH, SETS as OH_SETS, player as ohPlayer } from './oh-data.js';
import { openOh } from './oh-lib.js';
import { S2, SETS as TWO_SETS, player as twoPlayer } from './two-data.js';
import { openTwo } from './two-lib.js';
import { BIG, player as bigPlayer } from './big-data.js';
import { LIB } from './big-lib.js';
import { SP, SETS as PYRA_SETS, picOf as pyraPicOf } from './pyra-data.js';
import { openPyra } from './pyra-lib.js';
import { apply as pyraApply, solved as pyraSolved } from './pyra3d.js';
import { SK, SETS as SKEWB_SETS, picOf as skewbPicOf } from './skewb-data.js';
import { openSkewb } from './skewb-lib.js';
import { apply as skewbApply, solved as skewbSolved } from './skewb3d.js';
import { MG, SETS as MEGA_SETS, paint as megaPaint } from './mega-data.js';
import { openMega } from './mega-lib.js';
import { apply as megaApply, solved as megaSolved, megaPic } from './mega3d.js';
import { SQ, SETS as SQ_SETS, paint as sqPaint } from './sq-data.js';
import { openSq } from './sq-lib.js';
import { apply as sqApply, solved as sqSolved, sqLayers } from './sq3d.js';
import { FT, SETS as FTO_SETS, picOf as ftoPicOf } from './fto-data.js';
import { openFto } from './fto-lib.js';
import { apply as ftoApply } from './fto3d.js';
import { FLASH_SETS } from './flash-sets.js';
import { likeOf } from './own-goals.js';
import { player as setsPlayer } from './sets-data.js';
import * as R from './flash-rules.js';
import * as V from './views-rules.js';

const shared = (name, D, sets, open) => ({ name, sets: () => sets.filter(s => s[0] !== 'ollp'), load: () => D.load(), cases: s => D.cases.filter(c => c.set === s), status: (s, c) => D.state(c.id).status, open: (s, id) => open(id) });
// "Parity and OLL" has no names to learn: its own exercise asks for the OLL that comes next.
export const EVENTS = {
  '333': { name: '3x3', sets: () => [['f2l', 'F2L'], ['oll', 'OLL'], ['pll', 'PLL']], load: async () => {}, cases: s => S.data.stages[s], status: (s, c) => stateOf(s, c.id).status, open: (s, id) => openCase(s, id) },
  sets: FLASH_SETS,
  oh: shared('One-handed', OH, OH_SETS, openOh),
  two: shared('2x2', S2, TWO_SETS, openTwo),
  ...Object.fromEntries(Object.entries(BIG).map(([e, b]) => [e, shared(b.name, b.D, b.sets, id => LIB[e].open(id))])),
  pyra: shared('Pyraminx', SP, PYRA_SETS, openPyra),
  skewb: shared('Skewb', SK, SKEWB_SETS, openSkewb),
  mega: shared('Megaminx', MG, MEGA_SETS, openMega),
  sq: shared('Square-1', SQ, SQ_SETS, openSq),
  fto: shared('FTO', FT, FTO_SETS, openFto),
};
const ALL = '*';                                          // every set of the event; the Skewb has a set called all
const LEARNT = ['learning', 'shaky', 'comfortable', 'mastered'];
const lastLayer = (ev, set) => (ev === '333' || ev === 'oh') && (set === 'oll' || set === 'pll');
const secs = ms => `${(ms / 1000).toFixed(2)} s`;
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

// ---------- what is kept ----------
const keyOf = (ev, set, i) => `flash.${ev}.${set}.${i}`;
const read = (ev, set) => R.unpack([...Array(R.PARTS).keys()].map(i => store.getItem(keyOf(ev, set, i))).filter(Boolean));
function write(ev, set, data) {
  const parts = R.pack(data);
  for (let i = 0; i < R.PARTS; i++) {
    const k = keyOf(ev, set, i);
    if (parts[i] === undefined) { if (store.getItem(k) !== null) store.removeItem(k); }
    else if (store.getItem(k) !== parts[i]) store.setItem(k, parts[i]);
  }
}
/** A partial view has times of its own. */
const storeAs = (ev, view) => V.VIEWS[view] ? `${ev}@${view}` : ev;
const chosen = () => { try { return JSON.parse(store.getItem('flashPick')) || {}; } catch { return {}; } };
const choose = patch => store.setItem('flashPick', JSON.stringify({ ...chosen(), ...patch }));

// ---------- the cases ----------
/** Every case of the chosen sets, with what it is called. */
export function itemsOf(ev, set) {
  const E = EVENTS[ev], sets = E.sets().filter(s => set === ALL || s[0] === set);
  const all = sets.flatMap(([s, setName]) => E.cases(s).map(c => {
    const id = String(c.id), ref = String(c.ref ?? c.id);
    let label = c.name, names = [c.name, c.id, `${setName} ${c.name}`];
    if (ev === '333') { label = s === 'pll' ? `PLL ${c.name}` : s === 'f2l' ? `F2L ${id}` : `OLL ${id}${String(c.name) !== id ? ` ${c.name}` : ''}`; names = [label, c.name, id, `${s}${id}`, `${s}${c.name}`]; }
    else if (ev === 'oh') names.push(ref, `${s}${ref}`, ...(c.also || []));
    else names.push(...(c.also || []));
    return { key: `${s}|${id}`, set: s, setName, id, c, label: String(label), names: names.map(String), group: `${s} ${c.group || ''}` };
  }));
  const seen = {}; all.forEach(x => { seen[x.label] = (seen[x.label] || 0) + 1; });
  all.forEach(x => { if (seen[x.label] > 1) x.label = `${x.setName} ${x.label}`; });
  return all;
}
/** A button for a centres or an edges case of the big cubes shows its alg, as in their quiz. The names there are only numbers. */
const buttonText = (ev, x) => ev === 'sets' ? `${esc(x.label)} <span class="muted">${esc(FLASH_SETS.algOf(x.c))}</span>` : LIB[ev] && ['centres', 'edges'].includes(likeOf(x.c)) ? LIB[ev].algHtml(BIG[ev].D.active(x.c)) : esc(x.label);

// ---------- the pictures ----------
const maskOf = (ev, c) => ev === 'oh' ? c.pic.mask : activeAlg('oll', c).exec_mask || c.canonical_mask;
const pllOf = (ev, c) => ev === 'oh' ? c.pic : c;
/** Grey for the last layer: a pair case says nothing about it. */
const pairPaint = all => { const last = new Set(all.filter(s => s[2] === 'Y' && s[0].filter(Boolean).length > 1).map(s => String(s[0]))); return all.map(s => last.has(String(s[0])) ? [s[0], s[1], 'X'] : s); };

const dataOf = (ev, x) => x.set === 'oll' ? { mask: maskOf(ev, x.c) } : { view: pllOf(ev, x.c).view, bl: pllOf(ev, x.c).bl };
const isPart = (ev, x, view) => lastLayer(ev, x.set) && !!V.VIEWS[view];
const lookAlikesOf = (ev, items, view) => V.lookAlikes(items.filter(x => isPart(ev, x, view)).map(x => ({ key: x.key, set: x.set, data: dataOf(ev, x) })), view);
const viewsOf = set => set === ALL ? ['corners', 'edges'] : V.viewsFor(set);

/** Draws case `x` as `pose` turns it. `all` shows the whole last layer from above; `small` is for two side by side.
 *  `view` shows only a part of the last layer (views-rules.js). */
export function draw(host, ev, x, pose, all, small = false, view = '') {
  const { c, set } = x, size = small ? 150 : 230, moves = `${pose.before} ${c.setup ?? ''} ${pose.after}`.trim(), bare = { alg: '', bare: true, size };
  if (isPart(ev, x, view)) host.innerHTML = V.netSvg(set, V.facesOf(set, dataOf(ev, x), pose), view, small ? 150 : 230);
  else if (lastLayer(ev, set) && set === 'oll') { const m = rotateMask(maskOf(ev, c), pose.k); host.innerHTML = all ? ollSvg(m, size) : ollSvg(m, size, '2sided'); }
  else if (lastLayer(ev, set)) { const p = pllOf(ev, c), f = turnFace(p.view, p.bl, pose.k, pose.y); host.innerHTML = all ? topSvg(f.view, f.bl, size, 1) : viewSvg(f.view, size); }
  else if (ev === '333') mountPlayer(host, { ...bare, setup: `${c.slots.FR.setup} ${pose.after}`, paint: pairPaint });
  else if (ev === 'sets') setsPlayer(host, { ...bare, case: c, setup: moves });
  else if (ev === 'oh') ohPlayer(host, { ...bare, case: c, setup: moves });
  else if (ev === 'two') twoPlayer(host, { ...bare, case: c, setup: moves });
  else if (BIG[ev]) bigPlayer(BIG[ev].n)(host, { ...bare, case: c, setup: moves });
  else if (ev === 'pyra') host.innerHTML = pyraPicOf({ ...c, net: pyraApply(pyraSolved(), moves) }, small ? 190 : 340);
  else if (ev === 'skewb') host.innerHTML = skewbPicOf({ ...c, net: skewbApply(skewbSolved(), moves) }, size);
  else if (ev === 'mega') host.innerHTML = megaPic(megaPaint(likeOf(c))(megaApply(megaSolved(), moves)), size, likeOf(c) === 'pair' ? '3d' : 'flat');
  else if (ev === 'fto') host.innerHTML = ftoPicOf({ ...c, pic: ftoApply(c.pic, pose.after) }, small ? 150 : 230);
  else host.innerHTML = `<span class="sqtwo">${sqLayers(sqApply(sqSolved(), moves), { size: small ? 90 : 160, paint: sqPaint(likeOf(c)) })}</span>`;
}
const poseOf = (ev, x) => lastLayer(ev, x.set) ? { k: Math.floor(Math.random() * 4), y: Math.floor(Math.random() * 4), before: '', after: '' }
  : { k: 0, y: 0, ...R.turns(ev, likeOf(x.c) || x.set, x.c.kind) };

/** What tells the two apart, and the pose that lines the second one up with the first. */
function compare(ev, shown, said, pose, all) {
  if (shown.set === said.set && lastLayer(ev, shown.set)) {
    const oll = shown.set === 'oll', seen = all ? ['F', 'R', 'B', 'L', 'U'] : ['F', 'R', 'U'];
    const faces = (x, k, y) => oll ? R.ollFaces(maskOf(ev, x.c), k) : R.pllFaces(pllOf(ev, x.c).view, pllOf(ev, x.c).bl, k, y);
    const ways = []; for (let k = 0; k < 4; k++) for (let y = 0; y < (oll ? 1 : 4); y++) ways.push({ k, y });
    const drawn = faces(shown, pose.k, pose.y), others = ways.map(w => faces(said, w.k, w.y)), at = R.closest(drawn, others, seen);
    const d = R.difference(drawn, others[at], seen), word = v => oll ? (v === '1' ? 'yellow' : 'not yellow') : { Y: 'yellow', W: 'white', G: 'green', B: 'blue', R: 'red', O: 'orange' }[v];
    return { pose: { ...pose, ...ways[at] }, line: d ? `Turned as alike as they can be: at the ${d.place}, ${shown.label} is ${word(d.a)} and ${said.label} is ${word(d.b)}.` : '' };
  }
  const a = shown.c, b = said.c;
  let line = '';
  if (a.top && a.bottom && (a.top !== b.top || a.bottom !== b.bottom)) { const l = a.top !== b.top ? 'top' : 'bottom'; line = `The ${l} layers differ: ${a[l]} on the case shown, ${b[l]} on your answer.`; }
  else if (shown.set !== said.set) line = `${shown.label} is a case of ${shown.setName}, ${said.label} of ${said.setName}.`;
  else if (a.group !== b.group && a.group && b.group) line = `${shown.label} is in the group ${a.group}, ${said.label} in ${b.group}.`;
  return { pose: said.set === shown.set ? pose : poseOf(ev, said), line };
}
const cue = (ev, x) => ev === '333' ? recognition(x.set, x.c, activeAlg(x.set, x.c)).check : x.c.clue || '';

// ---------- the page to start from ----------
export async function renderFlash(arg = '') {
  cancelTimers(); $('#view').onclick = $('#view').onchange = null;
  const [wantEvent, wantSet] = String(arg).split(':'), kept = chosen(), gen = S.gen;
  const ev = EVENTS[wantEvent] ? wantEvent : EVENTS[kept.event] ? kept.event : mine().find(e => EVENTS[e]) || '333', E = EVENTS[ev];
  await E.load(); if (gen !== S.gen) return;
  const sets = E.sets(), has = s => s === ALL && E.whole !== false || sets.some(x => x[0] === s);
  const set = has(wantSet) ? wantSet : has(kept.set) ? kept.set : sets[0][0], which = kept.which === 'learnt' ? 'learnt' : 'all';
  if (E.parts) { await E.load(set); if (gen !== S.gen) return; }          // the cases come one pack or part at a time
  const views = (ev === '333' || ev === 'oh') && set !== 'f2l';
  const view = views && (kept.view === 'all' || viewsOf(set).includes(kept.view)) ? kept.view : 'part';
  const length = [20, 40, 80].includes(kept.length) ? kept.length : 40;
  const items = itemsOf(ev, set), pool = which === 'learnt' ? items.filter(x => LEARNT.includes(E.status(x.set, x.c))) : items;
  const alike = V.VIEWS[view] ? lookAlikesOf(ev, items, view) : null, groups = alike ? alike.groups() : [];
  const askable = !alike || new Set(pool.map(x => alike.looks(x.key) ? [...alike.looks(x.key)].sort().join() : x.key)).size > 1;
  const named = Object.fromEntries(items.map(x => [x.key, x.label]));
  const field = (label, id, options, now) => `<label class="row"><span class="muted">${label}</span><select id="${id}">${options.map(([v, l]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  $('#view').innerHTML = `<div class="page">${head('Recognition trainer')}
    <p>A case shows for a short time and is hidden. Then you name it. A right answer makes the time for that case shorter, a wrong one makes it longer, so each case settles where you are right four times out of five.</p>
    <div class="row">${field('Event', 'fevent', Object.entries(EVENTS).map(([k, e]) => [k, e.name]), ev)}${E.packs ? field('Set', 'fset', E.packs(), E.packOf(set)) + (E.parts(set).length ? field('Part', 'fpart', E.parts(set), set) : '') : field('Set', 'fset', [...sets.map(s => [s[0], s[1]]), [ALL, 'All sets']], set)}
      ${field('Cases', 'fwhich', [['all', 'All of them'], ['learnt', 'Known or being learned']], which)}
      ${views ? field('Picture', 'fview', [['part', set === 'pll' ? 'Two sides only' : set === 'oll' ? 'Without the back' : 'Two sides of the last layer'], ['all', 'All round, from above'], ...viewsOf(set).map(v => [v, V.NAMES[v]])], view) : ''}
      ${field('Questions', 'flength', [20, 40, 80].map(n => [n, String(n)]), length)}</div>
    <p class="muted">${pool.length < 2 ? 'Fewer than two cases here are known or being learned. Choose all of them, or set the status of some in the library.' : `${pool.length} cases. Choose with the number keys or a click, or type the name and press Enter. 0 means you do not know, Esc ends the round.`}</p>
    ${askable ? '' : '<p class="muted">With this picture these cases all look the same, so there is nothing to ask. Choose another picture or more cases.</p>'}
    <p class="row"><button class="primary" id="fgo" ${pool.length < 2 || !askable ? 'disabled' : ''}>Start</button></p>
    ${groups.length ? `<h3>Look the same from here</h3><p class="muted">With this picture some angles of these cases cannot be told apart. You are never asked to: when a picture fits several, any of them is right.</p><ul class="muted" id="falike">${groups.map(g => `<li>${esc(g.map(k => named[k]).join(', '))}</li>`).join('')}</ul>` : ''}</div>`;
  const again = () => renderFlash('');
  const fields = { fevent: v => choose({ event: v, set: '' }), fset: v => choose({ event: ev, set: v }), fpart: v => choose({ event: ev, set: v }), fwhich: v => choose({ which: v }), fview: v => choose({ view: v }), flength: v => choose({ length: +v }) };
  $('#view').onchange = e => { const f = fields[e.target.id]; if (!f) return; f(e.target.value); const id = e.target.id; again().then(() => $(`#${id}`)?.focus()); };
  const start = () => { choose({ event: ev, set }); play({ ev, set, items, pool, all: view === 'all', view, length }); };
  $('#fgo').onclick = start;
}

// ---------- a round ----------
function play(round) {
  const { ev, items, pool, all, view, length } = round, by = Object.fromEntries(items.map(x => [x.key, x]));
  const alike = V.VIEWS[view] ? lookAlikesOf(ev, items, view) : null;
  const kept = {}; pool.forEach(x => { kept[x.set] ||= read(storeAs(ev, view), x.set); });
  const recOf = x => kept[x.set].c[x.id];
  // a case not tried yet starts at the usual time of the others
  const fresh = () => R.typical(Object.values(kept).flatMap(d => Object.values(d.c).map(R.need)));
  const log = [], asked = {}; let last = null, hide = 0, frame = 0;
  const stopClock = () => { clearTimeout(hide); cancelAnimationFrame(frame); };
  const leave = () => { stopClock(); renderFlash(''); };
  cancelTimers();

  const ask = () => {
    stopClock(); cancelTimers();
    if (log.length >= length) return finish(round, log, kept, by, recOf);
    const gen = S.gen;
    const mixed = Object.assign({}, ...Object.entries(kept).map(([s, d]) => Object.fromEntries(Object.entries(d.m).map(([k, v]) => [k.split('~').map(id => `${s}|${id}`).join('~'), v]))));
    const slow = R.slowness(Object.fromEntries(pool.map(y => [y.key, recOf(y)])));
    const key = R.nextCase(pool.map(x => x.key), mixed, asked, last, Math.random, slow), x = by[key]; last = key; asked[key] = (asked[key] || 0) + 1;
    const rec = recOf(x) || R.newCase(fresh()), shownFor = rec[0], pose = poseOf(ev, x);
    // the buttons come from the set of the case: from what you practise, and from the whole set where that is too few
    // what shows exactly this picture counts as right, and none of it is offered beside the case
    const fits = alike && isPart(ev, x, view) ? alike.same(key, pose) : [key];
    let from = pool.filter(y => y.set === x.set); if (from.length < 4) from = items.filter(y => y.set === x.set);
    from = from.filter(y => y.key === key || !fits.includes(y.key));
    const offered = R.choices(key, from.map(y => y.key), mixed, k => by[k].group, 6)
      .filter(k => k === key || !(ev === 'six' && /wings/.test(x.id) && /wings/.test(by[k].id))).map(k => by[k]);   // on the 6x6 both algs join the edge
    $('#view').innerHTML = `<div class="drill"><div class="muted">${log.length + 1} of ${length}</div>
      <div style="min-height:250px;display:grid;place-items:center"><div id="fpic"></div></div>
      <p class="muted" id="fsay" aria-live="polite">Look.</p>
      <div class="rate quiz still" id="fch">${offered.map((y, i) => `<button data-key="${esc(y.key)}"><kbd>${i + 1}</kbd> ${buttonText(ev, y)}</button>`).join('')}</div>
      <form class="row center" id="fform" style="margin-top:12px"><input id="fname" aria-label="Name of the case" placeholder="Or type the name" autocomplete="off" spellcheck="false"><button class="sm">Answer</button><button type="button" class="sm ghost" id="fnone"><kbd>0</kbd> I do not know</button></form>
      <div class="dbar" id="fbar"><button class="ghost dend" id="fend">End the round</button></div><div id="qres" class="panel" hidden></div></div>`;
    draw($('#fpic'), ev, x, pose, all, false, view);
    // the time counts from the moment the picture is on screen
    let seen = 0;
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { seen = performance.now(); hide = setTimeout(() => { if (gen !== S.gen) return; $('#fpic').style.visibility = 'hidden'; $('#fsay').textContent = 'Which case was it?'; }, shownFor); }); });
    let done = false, waiting = false;
    const answer = said => {
      if (done) return; done = true; stopClock(); $('#fname').blur();
      const took = seen ? performance.now() - seen : 0, ok = fits.includes(said), data = kept[x.set], other = said ? by[said] : null;
      delete data.c[x.id]; data.c[x.id] = ok ? R.timed(R.step(rec, ok), took) : R.step(rec, ok);                       // the case asked now goes last
      if (ok) data.m = R.settle(data.m, x.id);
      else if (other && other.set === x.set) data.m = R.confuse(data.m, x.id, other.id);
      write(storeAs(ev, view), x.set, data); log.push({ key, said, ok, shownFor });
      $('#fpic').style.visibility = '';
      $('#fch').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('yes', b.dataset.key === key); b.classList.toggle('no', !ok && b.dataset.key === said); });
      const also = fits.filter(k => k !== said).map(k => by[k].label);
      $('#fform').style.visibility = 'hidden';
      if (ok) { $('#fsay').textContent = `Yes, ${by[said].label}. It was shown for ${secs(shownFor)}.${also.length ? ` From here it looks the same as ${also.join(', ')}.` : ''}`; hide = setTimeout(() => { if (gen === S.gen) ask(); }, also.length ? 2200 : 700); return; }
      waiting = true;
      const whole = all || isPart(ev, x, view);                           // afterwards the whole last layer is shown
      const diff = other ? compare(ev, x, other, pose, whole) : null;
      $('#fsay').textContent = `It was ${x.label}, shown for ${secs(shownFor)}.`;
      const figure = (y, id, words) => `<figure><div id="${id}"></div><b>${esc(y.label)}</b><figcaption><span class="muted">${words}</span><span>${esc(cue(ev, y))}</span></figcaption></figure>`;
      $('#qres').hidden = false;
      $('#qres').innerHTML = `<div class="landrow two">${figure(x, 'fa', 'Shown')}${other ? figure(other, 'fb', 'Your answer') : ''}</div>
        ${diff?.line ? `<p class="cmprule">${esc(diff.line)}</p>` : ''}`;
      $('#fbar').insertAdjacentHTML('afterbegin', `<button class="primary" id="fnext">Next <kbd>Space</kbd></button><button data-open="${esc(key)}">Open ${esc(x.label)}</button>`);
      draw($('#fa'), ev, x, pose, whole, true); if (other) draw($('#fb'), ev, other, diff.pose, whole, true);
      $('#fnext').onclick = ask;
      $('#fbar').querySelector('[data-open]').onclick = () => EVENTS[ev].open(x.set, x.id);
    };
    $('#fch').onclick = e => { const b = e.target.closest('button'); if (b) { b.blur(); answer(b.dataset.key); } };
    $('#fnone').onclick = () => answer(null);
    $('#fend').onclick = () => { stopClock(); finish(round, log, kept, by, recOf); };
    $('#fname').oninput = () => { if (!done) $('#fsay').textContent = $('#fpic').style.visibility ? 'Which case was it?' : 'Look.'; };
    $('#fform').onsubmit = e => {
      e.preventDefault();
      const found = R.match($('#fname').value, items.map(y => [y.key, y.names]));
      if (found.id) return answer(found.id);
      $('#fsay').textContent = found.many ? `${found.many} cases fit that. Type more of the name, or the set before it.` : 'No case here is called that.';
    };
    onViewKey(e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); stopClock(); return finish(round, log, kept, by, recOf); }
      if (waiting) { if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); ask(); } return; }
      if (done || e.target.matches?.('input,select,textarea') || e.repeat) return;
      if (e.key === '0') { e.preventDefault(); answer(null); }
      else if (/^[1-9]$/.test(e.key)) { if (offered[+e.key - 1]) { e.preventDefault(); answer(offered[+e.key - 1].key); } }
      else if (/^[a-z]$/i.test(e.key)) $('#fname').focus();                // the letter then goes into the box
    });
  };
  ask();
}

// ---------- the end of a round ----------
function finish(round, log, kept, by, recOf) {
  cancelTimers();
  if (!log.length) return renderFlash('');
  const { ev } = round, E = EVENTS[ev];
  const rows = [...new Set(log.map(l => l.key))].map(key => { const x = by[key], mine = log.filter(l => l.key === key); return { x, need: R.need(recOf(x)), took: recOf(x)[4], right: mine.filter(l => l.ok).length, of: mine.length, tried: recOf(x)[1] }; })
    .sort((a, b) => b.need - a.need);
  const pairs = {};
  log.filter(l => !l.ok && l.said).forEach(l => { const k = R.pairKey(l.key, l.said); pairs[k] = (pairs[k] || 0) + 1; });
  const pairRows = Object.entries(pairs).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
    const [a, b] = k.split('~').map(key => by[key]), total = a.set === b.set ? kept[a.set]?.m[R.pairKey(a.id, b.id)]?.[0] || n : n;
    return `<tr><td>${esc(a.label)} and ${esc(b.label)}</td><td>${times(n)} in this round${total > n ? `, ${times(total)} in all` : ''}</td><td><button class="sm" data-open="${esc(a.key)}">Open ${esc(a.label)}</button> <button class="sm" data-open="${esc(b.key)}">Open ${esc(b.label)}</button></td></tr>`;
  }).join('');
  const right = log.filter(l => l.ok).length;
  $('#view').innerHTML = `<div class="page">${head('Recognition trainer')}
    <p>${right} of ${log.length} right. Usual time needed for the cases of this round: <b>${secs(R.typical(rows.map(r => r.need)))}</b>.</p>
    <h3>Time needed for each case, slowest first</h3>
    <p class="muted">The shortest time at which you are right about four times out of five. It is rough until a case has been asked a few times. Answered after is the time until you gave the right name. A case that takes you longer than the others is asked more often.</p>
    <div class="tablebox"><table class="table"><tr><th>Case</th><th>Time needed</th><th>Answered after</th><th>Right in this round</th><th>Asked in all</th></tr>${rows.map(r => `<tr><td><button class="ghost sm" data-open="${esc(r.x.key)}">${esc(r.x.label)}</button></td><td>${secs(r.need)}</td><td>${r.took ? secs(r.took) : ''}</td><td>${r.right} of ${r.of}</td><td>${times(r.tried)}${r.tried < 4 ? ', rough' : ''}</td></tr>`).join('')}</table></div>
    <h3>Mixed up</h3>${pairRows ? `<div class="tablebox"><table class="table"><tr><th>Cases</th><th>How often</th><th></th></tr>${pairRows}</table></div>` : '<p class="muted">No two cases were taken for each other in this round.</p>'}
    <p class="row"><button class="primary" id="fagain">Another round <kbd>Space</kbd></button><button id="fback">Change the cases</button></p></div>`;
  const again = () => play(round);
  $('#fagain').onclick = again; $('#fback').onclick = () => renderFlash('');
  $('#view').querySelectorAll('[data-open]').forEach(b => { b.onclick = () => { const x = by[b.dataset.open]; E.open(x.set, x.id); }; });
  onViewKey(e => {
    if (e.key === 'Escape') { e.preventDefault(); renderFlash(''); }
    else if (e.key === ' ' && !e.target.closest?.('button,select,input')) { e.preventDefault(); again(); }
  });
}
