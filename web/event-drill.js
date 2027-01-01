// Practice with the cases of one event: do the alg on your own puzzle, or name the case on screen.
import { noteLines } from './case-notes.js';
import { esc, api, post, S, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { OFTEN, comeback, often, nextCase, onward } from './case-choice.js';
import { applyFocus } from './cases.js';
import { comesBack, comeAgain, oncemore, usualMs, slowest, wholeAlg } from './event-data.js';
import { likeOf, quizGroup, taskOf } from './own-goals.js';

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
    if (typing(e) || el.closest?.('[hidden]')) return;      // the step Read is open, and the round waits behind it
    if (!done && list[+e.key - 1]) { e.preventDefault(); say(list[+e.key - 1][0]); }
    else if (done && next && (e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) {
      e.preventDefault(); off();
      for (let x = el.parentElement; x && x.id !== 'view'; x = x.parentElement) { const b = x.querySelector('[data-next]'); if (b) return b.click(); }      // the button, because a lesson listens to it
      next();
    }
  });
}

/** The cases of an event in the order of its study plan. Empty for a set without one. */
const planOrder = async event => { const plan = await (await import('./today-event.js')).planFor(event); return plan ? plan.stages().flatMap(s => s.cases) : []; };

const rest = new Map();                                            // what is left of a chosen round that you walked away from, by event

/** Do the alg on your own puzzle and say how it went. That decides when the case comes back.
 *  `p`: as in event-lib.js, and { start: how to hold a solved one, task: c => words, open(id) }. */
export function algDrill(el, p, resumed = false) {
  const D = p.data, gen = S.gen, key = `${p.event}Drill`, ids = `${p.event}Ids`, picked = S[ids]; S[ids] = null;
  const round = resumed || picked?.length > 1;                        // one case on its own is no round, and leaves the one you left alone
  if (round) rest.delete(p.event);
  const open = rest.get(p.event)?.filter(id => D.by[id]) || [];
  const goOn = () => queue || !open.length ? '' : `<p class="row center"><span class="muted">${open.length} ${open.length === 1 ? 'case is' : 'cases are'} left of the round you chose.</span> <button class="sm" data-goon>Go on with it</button></p>`;
  const wireGoOn = () => { const b = el.querySelector('[data-goon]'); if (b) b.onclick = () => { off?.(); S[ids] = open; algDrill(el, p, true); }; };
  S.scope?.signal.addEventListener('abort', () => { const l = round && el.isConnected && p.left === mineLeft && p.left(); if (l?.length) rest.set(p.event, l); }, { once: true });
  let shown = null, queue = picked ? [...picked].sort(() => Math.random() - .5) : null, from = store.getItem(key), last = null, off = null; const total = queue?.length, rated = new Map();
  // cases rated Again: how often each came back, how many tries that added, and in random practice how many others come first
  const returns = new Map(), later = [], times = new Map(); let asked = 0, added = 0;
  // the end of a chosen round: when it comes back, and the next step as a button
  const finish = () => {
    const back = [...rated.values()].filter(Boolean).sort()[0], one = total === 1, only = D.by[[...rated.keys()][0]], name = c => p.full?.(c) || c.name;
    const due = D.cases.filter(c => D.due(c.id) && !rated.has(c.id)), sets = new Set((picked || []).map(id => D.by[id]?.set));
    const fresh = D.cases.filter(c => !rated.has(c.id) && !picked.includes(c.id) && D.state(c.id).status === 'unseen'), following = fresh.find(c => sets.has(c.set)) || fresh[0];
    const steps = [due.length ? [`${due.length} more ${due.length === 1 ? 'is' : 'are'} due`, due.slice(0, 10).map(c => c.id)] : following ? [`Next: ${name(following)}`, [following.id]] : null, one ? ['Same case again', [picked[0]]] : null].filter(Boolean);
    const timed = [...times].map(([id, [ms, usual]]) => `<tr><td>${esc(name(D.by[id]))}</td><td>${(ms / 1000).toFixed(2)} s</td><td>${usual ? `${(usual / 1000).toFixed(2)} s` : ''}</td></tr>`).join('');
    el.innerHTML = `<h3>Done</h3><p class="muted">${rated.size} ${rated.size === 1 ? 'case' : 'cases'} practised.${back ? ` ${one ? `${esc(name(only))} comes` : 'The first of them comes'} back ${comesBack(back)}.` : ''}</p>${timed ? `<table class="table dtimes"><tr><th>Case</th><th>This time</th><th>Usually</th></tr>${timed}</table>` : ''}<p class="row center">${steps.map(([words], i) => `<button ${i ? '' : 'class="primary"'} data-step="${i}">${esc(words)}</button>`).join('')}${p.noPlan ? '<button data-go="library">The cases</button>' : '<button data-go="library">Library</button><button data-go="plan">Study plan</button>'}</p>`;
    el.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => { S[ids] = steps[+b.dataset.step][1]; algDrill(el, p); }; });
  };
  if (!p.sets.some(x => x[0] === from)) from = '';                 // no set picked: the whole study plan, or the first set where there is none
  /** The cases of the plan, and what you have begun outside it. */
  const inPlan = () => { const planned = new Set(order); return D.cases.filter(c => planned.has(c.id) || D.state(c.id).status !== 'unseen'); };
  /** The chosen cases still to do, for a page that has to be drawn again. */
  const mineLeft = p.left = () => queue && shown && el.isConnected ? [...new Set([shown, ...queue])] : null;
  let loading = false, left = [], order = null; const passed = new Set();                // order: of the study plan, passed: new cases you skipped
  // how cases come in random practice: what is due first, or one of the ways of case-choice.js
  const how = () => { const v = store.getItem('drillOften'); return OFTEN.some(x => x[0] === v) ? v : ''; };
  const weightOf = c => Array.isArray(c.odds) ? c.odds[0] : +c.odds || 1;
  const chosen = list => {
    const sum = {}; list.forEach(c => { sum[c.set] = (sum[c.set] || 0) + weightOf(c); });               // the odds of a case are those within its set
    const x = nextCase(list.map(c => ({ id: c.id, weight: weightOf(c) / sum[c.set] })), { how: often(how()), left, last: last?.id }); left = x.left; return D.by[x.id];
  };
  /** Every case of a small set may be waiting to come back: then the one that waits least is next. */
  const soonest = list => {
    const l = later.filter(x => later.length === 1 || D.by[x.id] !== last).sort((a, b) => a.wait - b.wait)[0]; if (!l) return [list.find(x => x !== last) || list[0]];
    later.splice(later.indexOf(l), 1); return [D.by[l.id]];
  };
  const unchosen = (list, free) => {
    const due = free(list.filter(x => D.due(x.id))); if (due.length) return pick(due);
    const id = onward(free(list).map(x => ({ id: x.id, status: D.state(x.id).status })), { order, passed }); return id === null ? pick(soonest(list)) : D.by[id];
  };
  const next = async (other = false) => {
    if (loading && !other) return;                             // a second click while the next case is on its way
    const mine = el.drillTurn = (el.drillTurn || 0) + 1, gone = () => el.drillTurn !== mine;       // buttons of a case that was left do nothing more
    off?.(); shown = null;
    if (queue && !queue.length) return finish();
    if (!queue && !order) { order = []; order = (await planOrder(p.event).catch(() => [])).filter(id => D.by[id]); if (gen !== S.gen || gone()) return; }
    if (!queue && !from && !order.length) from = p.sets[0][0];
    const list = from || queue || !order.length ? D.cases.filter(c => c.set === from) : inPlan(), free = l => l.filter(x => x !== last && !later.some(y => y.id === x.id)), back = !queue && later.findIndex(x => x.wait <= 0);
    const c = last = queue ? D.by[queue.shift()] : back >= 0 ? D.by[later.splice(back, 1)[0].id] : how() ? chosen(list) : unchosen(list, free);
    shown = c.id; asked++; later.forEach(x => x.wait--);
    let scramble, got; loading = true;
    try { ({ scramble } = got = await api(`/api/${p.event}/drill?case=${c.id}${p.query?.() || ''}`)); }
    catch (e) { if (gen === S.gen && !gone()) { loading = false; queue?.unshift(c.id); asked--; toast(`That did not work: ${e.message}`); } return; }
    if (gen !== S.gen || gone()) return;
    loading = false;
    const a = D.active(c), st = D.state(c.id), fresh = !st.reps && ['unseen', 'learning'].includes(st.status);
    const playIt = host => p.player(host, { setup: c.setup, alg: wholeAlg(a), step: likeOf(c), size: 200 });
    const about = scrambled => `<p>${esc(c.clue)}</p><p class="muted">${esc(c.hold || 'Hold it like the picture first.')}</p><div class="bigalg">${scrambled && p.algOf ? p.algOf(c, got) : p.algHtml(a)}</div>${a.last ? `<p class="muted">Then ${esc(a.last)}</p>` : ''}${noteLines(p.event, c.id, a.alg)}`;
    // a case never seen is taught before it is asked
    const teach = () => {
      el.innerHTML = `${goOn()}<p class="muted">New case${queue ? `, ${asked} of ${total + added}` : ''}</p><h3>${esc(p.full?.(c) || c.name)}</h3><p class="muted">Do the alg until it goes three times without looking.</p><p class="dbar"><button class="primary" data-try>Now try it</button><button data-skip>Skip</button><button class="ghost" data-open>Open the case</button></p><div class="row center teach">${p.pic(c, 140, p.view())}<div data-player></div></div>${about()}
        `;
      playIt(el.querySelector('[data-player]')); wireGoOn();
      el.querySelector('[data-try]').onclick = () => { if (gone()) return; off(); ask(); }; el.querySelector('[data-skip]').onclick = () => { passed.add(c.id); next(); }; el.querySelector('[data-open]').onclick = () => p.open(c.id);
      off = onViewKey(e => { if (!typing(e) && e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); off(); ask(); } });
      applyFocus(el);
    };
    const ask = () => {
    const timing = store.getItem('drillClock') === '1'; let began = 0, took = null;       // the clock is a choice, off unless you turn it on
    el.innerHTML = `${goOn()}${queue ? `<p class="muted">${asked} of ${total + added}</p>` : `<div class="seg wrapseg">${order?.length ? `<button data-from="" class="${from ? '' : 'on'}">By your plan</button>` : ''}${p.sets.map(([k, t]) => `<button data-from="${k}" class="${k === from ? 'on' : ''}">${t}</button>`).join('')}</div>`}
      <p class="muted">${esc(p.start)}</p><div class="scrline alg">${esc(scramble)}</div>
      <p>${esc(c.like ? taskOf(p.event, c) : p.task(c))}</p><p class="row center" data-ask>${timing ? '<button class="primary" data-clock>Start the clock</button>' : ''}<button ${timing ? '' : 'class="primary"'} data-show>Show the alg</button><button data-skip>Skip</button></p><div data-out></div>
      <div class="muted" data-timing>${timing ? '<p data-clocksay aria-live="polite">Scramble it and look at the case. Space starts the clock, and stops it when you are done.</p>' : ''}<label><input type="checkbox" data-timed ${timing ? 'checked' : ''}> Time it</label>${!queue && slowest(D).length ? ` <button class="ghost sm" data-slow>Practise your ${slowest(D).length} slowest</button>` : ''}${queue ? '' : ` <label>Cases come <select data-often><option value="">Due first, then by your plan</option>${OFTEN.map(([v, l]) => `<option value="${v}" ${v === how() ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}</div>
      `;
    wireGoOn(); const rate2 = el.querySelector('[data-often]'); if (rate2) rate2.onchange = () => { store.setItem('drillOften', rate2.value); left = []; rate2.blur(); };
    const slow = el.querySelector('[data-slow]'); if (slow) slow.onclick = () => { off(); store.setItem('drillClock', '1'); S[ids] = slowest(D).map(x => x[0]); algDrill(el, p); };
    const clock = () => {
      if (!began) { began = performance.now(); el.querySelector('[data-clock]').textContent = 'Done'; el.querySelector('[data-clocksay]').textContent = 'The clock is running.'; return; }
      took = performance.now() - began; show();
    };
    const show = () => {
      if (!el.querySelector('[data-show]')) return;
      const usual = usualMs(st); el.querySelector('[data-timing]').innerHTML = took === null ? '' : `<p><b>${(took / 1000).toFixed(2)} s</b>${usual ? `, usually ${(usual / 1000).toFixed(2)} s` : ''}</p>`;
      const out = el.querySelector('[data-out]');
      out.innerHTML = `<h3>${esc(p.full?.(c) || c.name)}</h3>${fresh ? '<div data-player></div>' : p.pic(c, 190, p.view())}${about(true)}${p.came?.(c, got) || ''}`;
      if (fresh) playIt(out.querySelector('[data-player]'));
      el.querySelector('[data-ask]').innerHTML = `<span class="muted">How did it go?</span>${[['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']].map(([k, l]) => `<button data-rate="${k}"><kbd>${k}</kbd> ${l}</button>`).join('')}<button class="ghost" data-open>Open the case</button>`;
      el.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => rate(+b.dataset.rate); }); el.querySelector('[data-open]').onclick = () => p.open(c.id);
      applyFocus(out);
    };
    let saving = false;
    const rate = async r => { if (saving || gone()) return; saving = true; try { D.states[c.id] = await post('/api/review', { stage: p.event, case_id: c.id, rating: r, ...(took !== null && r > 1 ? { exec_ms: Math.round(took) } : {}) }); rated.set(c.id, D.states[c.id].due); if (took !== null && r > 1) times.set(c.id, [took, usualMs(st)]); } catch (e) { saving = false; return toast(`That did not work: ${e.message}`); } if (gen !== S.gen) return;
      const more = oncemore(r, fresh, queue ? queue.length : list.length - 1);
      if (more && queue) added += comeAgain(queue, c.id, returns, c.id);
      else if (more && (returns.get(c.id) || 0) < 2) { returns.set(c.id, (returns.get(c.id) || 0) + 1); later.push({ id: c.id, wait: 3 }); }
      next(); };
    el.querySelector('[data-timed]').onchange = e => { store.setItem('drillClock', e.target.checked ? '1' : '0'); if (gone()) return; off(); ask(); };
    if (timing) el.querySelector('[data-clock]').onclick = e => { e.currentTarget.blur(); clock(); };
    el.querySelector('[data-show]').onclick = show; el.querySelector('[data-skip]').onclick = () => { if (D.state(c.id).status === 'unseen') passed.add(c.id); next(); };
    el.querySelectorAll('[data-from]').forEach(b => { b.onclick = () => { store.setItem(key, from = b.dataset.from); last = null; later.length = 0; next(true); }; });
    off = onViewKey(e => { if (typing(e)) return; if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); if (timing && took === null && el.querySelector('[data-clock]')) { if (!e.repeat) clock(); } else show(); } else if (el.querySelector('[data-rate]') && '1234'.includes(e.key)) { e.preventDefault(); rate(+e.key); } });
    };
    return fresh ? teach() : ask();
  };
  return next();
}

/** Which case is on screen? `p.quiz`: { ask, groups: [[id, name, cases]], turned: c => moves that hide how the picture was held,
 *  or { before, after } when the colours have to change too, words: names without pictures, extra: (c, turned) => html for the answer, alg: the same for the alg }. */
export function nameDrill(el, p) {
  const D = p.data, key = `${p.event}Quiz`, turn = comeback(); let last = null;
  const ask = () => {
    const groups = p.quiz.only || p.quiz.groups().some(g => g[0] === 'own' && g[2].length > 1) ? p.quiz.groups() : [...p.quiz.groups().filter(g => g[0] !== 'own'), ...p.quiz.own ? quizGroup(D) : []], at = groups.find(g => g[0] === store.getItem(key)) || groups[0], list = at[2], c = last = p.quiz.only || turn.next(list, last), t = p.quiz.turned(c), { before = '', after = '' } = typeof t === 'string' ? { after: t } : t;
    el.innerHTML = `<div class="row center" ${groups.length > 1 ? '' : 'hidden'}><select data-set aria-label="Cases">${groups.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></div><p>${esc(typeof p.quiz.ask === 'function' ? p.quiz.ask(c) : p.quiz.ask)}</p><div data-pic></div>
      <div class="${p.quiz.words || p.quiz.wordy?.(c) ? 'twoans' : 'kinds'}" data-ans></div><div data-out aria-live="polite"></div>`;
    // with `few`, only some of the others are offered, in the order of the list
    const few = typeof p.quiz.few === 'function' ? p.quiz.few(c) : p.quiz.few;
    const others = list.filter(x => x !== c && !p.quiz.clash?.(c, x)).map(x => [Math.random() + (p.quiz.near?.(c, x) ? 0 : 1), x]).sort((a, b) => a[0] - b[0]).map(x => x[1])          // the ones that look like it first
      .reduce((out, x) => out.length + 1 < (few || Infinity) && !out.some(y => p.quiz.clash?.(x, y)) ? [...out, x] : out, []), shown = list.filter(x => x === c || others.includes(x));
    const sel = el.querySelector('[data-set]'); sel.value = at[0]; sel.onchange = () => { store.setItem(key, sel.value); last = null; ask(); };
    const view = p.player(el.querySelector('[data-pic]'), { setup: `${before} ${c.setup} ${after}`.trim(), alg: '', size: 230, bare: true, case: c });
    choose(el.querySelector('[data-ans]'), shown.map(x => [x.id, x]), c.id, ok => {
      p.quiz.judged?.(ok); turn.judged(c, ok);
      el.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes, ' : 'It is '}${esc(c.name)}.</b> ${esc(c.hold || '')} ${esc(c.clue)}</p>${p.quiz.extra?.(c, t) || ''}<div>${p.quiz.alg ? p.quiz.alg(c, t) : p.algHtml(D.active(c))}</div><p class="row center">${view.look ? '<button class="ghost flip" data-behind>See the back</button>' : ''}<button data-open>Open the case</button><button class="primary" data-next>Next</button></p>`;
      let back = false; if (view.look) el.querySelector('[data-behind]').onclick = e => { back = !back; view.look(back); e.currentTarget.textContent = back ? 'See the front' : 'See the back'; };
      el.querySelector('[data-next]').onclick = p.quiz.go || ask; if (p.quiz.fresh) el.querySelector('[data-next]').textContent = p.quiz.fresh; el.querySelector('[data-open]').onclick = () => p.open(c.id); applyFocus(el);
    }, p.quiz.go || ask, x => p.quiz.label ? p.quiz.label(x) : p.quiz.words ? esc(x.name) : `${p.pic(x, 104, p.home || p.views[0][0])}<span>${esc(x.name)}</span>`);
  };
  ask();
}
