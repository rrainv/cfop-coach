// Practice for the blindfolded library: a letter or a pair comes up, you do it, and you say how it went.
import { $, esc, post, S, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { comesNext } from './case-choice.js';
import { stages } from './bld-plan.js';
import { inYourOrder } from './event-plan.js';
import { switchTab } from './app.js';
import { mountPlayer } from './cube3d.js';
import { openBld, partsHtml } from './bld-lib.js';
import { SB, haveSets, setName, ending, paintPieces, bldState, activeFor, isDue, where, written, invert, only, movesWord, bufferOf } from './bld-data.js';

/** Doing it again and again brings the cube back, so you can check it without a scramble. */
/** An LTCT swaps and twists at once, so it takes six goes. */
const check = c => c.id.startsWith('m2-') && !c.algs[0].setup && c.algs[0].alg !== 'M2' ? '' : `Start with a solved cube, white on top and green in front. Do it ${c.set === 'letters' || c.set === 'parity' || c.turn === 'flip' ? 'twice' : c.set === 'ltct' ? 'six times' : 'three times'}, and the cube is solved again.`;
export function mountAlgs(host, ctx) {
  const gen = S.gen, picked = S.bldIds?.filter(i => SB.by[i]); S.bldIds = null;
  let queue = picked?.length ? [...picked].sort(() => Math.random() - .5) : null, from = store.getItem('bldDrill') || '', last = null, off = null; const total = queue?.length, have = haveSets();
  if (!have.some(x => x[0] === from)) from = have[0][0];
  const passed = new Set(); let order = null;                            // new ones you skipped, and the order of the study plan
  const next = () => {
    off?.(); if (gen !== S.gen) return;
    if (queue && !queue.length) { host.innerHTML = `<div class="panel drill"><h3>Done</h3><p class="muted">${total} ${total === 1 ? 'case' : 'cases'} practised.</p><p class="row center"><button data-to="library">Library</button><button class="primary" data-to="plan">Study plan</button></p></div>`; host.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => switchTab('bld', b.dataset.to); }); return; }
    // what is due comes first, then what you have begun, and now and then the next new one
    const c = last = queue ? SB.by[queue.shift()] : comesNext(SB.cases.filter(x => x.set === from), { due: isDue, status: id => bldState(id).status, last, passed, order: order ||= inYourOrder('bldPlan', stages()).flatMap(s => s.cases) }), a = activeFor(c), st = bldState(c.id), fresh = !st.reps && ['unseen', 'learning'].includes(st.status);
    host.innerHTML = `<div class="panel drill">${queue ? `<p class="muted">${total - queue.length} of ${total}</p>` : `<div class="seg">${have.map(([k, t]) => `<button data-from="${k}" class="${k === from ? 'on' : ''}">${t}</button>`).join('')}</div>`}
      <p class="muted">${ending(c) ? setName(c.set) : c.set === 'turned' ? c.turn === 'flip' ? 'Two flipped edges' : 'Two twisted corners' : `${c.kind === 'edge' ? 'Edges' : 'Corners'}, ${c.buffer ? 'from the buffer' : 'from your buffer'} ${esc(bufferOf(c))}`}</p><div class="${c.set === 'turned' ? 'bigname' : 'pairc'}">${esc(c.name)}</div><p>${esc(where(c))}</p>
      <p class="row center" data-ask><button class="primary" data-show>Show the alg</button><button data-skip>Skip</button></p><div data-out></div>${check(c) ? `<p class="muted">${check(c)}</p>` : ''}</div>`;
    const show = () => {
      if (!host.querySelector('[data-show]')) return;
      const out = host.querySelector('[data-out]');
      out.innerHTML = `<div class="bigalg">${written(a)}</div>${a.notation || a.setup ? `<div class="alg muted">${esc(a.alg)}</div>` : ''}<p class="muted">${movesWord(a.length)}</p>${fresh ? `<div data-player></div>${a.a ? partsHtml(a) : ''}` : ''}`;
      if (fresh) mountPlayer(out.querySelector('[data-player]'), { setup: `z2 ${invert(a.alg)}`, alg: a.alg, size: 190, paint: only(paintPieces(c, ctx.place(c.kind, bufferOf(c)))) });
      host.querySelector('[data-ask]').innerHTML = `<span class="muted">How did it go?</span>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-rate="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}<button class="ghost" data-open>Open the case</button>`;
      host.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => rate(+b.dataset.rate); }); host.querySelector('[data-open]').onclick = () => openBld(c.id, ctx);
    };
    let saving = false;
    const rate = async r => { if (saving) return; saving = true; try { SB.states[c.id] = await post('/api/review', { stage: 'bldalg', case_id: c.id, rating: r }); } catch (e) { saving = false; return toast(`That did not work: ${e.message}`); } if (gen === S.gen) { if (r === 1 && queue) queue.push(c.id); next(); } };
    host.querySelector('[data-show]').onclick = show; host.querySelector('[data-skip]').onclick = () => { if (st.status === 'unseen') passed.add(c.id); next(); };
    host.querySelectorAll('[data-from]').forEach(b => { b.onclick = () => { store.setItem('bldDrill', from = b.dataset.from); last = null; next(); }; });
    off = onViewKey(e => { if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); show(); } else if (host.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); } });
  };
  next();
}
