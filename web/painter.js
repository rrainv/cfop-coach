// "Paint" a trigger: drag across the moves of an alg, name the selection, save it.
import { request } from './net.js';
import { parseMoves, chunkAlg, triggers, setTriggers } from './triggers.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountPainter(root, alg, onSaved) {
  const moves = parseMoves(alg);
  if (moves.length < 2) { root.innerHTML = '<p class="muted">Enter an alg with at least two moves.</p>'; return; }
  let a = -1, b = -1, dragging = false;
  const colours = chunkAlg(alg).flatMap(c => parseMoves(c.text).map(() => c.trigger?.color || ''));
  root.innerHTML = `<div class="painter">
    <p class="muted">Drag across the moves that belong together. Shift-click also extends a selection.</p>
    <div class="tokens">${moves.map((m, i) => `<button type="button" class="tok" data-i="${i}" style="--kc:${colours[i] || 'transparent'}">${esc(m)}</button>`).join('')}</div>
    <div class="row paint-save" hidden><code class="sel"></code><input class="nm" placeholder="Trigger name" maxlength="30" aria-label="Trigger name">
      <input type="color" class="co" value="#c9a0dc" aria-label="Colour"><button type="button" class="primary save">Save as new trigger</button></div>
    <p class="bad err"></p></div>`;
  const $ = s => root.querySelector(s);
  const range = () => a < 0 ? [] : moves.slice(Math.min(a, b), Math.max(a, b) + 1);
  const draw = () => {
    root.querySelectorAll('.tok').forEach(t => { const i = +t.dataset.i; t.classList.toggle('on', a >= 0 && i >= Math.min(a, b) && i <= Math.max(a, b)); });
    const sel = range(); $('.paint-save').hidden = sel.length < 2; $('.sel').textContent = sel.join(' ');
  };
  const at = e => e.target.closest?.('.tok');
  const tokens = $('.tokens');
  tokens.onpointerdown = e => { const t = at(e); if (!t) return; e.preventDefault(); if (e.shiftKey && a >= 0) b = +t.dataset.i; else a = b = +t.dataset.i; dragging = true; addEventListener('pointerup', () => { dragging = false; }, { once: true }); draw(); };
  tokens.onpointerover = e => { const t = at(e); if (dragging && t) { b = +t.dataset.i; draw(); } };
  tokens.onkeydown = e => { const t = at(e); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (e.shiftKey && a >= 0) b = +t.dataset.i; else a = b = +t.dataset.i; draw(); } };
  $('.save').onclick = async () => {
    const list = [...triggers(), { id: '', name: $('.nm').value, moves: range().join(' '), color: $('.co').value }];
    const res = await request('/api/triggers', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(list) });
    const body = await res.json();
    if (!res.ok) { $('.err').textContent = body.detail; return; }
    setTriggers(body); onSaved(body);
  };
}
