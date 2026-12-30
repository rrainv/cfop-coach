// The parts of a case panel under the picture, one at a time. What you chose stays while you step from case to case.
import { $, S } from './core.js';
import { slide } from './motion.js';

/** `parts`: [[id, name, html]]; a part with no html is left out. `first` is open when the panel opens. */
export function caseTabs(parts, first) {
  const all = parts.filter(p => p[2].trim());
  if ($('#modal').hidden) S.caseTab = '';                      // a panel that opens begins where it is most useful
  S.caseTab ||= first;
  const at = all.some(p => p[0] === S.caseTab) ? S.caseTab : all.some(p => p[0] === first) ? first : all[0]?.[0];
  if (all.length < 2) return all.map(p => `<section class="cpart">${p[2]}</section>`).join('');
  return `<div class="seg ctabs" role="tablist" aria-label="About this case">${all.map(([id, name]) => `<button role="tab" id="ctab-${id}" aria-controls="cpart-${id}" aria-selected="${id === at}" tabindex="${id === at ? 0 : -1}" class="${id === at ? 'on' : ''}" data-ctab="${id}">${name}</button>`).join('')}</div>
    ${all.map(([id, , html]) => `<section class="cpart" role="tabpanel" id="cpart-${id}" aria-labelledby="ctab-${id}" ${id === at ? '' : 'hidden'}>${html}</section>`).join('')}`;
}
/** Opens one part. */
export function showPart(id, box = $('#modal .modal-box')) {
  const tabs = [...box.querySelectorAll('[data-ctab]')], from = tabs.findIndex(b => b.classList.contains('on')), to = tabs.findIndex(b => b.dataset.ctab === id);
  if (to < 0 || from === to) return;
  S.caseTab = id;
  tabs.forEach((b, i) => { b.classList.toggle('on', i === to); b.setAttribute('aria-selected', String(i === to)); b.tabIndex = i === to ? 0 : -1; });
  box.querySelectorAll('.cpart').forEach(p => { p.hidden = p.id !== `cpart-${id}`; });
  slide([$(`#cpart-${id}`, box)], Math.sign(to - from));
}
export function wireTabs(box) {
  const row = box.querySelector('.ctabs'); if (!row) return;
  row.onclick = e => { const b = e.target.closest?.('[data-ctab]'); if (b) showPart(b.dataset.ctab, box); };
  // the arrow keys move between the parts here, not between the cases
  row.onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const tabs = [...row.querySelectorAll('[data-ctab]')], next = tabs[(tabs.indexOf(document.activeElement) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    e.preventDefault(); e.stopPropagation(); showPart(next.dataset.ctab, box); next.focus();
  };
}
/** The first sentence of a clue: enough to know the case by. */
export const firstOf = text => String(text || '').match(/^.*?[.!?](?=\s[A-Z]|$)/s)?.[0] || String(text || '');
