// "How a sitting goes" on Statistics: whether your first solves are slower, and whether you get slower late.
import { $, S, api } from './core.js';
import { switchTab } from './app.js';
import { FIRST, LATE, SITTINGS, look } from './sitting-rules.js';

const percent = p => `${Math.max(1, Math.round(Math.abs(p) * 100))}%`, seconds = ms => `${(Math.abs(ms) / 1000).toFixed(Math.abs(ms) < 1000 ? 2 : 1)} s`;
const few = (x, n) => `<p>Not enough to tell yet: it needs ${SITTINGS} sittings with ${n} solves or more, you have ${x.have}.</p>`;
function starts(x) {
  if (x.part === undefined) return few(x, 15);
  if (!x.clear) return `<p>Your first ${FIRST} solves are not clearly slower or faster than the ones after them.</p>`;
  return x.part > 0 ? `<p>Your first ${FIRST} solves are usually ${percent(x.part)} slower than the ones after them, about ${seconds(x.ms)}.</p><p class="muted">${FIRST} warm-up solves keep them out of your averages.</p>`
    : `<p>Your first ${FIRST} solves are usually ${percent(x.part)} faster than the ones after them, about ${seconds(x.ms)}.</p>`;
}
function ends(x) {
  if (x.part === undefined) return few(x, 65);
  if (!x.clear) return `<p>After ${LATE} solves you are not clearly slower or faster than before.</p>`;
  return x.part > 0 ? `<p>After ${LATE} solves you are usually ${percent(x.part)} slower than before, about ${seconds(x.ms)}.</p><p class="muted">That is a good moment for a break, or for something other than solves.</p>`
    : `<p>After ${LATE} solves you are usually ${percent(x.part)} faster than before, about ${seconds(x.ms)}.</p>`;
}
/** One bar for each stretch of a sitting: up is slower than your usual, down is faster. */
function picture(parts) {
  if (parts.length < 2) return '';
  const W = 520, H = 170, mid = 70, top = Math.max(.05, ...parts.map(p => Math.abs(p.part))), w = W / parts.length, high = p => Math.abs(p) / top * 46;
  const bar = (p, i) => { const h = Math.max(1, high(p.part)), x = i * w + w * .22, up = p.part > 0, r = Math.round(p.part * 100);
    return `<rect x="${x.toFixed(1)}" y="${(up ? mid - h : mid).toFixed(1)}" width="${(w * .56).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="var(--${up ? 'warn' : 'ok'})"/>
      <text x="${(x + w * .28).toFixed(1)}" y="${(up ? mid - h - 6 : mid + h + 14).toFixed(1)}" text-anchor="middle">${r > 0 ? '+' : ''}${r}%</text><text class="axis" x="${(x + w * .28).toFixed(1)}" y="${H - 6}" text-anchor="middle">${p.from}-${p.to}</text>`; };
  return `<svg class="sitpic" viewBox="0 0 ${W} ${H}" role="img" aria-label="How far each part of a sitting is from your usual time"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="var(--line)"/>${parts.map(bar).join('')}</svg>
    <p class="muted">Each bar is a stretch of solves. Up is slower than your usual time in that sitting, down is faster.</p>`;
}

let turn = 0;
export async function mountSittings(el, event) {
  const mine = ++turn, gen = S.gen;
  if (el.dataset.event !== event) { el.style.visibility = 'hidden'; el.dataset.event = event; }
  if (event === 'mbld' || event === 'fmc') { el.innerHTML = ''; return; }
  const { sittings } = await api('/api/solve-list/sittings?' + new URLSearchParams({ event }));
  if (mine !== turn || gen !== S.gen || !el.isConnected) return;
  el.style.visibility = '';
  const r = look(sittings), slow = r.start.clear && r.start.part > 0;
  el.innerHTML = `<h3>How a sitting goes</h3><div class="panel sitbox"><div class="sitsays"><div><h4>At the start</h4>${starts(r.start)}${slow ? '<button id="sitwarm">Warm up now</button>' : ''}</div><div><h4>Later on</h4>${ends(r.late)}</div></div>${picture(r.parts)}
    <p class="muted">From your solves of the last year. Half an hour without a solve ends a sitting.</p></div>`;
  $('#sitwarm')?.addEventListener('click', () => { S.warm = { ...S.warm, [event]: true }; switchTab('timer', event); });
}
