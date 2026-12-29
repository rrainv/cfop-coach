// The case finder of 4x4 and 5x5 blindfolded: tap the buffer and two targets on the net.
import { $, api, esc, S } from './core.js';
import { store } from './store.js';
import { openCase } from './bigbld-lib.js';
import { BB, EVENT, ORBIT, caseId, clash, load, markedNet, movesWord, taps, written } from './bigbld-data.js';

const picks = {};                                             // kept while the app is open
export async function renderFinder(el, event) {
  const gen = S.gen; el.innerHTML = '<p class="muted">One moment</p>';
  const d = await load(event); if (gen !== S.gen) return;
  const n = EVENT[event].n, orbits = Object.keys(BB.setup.orbits).filter(o => BB.setup.events[event].orbits.includes(o));
  const order = ['wing', 'x', 't', 'corner', 'midge'].filter(o => orbits.includes(o));
  const saved = store.getItem(`${event}Find`), orbit = order.includes(saved) ? saved : order[0];
  const places = BB.setup.orbits[orbit].places, mine = places.find(p => p.speffz === BB.setup.orbits[orbit].buffer);
  const picked = picks[`${event} ${orbit}`] ||= [mine];
  const can = taps(places, orbit, n), at = i => can.get(i);
  let asked = 0;
  const draw = async () => {
    const marks = {};
    picked.forEach((p, k) => p.cells[n].forEach((i, j) => { marks[i] = { ring: k ? 'to' : 'on', text: j ? '' : p.letter }; }));
    const say = ['Tap the buffer.', 'Tap the first target: where the piece in the buffer goes.', 'Tap the second target: where the piece from the first one goes.'][picked.length];
    el.innerHTML = `<div class="seg wrapseg">${order.map(o => `<button data-orbit="${o}" class="${o === orbit ? 'on' : ''}">${ORBIT[o][1]}</button>`).join('')}</div>
      <div class="flook"><div><div class="bnet btap">${markedNet(BB.setup.solved[n], { marks, can: new Set(can.keys()), label: 'Unfolded cube, tap the places' })}</div>
        <p class="muted">${say || 'Tap again to start over with the targets.'}${orbit === 'wing' ? ' Either sticker of a wing will do.' : ''}</p>
        <p class="row"><button class="ghost" data-clear>Another buffer</button><button class="ghost" data-mine>My buffer</button></p></div><div data-out aria-live="polite"></div></div>`;
    const out = el.querySelector('[data-out]');
    if (picked.length < 3) { out.innerHTML = '<p class="muted">The case comes up here as soon as three places are picked.</p>'; return; }
    const why = clash(picked, n), id = caseId(orbit, picked), call = ++asked;
    if (why) { out.innerHTML = `<p class="muted">${why}</p>`; return; }
    let c; try { c = d.by[id] || await api(`/api/bigbld/case?id=${id}`); } catch (e) { out.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    if (call !== asked || gen !== S.gen) return;
    const a = c.algs[0];
    out.innerHTML = a ? `<div class="panel"><b>${esc(picked.map(p => p.letter).join(' '))}</b><p class="muted">${esc(picked.map(p => p.name).join(', then '))}</p><div class="bigalg">${written(a)}</div>${a.notation ? `<div class="alg muted">${esc(a.alg)}</div>` : ''}<p class="muted">${movesWord(a.length)}</p><p><button data-open="${c.id}">Open the case</button></p></div>` : '<p class="muted">No alg for this one.</p>';
  };
  el.onclick = e => {
    const o = e.target.closest('[data-orbit]'), cell = e.target.closest('[data-cell]'), open = e.target.closest('[data-open]');
    if (o) { store.setItem(`${event}Find`, o.dataset.orbit); return renderFinder(el, event); }
    if (open) return openCase(event, open.dataset.open);
    if (e.target.closest('[data-clear]')) picked.length = 0;
    else if (e.target.closest('[data-mine]')) picked.splice(0, 3, mine);
    else if (cell) { if (picked.length === 3) picked.length = 1; picked.push(at(+cell.dataset.cell)); }
    else return;
    draw();
  };
  draw();
}
