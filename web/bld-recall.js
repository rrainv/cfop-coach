// Memorise, hide, recall. `mountRecall` hands you the letters; `mountBlind` hands you a scramble and you trace it yourself.
import { esc, api, post, S, startTimer, onViewKey } from './core.js';
import { store } from './store.js';
import { netSvg } from './tools.js';
import { showMemo, wordOf } from './bld-suggest.js';
import { hold, mountTrace } from './bld-trace.js';

const THINGS = { edge: 'Edges', corner: 'Corners' };
const TIP = {
  turned: 'The letters of a pair came back the other way round. Pick a word that begins with the first letter.',
  moved: 'You had the pair, but in the wrong place. The pictures need a stronger link: let the first one do something to the next.',
  wrong: 'Another pair came to mind. Give that picture one detail you can not mix up, or take another word.',
  missing: 'A pair was gone. Make its picture bigger, louder or sillier, or take another word.',
};
let leave = () => {};
export const leaveClock = () => leave();
/** Clock and Space bar for the time you memorise. Only one exercise runs at a time. */
export function clockFor(el, onDone) {
  const t = startTimer(el);
  let off = () => {}, over = false;
  const stop = () => { if (over) return 0; over = true; off(); return t.stop(); };
  const finish = () => { if (!over) onDone(stop()); };
  off = onViewKey(e => { if (e.code === 'Space' && !e.repeat && !el.closest?.('[hidden]') && !e.target.matches?.('input,select,textarea,button,summary')) { e.preventDefault(); finish(); } });
  leave = stop;
  return finish;
}
const seconds = ms => `${(ms / 1000).toFixed(1)} seconds`;
const fail = (el, e, again) => { el.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; el.querySelector('button').onclick = again; };

const SLIP = { turned: 'swapped', moved: 'moved', wrong: 'mixed', missing: 'gone' };        // the names of bld-slips.js
/** `sizes`: how many pairs, or 'whole'. `done` hears { ok, slip, ms }, once per set of letters. `next` is what New letters does, and
 *  `fresh` what it says. `pause`: seconds between the edges and the corners of a whole scramble, for the turning that a solve has there. */
export async function mountRecall(el, { sizes, key = '', done, next, fresh = 'New letters', pause = 0 }) {
  leave();
  const token = el.dataset.run = String(Math.random()), gen = S.gen, live = () => gen === S.gen && el.isConnected && el.dataset.run === token;
  const saved = store.getItem(key), size = sizes.map(String).includes(saved) ? saved : String(sizes[0]);
  const again = next || (() => mountRecall(el, { sizes, key, done, pause }));
  let set;
  try { set = (await api('/api/bld/recall?size=' + size)).parts; } catch (e) { if (live()) fail(el, e, () => mountRecall(el, { sizes, key, done, next, fresh, pause })); return; }
  if (!live()) return;
  let first = true;
  const words = () => store.getItem('bldWordsShown') !== '0';
  const pick = `<div class="row rpick"><div class="seg" data-size${sizes.length > 1 ? '' : ' hidden'}>${sizes.map(s => `<button data-v="${s}" class="${String(s) === size ? 'on' : ''}">${s === 'whole' ? 'Whole scramble' : `${s} pairs`}</button>`).join('')}</div><label class="muted"><input type="checkbox" data-words ${words() ? 'checked' : ''}> Show words</label></div>`;
  const parts = set.filter(p => p.pairs.length), whole = size === 'whole', q = s => el.querySelector(s);
  const frame = html => {
    el.innerHTML = `${pick}<div class="panel center recall">${html}</div>`;
    q('[data-size]').onclick = e => { const v = e.target.dataset.v; if (v && v !== size) { store.setItem(key, v); again(); } };
    q('[data-words]').onchange = e => { store.setItem('bldWordsShown', e.target.checked ? '1' : '0'); e.target.blur(); el.querySelectorAll('.memo').forEach(m => m.classList.toggle('nowords', !words())); };
  };
  const memorise = () => {
    frame(`<div class="rclock">0.00</div>${parts.map(p => `${whole ? `<p class="muted">${THINGS[p.kind]}</p>` : ''}<div class="memo${words() ? '' : ' nowords'}" data-part="${p.kind}"></div>`).join('')}<p class="muted" data-none hidden>Words appear here once you add them under Letter pairs.</p>
      <p><button class="primary" data-hide>Hide the letters (Space)</button></p>`);
    Promise.all(parts.map(p => showMemo(q(`[data-part=${p.kind}]`), p.pairs.join('')))).then(some => { if (live() && q('[data-none]') && !some.some(Boolean)) q('[data-none]').hidden = false; });
    q('[data-hide]').onclick = clockFor(q('.rclock'), recall);
  };
  const recall = ms => {
    // edges are held last and used first, so they come back first
    const all = [...parts].reverse(); if (!whole || !pause) return write(ms, all, [], out => result(out, ms));
    write(ms, all.slice(0, 1), [], edges => rest(() => write(ms, all.slice(1), edges, out => result(out, ms))), 'Now the turning');
  };
  /** The time your hands take for the edges, in which the corners have to stay. */
  const rest = go => {
    let left = pause, timer;
    frame(`<p>In a solve you would turn the edges now, and the corners have to wait. Take your cube and do the swap for your edges again and again. Do not go over the corners in your head on purpose.</p><p class="rclock" data-left>${left}</p><p><button data-go>Go on now</button></p>`);
    const over = () => { clearInterval(timer); if (live()) go(); };
    timer = setInterval(() => { if (!live() || !q('[data-left]')) return clearInterval(timer); q('[data-left]').textContent = --left; if (left <= 0) over(); }, 1000);
    q('[data-go]').onclick = over;
  };
  const write = (ms, order, before, then, words = 'Check') => {
    frame(`<p>${!whole ? 'What were they?' : before.length ? 'Now the corners.' : order.length === 1 ? 'The edges first, as in a solve.' : 'Edges first, then corners, as in a solve.'}</p>${order.map(p => `${whole ? `<p class="muted">${THINGS[p.kind]}</p>` : ''}<div class="rboxes" data-kind="${p.kind}">${p.pairs.map((x, i) => `<input class="rbox" maxlength="${x.length}" autocomplete="off" spellcheck="false" aria-label="${THINGS[p.kind]}, ${x.length === 1 ? 'last letter' : `pair ${i + 1}`}">`).join('')}</div>`).join('')}
      <p class="muted">Leave a box empty if a pair is gone.</p><p class="row center"><button class="primary" data-check>${words}</button></p>`);
    const boxes = [...el.querySelectorAll('.rbox')], go = i => (boxes[i] || q('[data-check]')).focus();
    boxes.forEach((b, i) => {
      b.oninput = () => { b.value = b.value.toUpperCase().replace(/[^A-Z]/g, ''); if (b.value.length === b.maxLength) go(i + 1); };
      b.onkeydown = e => {
        if (e.key === ' ') { e.preventDefault(); go(i + 1); }
        else if (e.key === 'Backspace' && !b.value && i) { e.preventDefault(); go(i - 1); }
        else if (e.key === 'Enter') { e.preventDefault(); check(); }
      };
    });
    const check = async () => {
      const button = q('[data-check]'); if (button.disabled) return; button.disabled = true;
      try {
        const out = await Promise.all(order.map(async p => ({ ...p, res: await post('/api/bld/recall', { want: p.pairs, got: [...el.querySelectorAll(`[data-kind=${p.kind}] .rbox`)].map(b => b.value) }) })));
        if (live()) then([...before, ...out]);
      } catch (e) { button.disabled = false; button.insertAdjacentHTML('afterend', `<span class="bad">${esc(e.message)}</span>`); }
    };
    q('[data-check]').onclick = check; go(0);
  };
  const result = (out, ms) => {
    const all = out.flatMap(p => p.res), right = all.filter(x => x.status === 'right').length, clean = right === all.length;
    const worst = ['turned', 'moved', 'wrong', 'missing'].map(k => [k, all.filter(x => x.status === k).length]).sort((a, b) => b[1] - a[1])[0][0];
    const note = x => x.status === 'right' ? 'right' : x.got ? `you wrote ${x.got}` : 'gone';
    frame(`${out.map(p => `${whole ? `<p class="muted">${THINGS[p.kind]}</p>` : ''}<div class="rres">${p.res.map(x => `<div class="${x.status === 'right' ? '' : 'miss'}"><b>${x.pair}</b><span class="rword">${esc(wordOf(x.pair))}</span><small>${note(x)}</small></div>`).join('')}</div>`).join('')}
      <p class="${clean ? 'good' : ''}">${clean ? `Everything came back. You memorised it in ${seconds(ms)}.` : `${right} of ${all.length} came back. You memorised for ${seconds(ms)}.`}</p>${clean ? '' : `<p>${TIP[worst]}</p>`}
      <p class="row center"><button class="${clean ? 'primary' : ''}" data-new>${fresh}</button><button class="${clean ? 'ghost' : 'primary'}" data-same>Same letters again</button></p>`);
    q('[data-new]').onclick = again; q('[data-same]').onclick = memorise;
    q(clean ? '[data-new]' : '[data-same]').focus({ preventScroll: true });
    if (first) { first = false; done?.({ ok: clean, slip: clean ? '' : SLIP[worst], ms: Math.round(ms) }); }
  };
  frame(`<p>${whole ? 'Corners first, then edges. The clock starts when the letters appear.' : 'The clock starts when the letters appear.'}</p><p><button class="primary" data-start>Show the letters</button></p>`);
  q('[data-start]').onclick = e => { e.target.blur(); memorise(); };
}

/** What a recalled memo is worth: every order that solves the pieces is right. `r`: the answer of /api/bld/trace. */
export const verdict = (ctx, { kind, r }) => {
  const n = r.wrong ?? r.given.length, before = n ? r.given[n - 1] : ctx.buffer[kind], to = r.next[0];
  if (r.wrong === null && r.state === 'done') return { ok: true, text: r.given.length ? `right, ${r.given.length} letters.` : 'right, they are all solved.' };
  const next = r.state === 'follow' ? `After ${before} comes ${to}.` : r.state === 'done' ? 'Everything is solved by then, so the rest is too much.' : `A new cycle begins there, on any piece that is still wrong, for example ${to}.`;
  const good = !n ? '' : n === 1 ? 'the first letter is right. ' : `the first ${n} letters are right. `;
  return { ok: false, text: r.wrong === null ? `${good || 'nothing written. '}Something is still unsolved. ${next}` : `${good}Letter ${n + 1}, ${r.given[n]}, does not fit. ${next}` };
};

/** A real scramble: trace it, keep it in your head, write it down with the cube out of sight. */
export async function mountBlind(el, { ctx, done, next, fresh = 'New scramble' }) {
  leave();
  const token = el.dataset.run = String(Math.random()), gen = S.gen, live = () => gen === S.gen && el.isConnected && el.dataset.run === token;
  const again = next || (() => mountBlind(el, { ctx, done })), q = s => el.querySelector(s);
  el.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let sc, net;
  try {
    sc = (await api('/api/bld/scramble')).scramble; net = await api(`/api/tools/draw?scramble=${encodeURIComponent(sc)}&top=BLD`);
  } catch (e) { if (live()) fail(el, e, () => mountBlind(el, { ctx, done, next, fresh })); return; }
  if (!live()) return;
  const frame = html => { el.innerHTML = `<div class="center"><div class="scr alg">${esc(sc)}</div><p class="muted">${hold(ctx)} Or work from the picture.</p></div><div class="panel center recall">${html}</div><div data-more></div>`; };
  const memorise = () => {
    frame(`<div class="rclock">0.00</div><div class="bnet">${netSvg(net, 330)}</div><p class="muted">Corners first, then edges. Do not write anything down.</p><p><button class="primary" data-hide>I have it, hide the cube (Space)</button></p>`);
    q('[data-hide]').onclick = clockFor(q('.rclock'), recall);
  };
  const recall = ms => {
    frame(`<p>Put the cube out of sight. Edges first, then corners.</p><div class="rlines"><label>Edges <input data-kind="edge" class="alg" autocomplete="off" spellcheck="false"></label><label>Corners <input data-kind="corner" class="alg" autocomplete="off" spellcheck="false"></label></div>
      <p class="row center"><button class="primary" data-check>Check</button></p>`);
    const lines = [...el.querySelectorAll('.rlines input')];
    const check = async () => {
      const button = q('[data-check]'); if (button.disabled) return; button.disabled = true;
      try {
        const out = await Promise.all(lines.map(async i => ({ kind: i.dataset.kind, typed: i.value, r: await post('/api/bld/trace', { scramble: sc, kind: i.dataset.kind, letters: i.value }) })));
        if (live()) result(out, ms);
      } catch (e) { button.disabled = false; button.insertAdjacentHTML('afterend', `<span class="bad">${esc(e.message)}</span>`); }
    };
    lines.forEach((i, n) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); lines[n + 1] ? lines[n + 1].focus() : check(); } });
    q('[data-check]').onclick = check; lines[0].focus();
  };
  const result = (out, ms) => {
    const said = out.map(o => ({ ...o, ...verdict(ctx, o) })), clean = said.every(o => o.ok);
    frame(`${said.map(o => `<p class="${o.ok ? 'good' : 'bad'}">${THINGS[o.kind]}: ${esc(o.text)}</p>${o.r.given.length ? `<div class="memo" data-part="${o.kind}"></div>` : ''}`).join('')}<p class="muted">You looked at the cube for ${seconds(ms)}.</p>
      <p class="row center"><button class="primary" data-new>${fresh}</button>${said.filter(o => !o.ok).map(o => `<button data-trace="${o.kind}">Trace the ${THINGS[o.kind].toLowerCase()} again</button>`).join('')}</p>`);
    said.filter(o => o.r.given.length).forEach(o => showMemo(q(`[data-part=${o.kind}]`), o.r.given.join('')));
    q('[data-new]').onclick = again;
    el.querySelectorAll('[data-trace]').forEach(b => b.onclick = () => { mountTrace(q('[data-more]'), { scramble: sc, net, kind: b.dataset.trace, ctx, again }); q('[data-more]').scrollIntoView({ block: 'start' }); });
    const miss = said.find(o => !o.ok);                          // right as far as it goes, and then nothing: it was gone
    done?.({ ok: clean, slip: clean ? '' : miss.r.wrong === null ? 'gone' : 'memo', ms: Math.round(ms) });
  };
  frame('<p>Scramble your cube, or use the picture that appears. The clock starts when you do.</p><p class="row center"><button class="primary" data-start>Start memorising</button><button class="ghost" data-new>New scramble</button></p>');
  q('[data-start]').onclick = e => { e.target.blur(); memorise(); }; q('[data-new]').onclick = again;
}
