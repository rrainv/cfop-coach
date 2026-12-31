// Letters against the clock. "once": every pair is shown for a moment and never again. "steady": you memorise as long as you like, and
// then every pair has to come within a moment. One round each; the counting is in skill-rounds.js.
import { esc, api, S, onViewKey } from './core.js';
import { showMemo, wordOf } from './bld-suggest.js';

export const SHOWN = 3000, LATE = 3000;
/** What came back: { ok, slip, right, late }. `ms`: how long each pair took, or null when time does not matter. */
export function judge(want, got, ms = null) {
  const right = want.map((p, i) => p === got[i]), late = want.map((_, i) => !!ms && ms[i] > LATE), bad = right.indexOf(false);
  const flipped = bad >= 0 && got[bad] && got[bad] === [...want[bad]].reverse().join(''), moved = bad >= 0 && want.includes(got[bad]);
  return { ok: bad < 0 && !late.includes(true), slip: bad >= 0 ? !got[bad] ? 'gone' : flipped ? 'swapped' : moved ? 'moved' : 'mixed' : late.includes(true) ? 'slow' : '', right, late };
}

export async function mountPace(host, how, { size, mode }) {
  const gen = S.gen, live = () => gen === S.gen && host.isConnected, began = performance.now();
  let pairs; try { pairs = (await api('/api/bld/recall?size=' + size)).parts.flatMap(p => p.pairs); } catch (e) { if (live()) { host.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; host.querySelector('button').onclick = () => mountPace(host, how, { size, mode }); } return; }
  if (!live()) return;
  const got = [], ms = [], q = s => host.querySelector(s), frame = html => { host.innerHTML = `<div class="panel center recall pace">${html}</div>`; };
  const end = () => {
    const r = judge(pairs, got, mode === 'steady' ? ms : null);
    const small = i => !r.right[i] ? got[i] ? `you wrote ${got[i]}` : 'gone' : mode === 'steady' ? `${(ms[i] / 1000).toFixed(1)} s` : 'right';
    frame(`<div class="rres">${pairs.map((p, i) => `<div class="${r.right[i] && !r.late[i] ? '' : 'miss'}"><b>${esc(p)}</b><span class="rword">${esc(wordOf(p))}</span><small>${esc(small(i))}</small></div>`).join('')}</div>
      <p>${r.ok ? mode === 'steady' ? 'Every pair came in time.' : 'Everything came back.' : r.slip === 'slow' ? `${r.late.filter(Boolean).length} of ${pairs.length} pairs took longer than three seconds.` : `${r.right.filter(Boolean).length} of ${pairs.length} pairs came back.`}</p><p class="row center"><button class="primary" data-next>${how.fresh}</button></p>`);
    q('[data-next]').onclick = how.next; q('[data-next]').focus({ preventScroll: true });
    how.done({ ok: r.ok, slip: r.slip, ms: Math.round(performance.now() - began) });
  };
  const ask = () => {
    const i = got.length, from = performance.now(); if (i >= pairs.length) return end();
    frame(`<p class="muted">Pair ${i + 1} of ${pairs.length}</p><p><input class="rbox" maxlength="2" autocomplete="off" spellcheck="false" aria-label="Pair ${i + 1}"></p><p class="muted">${mode === 'steady' ? 'Three seconds for each pair. ' : ''}Enter alone means that it is gone.</p>`);
    const box = q('input'), take = () => { if (box.disabled) return; box.disabled = true; got.push(box.value); ms.push(performance.now() - from); ask(); };
    box.oninput = () => { box.value = box.value.toUpperCase().replace(/[^A-Z]/g, ''); if (box.value.length === 2) take(); };
    box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); take(); } }; box.focus({ preventScroll: true });
  };
  const flash = i => {
    if (!live()) return; if (i >= pairs.length) return ask();
    frame(`<p class="muted">Pair ${i + 1} of ${pairs.length}</p><div class="memo big" data-memo></div>`); showMemo(q('[data-memo]'), pairs[i]);
    setTimeout(() => flash(i + 1), SHOWN);
  };
  const study = () => {
    frame('<p class="muted">Take the time you need. The clock starts with the first pair.</p><div class="memo" data-memo></div><p><button class="primary" data-hide>Hide the letters (Space)</button></p>'); showMemo(q('[data-memo]'), pairs.join(''));
    let off = () => {}; const go = () => { off(); if (live()) ask(); };
    off = onViewKey(e => { if (e.code === 'Space' && !e.repeat && !e.target.matches?.('input,select,textarea,button,summary')) { e.preventDefault(); go(); } }); q('[data-hide]').onclick = go;
  };
  frame(`<p>${mode === 'once' ? `${pairs.length} pairs, three seconds each. You see each of them once.` : `${pairs.length} pairs. First memorise them, then say them one after another.`}</p><p><button class="primary" data-start>Show the letters</button></p>`);
  q('[data-start]').onclick = () => mode === 'once' ? flash(0) : study();
}
