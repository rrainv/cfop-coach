// Report a problem or suggest something, by the user's own email. The app sends nothing itself.
import { $, esc, api, S } from './core.js';
import { connected, request } from './net.js';

const own = { method: 'POST', headers: { 'content-type': 'application/json', 'x-cfop': '1' } };
const send = (path, body) => api('/api/report' + path, { ...own, body: JSON.stringify(body) });
const ADDRESS = 'htdglr4x1@mozmail.com';                               // the same as in app/report_api.py: for when the server cannot answer
const draft = { kind: 'bug', text: '', details: true };               // what was typed stays when the window is closed

/** The report as it is copied and mailed. The window shows the part after the message word for word. */
export const details = (info, page, kind) => [`Cubing Atlas ${info.version}, ${info.system}`,
  ...kind === 'bug' ? [`Page: ${page}`, '', info.log ? `Latest errors:\n${info.log}` : 'No errors were noted.'] : []].join('\n');
export const reportText = (d, info, page) => [d.text.trim(), ...d.details ? ['---', details(info, page, d.kind)] : []].join('\n\n');

// ---------- errors in the page ----------
const seen = new Map();                                                // what was noted, and when
/** Whether an error is worth a line: not a refusal of the server, which notes its own errors, not one while the server
 *  is gone, and the same one only once a minute, so that a page that fails in a loop does not flood the log. */
export function worth(e, now = Date.now()) {
  if (!e || e.name === 'AbortError' || e.status || !connected()) return false;
  const key = String(e.stack || e.message || e).slice(0, 300);
  for (const [k, t] of seen) if (now - t > 60e3) seen.delete(k);
  if (seen.has(key) || seen.size >= 20) return false;
  seen.set(key, now); return true;
}
function note(where, e) {
  if (!worth(e)) return;
  request('/api/report/error', { ...own, body: JSON.stringify({ where: `${where} ${pageNow()}`, text: String(e.stack || e.message || e) }) }).catch(() => {});
}
const pageNow = () => [S.tab, S.sub].filter(x => typeof x === 'string' && x).join(' / ');
export function watchErrors() {
  addEventListener('error', e => note('error', e.error || e.message));
  addEventListener('unhandledrejection', e => note('promise', e.reason));
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export async function openReport(kind) {
  if (document.querySelector('dialog.report')) return;
  if (kind) draft.kind = kind;
  const page = pageNow();
  let info; try { info = await api('/api/report'); } catch (e) { info = { address: ADDRESS, version: '(version unknown)', system: 'system unknown', log: `The log could not be read: ${e.message}` }; }
  if (document.querySelector('dialog.report')) return;
  const d = document.createElement('dialog'); d.className = 'ask report'; d.setAttribute('aria-labelledby', 'rtitle');
  d.innerHTML = `<h3 id="rtitle">Report a problem or suggest something</h3>
    <div class="seg" data-kind>${[['bug', 'Something is wrong'], ['idea', 'Idea or request']].map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div>
    <label class="fl" for="rtext"></label><textarea id="rtext" rows="6" maxlength="8000">${esc(draft.text)}</textarea>
    <label class="rcheck"><input type="checkbox" id="rdet" ${draft.details ? 'checked' : ''}> <span></span></label>
    <details><summary>Show what is added</summary><pre tabindex="0"></pre></details>
    <p class="muted">Nothing is sent from here. Your mail program opens with the report, and you press Send there. Or copy the report and mail it to <b class="raddr">${esc(info.address)}</b> yourself.</p>
    <p class="rsay" role="status"></p>
    <div class="row"><button type="button" class="ghost" data-do="close">Close</button><button type="button" data-do="address">Copy address</button><button type="button" data-do="copy">Copy report</button><button type="button" class="primary" data-do="mail">Open in mail program</button></div>`;
  document.body.append(d);
  const text = $('#rtext', d), say = m => { $('.rsay', d).textContent = m; };
  const draw = () => {
    const bug = draft.kind === 'bug';
    d.querySelectorAll('[data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === draft.kind); b.setAttribute('aria-pressed', String(b.dataset.v === draft.kind)); });
    $('.fl', d).textContent = bug ? 'What did you do, and what happened?' : 'What would you like the app to do?';
    $('.rcheck span', d).textContent = bug ? 'Add the versions, the page and the latest errors' : 'Add the version of the app and of Windows';
    $('pre', d).textContent = details(info, page, draft.kind); $('details', d).hidden = !draft.details;
  };
  const close = () => { d.close(); d.remove(); };
  const ready = () => { if (draft.text.trim()) return true; say('Write a few words first.'); text.focus(); return false; };
  text.oninput = () => { draft.text = text.value; say(''); };
  $('#rdet', d).onchange = e => { draft.details = e.target.checked; draw(); };
  d.oncancel = e => { e.preventDefault(); close(); };
  // a click beside the window closes it, but not one on its edge or a selection dragged out of the text
  const outside = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  let from = false; d.onpointerdown = e => { from = outside(e); };
  d.onclick = async e => {
    if (from && outside(e)) return close();
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { draft.kind = b.dataset.v; return draw(); }
    if (b.dataset.do === 'close') return close();
    if (b.dataset.do === 'address') return say(await copy(info.address) ? 'Address copied.' : 'Could not copy. Select the address above instead.');
    if (!ready()) return;
    const all = reportText(draft, info, page), copied = await copy(all);
    if (b.dataset.do === 'copy') return say(copied ? 'Report copied. Paste it into an email to the address above.' : 'Could not copy the report.');
    try {
      const { whole } = await send('/mail', { kind: draft.kind, text: all, message: draft.text.trim(), copied });
      say(whole ? `Your mail program should open now.${copied ? ' The report is copied too, in case it does not.' : ''}`
        : copied ? 'The report is too long to hand over whole, so it is copied. Paste it into the email with Ctrl+V.' : 'The report is too long to hand over and could not be copied. The email has only your message.');
    } catch (err) { say(copied ? 'No mail program opened. The report is copied: paste it into an email to the address above.' : err.message); }
  };
  draw(); d.showModal(); text.focus();
}
