// Practice with the cases of one event: do the alg on your own puzzle, or name the case on screen.
import { esc, api, post, S, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { applyFocus } from './cases.js';

export const pick = list => list[Math.floor(Math.random() * list.length)];
const typing = e => e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey;

/** Buttons with one right answer. Number keys choose, space goes on. */
export function choose(el, list, right, then, next, label = esc) {
  let done = false;
  const say = v => {
    if (done) return; done = true;
    el.querySelectorAll('[data-say]').forEach(b => { b.disabled = true; b.classList.toggle('isit', b.dataset.say === right); b.classList.toggle('isnot', b.dataset.say === v && v !== right); });
    then(v === right);
  };
  el.innerHTML = list.map(([v, words], i) => `<button data-say="${v}"><span class="muted">${i + 1}</span> ${label(words)}</button>`).join('');
  el.querySelectorAll('[data-say]').forEach(b => { b.onclick = e => { if (e.detail) b.blur(); say(b.dataset.say); }; });
  const off = onViewKey(e => {
    if (!el.isConnected) return off();
    if (typing(e)) return;
    if (!done && list[+e.key - 1]) { e.preventDefault(); say(list[+e.key - 1][0]); }
    else if (done && next && (e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); off(); next(); }
  });
}

/** Do the alg on your own puzzle and say how it went. That decides when the case comes back.
 *  `p`: as in event-lib.js, and { start: how to hold a solved one, task: c => words, open(id) }. */
export function algDrill(el, p) {
  const D = p.data, gen = S.gen, key = `${p.event}Drill`, ids = `${p.event}Ids`, picked = S[ids]; S[ids] = null;
  let shown = null, queue = picked ? [...picked].sort(() => Math.random() - .5) : null, from = store.getItem(key), last = null, off = null; const total = queue?.length;
  if (!p.sets.some(x => x[0] === from)) from = p.sets[0][0];
  /** The chosen cases still to do, for a page that has to be drawn again. */
  p.left = () => queue && shown && el.isConnected ? [shown, ...queue] : null;
  const next = async () => {
    off?.(); shown = null;
    if (queue && !queue.length) { el.innerHTML = `<h3>Done</h3><p class="muted">${total} ${total === 1 ? 'case' : 'cases'} practised.</p><p class="row center">${O.noPlan ? '<button class="primary" data-go="library">The cases</button>' : '<button data-go="library">Library</button><button class="primary" data-go="plan">Study plan</button>'}</p>`; return; }
    const list = D.cases.filter(c => c.set === from), due = list.filter(c => D.due(c.id)), c = last = queue ? D.by[queue.shift()] : pick((due.length > 1 ? due : list).filter(x => x !== last));
    shown = c.id;
    const { scramble } = await api(`/api/${p.event}/drill?case=${c.id}${p.query?.() || ''}`); if (gen !== S.gen) return;
    const a = D.active(c), st = D.state(c.id), fresh = !st.reps && ['unseen', 'learning'].includes(st.status);
    el.innerHTML = `${queue ? `<p class="muted">${total - queue.length} of ${total}</p>` : `<div class="seg wrapseg">${p.sets.map(([k, t]) => `<button data-from="${k}" class="${k === from ? 'on' : ''}">${t}</button>`).join('')}</div>`}
      <p class="muted">${esc(p.start)}</p><div class="scrline alg">${esc(scramble)}</div>
      <p>${esc(p.task(c))}</p><div data-out></div>
      <p class="row center" data-ask><button class="primary" data-show>Show the alg</button><button data-skip>Skip</button></p>`;
    const show = () => {
      if (!el.querySelector('[data-show]')) return;
      const out = el.querySelector('[data-out]');
      out.innerHTML = `<h3>${esc(p.full?.(c) || c.name)}</h3>${fresh ? '<div data-player></div>' : p.pic(c, 190, p.view())}<p>${esc(c.clue)}</p><p class="muted">${esc(c.hold || 'Hold it like the picture first.')}</p><div class="bigalg">${p.algHtml(a)}</div>${a.last ? `<p class="muted">Then ${esc(a.last)}</p>` : ''}`;
      if (fresh) p.player(out.querySelector('[data-player]'), { setup: `${c.setup} ${a.turn}`, alg: `${a.alg} ${a.last}`.trim(), step: c.set, size: 200 });
      el.querySelector('[data-ask]').innerHTML = `<span class="muted">How did it go?</span>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-rate="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}<button class="ghost" data-open>Open the case</button>`;
      el.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => rate(+b.dataset.rate); }); el.querySelector('[data-open]').onclick = () => p.open(c.id);
      applyFocus(out);
    };
    let saving = false;
    const rate = async r => { if (saving) return; saving = true; try { D.states[c.id] = await post('/api/review', { stage: p.event, case_id: c.id, rating: r }); } catch (e) { saving = false; return toast(`That did not work: ${e.message}`); } if (gen === S.gen) { if (r === 1 && queue) queue.push(c.id); next(); } };
    el.querySelector('[data-show]').onclick = show; el.querySelector('[data-skip]').onclick = next;
    el.querySelectorAll('[data-from]').forEach(b => { b.onclick = () => { store.setItem(key, from = b.dataset.from); last = null; next(); }; });
    off = onViewKey(e => { if (typing(e)) return; if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); show(); } else if (el.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); } });
  };
  return next();
}

/** Which case is on screen? `p.quiz`: { ask, groups: [[id, name, cases]], turned: c => moves that hide how the picture was held,
 *  or { before, after } when the colours have to change too, words: names without pictures, extra: (c, turned) => html for the answer }. */
export function nameDrill(el, p) {
  const D = p.data, key = `${p.event}Quiz`; let last = null;
  const ask = () => {
    const groups = p.quiz.groups(), at = groups.find(g => g[0] === store.getItem(key)) || groups[0], list = at[2], c = last = pick(list.filter(x => x !== last)), t = p.quiz.turned(c), { before = '', after = '' } = typeof t === 'string' ? { after: t } : t;
    el.innerHTML = `<div class="row center" ${groups.length > 1 ? '' : 'hidden'}><select data-set aria-label="Cases">${groups.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></div><p>${esc(p.quiz.ask)}</p><div data-pic></div>
      <div class="${p.quiz.words || p.quiz.wordy?.(c) ? 'twoans' : 'kinds'}" data-ans></div><div data-out aria-live="polite"></div>`;
    // with `few`, only some of the others are offered, in the order of the list
    const others = list.filter(x => x !== c && !p.quiz.clash?.(c, x)).map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, (p.quiz.few || Infinity) - 1).map(x => x[1]), shown = list.filter(x => x === c || others.includes(x));
    const sel = el.querySelector('[data-set]'); sel.value = at[0]; sel.onchange = () => { store.setItem(key, sel.value); last = null; ask(); };
    const view = p.player(el.querySelector('[data-pic]'), { setup: `${before} ${c.setup} ${after}`.trim(), alg: '', size: 230, bare: true, case: c });
    choose(el.querySelector('[data-ans]'), shown.map(x => [x.id, x]), c.id, ok => {
      el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes, ' : 'It is '}${esc(c.name)}.</b> ${esc(c.hold || '')} ${esc(c.clue)}</p>${p.quiz.extra?.(c, t) || ''}<div>${p.algHtml(D.active(c))}</div><p class="row center">${view.look ? '<button class="ghost" data-behind>See the back</button>' : ''}<button data-open>Open the case</button><button class="primary" data-next>Next</button></p>`;
      let back = false; if (view.look) el.querySelector('[data-behind]').onclick = e => { back = !back; view.look(back); e.currentTarget.textContent = back ? 'See the front' : 'See the back'; };
      el.querySelector('[data-next]').onclick = ask; el.querySelector('[data-open]').onclick = () => p.open(c.id); applyFocus(el);
    }, ask, x => p.quiz.label ? p.quiz.label(x) : p.quiz.words ? esc(x.name) : `${p.pic(x, 104, p.home || p.views[0][0])}<span>${esc(x.name)}</span>`);
  };
  ask();
}
