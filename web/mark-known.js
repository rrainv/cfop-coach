// "Mark what you know": whole sets, shapes or single pictures of OLL and PLL ticked in one go, without touching your plan.
import { $, api, post, S, head, toast } from './core.js';
import { ask } from './dialog.js';
import { mountPicker, knownNow } from './picker.js';
import { switchTab } from './app.js';

/** What a save would change: {add: [...], drop: [...]}. */
export const changeOf = (was, now) => ({ add: [...now].filter(k => !was.has(k)), drop: [...was].filter(k => !now.has(k)) });
const many = n => `${n} ${n === 1 ? 'case' : 'cases'}`;

export async function renderMarkKnown(from = 'oll') {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Mark what you know')}</div>`;
  const { presets } = await api('/api/welcome'); if (gen !== S.gen) return;
  const was = knownNow(), known = new Set(was), back = () => switchTab(from);
  $('#view').innerHTML = `<div class="page">${head('Mark what you know', '<button class="ghost" id="mkback">Back</button><button class="primary" id="mksave">Save</button>')}
    <p>Only what you can do without looking it up. Tap a set to tick all of it, then untick what is missing.</p>
    <p class="muted">Cases you mark come back in your reviews now and then, so that they stay. Your plan skips them.</p>
    <p class="muted" id="mksay" aria-live="polite">Nothing changed yet.</p><div id="mkhost"></div></div>`;
  const say = () => { const { add, drop } = changeOf(was, known); $('#mksay').textContent = [add.length && `${many(add.length)} to mark as known.`, drop.length && `${many(drop.length)} no longer known.`].filter(Boolean).join(' ') || 'Nothing changed yet.'; $('#mksave').disabled = !add.length && !drop.length; };
  mountPicker($('#mkhost'), presets, known, say, { keep: true }); say();          // what you marked before and were not asked about stays
  $('#mkback').onclick = back;
  $('#mksave').onclick = async () => {
    const { add, drop } = changeOf(was, known); $('#mksave').disabled = true;
    try {
      if (drop.length && !await ask({ title: `${drop.length} known ${drop.length === 1 ? 'case becomes' : 'cases become'} unseen`, body: 'Your times are kept, but the dates for repeating are cleared.', actions: [{ label: 'Continue', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] })) return say();
      await post('/api/known', { add, drop });
      const [user, plan] = await Promise.all([api('/api/state'), api('/api/plan')]); S.user = user; S.plan = plan;
      toast('Saved'); if (gen === S.gen) back();
    } catch (e) { toast(e.message); if (gen === S.gen) say(); }
  };
}
