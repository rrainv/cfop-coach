// Inspection for the Pyraminx and the 2x2: plan the start, see which case follows, and compare the whole solve. Nothing is saved.
import { esc, post, S, onViewKey } from './core.js';
import { store } from './store.js';
import { choose } from './event-drill.js';
import { SP, algHtml as pyraAlg, picOf as pyraPicOf } from './pyra-data.js';
import { openPyra } from './pyra-lib.js';
import { mountPyra, pyraNet } from './pyra3d.js';
import { S2, algHtml as twoAlg, picOf as twoPicOf, fullName } from './two-data.js';
import { openTwo } from './two-lib.js';
import { twoNet } from './two-cube.js';
import { mountPlayer } from './cube3d.js';

export const GRADES = [['start', 'Only the start'], ['case', 'Start and case'], ['solve', 'The whole solve']];
const join = (...p) => p.filter(Boolean).join(' ');
const moves = n => `${n} move${n === 1 ? '' : 's'}`;

const EVENTS = {
  pyra: {
    D: SP, open: openPyra, net: f => pyraNet(f, 230), pic: c => pyraPicOf(c, 90), name: c => c.name,
    methods: [['v', 'V, then last four'], ['layer', 'Layer, then last three']],
    hold: 'Yellow at the bottom and green in front. Plan the V or layer of any colour.',
    startName: e => e.start || 'no move',
    watch: [['Watch the start', (r, e) => ({ net: r.net, alg: e.start })], ['Watch the last alg', (r, e) => ({ net: e.held, alg: join(e.turn, e.alg, e.last, e.tips) })]],
    play: (host, o) => mountPyra(host, { ...o, size: 210 }),
    where: e => `${e.colour} layer`,
    after: e => e.case ? `Hold it with ${e.bottom} at the bottom and ${e.front} in front, then ${join(e.turn, e.alg, e.last)}${e.tips ? `, then the tips ${e.tips}` : ''}.` : e.last ? `Only the turn ${e.last} is left.` : 'Nothing is left but the tips.',
  },
  two: {
    D: S2, open: openTwo, net: f => twoNet(f, 230), pic: c => twoPicOf(c, 60, '3d'), name: fullName,
    methods: [['ortega', 'Ortega'], ['cll', 'CLL'], ['eg', 'EG and CLL']],
    hold: 'Scramble with white on top and green in front, then turn it (z2) so that yellow is on top.',
    startName: e => join(e.start, e.over) || 'no move',
    watch: [['Watch', (r, e) => ({ setup: `z2 ${r.scramble}`, alg: join(e.start, e.over, ...[e, e.then].flatMap(x => x ? [x.turn, x.alg, x.last] : [])) })]],
    play: (host, o) => mountPlayer(host, { ...o, two: true, size: 210 }),
    where: e => `${e.colour} at the bottom`,
    after: e => [e, e.then].filter(x => x && (x.alg || x.last)).map(x => `${x.name}: ${join(x.turn, x.alg, x.last)}`).join(', then ') || 'Nothing is left.',
  },
};

/** The one sentence that says why another start would have given a shorter solve. `yours` is false for the app's shortest start. */
export function whyShorter(E, mine, best, yours = true) {
  const who = yours ? 'your start' : 'the shortest start';
  if (!best || mine.total <= best.total) return `No start listed here gives a shorter solve than ${who}: ${moves(mine.total)} in all.`;
  const d = best.moves - mine.moves, what = best.case ? `it leaves the case "${best.name}", which takes ${moves(best.after)} instead of ${mine.after}` : `what it leaves takes ${moves(best.after)} instead of ${mine.after}`;
  const length = d > 0 ? `takes ${moves(d)} more to make than ${who}, but ${what}` : d < 0 ? `takes ${moves(-d)} fewer to make than ${who}, and ${what}` : `is as long to make as ${who}, but ${what}`;
  return `${E.startName(best)} ${length}, so the solve is ${moves(mine.total - best.total)} shorter.`;
}

/** The starts as rows: the shortest solve first. */
function rows(E, r, list) {
  return list.map(e => {
    const i = r.starts.indexOf(e), cases = [e, e.then].filter(x => x?.case);
    return `<div class="algrow"><div class="ralg"><span class="alg">${esc(E.startName(e))}</span></div><span class="meta">${esc(E.where(e))}, ${moves(e.moves)}</span><span class="scases">${cases.map(x => `<button class="sm ghost" data-case="${x.case}">${esc(x.name)}</button>`).join('') || `<span class="meta">${esc(e.name)}</span>`}</span><span class="meta">then ${moves(e.after)}, <b>${e.total} in all</b>${e.total === r.best && e.known ? ', shortest' : ''}${e.known ? '' : ', not in your sets'}</span><button class="sm" data-see="${i}">Watch</button></div>`;
  }).join('');
}

export function renderInspect(host, event) {
  const E = EVENTS[event], D = E.D, gen = S.gen, key = `${event}Inspect`;
  let kept = {}; try { kept = JSON.parse(store.getItem(key)) || {}; } catch { /* a broken note is no note */ }
  let grade = GRADES.some(g => g[0] === kept.grade) ? kept.grade : 'start', method = E.methods.some(m => m[0] === kept.method) ? kept.method : E.methods[0][0], mineOnly = event === 'two' && !!kept.known;
  let turn = 0, off = null, tick = null;
  const here = n => n === turn && gen === S.gen && host.isConnected;
  const stop = () => { off?.(); off = null; clearInterval(tick); };
  const keep = () => store.setItem(key, JSON.stringify({ grade, method, known: mineOnly }));
  const chosen = () => Object.fromEntries(Object.keys(D.states).filter(id => D.by[id] && D.activeIndex(D.by[id]) > 0).map(id => [id, D.active(D.by[id]).alg]));
  const ask = (scramble, text) => post(`/api/inspect/${event}`, { method, scramble, text, algs: chosen(), ...(mineOnly ? { known: D.cases.filter(c => D.known(c.id)).map(c => c.id) } : {}) });

  const seg = (what, list, on) => `<div class="seg wrapseg">${list.map(([v, l]) => `<button data-${what}="${v}" class="${v === on ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  async function next() {
    const n = ++turn; stop();
    host.innerHTML = `<div class="row askrow">${seg('grade', GRADES, grade)}${seg('method', E.methods, method)}${event === 'two' ? seg('mine', [['', 'All sets'], ['1', 'Sets you know']], mineOnly ? '1' : '') : ''}</div><div data-body><p class="muted">One moment</p></div>`;
    host.querySelectorAll('[data-grade]').forEach(b => { b.onclick = () => { grade = b.dataset.grade; keep(); next(); }; });
    host.querySelectorAll('[data-method]').forEach(b => { b.onclick = () => { method = b.dataset.method; keep(); next(); }; });
    host.querySelectorAll('[data-mine]').forEach(b => { b.onclick = () => { mineOnly = !!b.dataset.mine; keep(); next(); }; });
    const body = host.querySelector('[data-body]');
    try { const r = await ask('', ''); if (here(n)) start(body, r, n); }
    catch (e) { if (here(n)) body.innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; }
  }

  function start(body, r, n) {
    body.innerHTML = `<div class="scrline alg">${esc(r.scramble)}</div><p class="muted">${esc(E.hold)}${r.tips ? ` The scramble has ${r.tips} turned tip${r.tips === 1 ? '' : 's'}. Tips are counted on their own, not in any move count here.` : ''}</p>${r.none_known ? '<p class="muted">None of these leaves a case you know yet, so all of them are compared.</p>' : ''}<div data-clock></div><div data-plan></div><div data-out aria-live="polite"></div>`;
    const plan = body.querySelector('[data-plan]');
    if (grade === 'solve') clock(body.querySelector('[data-clock]'), plan, body, r, n);
    else form(plan, body, r, n);
  }

  function clock(el, plan, body, r, n) {
    let state = 'idle', from = 0, inspected = 0;
    const now = () => performance.now(), secs = () => (now() - from) / 1000;
    el.innerHTML = '<p data-time class="clock" aria-live="off">15</p><p class="row center"><button class="primary" data-go-on>Start inspection</button></p><p class="muted">Space does the same as the button: start the inspection, start turning, stop.</p>';
    const time = el.querySelector('[data-time]'), button = el.querySelector('[data-go-on]');
    const step = () => {
      if (state === 'idle') {
        state = 'look'; from = now(); button.textContent = 'I start turning';
        tick = setInterval(() => { if (!here(n)) return clearInterval(tick); const t = secs(); time.textContent = state === 'look' ? (t < 15 ? String(Math.ceil(15 - t)) : t < 17 ? '+2' : 'DNF') : t.toFixed(2); }, 50);
      } else if (state === 'look') { state = 'turn'; inspected = secs(); from = now(); button.textContent = 'Stop'; }
      else if (state === 'turn') {
        const solve = secs(); state = 'done'; stop(); time.textContent = solve.toFixed(2);
        const late = inspected > 17 ? ' Over 17 seconds: in a competition this is a DNF.' : inspected > 15 ? ' Over 15 seconds: in a competition this adds 2 seconds.' : '';
        el.innerHTML = `<p>Inspection ${inspected.toFixed(1)} s, solve ${solve.toFixed(2)} s.${late} Nothing is saved.</p>`;
        form(plan, body, r, n);
      }
    };
    button.onclick = e => { if (e.detail) button.blur(); step(); };
    off = onViewKey(e => {
      if (!here(n)) return off?.();
      if (e.key !== ' ' || e.repeat || state === 'done' || e.target.matches?.('input,select,textarea') || e.target.closest?.('button')) return;
      e.preventDefault(); step();
    });
  }

  /** Where the start you planned is typed, or picked from the list without its cases. */
  function form(plan, body, r, n) {
    const out = body.querySelector('[data-out]');
    plan.innerHTML = `<form class="row center"><input data-text class="alg" aria-label="Your start" autocomplete="off" spellcheck="false" placeholder="Your start, such as R U'"><button class="primary">Check</button><button type="button" data-pick>Pick from the list</button>${grade === 'case' ? '' : '<button type="button" class="ghost" data-all>Show the starts</button>'}</form><p class="bad" data-bad role="alert"></p><div class="twoans" data-list></div>`;
    const bad = plan.querySelector('[data-bad]');
    const took = mine => {
      plan.innerHTML = `<p>Your start: <span class="alg">${esc(E.startName(mine))}</span>, ${esc(E.where(mine))}</p>`;
      if (grade === 'case' && mine.case) quiz(out, r, mine, n); else reveal(out, r, mine);
    };
    let busy = false;
    plan.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const text = plan.querySelector('[data-text]').value.trim();
      if (!text || busy) { if (!text) bad.textContent = 'Type the moves of your start, or pick one from the list.'; return; }
      busy = true;
      try { const a = await ask(r.scramble, text); if (here(n)) took(a.mine); }
      catch (err) { if (here(n)) bad.textContent = err.message; }
      busy = false;
    };
    plan.querySelector('[data-pick]').onclick = () => {
      const list = plan.querySelector('[data-list]'), some = [...r.starts].sort((a, b) => a.moves - b.moves || a.start.localeCompare(b.start));
      list.innerHTML = some.map(e => `<button type="button" data-own="${r.starts.indexOf(e)}"><span class="alg">${esc(E.startName(e))}</span></button>`).join('');
      list.onclick = ev => { const b = ev.target.closest('[data-own]'); if (b) took(r.starts[+b.dataset.own]); };
    };
    const all = plan.querySelector('[data-all]');
    if (all) all.onclick = () => { plan.innerHTML = ''; reveal(out, r, null); };
  }

  function quiz(out, r, mine, n) {
    const right = D.by[mine.case], others = D.cases.filter(c => c.set === right.set && c.kind === right.kind && c.id !== right.id).map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).slice(0, 5).map(x => x[1]);
    const list = D.cases.filter(c => c === right || others.includes(c));
    out.innerHTML = '<p>Which case comes out?</p><div class="kinds" data-ans></div><div data-after></div>';
    choose(out.querySelector('[data-ans]'), list.map(c => [c.id, c]), right.id, ok => { if (here(n)) reveal(out.querySelector('[data-after]'), r, mine, ok); }, null, c => `${E.pic(c)}<span>${esc(E.name(c))}</span>`);
  }

  function reveal(el, r, mine, answered) {
    const counted = r.starts.filter(e => e.known), list = counted.length ? counted : r.starts, best = list[0], short = [...list].sort((a, b) => a.moves - b.moves || a.total - b.total)[0];
    const shown = mine || short;
    let all = false;
    el.innerHTML = `${answered === undefined ? '' : `<p><b>${answered ? 'Yes' : 'No'}, it is ${esc(mine.name)}.</b></p>`}
      ${mine ? `<p>${esc(E.startName(mine))}: ${moves(mine.moves)}, then ${moves(mine.after)}, <b>${mine.total} in all</b>. ${esc(E.after(mine))}</p>` : ''}
      ${shown ? `<p data-why>${esc(whyShorter(E, shown, best, !!mine))}</p><p class="row center"><button data-picture>Show it after ${mine ? 'your' : 'the shortest'} start</button></p><div class="bnet" data-net></div>` : ''}
      <h3>Starts within one move of the shortest</h3><div class="starts" data-rows></div><div data-cube></div><p class="row center"><button class="primary" data-next>Next scramble</button></p>`;
    const table = () => {
      const some = all ? r.starts : r.starts.slice(0, 10);
      el.querySelector('[data-rows]').innerHTML = rows(E, r, some) + (r.starts.length > some.length ? `<p class="row center"><button class="ghost" data-more>Show all ${r.starts.length}</button></p>` : '');
    };
    table();
    const watch = (e, at) => {
      const box = el.querySelector('[data-cube]');
      box.innerHTML = `<p class="row center">${E.watch.map(([l], i) => `<button class="sm${i === at ? ' primary' : ''}" data-part="${i}">${l}</button>`).join('')}</p><p class="muted">${esc(E.startName(e))}. ${esc(E.after(e))}</p><div data-film></div>`;
      E.play(box.querySelector('[data-film]'), E.watch[at][1](r, e)).play();
      box.querySelectorAll('[data-part]').forEach(b => { b.onclick = () => watch(e, +b.dataset.part); });
      box.scrollIntoView({ block: 'nearest' });
    };
    const see = el.querySelector('[data-picture]');
    if (see) see.onclick = () => { el.querySelector('[data-net]').innerHTML = E.net(shown.end); };
    el.querySelector('[data-rows]').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.case) E.open(b.dataset.case);
      else if (b.dataset.see !== undefined) watch(r.starts[+b.dataset.see], 0);
      else if (b.dataset.more !== undefined) { all = true; table(); }
    };
    el.querySelector('[data-next]').onclick = next;
  }

  return D.load().then(() => { if (gen === S.gen) return next(); });
}
