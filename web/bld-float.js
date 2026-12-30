// Floating: a cycle that is left over costs two letters less when you start it from one of its own pieces.
// The exercise of the lesson, and the note under a memo.
import { $, esc, api, S } from './core.js';
import { switchTab } from './app.js';
import { netSvg } from './tools.js';
import { rings } from './bld-trace.js';
import { bldData, pairsFrom } from './bld-data.js';
import { store } from './store.js';
import { appear } from './motion.js';

const line = letters => letters.map(x => `<span class="p">${esc(x)}</span>`).join('');
const pairsOf = letters => letters.reduce((out, x, i) => { if (i % 2) out[out.length - 1] += x; else out.push(x); return out; }, []);
const count = n => ({ 1: 'one commutator', 2: 'two commutators', 3: 'three commutators' })[n] || `${n} commutators`;

/** The library, looking from the place you float to. */
async function look(kind, buffer) {
  await bldData(); await pairsFrom(kind, buffer);
  store.setItem('bldSet', kind); switchTab('bld', 'library');
}
/** A line for each cycle of this memo that could float. Nothing when there is none. */
export function floatNote(floats) {
  if (!floats?.length) return '';
  return `<div class="ffloat">${floats.map(f => `<p class="muted">${f.kind === 'edge' ? 'Edges' : 'Corners'}: the cycle <b>${esc(f.instead.join(''))}</b> could start from ${esc(f.spot)} instead. Then it is only <b>${esc(f.letters.join(''))}</b>.</p>`).join('')}
    <button class="ghost sm" data-lesson="floating">What floating is</button></div>`;
}

/** `kind` fixes the kind of piece; `next` is what the button for another cube does, and `fresh` what it says. */
export function mountFloat(box, { ctx, tail, done, kind: only, next: after, fresh = 'Another cube' }) {
  const gen = S.gen, live = () => gen === S.gen && box.isConnected;
  let kind = only || 'edge', q = null, typed = [], slips = 0, slip = '';
  box.innerHTML = `<section class="${only ? '' : 'gstep'}">${only ? '' : '<h2>Your turn</h2>'}${tail ? `<p>${esc(tail)}</p>` : ''}<div class="row"${only ? ' hidden' : ''}><div class="seg" id="fkind"><button data-v="edge">Edges</button><button data-v="corner">Corners</button></div></div><div id="fask"></div></section>`;
  const say = (text, tone = 'muted') => { const el = $('#fsay'); if (el) { el.className = tone; el.textContent = text; } };
  const next = async () => {
    box.querySelectorAll('#fkind button').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    const mine = kind; let r;
    try { r = await api(`/api/bld/float-exercise?kind=${kind}`); } catch (e) { if (live()) { $('#fask').innerHTML = `<p class="bad">${esc(e.message)}</p><button>Try again</button>`; $('#fask button').onclick = next; } return; }
    if (!live() || mine !== kind) return;
    q = r; typed = []; slips = 0; draw();
  };
  const draw = () => {
    $('#fask').innerHTML = `<div class="center"><div class="bnet">${netSvg(q.net, 330, rings(ctx, kind, q.buffer, null, true))}</div>
      <p>From your buffer, this new cycle is <b class="memo">${esc(q.instead.join(''))}</b>. Now start on the ringed sticker, ${esc(q.spot)}. Which letters do you get?</p>
      <div class="memo" id="ftyped">&nbsp;</div><p id="fsay" class="muted" aria-live="polite">Type one letter after another. Stop when the cycle is back at ${esc(q.spot)}.</p>
      <p class="row center" id="fctl"><input id="fin" class="bletter" maxlength="1" autocomplete="off" aria-label="Next letter"><button class="ghost" id="fshow">Show them</button></p></div>`;
    $('#fin').oninput = e => {
      const ch = e.target.value.toUpperCase(); e.target.value = ''; if (!/^[A-Z]$/.test(ch)) return;
      if (ch === q.letters[typed.length]) { typed.push(ch); $('#ftyped').innerHTML = line(typed); if (typed.length === q.letters.length) finish(); else say(`${ch} is right. And from there?`, 'good'); }
      else { slips++; slip ||= 'side'; say(typed.length ? `Look at the sticker on ${typed.at(-1)}. Where does it belong?` : `Look at the ringed sticker. Where does it belong?`, 'bad'); }
    };
    $('#fshow').onclick = () => { slips++; slip ||= 'help'; typed = [...q.letters]; $('#ftyped').innerHTML = line(typed); finish(); };
    $('#fin').focus({ preventScroll: true });
  };
  const finish = () => {
    done({ ok: !slips, slip });
    say(`${pairsOf(q.letters).join(' ')} from ${q.spot} instead of ${pairsOf(q.instead).join(' ')}: ${count(q.letters.length / 2)} instead of ${q.instead.length / 2}.`, 'good');
    $('#fctl').innerHTML = `<button class="primary" id="fnext">${fresh}</button><button class="ghost" id="flook">Pairs from ${esc(q.spot)}</button>`;
    $('#fnext').onclick = after || next; $('#flook').onclick = () => look(kind, q.buffer); $('#fnext').focus({ preventScroll: true }); appear($('#fctl'));
  };
  $('#fkind').onclick = e => { const v = e.target.dataset.v; if (v && v !== kind) { kind = v; next(); } };
  next();
}
/** `data-lesson` buttons in a note open the lesson. */
export const wireNote = el => { const b = el.querySelector('[data-lesson]'); if (b) b.onclick = () => switchTab('bld', `lesson:${b.dataset.lesson}`); };
