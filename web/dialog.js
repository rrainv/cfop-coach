// In-app replacement for prompt/confirm/alert (the built-in ones show "127.0.0.1 says").
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Resolves to the chosen action's value (the typed text for {input}), or null when dismissed. */
export function ask({ title, body = '', input, actions = [{ label: 'OK', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>${body ? `<div class="muted">${body}</div>` : ''}
      ${input !== undefined ? `<input class="answer" value="${esc(input)}" aria-label="${esc(title)}">` : ''}
      <div class="row">${actions.map((a, i) => `<button type="button" class="${a.kind || ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></form>`;
    document.body.append(d);
    const done = v => { d.close(); d.remove(); resolve(v); };
    const pick = a => done(a.value === null ? null : input !== undefined ? d.querySelector('.answer').value.trim() || null : a.value);
    d.onclick = e => { if (e.target === d) return done(null); const i = e.target.dataset.i; if (i !== undefined) pick(actions[i]); };
    d.oncancel = e => { e.preventDefault(); done(null); };
    // Enter must never delete or penalise: without a text box it goes to the harmless button
    const safe = Math.max(0, actions.findIndex(a => a.kind === 'primary'), actions.findIndex(a => a.value === null));
    d.querySelector('form').onsubmit = e => { e.preventDefault(); pick(actions[input !== undefined ? 0 : safe]); };
    d.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); pick(actions[0]); } };
    d.showModal();
    (d.querySelector('.answer') || d.querySelector(`[data-i="${safe}"]`))?.focus();
  });
}
/** Is any dialog on top of the page? Page shortcuts stay quiet while one is. */
export const blocked = () => !!document.querySelector('dialog[open], .modal:not([hidden])');
