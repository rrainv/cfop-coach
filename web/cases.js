// A case on screen: its algs, diagrams, trigger colours and popovers.
import { zoomNow } from './textsize.js';
import { store } from './store.js';
import { setupAt, turnFrom } from './turns.js';
import { ollSvg, viewSvg, topSvg, rotateMask, ollCorner, pllCorner, f2lCorner } from './svg.js';
import { chunkAlg, triggers, triggerById } from './triggers.js';
import { turnFace } from './practice.js';
import { turnsTo, turnWord, whenToTurn, telling } from './reading.js';
import { $, esc, S, caseOf, stateOf } from './core.js';
import { openCase } from './modal.js';
import { wordHtml } from './glossary.js';

// ---------- algs / chunks ----------
export function algsOf(stage, c, slot) {
  const st = stateOf(stage, c.id);
  const own = st.custom_algs.map((alg, i) => ({ alg, custom: true, at: st.custom_slots?.[i], ...st.custom_info?.[i], stm: alg.split(/\s+/).filter(t => !/^[xyz]/.test(t)).length }));
  if (stage !== 'f2l') return [...c.algs, ...own];
  const name = slotOf(c, slot), info = c.slots[name];
  return [...info.algs.map(i => ({ ...c.algs[i], pre_auf: info.turn[i], index: i })), ...own.filter(a => a.at === name)];
}
// F2L remembers your choice per slot; OLL and PLL have one choice per case
export function activeIndex(stage, c, list, slot) {
  if (stage !== 'f2l') return Math.min(stateOf(stage, c.id).active_alg, list.length - 1);
  return Math.max(0, list.findIndex(a => a.alg === store.getItem(`f2lAlg:${c.id}:${slotOf(c, slot)}`)));
}
export function activeAlg(stage, c, slot) { const list = algsOf(stage, c, slot); return list[activeIndex(stage, c, list, slot)] || list[0]; }
export const setView = (stage, v) => { S.views[stage] = v; store.setItem('views', JSON.stringify(S.views)); };
// ---------- F2L slots ----------
export const SLOTS = [['FR', 'Front right'], ['FL', 'Front left'], ['BL', 'Back left'], ['BR', 'Back right']];
export const slotNow = () => store.getItem('f2lSlot') || 'FR';
export const slotOf = (c, slot = S.slot || slotNow()) => c.slots[slot] ? slot : 'FR';
// the scramble that puts this case on your cube, for the slot you are looking at
// (the OLL picture follows the active alg, so its setup does too)
export const setupOf = (stage, c) => stage === 'f2l' ? c.slots[slotOf(c)].setup
  : stage === 'oll' ? setupAt(c.fixed_setup, activeAlg(stage, c).pre_auf) : c.fixed_setup || c.setup;
// the turn an alg needs from the picture on screen
export const turnOf = (stage, c, alg) => stage === 'oll' ? turnFrom(activeAlg(stage, c).pre_auf, alg.pre_auf) : alg.pre_auf || '';
export function chunksHtml(a) {
  return `<span class="alg">${chunkAlg(a.alg).map(c => c.trigger
    ? `<span class="chunk hit" data-k="${c.trigger.id}" title="${esc(c.trigger.name)}" style="--kc:${c.trigger.color}">${esc(c.text)}</span>`
    : `<span class="chunk" data-k="">${esc(c.text)}</span>`).join(' ')}</span>`;
}
export function applyFocus(root = document) {
  root.querySelectorAll('.chunk').forEach(el => el.classList.toggle('dim', S.focus.size > 0 && !S.focus.has(el.dataset.k)));
}

// ---------- tokens: {{OLL:45}} {{PLL:T}} {{F2L:23}} {{TRIG:sexy}} ----------
export function tokenize(text) {
  let t = esc(text)
    .replace(/\bOLL (\d{1,2})\b/g, '{{OLL:$1}}').replace(/\bF2L (\d{1,2})\b/g, '{{F2L:$1}}')
    .replace(/\b(Sexy|Anti-Sexy|Sledge|Hedge|Sune|Anti-Sune)\b/g, (m, w) => `{{TRIG:${w.toLowerCase().replace('-', '')}}}`)
    .replace(/\bT-perm\b/gi, '{{PLL:T}}');
  return t.replace(/\{\{(OLL|PLL|F2L|TRIG):([^}]+)\}\}/g, (_, k, v) => {
    if (k === 'TRIG') { const tr = triggerById(v); return tr ? `<span class="ref trig" tabindex="0" data-ref="TRIG:${tr.id}" style="--kc:${tr.color}">${esc(tr.name)}</span>` : v; }
    return `<span class="ref" tabindex="0" data-ref="${k}:${v}">${k} ${v}</span>`;
  });
}

// ---------- popover (hover / focus) ----------
export const pop = $('#pop');
function popHtml(ref) {
  const [k, v] = ref.split(':');
  if (k === 'TERM') return wordHtml(v);
  if (k === 'TRIG') { const t = triggerById(v); return t ? `<b>${esc(t.name)}</b><div class="alg">${esc(t.moves)}</div>` : ''; }
  const stage = k.toLowerCase(), c = caseOf(stage, v); if (!c) return `<span class="muted">Unknown ${esc(ref)}</span>`;
  const a = activeAlg(stage, c), st = stateOf(stage, c.id);
  return `<div class="row" style="gap:8px;flex-wrap:nowrap">${diagram(stage, c, a, 80)}<div><b>${k} ${esc(c.id)}</b> ${c.name && String(c.name) !== String(c.id) ? `<span class="muted">${esc(c.name)}</span>` : ''}
    <span class="st st-${st.status}">${st.status}</span><div>${chunksHtml(a)}</div><div class="muted">${a.stm} STM${a.custom ? ' · custom' : ''}</div></div></div>`;
}
function showPop(el) {
  pop.innerHTML = popHtml(el.dataset.ref); applyFocus(pop); pop.hidden = false;
  const b = el.getBoundingClientRect(), z = zoomNow(), r = { left: b.left / z, top: b.top / z, bottom: b.bottom / z }, w = pop.offsetWidth;
  pop.style.left = Math.max(6, Math.min(innerWidth / z - w - 6, r.left)) + 'px';
  pop.style.top = (r.bottom + 6 + pop.offsetHeight > innerHeight / z ? r.top - pop.offsetHeight - 6 : r.bottom + 6) + 'px';
}
document.addEventListener('mouseover', e => { const el = e.target.closest?.('.ref,.term'); if (el) showPop(el); });
document.addEventListener('mouseout', e => { if (e.target.closest?.('.ref,.term')) pop.hidden = true; });
document.addEventListener('focusin', e => { const el = e.target.closest?.('.ref,.term'); if (el) showPop(el); });
document.addEventListener('focusout', e => { if (e.target.closest?.('.ref,.term')) pop.hidden = true; });
document.addEventListener('click', e => {
  const el = e.target.closest?.('.ref'); if (!el) return;
  e.stopPropagation(); pop.hidden = true;
  const [k, v] = el.dataset.ref.split(':');
  if (k !== 'TRIG') openCase(k.toLowerCase(), v, true);
  else toggleFocus(v);
}, true);
document.addEventListener('click', e => { for (const m of document.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false; });
document.addEventListener('keydown', e => {
  // a case or trigger name is not a button to the browser, so Enter and Space are passed on
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.ref')) { e.preventDefault(); e.target.click(); return; }
  if (e.key !== 'Escape') return;
  const m = document.querySelector('details.menu[open]'); if (!m || !document.querySelector('#modal[hidden]')) return;
  e.preventDefault(); m.open = false; m.querySelector('summary').focus();
});

// ---------- diagrams ----------
// `held` = top, front and right, the way you hold the cube; `3d` may look from another corner to show more
export function diagram(stage, c, alg, size = 84, mode = S.views[stage], rot = 0, slot) {
  if (mode === 'held') return stage === 'oll' ? ollCorner(alg.exec_mask || c.canonical_mask, undefined, size) : stage === 'pll' ? pllCorner(c.view, c.bl, undefined, size) : diagram(stage, c, alg, size, '3d', rot, slot);
  if (stage === 'oll') {
    const m = alg.exec_mask || c.canonical_mask;
    if (mode === '3d' && !rot) return ollCorner(m, alg.best, size);
    return ollSvg(rot ? rotateMask(m, rot) : m, size, mode === '3d' ? '2sided' : '2d');
  }
  if (stage === 'pll') return mode === '3d' ? pllCorner(c.view, c.bl, c.best, size) : topSvg(c.view, c.bl, size, 1);
  const name = slotOf(c, slot), info = c.slots[name];             // the 3D picture only shows the front, so other slots unfold
  return mode === '3d' && name === 'FR' ? f2lCorner(info.view, info.sides, info.best, size) : topSvg(info.view, '      ', size, 3, info.sides);
}
// what you are shown in a quiz or drill: PLL gets a random top-layer turn and colour, like a real solve
export function practiceDiagram(stage, c, alg, size, rot, spin, slot) {
  if (stage === 'oll' && S.views.oll === '3d') { const m = alg.exec_mask || c.canonical_mask; return ollSvg(rotateMask(m, rot), size, '2sided'); }
  if (stage !== 'pll') return diagram(stage, c, alg, size, S.views[stage], stage === 'oll' ? rot : 0, slot);
  const face = turnFace(c.view, c.bl, rot, spin);
  return store.getItem('pllTwo') !== '0' || S.views.pll === '3d' ? viewSvg(face.view, size) : topSvg(face.view, face.bl, size, 1);
}

// ---------- recognition: the words are in pipeline/wording.py, what depends on your alg in pipeline/recognition.py ----------
/** `rows` = [[label, text]] for the panel, `check` = the one thing that settles the case, `land` = the ways it can land. */
export function recognition(stage, c, alg) {
  if (stage === 'f2l') { const r = c.slots[slotOf(c)].recog; return { rows: [['What to look for', r.spot], ['Tell it apart', r.apart], ['How to hold it', r.hold]], spot: r.spot, check: r.apart, land: [], note: '' }; }
  if (stage === 'oll') {
    const r = alg.recog || c.algs[0].recog, twins = r.twins.map(id => { const t = caseOf('oll', id), a = activeAlg('oll', t); return [id, a.exec_mask || t.algs[0].exec_mask]; });
    const when = whenToTurn(alg.exec_mask || c.algs[0].exec_mask, r, twins);
    return { rows: [['The shape', `${r.shape}. ${r.spot}`], ['What to check', r.rule], ['When to turn', when], ['Where your alg starts', r.hold]].filter(x => x[1]),
      spot: r.spot, check: r.rule || r.spot, land: r.land, early: when.startsWith('Turn while'), note: c.note };
  }
  const r = c.recog, k = ['', 'U', 'U2', "U'"].indexOf(alg.pre_auf || ''), at = r.land.find(p => p.r.includes(k));
  return { rows: [['The case', r.spot], ['What to check', r.rule], ['Mix-ups', r.apart],
    ['Where your alg starts', r.land.length === 1 ? 'It looks the same from every side, so start from any of them.' : `With ${at.front} in front and ${at.right} on the right.`]],
    spot: r.spot, check: r.rule, land: r.land, note: '' };
}
/** A case after `r` clockwise turns of the top, seen from the top, front and right. `mark` outlines the telling stickers. */
export function landed(stage, c, alg, r, { size = 112, mark = true, spin = 0 } = {}) {
  if (stage === 'oll') { const m = rotateMask(alg.exec_mask || c.algs[0].exec_mask, r); return ollCorner(m, mark ? { turn: 0, flap: null, mark: telling(m) } : undefined, size); }
  const f = turnFace(c.view, c.bl, r, spin); return pllCorner(f.view, f.bl, undefined, size);
}
/** The ways a case can land, each with the turn that brings it to your alg. Folded away when you can turn while you look. */
export function landings(stage, c, alg, rec = recognition(stage, c, alg)) {
  if (rec.land.length < 2) return '';
  const cap = t => t[0].toUpperCase() + t.slice(1);
  return `<details class="lands"${rec.early ? '' : ' open'}><summary>Every way it can land</summary>
    <p class="muted">You see the top, the front (F) and the right (R). The turn under each picture brings it to your alg.${stage === 'pll' ? ' Green and blue are opposite colours, and so are red and orange. Any other two are neighbours.' : ''}</p>
    <div class="landrow">${rec.land.map(p => `<figure>${landed(stage, c, alg, p.r[0])}<b class="turnword">${turnsTo(p.r, stage === 'pll' ? alg.pre_auf || '' : '').map(turnWord).join(' or ')}</b>
      <figcaption><span>F: ${esc(p.front)}</span><span>R: ${esc(p.right)}</span>${p.also ? `<span class="muted">${esc(cap(p.also))}</span>` : ''}</figcaption></figure>`).join('')}</div></details>`;
}

// ---------- trigger highlight menu ----------
export const legendHtml = () => `<details class="menu" id="trigmenu"><summary>Triggers${S.focus.size ? ` (${S.focus.size})` : ''}</summary><div class="menu-body" style="min-width:340px">
  ${triggers().map(t => `<button class="lchip ${S.focus.has(t.id) ? 'on' : ''}" data-k="${t.id}" style="--kc:${t.color}"><i></i>${esc(t.name)}<code>${esc(t.moves)}</code></button>`).join('')}
  <button data-edit class="ghost">Edit triggers</button></div></details>`;
export function toggleFocus(k) {
  S.focus.has(k) ? S.focus.delete(k) : S.focus.add(k);
  const m = $('#trigmenu');
  if (m) { m.querySelector('summary').textContent = `Triggers${S.focus.size ? ` (${S.focus.size})` : ''}`; m.querySelectorAll('.lchip').forEach(b => b.classList.toggle('on', S.focus.has(b.dataset.k))); }
  applyFocus();
}
