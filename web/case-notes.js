// Your own notes on a case, and on one alg of a case. A panel only writes notesHtml(); the clicks are handled here for every panel.
import { esc, put, toast } from './core.js';
import { request } from './net.js';

const kept = new Map(), key = (stage, id, alg = '') => JSON.stringify([stage, String(id), alg.trim()]);
export async function loadNotes() {
  try { const all = await request('/api/notes').then(r => r.json()); kept.clear(); all.forEach(n => kept.set(key(n.stage, n.case_id, n.alg), n.text)); } catch { }
}
export const noteOf = (stage, id, alg = '') => kept.get(key(stage, id, alg)) || '';
/** Everything you wrote about a case and its algs, for the search of a library. */
export const allNotes = (stage, id) => { const mine = JSON.stringify([stage, String(id)]).slice(0, -1) + ','; return [...kept].filter(([k]) => k.startsWith(mine)).map(x => x[1]).join(' ').toLowerCase(); };
export async function saveNote(stage, id, alg, text) {
  const got = await put('/api/notes', { stage, case_id: String(id), alg, text });
  got.text ? kept.set(key(stage, id, alg), got.text) : kept.delete(key(stage, id, alg));
  return got.text;
}
/** The notes as plain lines, for a drill: nothing to click. */
export const noteLines = (stage, id, alg) => ['', alg].map(a => noteOf(stage, id, a)).filter(Boolean).map(x => `<p class="cnote" data-raw>${esc(x)}</p>`).join('');

const NAME = { case: ['Your note', 'Add a note', 'A note on this case'], alg: ['Your note on this alg', 'Note on this alg', 'A note on this alg'] };
const KEEPS = ['oll', 'pll', 'f2l', 'sets', 'oh', 'two', 'four', 'five', 'six', 'seven', 'pyra', 'skewb', 'mega', 'sq', 'fto'];      // the cases that can be in a set of your own
const inside = (stage, id, alg, which) => {
  const k = w => `data-note="${w}"`, text = w => noteOf(stage, id, w === 'alg' ? alg : '');
  const have = which.filter(text), none = which.filter(w => !text(w)), toSet = which.includes('case') && KEEPS.includes(stage);
  return `${have.map(w => `<div class="cnote"><span class="muted">${NAME[w][0]}</span><p data-raw>${esc(text(w))}</p><button class="ghost sm" ${k(w)} aria-label="Change: ${NAME[w][2]}">Change</button></div>`).join('')}
    ${none.length || toSet ? `<div class="row nadd">${none.map(w => `<button class="ghost sm" ${k(w)}>${NAME[w][1]}</button>`).join('')}${toSet ? '<button class="ghost sm" data-toset>Add to a set</button>' : ''}</div>` : ''}`;
};
/** `which`: 'case', 'alg' or both. */
export const notesHtml = (stage, id, alg = '', which = ['case', 'alg']) => `<div class="cnotes" data-notes="${esc(JSON.stringify([stage, String(id), alg, which]))}">${inside(stage, id, alg, which)}</div>`;

const again = (box, focus) => { const [stage, id, alg, which] = JSON.parse(box.dataset.notes); box.innerHTML = inside(stage, id, alg, which); if (focus) box.querySelector(`[data-note="${focus}"]`)?.focus({ preventScroll: true }); };
const refresh = but => document.querySelectorAll('[data-notes]').forEach(x => { if (x !== but && !x.querySelector('textarea')) again(x); });
function edit(box, w) {
  const [stage, id, alg] = JSON.parse(box.dataset.notes), a = w === 'alg' ? alg : '', was = noteOf(stage, id, a);
  box.innerHTML = `<label class="muted">${NAME[w][2]}${w === 'alg' ? ` <span class="alg">${esc(alg)}</span>` : ''}<textarea maxlength="500" rows="3" placeholder="${w === 'alg' ? 'For example: regrip before the last trigger' : 'For example: fish swims away, then two triggers'}">${esc(was)}</textarea></label>
    <div class="row"><button class="primary sm" data-nsave>Save note</button><button class="ghost sm" data-nstop>Cancel</button><span class="muted">Leave it empty to remove the note.</span></div>`;
  const field = box.querySelector('textarea'), stop = () => { watch.disconnect(); again(box, w); };
  // the next case, another page or a closed panel: what you wrote is kept
  const watch = new MutationObserver(() => {
    if (field.isConnected && !field.closest('dialog:not([open]),[hidden]')) return;
    watch.disconnect(); const text = field.value.trim(); if (!text || text === was) return;
    saveNote(stage, id, a, text).then(() => { toast('Note saved'); refresh(); }).catch(err => toast(`That was not saved: ${err.message}`));
  });
  watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  field.focus(); field.setSelectionRange(field.value.length, field.value.length);
  const save = async e => {
    const b = box.querySelector('[data-nsave]'); if (b.disabled) return; b.disabled = true;
    try {
      const text = await saveNote(stage, id, a, field.value);
      toast(text ? 'Note saved' : was ? 'Note removed' : 'Nothing to save');
      stop();                                                              // the same note can stand in a second place of the panel
      refresh(box);
    } catch (err) { b.disabled = false; toast(`That was not saved: ${err.message}`); }
  };
  box.querySelector('[data-nsave]').onclick = save; box.querySelector('[data-nstop]').onclick = stop;
  field.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); }                          // closes the note, not the panel
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
  };
}
if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = e.target.closest?.('[data-note]'), box = b?.closest('[data-notes]'); if (box) edit(box, b.dataset.note);
  const s = e.target.closest?.('[data-toset]'); if (s) { const [stage, id] = JSON.parse(s.closest('[data-notes]').dataset.notes); import('./own-sets.js').then(m => m.addTo(stage, id)).catch(err => toast(err.message)); } });
