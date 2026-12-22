// Memo practice on real scrambles: trace one letter at a time (any new cycle is accepted), or spot the flips and twists.
import { store } from './store.js';
import { appear } from './motion.js';
import { netSvg } from './tools.js';
import { $, esc, api, post, S, onViewKey } from './core.js';

const MODES = [['edge', 'Trace edges'], ['corner', 'Trace corners'], ['spot', 'Spot flips and twists']];
const enc = encodeURIComponent;

export function bldTrain() {
  const body = $('#bldbody');
  let mode = store.getItem('bldTrain') || 'edge', extra = store.getItem('bldTrainExtra') === '1';
  if (!MODES.some(([k]) => k === mode)) mode = 'edge';
  body.innerHTML = `<div class="row" style="justify-content:space-between"><div class="seg" id="tmode">${MODES.map(([k, l]) => `<button data-v="${k}">${l}</button>`).join('')}</div>
    <label id="textra"><input type="checkbox" ${extra ? 'checked' : ''}> Only scrambles that need a new cycle</label></div>
    <div id="tbody" aria-live="polite"></div>`;
  const gen = S.gen;
  let asked = 0;

  const start = async () => {
    const mine = ++asked, box = $('#tbody');
    onViewKey(() => {});
    body.querySelectorAll('#tmode button').forEach(b => b.classList.toggle('on', b.dataset.v === mode));
    $('#textra').hidden = mode === 'spot';
    box.innerHTML = '<p class="muted center">Preparing a scramble…</p>';
    // spotting needs something to spot; tracing can ask for at least one extra cycle
    const want = mode === 'spot' ? (Math.random() < .5 ? { flips_min: 1 } : { twists_min: 1 }) : extra ? { [`${mode}_breaks_min`]: 1 } : {};
    let sc, net;
    try {
      sc = await api('/api/bld/scramble?' + new URLSearchParams(want));
      net = await api(`/api/tools/draw?scramble=${enc(sc.scramble)}&top=BLD`);
    } catch (e) { if (mine === asked && box.isConnected) box.innerHTML = `<p class="bad center">${esc(e.message)}</p>`; return; }
    if (mine !== asked || gen !== S.gen || !box.isConnected) return;
    box.innerHTML = `<div class="center"><div class="scr alg">${esc(sc.scramble)}</div><p class="muted">Scramble starting white on top and green in front, then hold it that way again. Or work from the picture.</p>${netSvg(net)}</div><div id="twork"></div>`;
    if (mode === 'spot') spot(sc.scramble); else trace(sc.scramble, mode);
    appear(box);
  };

  function trace(scramble, kind) {
    const work = $('#twork');
    let letters = '', last = null, busy = false;
    work.innerHTML = `<div class="panel center"><div class="memo" id="tdone"></div><p id="tsay"></p>
      <div class="row center"><input id="tin" maxlength="1" autocomplete="off" aria-label="Next letter" style="width:3em;text-align:center">
      <button id="thint">Show a right letter</button><button id="tback">Undo letter</button><button class="primary" id="tnew">New scramble</button></div></div>`;
    const input = $('#tin'), say = (text, tone = 'muted') => { $('#tsay').className = tone; $('#tsay').textContent = text; };
    const ask = typed => post('/api/bld/trace', { scramble, kind, letters: typed });
    const show = (r, wrongLetter) => {
      $('#tdone').innerHTML = (letters.match(/.{1,2}/g) || []).map(p => `<span class="p">${p}</span>`).join('') || '<span class="muted">no letters yet</span>';
      input.disabled = r.state === 'done' && !wrongLetter;
      $('#thint').hidden = input.hidden = input.disabled;
      if (wrongLetter) say(r.state === 'new cycle'
        ? `Not ${wrongLetter}. That cycle is closed, so start a new one on a piece that is still unsolved.`
        : `Not ${wrongLetter}. Look at the sticker now in the buffer: which position does it belong in?`, 'bad');
      else if (r.state === 'done') say(`All ${kind === 'edge' ? 'edges' : 'corners'} traced, ${letters.length} letters${letters.length % 2 ? ', an odd number, so there is parity' : ''}.`, 'good');
      else if (r.state === 'new cycle') say(letters ? 'The buffer’s own piece is back, so this cycle is closed. Which letter do you start the next one on?'
        : 'The buffer already holds its own piece. Which letter do you start on?');
      else say(letters ? 'Right. Where does the sticker now in the buffer belong?' : 'Start at your buffer sticker. Which letter is first?');
      if (!input.disabled) input.focus();
    };
    const add = async ch => {
      if (busy || !last || !/^[A-Z]$/.test(ch) || (last.state === 'done')) return;
      busy = true;
      try {
        const r = await ask(letters + ch);
        if (!work.isConnected) return;
        if (r.wrong === null && r.given.length === letters.length + 1) { letters += ch; last = r; show(r); }
        else show(last, ch);
      } finally { busy = false; }
    };
    const undo = async () => { if (busy || !letters) return; busy = true; try { letters = letters.slice(0, -1); last = await ask(letters); if (work.isConnected) show(last); } finally { busy = false; } };
    input.oninput = () => { const ch = input.value.toUpperCase(); input.value = ''; add(ch); };
    input.onkeydown = e => { if (e.key === 'Backspace') { e.preventDefault(); undo(); } };
    $('#thint').onclick = () => { say(last.state === 'new cycle' ? `Any of these starts a new cycle: ${last.next.join(' ')}` : `The next letter is ${last.next[0]}.`); input.focus(); };
    $('#tback').onclick = undo;
    $('#tnew').onclick = start;
    ask('').then(r => { if (work.isConnected) { last = r; show(r); } });
  }

  function spot(scramble) {
    const work = $('#twork');
    work.innerHTML = `<div class="panel"><p>Which pieces are in their own place but flipped or twisted? Type one letter from each, away from your buffers.</p>
      <div class="field">Flipped edges <input id="sflip" autocomplete="off"></div><div class="field">Twisted corners <input id="stwist" autocomplete="off"></div>
      <div class="row"><button class="primary" id="schk">Check</button><button id="snew">New scramble</button></div><div id="sres"></div></div>`;
    $('#snew').onclick = start;
    $('#schk').onclick = async e => {
      const m = await api('/api/bld/memo?scramble=' + enc(scramble));
      if (!work.isConnected) return;
      const part = (name, input, pieces, fixes, buffer) => {
        // the buffer's own piece needs no letters: it comes right by itself once the others are done
        const want = pieces.filter(p => !p.cubie.includes(buffer));
        const typed = [...new Set([...$(input).value.toUpperCase()].filter(c => /[A-Z]/.test(c)))];
        const ok = typed.length === want.length && want.every(p => typed.some(c => p.cubie.includes(c)));
        return `<p class="${ok ? 'good' : 'bad'}">${name}: ${ok ? 'right' : want.length ? 'the pieces are ' + want.map(p => [...p.cubie].join('/')).join(', ') : 'there are none'}</p>
          ${fixes.length ? `<p>Solve them by shooting <span class="alg">${fixes.map(f => esc(f.join(''))).join(' ')}</span>: into the piece, then where that sticker belongs.</p>` : ''}`;
      };
      $('#sres').innerHTML = part('Edges', '#sflip', m.edge_flips, m.edge_fixes, m.scheme.edge_buffer) + part('Corners', '#stwist', m.corner_twists, m.corner_fixes, m.scheme.corner_buffer);
      appear($('#sres'));
    };
    work.onkeydown = e => { if (e.key === 'Enter') $('#schk').click(); };
    $('#sflip').focus();
  }

  $('#tmode').onclick = e => { const v = e.target.dataset.v; if (v) { mode = v; store.setItem('bldTrain', v); start(); } };
  $('#textra input').onchange = e => { extra = e.target.checked; store.setItem('bldTrainExtra', extra ? '1' : '0'); e.target.blur(); start(); };
  start();
}
