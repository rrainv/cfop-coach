// "Pick up the thread" for the other events: the puzzle in the middle of an alg you use. Which move comes next?
import { likeOf } from './own-goals.js';
import { esc, S } from './core.js';
import { comeback } from './case-choice.js';
import { choose } from './event-drill.js';
import { askIn, stopsIn } from './thread-rules.js';
import { applyFocus } from './cases.js';

const EXTRA = { mega: ['keep', 'top', 'last'], fto: ['whole'], pyra: ['flip', 'vleft', 'vfront', 'vright', 'vtop'] };          // large sets for later: not asked before you start one

const KNOWN = ['learning', 'shaky', 'comfortable', 'mastered'];
/** `p`: as in event-lib.js; `p.midway`: what its player needs besides for a puzzle that stands still. */
export function threadDrill(el, p) {
  const D = p.data, gen = S.gen, all = (p.only || D.cases).filter(c => stopsIn(D.active(c).alg).length), known = all.filter(c => KNOWN.includes(D.state(c.id).status)), pool = p.only ? all : known.length ? known : all.filter(c => !EXTRA[p.event]?.includes(c.set));
  const turn = comeback(); let last = p.last || null;
  const next = () => {
    if (gen !== S.gen) return;
    const c = last = turn.next(pool, last), a = D.active(c), q = askIn(p.event, a.alg), setup = `${c.setup} ${a.turn || ''}`.trim();
    if (!q) return next();
    p.chose?.(c);
    el.innerHTML = `<p>${p.only ? 'The puzzle is in the middle of this alg.' : 'The puzzle is in the middle of an alg you use.'} Which move comes next?</p><p class="muted">${p.only ? '' : known.length ? `${known.length} ${known.length === 1 ? 'case' : 'cases'} you know or are learning` : 'You have not started any of these cases, so all of them are asked' + (EXTRA[p.event] ? ', without the extra sets' : '')}</p>
      <h3>${esc(p.full?.(c) || c.name)}</h3><div class="thpic" data-pic></div><p class="thmoves alg" data-moves style="visibility:hidden">${q.moves.map(t => `<b>${esc(t)}</b>`).join(' ')}</p><div class="rate quiz still" data-ans></div><div data-out aria-live="polite"></div>`;
    p.player(el.querySelector('[data-pic]'), { setup: `${setup} ${q.moves.slice(0, q.at).join(' ')}`, alg: '', size: 230, bare: true, step: likeOf(c), ...p.midway?.(c) });
    choose(el.querySelector('[data-ans]'), q.options.map(m => [m, m]), q.next, ok => {
      p.judged?.(ok); turn.judged(c, ok);
      const line = el.querySelector('[data-moves]'), out = el.querySelector('[data-out]');
      line.style.visibility = ''; line.innerHTML = q.moves.map((t, i) => `<b class="${i < q.at ? 'was' : i === q.at ? 'now' : ''}">${esc(t)}</b>`).join(' ');
      out.innerHTML = `<p>${ok ? `Yes, ${esc(q.next)}.` : `${esc(q.next)} comes next.`}</p><div data-rest></div><p class="row center"><button class="primary" data-next>Another one</button><button data-play>Watch the rest</button><button class="ghost" data-open>Open the case</button></p>`;
      out.querySelector('[data-next]').onclick = p.go || next; if (p.fresh) out.querySelector('[data-next]').textContent = p.fresh; out.querySelector('[data-open]').onclick = () => p.open(c.id);
      out.querySelector('[data-play]').onclick = e => { e.currentTarget.disabled = true; const host = out.querySelector('[data-rest]'); p.player(host, { setup: `${setup} ${q.moves.slice(0, q.at).join(' ')}`, alg: `${q.moves.slice(q.at).join(' ')} ${a.last || ''}`.trim(), step: likeOf(c), size: 200 }); host.querySelector('[data-do=play]')?.click(); };
      applyFocus(out);
    }, p.go || next, m => `<span class="alg">${esc(m)}</span>`);
  };
  if (pool.length) next(); else el.innerHTML = '<p>The algs here are too short to stop in the middle.</p>';
}
