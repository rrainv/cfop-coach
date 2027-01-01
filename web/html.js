// The one helper that modules without a page need (core.js expects a document).
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** The first `n` letters of a text. An emoji is never cut in half, as slice would do. */
export const cut = (s, n) => [...String(s)].slice(0, n).join('');
