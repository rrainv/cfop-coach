// Your own scrambles: paste one or a list, and the timer runs through them in order.
import { S, esc, post, toast } from './core.js';
import { ask } from './dialog.js';

const lists = () => (S.ownScrambles ||= {});
export const pill = (at, total) => `<span class="pill">your scramble ${at} of ${total}, ${total - at} left after this</span> <button class="ghost sm" data-own-stop>Stop using my scrambles</button>`;

/** Put a new list in. `given` is the one on screen that has no time yet. */
export const useList = (event, list) => { lists()[event] = { list, next: 0, given: null }; };
export const dropList = event => { delete lists()[event]; };
export const inUse = event => !!lists()[event];

/** The page is drawn again: the scramble that was on screen is shown again, not skipped. */
export function rewind(event) { const o = lists()[event]; if (o && o.given !== null) o.next = o.given; }

export function takeOwn(event) {
  const o = lists()[event];
  if (!o) return null;
  if (o.next >= o.list.length) { dropList(event); toast('Your scrambles are used up'); return null; }
  o.given = o.next++;
  return { scramble: o.list[o.given], extra: { own: true }, html: pill(o.next, o.list.length) };
}

/** Asks for the text, has the simulator read every line and starts using the list. True when it did. */
export async function askOwn(event, text = '', problems = []) {
  const answer = ask({ title: 'Your scrambles', body: `<p>One scramble on a line. A Megaminx scramble may run over seven lines, with an empty line between two.</p>
      <textarea rows="10" maxlength="100000" style="width:100%;font-family:var(--mono)" aria-label="Your scrambles">${esc(text)}</textarea>
      ${problems.length ? `<div class="bad">${problems.slice(0, 8).map(p => `<div>Line ${p.line}: ${esc(p.why)}</div>`).join('')}${problems.length > 8 ? `<div>and ${problems.length - 8} more lines</div>` : ''}</div>` : ''}`,
    actions: [{ label: 'Use them', value: true }, { label: 'Cancel', value: null, kind: 'primary' }] });
  const box = document.querySelector('dialog.ask textarea'); box?.focus();
  if (!await answer) return false;
  const typed = box.value;
  if (!typed.trim()) return false;
  let r;
  try { r = await post('/api/own-scrambles/check', { event, text: typed }); }
  catch (e) { toast(e.message); return false; }
  if (r.errors.length) return askOwn(event, typed, r.errors);
  useList(event, r.scrambles);
  return true;
}
