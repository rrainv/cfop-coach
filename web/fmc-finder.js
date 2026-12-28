// Fewest moves: give it any scramble, and see short starts, a whole solution, and insertions for what you have.
import { $, esc, api, post, S } from './core.js';
import { netSvg } from './tools.js';
import { startsHtml, showChain, insertionsHtml, plays } from './fmc-show.js';

const K = { scramble: '', draft: '' };
export function renderFinder(host) {
  const gen = S.gen; let asked = 0;
  host.innerHTML = `<p>Short blocks, short ways to turn the edges, and a whole solution for any scramble. Look for your own first.</p>
    <form class="row" id="nform"><input id="nscr" class="alg grow" aria-label="Scramble" autocomplete="off" spellcheck="false" value="${esc(K.scramble)}" placeholder="R' U' F D2 L2 B' R U2 F' L"><button class="primary">Look</button><button type="button" id="nrnd">New scramble</button></form>
    <p class="muted">White on top and green in front, as in a competition.</p><p class="bad" id="nbad" role="alert"></p><div id="nout"></div>`;
  const run = async () => {
    const n = ++asked, mine = () => gen === S.gen && n === asked; K.scramble = $('#nscr').value.trim(); $('#nbad').textContent = '';
    if (!K.scramble) { $('#nbad').textContent = 'Type a scramble first.'; $('#nout').innerHTML = ''; return; }
    $('#nout').innerHTML = '<p class="muted">Looking. The first time takes a few seconds.</p>';
    try {
      const [net, r] = await Promise.all([api(`/api/tools/draw?top=W&scramble=${encodeURIComponent(K.scramble)}`), post('/api/fmc/review', { scramble: K.scramble })]); if (!mine()) return;
      $('#nout').innerHTML = `<div class="bnet">${netSvg(net, 270)}</div><h2>Insertions</h2><p>Write what you have so far, one step per line. With six unsolved pieces or fewer, the app finds the best places to insert the rest.</p>
        <textarea id="ndraft" class="alg" rows="4" aria-label="Your draft" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="D' R B'  // block">${esc(K.draft)}</textarea><p><button id="nins">Find insertions</button></p><div id="nfound"></div>
        <h2>Short starts</h2>${startsHtml(r)}<div id="nchain"></div>`;
      showChain($('#nchain'), K.scramble, r.chain); plays($('#nfound'), K.scramble);
      $('#nins').onclick = async () => {
        K.draft = $('#ndraft').value; const box = $('#nfound'); box.innerHTML = '<p class="muted">Looking</p>';
        try { const html = await insertionsHtml(K.scramble, K.draft); if (mine()) box.innerHTML = html || '<p>Get your draft to six unsolved pieces or fewer first. Three corners is the best end.</p>'; } catch (e) { if (mine()) box.innerHTML = `<p>${esc(e.message)}</p>`; }
      };
    } catch (e) { if (mine()) { $('#nout').innerHTML = ''; $('#nbad').textContent = e.message; } }
  };
  $('#nform').onsubmit = e => { e.preventDefault(); K.draft = ''; run(); };
  $('#nrnd').onclick = async () => { const n = ++asked, r = await api('/api/fmc/scramble'); if (gen !== S.gen || n !== asked) return; K.draft = ''; $('#nscr').value = r.scramble; run(); };
  if (K.scramble) run();
}
