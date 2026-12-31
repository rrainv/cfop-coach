// The rounds of a lesson: a short exercise again and again, a mark for each, what went wrong, and when it is enough.
import { esc, S } from './core.js';
import { triesOf, record, correct, inDays } from './skills.js';
import { stateOf, worstSlip } from './skill-rules.js';

const mark = x => `<i class="${x === undefined ? '' : x ? 'yes' : 'no'}"></i>`;
/** The marks of the last rounds, or of a check. */
export function dots(s) {
  const got = s.isDue ? [...Array(s.checked.ok).fill(1), ...Array(s.checked.bad).fill(0)] : s.last, n = s.isDue ? Math.max(s.check, got.length) : s.of;
  return `<span class="rdots" aria-hidden="true">${Array.from({ length: n }, (_, i) => mark(got[i])).join('')}</span>`;
}
/** Where you stand, in one sentence. */
export function standing(s) {
  if (s.held) return 'You have it. It has held for almost three weeks and does not come back.';
  if (s.isDue) return `It is time to check this. ${s.check === 1 ? '1 round right' : `${s.check} rounds right`} and it rests.`;
  if (s.passed) return `You have it. It comes back ${inDays(s.inDays)}. Practising more changes nothing about that.`;
  if (s.again && !s.last.length) return 'It did not stay. Read the lesson once more, then do the rounds as if it were new.';
  if (!s.last.length) return `You have it when ${s.need} of ${s.of} rounds are right without help.`;
  return `${s.right} of the last ${s.last.length} right. You have it with ${s.need} of ${s.of}.`;
}
/** The same for a list of lessons, in a few words. */
export const inShort = s => s.held ? 'Held' : s.isDue ? 'Check it today' : s.passed ? `Back ${inDays(s.inDays)}` : s.again && !s.last.length ? 'Once more' : s.last.length ? `${s.right} of ${s.last.length} right` : '';

/** `run(host, { n, warm, done, why, next, fresh })` draws one round and calls done({ ok, slip, ms }) once. `slips` as in bld-slips.js,
 *  `learn` goes back to the explanation, `lesson(slip)` names another lesson that explains a slip, as [title, go], `after` is [words, go]. */
export function mountRounds(el, { event, skill, bar, run, slips = {}, warmUp = false, learn, lesson, after, stuck }) {
  const gen = S.gen, live = () => gen === S.gen && el.isConnected, now = () => stateOf(triesOf(event, skill), bar);
  let n = triesOf(event, skill).length, warm = warmUp && !n, last = null, asked = 0, rest = '', open = null;
  el.innerHTML = '<div class="rhead"><div data-dots></div><p data-standing aria-live="polite"></p></div><div data-note></div><div class="round" data-round></div>';
  const q = s => el.querySelector(s);
  const head = () => { const s = now(); q('[data-dots]').innerHTML = warm ? '' : dots(s); q('[data-standing]').textContent = warm ? 'First a small one to warm up. It does not count.' : standing(s); };
  const note = html => { q('[data-note]').innerHTML = html ? `<div class="rnote">${html}</div>` : ''; };
  const wire = () => {
    const box = q('[data-note]'), on = (s, f) => { const b = box.querySelector(s); if (b) b.onclick = f; };
    on('[data-learn]', () => learn?.()); on('[data-stuck]', () => stuck()); on('[data-after]', () => after[1]()); on('[data-other]', () => lesson(last.slip, last.kind)[1]());
  };
  const explain = () => {
    const x = slips[last.slip]; if (!x) return '';
    const again = worstSlip(triesOf(event, skill)), often = again && again[0] === last.slip && again[1] > 2, other = often && lesson?.(last.slip, last.kind);
    return `<p><b>${esc(x.what)}</b> ${esc(x.fix)}</p>${often ? `<p class="muted">That was it ${again[1]} times lately.</p><p class="row">${other ? `<button data-other>${esc(other[0])}</button>` : learn ? '<button data-learn>Read the explanation again</button>' : ''}</p>` : ''}`;
  };
  const finish = async res => {
    if (!live()) return;
    if (warm) { warm = false; head(); return note('<p>That was the warm-up. From now on the rounds count.</p>'); }
    const was = now(); n++;
    const saving = record(event, skill, res); last = triesOf(event, skill).at(-1); last.kind = res.kind; open = null;
    const s = now(); head();
    rest = '';
    if (s.passed && !was.passed) note(`<p><b>You have it.</b> It comes back tomorrow, then after 4 and after 14 days, to see that it stays.</p>${after ? `<p class="row"><button class="primary" data-after>${esc(after[0])}</button></p>` : ''}`);
    else if (was.isDue && !s.isDue && s.passed) note(res.ok ? `<p><b>It stayed.</b> ${s.held ? 'That was the last check.' : `The next one is ${inDays(s.inDays)}.`}</p>${after ? `<p class="row"><button class="primary" data-after>${esc(after[0])}</button></p>` : ''}` : explain() + (rest = '<p>It comes back tomorrow.</p>'));
    else if (s.again && !was.again) note(explain() + (rest = '<p>It was wrong at two checks in a row, so take it as new.</p><p class="row"><button data-learn>Read the explanation again</button></p>'));
    else note(res.ok ? '' : explain() + (rest = stuck && !s.passed && n > 9 && s.right < s.need - 1 ? `<p>${n} rounds, and it does not stay right yet. More of the same will not help. Find out what is behind it.</p><p class="row"><button data-stuck>Stuck?</button></p>` : ''));
    wire(); await saving;
  };
  const why = slip => { if (!last || last.ok || !live()) return; correct(last, slip); note(explain() + rest); wire(); };
  const go = () => {
    if (!live()) return;
    const mine = ++asked, host = document.createElement('div'); let over = false;
    open = null; if (n) note(''); head(); q('[data-round]').replaceChildren(host);
    run(host, { n, warm, fresh: 'Next round', next: go, trouble: (slip, kind) => { if (mine === asked && !warm && !over) open = { ok: false, slip, kind }; }, why: slip => { if (mine === asked) why(slip); }, done: res => { if (over || mine !== asked) return; over = true; finish(res); } });
  };
  // a round that went wrong and was then left counts too
  S.scope.signal.addEventListener('abort', () => { if (open) { record(event, skill, open); open = null; } }, { once: true });
  go();
}
