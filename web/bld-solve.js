// Blindfolded solves in stages, and what went wrong: tap the pieces that are wrong and the slip is read back from them.
import { esc, api, post, S, onViewKey } from './core.js';
import { netSvg } from './tools.js';
import { hold } from './bld-trace.js';
import { clockFor, leaveClock, verdict } from './bld-recall.js';

const enc = encodeURIComponent, THINGS = { edge: 'Edges', corner: 'Corners' };
const PART = { edges: ['edge'], corners: ['corner'], '': ['edge', 'corner'] };
const SOLVED = Object.fromEntries(Object.entries({ U: 'W', L: 'O', F: 'G', R: 'R', B: 'B', D: 'Y' }).map(([f, c]) => [f, c.repeat(9)]));
const time = ms => { const s = ms / 1000; return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
/** Every letter of a solution with its moves. */
export const movesTable = steps => `<table class="table moves">${steps.map(s => `<tr><th>${s.kind === 'parity' ? 'Parity' : esc(s.letter) + (s.as !== s.letter ? ` as ${esc(s.as)}` : '') + (s.fix ? ' <span class="muted">twist or flip</span>' : '')}</th><td class="alg">${esc(s.alg)}</td></tr>`).join('')}</table>`;

/** `pieces`: 'edges', 'corners' or '' for all. `done` hears { ok, slip, ms }; when it was not solved, `why` hears the slip once it is found. */
export async function mountSolve(el, { ctx, pieces = '', done, why, next, fresh = 'New scramble' }) {
  leaveClock();
  const token = el.dataset.run = String(Math.random()), gen = S.gen, live = () => gen === S.gen && el.isConnected && el.dataset.run === token;
  const again = next || (() => mountSolve(el, { ctx, pieces, done, why })), q = s => el.querySelector(s);
  el.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
  let sc, net;
  try {
    sc = (await api('/api/bld/scramble' + (pieces ? '?pieces=' + pieces : ''))).scramble; net = await api(`/api/tools/draw?scramble=${enc(sc)}&top=BLD`);
  } catch (e) { if (live()) { el.innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; q('button').onclick = () => mountSolve(el, { ctx, pieces, done, why, next, fresh }); } return; }
  if (!live()) return;
  const frame = html => { el.innerHTML = `<div class="center"><div class="scr alg">${esc(sc)}</div><p class="muted">${hold(ctx)}</p></div><div class="panel center recall">${html}</div><div data-more></div>`; };
  const memorise = () => {
    frame(`<div class="rclock">0.00</div><div class="bnet">${netSvg(net, 330)}</div><p><button class="primary" data-go>I have it (Space)</button></p>`);
    q('[data-go]').onclick = clockFor(q('.rclock'), solve);
  };
  const solve = memo => {
    frame(`<div class="rclock">0.00</div><p>Close your eyes and solve it.</p><p><button class="primary" data-go>Done (Space)</button></p>`);
    q('[data-go]').onclick = clockFor(q('.rclock'), moves => over(memo, moves));
  };
  const over = (memo, moves) => {
    frame(`<p>Open your eyes. Is it solved?</p><p class="row center"><button class="primary" data-yes>Solved</button><button data-no>Not solved</button></p><p class="muted">Memorised in ${time(memo)}, solved in ${time(moves)}.</p>`);
    const end = ok => {
      done?.({ ok, slip: '', ms: Math.round(memo + moves) });
      frame(`<p class="${ok ? 'good' : ''}">${ok ? 'Solved.' : 'Not solved this time.'} Memorised in ${time(memo)}, solved in ${time(moves)}.</p><p class="row center"><button class="${ok ? 'primary' : ''}" data-new>${fresh}</button><button class="ghost" data-moves>Show all the moves</button></p><div data-list></div>`);
      q('[data-new]').onclick = again;
      q('[data-moves]').onclick = async () => { try { const r = await api('/api/bld/solution?scramble=' + enc(sc)); if (live()) q('[data-list]').innerHTML = movesTable(r.steps); } catch (e) { if (live()) q('[data-list]').innerHTML = `<p class="bad">${esc(e.message)}</p>`; } };
      if (!ok) whatWasIt(q('[data-more]'), { why, parity: !pieces, finder: box => mountFinder(box, { ctx, scramble: sc, pieces, why }) });
    };
    q('[data-yes]').onclick = () => end(true); q('[data-no]').onclick = () => end(false);
  };
  frame(`<p>${pieces ? `Only the ${pieces} are scrambled.` : 'Everything is scrambled.'} Scramble your cube first.</p><p class="row center"><button class="primary" data-start>Start memorising</button><button class="ghost" data-new>New scramble</button></p>`);
  q('[data-start]').onclick = e => { e.target.blur(); memorise(); }; q('[data-new]').onclick = again;
}

/** Often you know what happened. If not, the app looks for it. */
export function whatWasIt(el, { why, finder, parity }) {
  el.innerHTML = `<div class="panel center"><h3>Do you know what went wrong?</h3><div class="picks">${[['gone', 'Some letters were gone'], ['lost', 'I lost my place while turning'], ...(parity ? [['parity', 'I forgot the parity']] : [])].map(([k, t]) => `<button class="pick" data-slip="${k}">${t}</button>`).join('')}<button class="pick" data-find>No, find it</button></div></div>`;
  el.querySelectorAll('[data-slip]').forEach(b => { b.onclick = () => { why?.(b.dataset.slip); el.innerHTML = ''; }; });
  el.querySelector('[data-find]').onclick = () => finder(el);
}
/** What went wrong: first the letters, then the moves. `given`: the letters are known, as { edge, corner }, and only the moves can be wrong. */
export function mountFinder(el, { ctx, scramble, pieces = '', why, given }) {
  const parts = given ? [] : PART[pieces], q = s => el.querySelector(s);
  let typed = given || {}, notes = [];
  if (!ctx.method) { el.innerHTML = '<div class="panel"><p class="muted">To read a failed solve back, the app needs white on top, green in front, and the Old Pochmann or M2 buffers.</p></div>'; return; }
  const letters = () => {
    el.innerHTML = `<div class="panel recall"><h3>What went wrong?</h3><p>Write down the letters you used, as you remember them. Leave a line empty if they are gone, then the app takes its own.</p>
      <div class="rlines">${parts.map(k => `<label>${THINGS[k]} <input data-kind="${k}" class="alg" autocomplete="off" spellcheck="false" value="${esc(typed[k] || '')}"></label>`).join('')}</div>
      <p class="row center"><button class="primary" data-check>Next</button></p><p class="bad" data-err></p></div>`;
    const lines = [...el.querySelectorAll('.rlines input')];
    lines.forEach((i, n) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); lines[n + 1] ? lines[n + 1].focus() : check(); } });
    const check = async () => {
      typed = Object.fromEntries(lines.map(i => [i.dataset.kind, i.value.toUpperCase().replace(/[^A-Z]/g, '')]).filter(([, v]) => v));
      try {
        const out = await Promise.all(Object.entries(typed).map(async ([kind, v]) => ({ kind, r: await post('/api/bld/trace', { scramble, kind, letters: v }) })));
        if (!el.isConnected) return;
        notes = out.map(o => ({ ...o, ...verdict(ctx, o) }));
        if (notes.some(o => !o.ok)) wrongLetters(); else tap();
      } catch (e) { if (el.isConnected) q('[data-err]').textContent = e.message; }
    };
    q('[data-check]').onclick = check; lines[0].focus({ preventScroll: true });
  };
  const said = () => notes.map(o => `<p class="${o.ok ? 'good' : 'bad'}">${THINGS[o.kind]}: ${esc(o.text)}</p>`).join('');
  const wrongLetters = () => {
    why?.('memo');
    el.innerHTML = `<div class="panel recall center"><h3>It was in the letters</h3>${said()}<p>With these letters the cube can not come out solved, however well you turn.</p>
      <p class="row center"><button data-back>Change the letters</button><button class="ghost" data-on>Check the moves as well</button></p></div>`;
    q('[data-back]').onclick = letters; q('[data-on]').onclick = tap;
  };
  const tap = () => {
    if (!given) why?.('');                       // the letters were right after all, whatever was typed first
    const at = {}, cells = {};                                  // square -> piece, piece -> its squares and one letter
    for (const kind of ['edge', 'corner']) for (const l of ctx.scheme[kind]) {
      const id = `${kind}:${[...ctx.place(kind, l)].sort().join('')}`, sq = ctx.cell(kind, l);
      at[sq] = id; (cells[id] ||= { letter: `${kind}:${l}`, squares: [] }).squares.push(sq);
    }
    const marked = new Set();
    el.innerHTML = `<div class="panel recall center"><h3>Which pieces are wrong?</h3>${said()}<p>Hold the cube with white on top and green in front. Then tap every piece that is not like the picture, also if it is only turned. If most of them are wrong, mark all and tap the ones that are right.</p>
      <div class="bnet btap" data-net></div><p class="muted" data-many aria-live="polite"></p><p class="row center"><button class="primary" data-check>Find the mistake</button><button class="ghost" data-all>Mark all</button><button class="ghost" data-clear>Clear</button>${given ? '' : '<button class="ghost" data-back>Back to the letters</button>'}</p><div data-out aria-live="polite"></div></div>`;
    const draw = () => {
      q('[data-net]').innerHTML = netSvg(SOLVED, 330, Object.fromEntries([...marked].flatMap(id => cells[id].squares.map(sq => [sq, { ring: 'to' }]))));
      q('[data-many]').textContent = marked.size === 1 ? '1 piece marked' : `${marked.size} pieces marked`; q('[data-check]').disabled = !marked.size;
    };
    q('[data-net]').onclick = e => {
      const i = [...q('[data-net]').querySelectorAll('.ncell')].indexOf(e.target); if (i < 0) return;
      const id = at['ULFRBD'[Math.floor(i / 9)] + i % 9]; if (!id) return;
      marked.has(id) ? marked.delete(id) : marked.add(id); q('[data-out]').innerHTML = ''; draw();
    };
    q('[data-all]').onclick = () => { Object.keys(cells).forEach(id => marked.add(id)); q('[data-out]').innerHTML = ''; draw(); };
    q('[data-clear]').onclick = () => { marked.clear(); q('[data-out]').innerHTML = ''; draw(); }; if (!given) q('[data-back]').onclick = letters;
    q('[data-check]').onclick = async () => {
      const out = q('[data-out]');
      try {
        const r = await post('/api/bld/wrong', { scramble, edges: typed.edge, corners: typed.corner, wrong: [...marked].map(id => cells[id].letter) });
        if (el.isConnected) { out.innerHTML = answer(r); if (r.exact && r.ways.length) why?.(r.ways[0].kind); }
      } catch (e) { if (el.isConnected) out.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
    };
    draw();
  };
  if (given) tap(); else letters();
}

function explain(w) {
  const who = `${w.part === 'edge' ? 'Edge' : 'Corner'} letter ${w.at + 1}, ${w.letter}`;
  return { memo: () => 'You turned everything right. Only the letters were wrong.',
    parity: () => w.did === 'forgot' ? 'The parity algorithm was left out. With an odd number of letters it goes between the edges and the corners.' : 'The parity algorithm was done, but the number of letters is even.',
    switch: () => `${who}: it is the second letter of a pair, so it needs the moves of ${w.as}, not its own.`,
    undo: () => `${who}: the setup was not undone. After the swap comes ${w.did}.`,
    undoway: () => `${who}: one move of undoing the setup went the wrong way. It should be ${w.did}.`,
    skip: () => `${who}: this letter was left out.`,
    sticker: () => `${who}: it was solved as ${w.did}, another sticker of the same piece.`,
    order: () => `${who}, and the next one, ${w.did}: they were done the other way round.` }[w.kind]();
}
function answer(r) {
  if (!r.ways.length) return '<p>No single slip leaves these pieces wrong. Perhaps two things went wrong, or a side was turned by accident. Compare the marks with your cube once more.</p>';
  const intro = !r.exact ? 'Nothing fits exactly. This comes closest:' : r.ways.length + r.more > 1 ? 'Each of these leaves exactly these pieces wrong:' : 'This leaves exactly these pieces wrong:';
  return `<p class="muted">${intro}</p><div class="bways">${r.ways.map(w => `<div><p>${esc(explain(w))}</p>${w.alg ? `<p class="muted">${w.part === 'parity' ? 'Parity' : `Moves for ${esc(w.letter)}`}: <span class="alg">${esc(w.alg)}</span></p>` : ''}</div>`).join('')}</div>${r.more ? `<p class="muted">${r.more} more would fit too.</p>` : ''}`;
}
