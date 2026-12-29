// Square-1: parity in the cube shape. Learn the count, practise it, and see both ways of every shape.
// The count itself is in sq-parity-count.js, the ways and the marks in data/sq_parity.json (pipeline/sq1_parity.py).
import { $, api, esc, head, S } from './core.js';
import { store } from './store.js';
import { say } from './schemes.js';
import { switchTab } from './app.js';
import { SIDE, apply, solved, sqLayers } from './sq3d.js';
import { player, slicesWord } from './sq-data.js';
import { COLOUR_WORDS, countOf, mix, piece } from './sq-parity-count.js';

let data = null, by = {};
const load = async () => { if (!data) { data = await api('/api/sq/parity'); by = Object.fromEntries(data.shapes.map(s => [s.id, s])); } };
const stateOf = s => apply(solved(), s.setup);
const common = () => [...data.shapes].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id, 'en', { numeric: true }));
const word = n => n % 2 ? 'odd' : 'even';
const go = arg => switchTab('sq', `parity${arg ? `:${arg}` : ''}`);

// ---------- pictures ----------
/** The two layers with only some pieces in colour, and each of those with its place in the count written on it. */
function picture(state, shown, size = 210) {
  const at = new Map(shown.map(p => [`${p.layer}${p.at}`, p]));
  const paint = s => Object.fromEntries(['t', 'b'].map(key => [key, s[key].map((u, i) => {
    const first = piece(s[key][(i + 11) % 12]) === piece(u) ? (i + 11) % 12 : i;
    return at.has(`${key}${first}`) ? { top: u < 12 ? 'U' : 'D', side: SIDE[u % 12] } : { top: 'X', side: 'X' };
  })]));
  const svg = sqLayers(state, { size, paint });
  const labels = [...svg.matchAll(/<polygon points="([^"]+)"[^>]*data-layer="(\w)" data-at="(\d+)"/g)].map(([, points, key, i]) => {
    const p = at.get(`${key}${i}`);
    if (!p || !p.place) return '';
    const xy = points.split(' ').map(q => q.split(',').map(Number)), mean = k => xy.reduce((n, q) => n + q[k], 0) / xy.length;
    return `<text x="${mean(0).toFixed(1)}" y="${(mean(1) + 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#111113" stroke="#fff" stroke-width="2.5" paint-order="stroke">${p.place}</text>`;
  }).join('');
  return svg.replace('</svg>', `${labels}</svg>`);
}
const plain = (state, size = 210) => sqLayers(state, { size });

// ---------- the steps of one count ----------
const names = list => list.map(c => COLOUR_WORDS[c]).join(', ');
const swapText = (colours, swaps) => `In the order met: ${names(colours) || 'none'}. ${swaps.length ? `${swaps.length} swap${swaps.length > 1 ? 's' : ''}: ${swaps.map(names).join('; then ')}.` : 'Already in order: 0 swaps.'}`;
/** Each: { title, text, n (what it adds), show (the pieces the picture keeps in colour) }. */
function stepsOf(state) {
  const c = countOf(state), out = [];
  for (const [kind, k] of [['corners', c.corners], ['edges', c.edges]]) {
    const yellow = k.list.filter(p => p.yellow), white = k.list.filter(p => !p.yellow), odd = yellow.filter(p => p.place % 2);
    out.push({ title: say('sq', `Yellow ${kind} at the 1st, 3rd, 5th and 7th place: ${k.odd}`), n: k.odd, show: k.list,
      text: say('sq', `Go round all the ${kind} and number them. Yellow ones stand at ${yellow.map(p => p.place).join(', ') || 'no place'}; of these ${odd.map(p => p.place).join(', ') || 'none'} ${odd.length === 1 ? 'is' : 'are'} odd.`) });
    out.push({ title: say('sq', `Yellow ${kind}, swaps: ${k.yellowSwaps.length}`), n: k.yellowSwaps.length, show: yellow, text: swapText(k.yellow, k.yellowSwaps) });
    out.push({ title: `White ${kind}, swaps: ${k.whiteSwaps.length}`, n: k.whiteSwaps.length, show: white, text: swapText(k.white, k.whiteSwaps) });
  }
  return { count: c, steps: out };
}
const sum = steps => `${steps.map(s => s.n).join(' + ')} = ${steps.reduce((n, s) => n + s.n, 0)}`;

// ---------- the page ----------
export async function renderParity(rest = []) {
  const gen = S.gen, [tab = 'learn', id] = rest.length ? rest : [];
  $('#view').innerHTML = `<div class="page">${head('Square-1 parity in cube shape')}<div id="sqp"></div></div>`;
  $('#view').onclick = $('#view').onchange = null;
  try { await load(); } catch (e) { if (gen === S.gen) $('#sqp').innerHTML = `<p>That did not work: ${esc(e.message)}</p>`; return; }
  if (gen !== S.gen) return;
  const tabs = [['learn', 'Learn the count'], ['exercise', 'Exercise'], ['ways', 'Both ways']];
  const el = $('#sqp');
  el.innerHTML = `<p class="muted">Before the first slice, count the pieces. The count says whether the solve will have parity after the listed way, so you can take the other way.</p>
    <div class="seg wrapseg">${tabs.map(([k, l]) => `<button data-go="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="sqpbody"></div>`;
  const body = $('#sqpbody'), handlers = ({ exercise, ways, learn }[tab] || learn)(body, id);
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) go(b.dataset.go === 'learn' ? '' : b.dataset.go); else handlers?.click?.(b);
  };
  $('#view').onchange = e => handlers?.change?.(e.target);
}

// ---- learn
/** A fixed mix for the worked example, so the page reads the same every time. */
const example = s => { let n = 7; return mix(stateOf(s), () => (n = (n * 75 + 74) % 65537) / 65537); };
function learn(el) {
  const s = by[data.example], state = example(s), { count, steps } = stepsOf(state), marked = common().filter(x => x.mark);
  const li = (step, i) => `<li><b>${esc(step.title)}</b><br>${esc(step.text)}<div class="sqp-pic">${picture(state, step.show, i % 3 ? 150 : 210)}</div></li>`;
  el.innerHTML = `<h2>The count, on ${esc(s.name)}</h2>
    <ol class="lsteps">
      <li>Turn the layers so you can make the first slice of your shape alg. Count here and nowhere else.<div class="sqp-pic">${plain(state)}</div></li>
      <li>Read each layer clockwise as you look at it, starting at the front end of the cut line. Do the top first (seen from above), then the bottom (tip the top away from you).</li>
      <li>Count corners and edges apart. Home is ${say('sq', 'yellow')} before white, and in each colour red, green, orange, blue. An edge is named by its side colour. A corner is named by the side colour that comes first in that round, so a blue and red corner is blue.</li>
      ${steps.map(li).join('')}
      <li><b>Add the six numbers: ${esc(sum(steps))}, so ${word(count.total)}.</b><br>Only odd or even matters, so you can keep it as one bit. ${esc(`${s.name} has no mark, so the listed way ${count.total % 2 ? 'ends in parity: take the other way' : 'ends without parity: take it'}.`)}</li>
    </ol>
    <h2>Shapes with a mark</h2>
    <ol class="lsteps">
      <li>${marked.length} of the ${data.shapes.length} shapes need one more: after the six numbers, add 1. Which ones is learned shape by shape, with the alg.</li>
      <li>Odd after that means the listed way ends in parity. Take the other way.</li>
      <li>The mark belongs to the listed way, the first alg of the library, and to the turn shown with the shape. An alg of your own may need another mark.</li>
    </ol>
    <details><summary>Show the ${marked.length} marked shapes, most common first</summary><div class="sqp-chips">${marked.map(x => `<button class="sm" data-go="ways:${x.id}">${esc(x.name)}</button>`).join('')}</div></details>
    <p class="row"><button class="primary" data-go="exercise">Practise the count</button></p>`;
}

// ---- exercise
function chosen() {
  const kept = (store.getItem('sqParityShapes') || '').split(',').filter(i => by[i]);
  return kept.length ? kept : common().slice(0, 5).map(s => s.id);
}
function exercise(el) {
  let ids = chosen(), now = null, state = null, answer = null, shown = 0;
  el.innerHTML = '<div id="sqpq" class="panel"></div><details id="sqpset"><summary></summary><div id="sqppick"></div></details>';
  const q = $('#sqpq');
  const onward = () => ($('#sqpq [data-step="1"]') || $('#sqpq [data-next]'))?.focus();
  const picker = () => {
    $('#sqpset summary').textContent = `Shapes to practise: ${ids.length} of ${data.shapes.length}`;
    const groups = [...new Set(data.shapes.map(s => s.slices[0]))].sort((a, b) => a - b);
    $('#sqppick').innerHTML = `<p class="row"><button class="sm" data-set="common">The five most common</button><button class="sm" data-set="all">All shapes</button></p>${groups.map(n => `<h3>Listed way: ${slicesWord(n)}</h3><div class="sqp-chips">${data.shapes.filter(s => s.slices[0] === n).map(s => `<button class="sm${ids.includes(s.id) ? ' on' : ''}" aria-pressed="${ids.includes(s.id)}" data-shape="${s.id}">${esc(s.name)}</button>`).join('')}</div>`).join('')}`;
  };
  const draw = () => {
    const { count, steps } = stepsOf(state), all = steps.length + 1, end = count.total + now.mark;
    const step = shown && steps[Math.min(shown, steps.length) - 1];
    q.innerHTML = `<p><b>${esc(now.name)}</b>. Count from here. Will the listed way end in parity?</p>
      <div class="sqp-pic">${step && shown <= steps.length ? picture(state, step.show, 230) : plain(state, 230)}</div>
      ${answer === null ? '<p class="row go"><button data-answer="0">Even: no parity</button><button data-answer="1">Odd: parity</button></p>'
      : `<p role="status"><b>${answer === end % 2 ? 'Right' : 'Not right'}.</b> ${shown >= all ? `It is ${word(end)}.` : 'Follow the count.'}</p>
        <ol class="lsteps sqp-steps">${steps.slice(0, shown).map(s => `<li><b>${esc(s.title)}</b><br>${esc(s.text)}</li>`).join('')}${shown >= all ? `<li><b>${esc(sum(steps))}${now.mark ? ', plus 1 for the mark' : ', no mark'}: ${word(end)}.</b><br>${end % 2 ? 'The listed way ends in parity. Take the other way' : 'The listed way ends without parity'}: <span class="alg">${esc(end % 2 ? now.other : now.first)}</span></li>` : ''}</ol>
        <p class="row go">${shown < all ? '<button data-step="1">Next step</button><button data-step="all">Show all</button>' : ''}<button class="primary" data-next="1">Next position</button></p>`}`;
  };
  const next = () => {
    const last = now?.id, pool = ids.length > 1 ? ids.filter(i => i !== last) : ids;
    now = by[pool[Math.floor(Math.random() * pool.length)]]; state = mix(stateOf(now)); answer = null; shown = 0; draw();
  };
  const keep = list => { ids = list; store.setItem('sqParityShapes', ids.join(',')); picker(); next(); };
  picker(); next();
  return { click(b) {
    const d = b.dataset;
    if (d.answer !== undefined) { answer = +d.answer; shown = 1; draw(); onward(); } else if (d.step) { shown = d.step === 'all' ? stepsOf(state).steps.length + 1 : shown + 1; draw(); onward(); }
    else if (d.next) next();
    else if (d.set) keep(d.set === 'all' ? data.shapes.map(s => s.id) : common().slice(0, 5).map(s => s.id));
    else if (d.shape) { const has = ids.includes(d.shape); if (!has || ids.length > 1) keep(has ? ids.filter(i => i !== d.shape) : [...ids, d.shape]); }
  } };
}

// ---- both ways
function ways(el, want) {
  const sorted = common();
  let s = by[want] || by[data.example];
  const draw = () => {
    // with an even count the marked shapes end odd after the listed way, so the two swap places
    const listed = { alg: s.first, n: s.slices[0], name: 'the listed way' }, other = { alg: s.other, n: s.slices[1], name: 'the other way' };
    const pair = s.mark ? [other, listed] : [listed, other];
    el.innerHTML = `<p><label>Shape <select id="sqpshape">${sorted.map(x => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${esc(x.name)}${x.mark ? ' (mark)' : ''}</option>`).join('')}</select></label></p>
      <p>${s.mark ? 'This shape has a mark: add 1 to your count.' : 'This shape has no mark.'} Turn it like this and count from here. The six numbers alone, before the mark, choose the column.</p>
      <div class="sqp-pic">${sqLayers(stateOf(s), { size: 190, paint: state => Object.fromEntries(['t', 'b'].map(k => [k, state[k].map(() => ({ top: 'X', side: 'X' }))])) })}</div>
      <div class="sqp-two">${pair.map((w, h) => `<section class="panel"><h3>Six numbers ${word(h)}</h3><p>Do ${w.name}, ${slicesWord(w.n)}.</p><p class="alg">${esc(w.alg)}</p><div data-way="${h}"></div></section>`).join('')}</div>
      <p class="muted">Both end in the cube shape without parity. The other way is as short as a way of this kind can be, counted in slices: the search looks at every way.</p>`;
    el.querySelectorAll('[data-way]').forEach(host => player(host, { setup: s.setup, alg: pair[+host.dataset.way].alg, size: 200, step: 'cs' }));
  };
  draw();
  return { change(t) { if (t.id === 'sqpshape' && by[t.value]) { s = by[t.value]; draw(); } } };
}
