// In-app replacement for prompt/confirm/alert (the built-in ones show "127.0.0.1 says").
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Resolves to the chosen action's value (the typed text for {input}), or null when dismissed. `phrase` has to be typed
 *  before the first action works; `check` is a [text, ticked] box, and the answer is then { checked }. */
export function ask({ title, body = '', input, phrase, check, actions = [{ label: 'OK', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>${body ? `<div class="muted">${body}</div>` : ''}
      ${input !== undefined ? `<input class="answer" value="${esc(input)}" aria-label="${esc(title)}">` : ''}
      ${check ? `<label class="askcheck"><input type="checkbox" data-check ${check[1] ? 'checked' : ''}> ${esc(check[0])}</label>` : ''}
      ${phrase ? `<label class="askphrase"><span>Type <b>${esc(phrase)}</b> to go on</span><input data-phrase autocomplete="off" spellcheck="false"></label>` : ''}
      <div class="row">${actions.map((a, i) => `<button type="button" class="${a.kind || ''}" data-i="${i}" ${phrase && !i ? 'disabled' : ''}>${esc(a.label)}</button>`).join('')}</div></form>`;
    document.body.append(d);
    const done = v => { d.close(); d.remove(); resolve(v); };
    const ready = () => !phrase || d.querySelector('[data-phrase]').value.trim().toUpperCase() === phrase;
    if (phrase) d.querySelector('[data-phrase]').oninput = () => { d.querySelector('[data-i="0"]').disabled = !ready(); };
    const pick = a => { if (a !== actions[0] || ready()) choose(a); };
    const choose = a => done(a.value === null ? null : check ? { checked: d.querySelector('[data-check]').checked } : input !== undefined ? d.querySelector('.answer').value.trim() || null : a.value);
    d.onclick = e => { if (e.target === d) return done(null); const i = e.target.dataset.i; if (i !== undefined) pick(actions[i]); };
    d.oncancel = e => { e.preventDefault(); done(null); };
    // Enter must never delete or penalise: without a text box it goes to the harmless button
    const safe = Math.max(0, actions.findIndex(a => a.kind === 'primary'), actions.findIndex(a => a.value === null));
    d.querySelector('form').onsubmit = e => { e.preventDefault(); pick(actions[input !== undefined ? 0 : safe]); };
    d.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); if (!phrase) pick(actions[0]); } };
    d.showModal();
    (d.querySelector('.answer, [data-phrase]') || d.querySelector(`[data-i="${safe}"]`))?.focus();
  });
}
/** Is any dialog on top of the page? Page shortcuts stay quiet while one is. */
export const blocked = () => !!document.querySelector('dialog[open], .modal:not([hidden]), .timer.arranging');

// How you got to where you are: with the keyboard or with the mouse. A clicked button keeps the focus, and the next Space is still meant for the drill.
let byKeys = false, tabbed = false;
globalThis.addEventListener?.('pointerdown', () => { byKeys = tabbed = false; }, true);
globalThis.addEventListener?.('keydown', e => { byKeys = true; if (e.key === 'Tab') tabbed = true; }, true);
export const keyed = () => byKeys;
/** Space or Enter on a button you went to with Tab: they press it and do nothing else. */
export const pressesButton = e => tabbed && (e.key === ' ' || e.key === 'Enter') && !!e.target.closest?.('button,summary,a[href]');
