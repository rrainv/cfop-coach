// "Compare two sessions" on Statistics, for two cubes: the median of each and whether the difference could be chance.
import { S, api, esc } from './core.js';
import { fmt } from './clock-text.js';
import { compare, FEWEST } from './forecast-rules.js';

let turn = 0;
export async function mountCompare(el, event) {
  const mine = ++turn, gen = S.gen, late = () => mine !== turn || gen !== S.gen || !el.isConnected;
  if (el.dataset.event !== event) { el.style.visibility = 'hidden'; el.dataset.event = event; }
  const names = event === 'mbld' || event === 'fmc' ? [] : (await api('/api/sessions?' + new URLSearchParams({ event }))).sessions.filter(s => s.count >= FEWEST).map(s => s.name);
  if (late()) return;
  el.style.visibility = '';
  if (names.length < 2) { el.innerHTML = ''; return; }
  let picked = S.compare?.[event]?.filter(n => names.includes(n));
  if (picked?.length !== 2) picked = names.slice(0, 2);
  const options = chosen => names.map(n => `<option data-raw value="${esc(n)}" ${n === chosen ? 'selected' : ''}>${esc(n)}</option>`).join('');
  el.innerHTML = `<h3>Compare two sessions</h3><p class="muted">Use one session for each cube to see which one you are faster with.</p>
    <div class="filters"><label>Session 1 <select data-side="0" class="cmppick">${options(picked[0])}</select></label><label>Session 2 <select data-side="1" class="cmppick">${options(picked[1])}</select></label></div>
    <div class="panel cmpbox" data-out aria-live="polite"></div>`;
  let asked = 0;
  const show = async () => {
    const want = ++asked, out = el.querySelector('[data-out]');
    S.compare = { ...S.compare, [event]: [...picked] };
    if (picked[0] === picked[1]) { out.innerHTML = '<p class="muted">Pick two different sessions.</p>'; return; }
    const both = await Promise.all(picked.map(session => api('/api/solves/series?' + new URLSearchParams({ event, session })))).catch(() => null);
    if (want !== asked || late()) return;
    if (!both) { out.innerHTML = '<p class="muted">That did not work. Try again.</p>'; return; }
    const r = compare(both[0].times, both[1].times);
    if (!r) { out.innerHTML = '<p class="muted">Each session needs 5 solves or more that are not DNF.</p>'; return; }
    const line = (x, i) => `<p><b data-raw>${esc(picked[i])}</b>: median <b>${fmt(x.median)}</b> over ${x.n} solves.</p>`, faster = r.difference > 0 ? 1 : 0;
    out.innerHTML = line(r.a, 0) + line(r.b, 1)
      + (Math.abs(r.difference) < 5 ? '<p>The medians are the same.</p>' : `<p><b data-raw>${esc(picked[faster])}</b> is faster by <b>${fmt(Math.abs(r.difference))}</b>.</p>`)
      + `<p class="muted">${r.clear ? 'The difference is clear: it is unlikely to be chance.' : 'The difference could be chance. More solves in both may settle it.'}</p>`;
  };
  el.querySelectorAll('[data-side]').forEach(s => { s.onchange = () => { picked[+s.dataset.side] = s.value; show(); }; });
  show();
}
