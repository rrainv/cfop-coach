// A set exam: every case of a set once, in random order, on the clock. What was slow or went wrong comes back in the reviews of today.
import { $, S, esc, api, post, startTimer, cancelTimers, onViewKey, toast, failed } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { ENOUGH, LONGEST, MOST, SIZES, deal, judge, wholeTime } from './exam-rules.js';

const secs = ms => `${(ms / 1000).toFixed(2)} s`;
const HOW = [['fine', 'Fine'], ['slow', 'Slow'], ['wrong', 'Wrong']], RANK = { wrong: 0, slow: 1, fine: 2 };
const waiting = new Map();                                          // exams that are done and not saved, by event, until the app closes
const started = st => !['unseen', 'suspended'].includes(st.status);

/** The exam for an event that keeps to the common shape: `p` is what its drills get (event-lib.js). */
export const examOf = p => {
  const D = p.data, whole = p.event === 'sets';                     // More sets: the part that is open is the set
  return {
    event: p.event, tail: p.tail?.() || '', sets: whole ? [[store.getItem('setsAt') || '', p.title]] : p.sets.map(x => [x[0], x[1]]), cases: set => whole ? D.cases : D.cases.filter(c => c.set === set),
    stage: () => p.event, state: (stage, id) => D.state(id), keep: (stage, states) => Object.assign(D.states, states), name: c => p.full?.(c) || c.name,
    moves: c => D.active(c).moves || D.active(c).alg.split(' ').length, pic: (c, size) => p.pic(c, size, p.view()), open: (stage, id) => p.open(id),
    drill: (stage, ids) => { S[`${p.event}Ids`] = ids; switchTab(p.event, 'practice:alg'); },
  };
};

/** `x`: { event, sets: [[id, name]], cases: set => list, stage: set => where its reviews are, state, keep: (stage, states), name, moves, pic, open, drill }. */
export function renderExam(el, x) {
  const gen = S.gen, key = `${x.event}Exam`, tail = x.tail || '', held = (x.wait || x.event) + tail, gone = () => gen !== S.gen || !el.isConnected;
  const get = (k, other) => store.getItem(key + k) ?? other, set = (k, v) => store.setItem(key + k, v);
  let from = get('Set', ''), off = null; if (!x.sets.some(s => s[0] === from)) from = x.sets[0][0];
  const able = () => x.cases(from).filter(c => x.state(x.stage(from), c.id).status !== 'suspended'), mine = () => able().filter(c => started(x.state(x.stage(from), c.id)));
  const pauses = () => get('Pause', x.event === 'sq' ? '1' : '0') === '1';                  // one Square-1 alg after another can lock the puzzle

  // ---- before it
  const setup = () => {
    off?.(); off = null;
    const all = able(), known = mine(), which = known.length < 2 ? 'all' : get('Which', known.length < all.length ? 'mine' : 'all'), list = which === 'mine' ? known : all;
    const sizes = SIZES.filter(n => n < list.length), n = sizes.includes(+get('Size', 0)) ? +get('Size', 0) : list.length > MOST ? SIZES.at(-1) : 0;
    el.innerHTML = `${x.sets.length > 1 ? `<div class="seg wrapseg" data-sets>${x.sets.map(([id, name]) => `<button data-set="${esc(id)}" class="${id === from ? 'on' : ''}">${esc(name)}</button>`).join('')}</div>` : ''}
      <p>Every case once, in random order, on the clock. You see the case and do its alg on your own puzzle, then go on to the next.</p>
      <p class="muted">At the end, what was slow or went wrong goes into your reviews of today. What went well counts as a good review.</p>
      <div class="exset"><div class="seg wrapseg">${[['all', 'Every case', all.length], ['mine', 'Only the ones you have started', known.length]].map(([v, words, k]) => `<button data-which="${v}" class="${v === which ? 'on' : ''}" ${v === 'mine' && k < 2 ? 'disabled' : ''}>${words} <span class="muted">${k}</span></button>`).join('')}</div>
        <label>How many <select data-size ${sizes.length ? '' : 'disabled'}>${list.length > MOST ? '' : `<option value="0">All ${list.length}</option>`}${sizes.map(v => `<option value="${v}" ${v === n ? 'selected' : ''}>${v}, picked at random</option>`).join('')}</select></label>
        <label><input type="checkbox" data-pause ${pauses() ? 'checked' : ''}> Stop the clock between the cases</label></div>
      <p class="row center" data-ask><button class="primary" data-start ${list.length ? '' : 'disabled'}>Start <kbd>Space</kbd></button></p><div data-last class="exlast"></div>`;
    const go = () => { if (list.length) run(deal(list, n)); };
    el.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => { set('Set', from = b.dataset.set); setup(); }; });
    el.querySelectorAll('[data-which]').forEach(b => { b.onclick = () => { set('Which', b.dataset.which); setup(); }; });
    el.querySelector('[data-size]').onchange = e => { set('Size', e.target.value); setup(); };
    el.querySelector('[data-pause]').onchange = e => { set('Pause', e.target.checked ? '1' : '0'); e.target.blur(); };
    el.querySelector('[data-start]').onclick = go;
    keys({ ' ': go });
    const at = from; api(`/api/exam?stage=${x.stage(from)}&set=${encodeURIComponent(from + tail)}`).then(rows => { const h = el.querySelector('[data-last]'); if (!gone() && at === from && h) h.innerHTML = before(rows); }).catch(() => {});
  };
  const before = rows => rows.length ? `<h3>Your last exams</h3><table class="table dtimes"><tr><th>Day</th><th>Cases</th><th>Wrong</th><th>Time</th><th>For each case</th></tr>${rows.map(r =>
    `<tr><td>${esc(new Date(r.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</td><td>${r.tries}</td><td>${r.wrong}</td><td>${r.ms ? secs(r.ms) : ''}</td><td>${r.ms ? secs(r.ms / r.tries) : ''}</td></tr>`).join('')}</table>` : '';
  const keys = map => {
    off?.(); off = onViewKey(e => {
      if (!el.isConnected) return off();
      if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      const f = map[e.key.toLowerCase()] || map[/^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : ''];      // the place of the key, for other alphabets
      if (!f || e.key === ' ' && e.target.closest?.('button')) return;
      e.preventDefault(); if (!e.repeat) f();
    });
  };

  // ---- on the clock
  const run = cases => {
    const stage = x.stage(from), tries = [], rest = pauses(); let c = null, timer = null, began = 0, ended = false;
    el.innerHTML = `<p class="muted" data-at></p><div class="expic" data-pic></div><div class="big" data-clock>0.00</div>
      <p class="row center" data-ask><button class="primary exgo" data-done></button><button data-wrong>Went wrong <kbd>X</kbd></button><button class="ghost" data-end>End here <kbd>Esc</kbd></button></p>`;
    const q = s => el.querySelector(s), go = q('[data-done]'), wrong = q('[data-wrong]');
    const total = () => tries.reduce((n, t) => n + (t.ms || 0), 0);
    const say = () => { q('[data-at]').textContent = `${Math.min(tries.length + 1, cases.length)} of ${cases.length}. So far ${secs(total())}`; };
    const show = () => {
      c = cases[tries.length]; say(); wrong.disabled = false; go.innerHTML = 'Done <kbd>Space</kbd>';
      q('[data-pic]').innerHTML = x.pic(c, 200); began = performance.now(); timer = startTimer(q('[data-clock]'));
    };
    const wait = () => { c = null; say(); wrong.disabled = true; go.innerHTML = 'Next case <kbd>Space</kbd>'; q('[data-pic]').innerHTML = '<p class="muted">Get your puzzle ready. The clock starts with the next case.</p>'; };
    const next = bad => {
      if (ended) return;
      if (!c) return bad ? undefined : show();
      const took = timer.stop(), hidden = S.cut > began;             // a time with the window hidden in between, or an hour long, is none
      tries.push({ c, ms: hidden || took >= LONGEST ? null : Math.max(1, Math.round(took)), moves: x.moves(c), wrong: bad });
      tries.length === cases.length ? end() : rest ? wait() : show();
    };
    /** What you did so far, kept until you save it or not. */
    const keep = () => {
      const said = judge(tries), exam = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, set: from, title: x.sets.find(s => s[0] === from)[1], stage, asked: cases.length, list: tries.map((t, i) => ({ ...t, how: said[i] })) };
      exam.list.sort((a, b) => RANK[a.how] - RANK[b.how] || (b.ms || 0) - (a.ms || 0));
      waiting.set(held, exam); return exam;
    };
    const end = () => {
      if (ended) return; ended = true; timer?.stop();
      tries.length ? check(keep()) : setup();
    };
    S.scope?.signal.addEventListener('abort', () => { if (ended) return; ended = true; if (tries.length) keep(); }, { once: true });      // you left the page
    const press = (b, f) => { b.onclick = e => { if (e.detail) b.blur(); f(); }; };
    press(go, () => next(false)); press(wrong, () => next(true)); press(q('[data-end]'), end);
    keys({ ' ': () => next(false), x: () => next(true), escape: end });
    show();
  };

  // ---- after it: how each one went, which you may put right
  const check = exam => {
    off?.(); off = null; let saving = false;
    const { list, stage } = exam, time = wholeTime(list), fresh = t => !started(x.state(stage, t.c.id));
    const count = () => { const bad = list.filter(t => t.how !== 'fine'), n = bad.filter(t => !fresh(t)).length; return `Slow or wrong: ${bad.length}. For your reviews of today: ${n}.`; };
    el.innerHTML = `<h3>${esc(exam.title || 'The exam')}: ${list.length} of ${exam.asked} cases</h3>
      <p>${time ? `<b>${secs(time)}</b>, ${secs(time / list.length)} for each case.` : 'The clock was interrupted during a case, so there is no time for the whole set.'}</p>
      <p data-count aria-live="polite">${count()}</p><p class="muted">Put right what is not true, then save it.${list.some(fresh) ? ' Cases you have not started get no review.' : ''}${list.filter(t => t.ms && !t.wrong).length < ENOUGH ? ` The app marks slow ones from ${ENOUGH} good cases on.` : ' Slow means much slower than your other cases, with the length of the alg counted in.'}</p>
      <p class="row center"><button class="primary" data-save>Save the exam</button><button class="ghost" data-drop>Do not save it</button></p>
      <div class="exrows">${list.map((t, i) => `<div class="exrow"><button class="ghost" data-open="${i}" title="Open the case">${x.pic(t.c, 44)}<b>${esc(x.name(t.c))}</b></button><span class="mono">${t.ms ? secs(t.ms) : ''}</span>
        <div class="seg">${HOW.map(([v, words]) => `<button data-how="${i}:${v}" class="${t.how === v ? 'on' : ''}" aria-pressed="${t.how === v}">${words}</button>`).join('')}</div></div>`).join('')}</div>`;
    el.querySelectorAll('[data-how]').forEach(b => { b.onclick = () => {
      if (saving) return; const [i, v] = b.dataset.how.split(':'); list[+i].how = v;
      b.parentElement.querySelectorAll('button').forEach(o => { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b)); });
      el.querySelector('[data-count]').textContent = count();
    }; });
    el.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => x.open(stage, list[+b.dataset.open].c.id); });
    el.querySelector('[data-drop]').onclick = () => { if (saving) return; waiting.delete(held); setup(); };
    el.querySelector('[data-save]').onclick = async e => {
      if (saving) return; saving = true; const b = e.currentTarget; b.disabled = true;
      try {
        const out = await post('/api/exam', { id: exam.id, stage, set: exam.set + tail, results: list.map(t => ({ case: String(t.c.id), how: t.how, ms: t.ms })) });
        if (waiting.get(held) === exam) waiting.delete(held);
        list.forEach(t => { t.how = out.how[t.c.id] || t.how; }); x.keep(stage, out.states); if (!gone()) saved(exam, out, time);
      } catch (err) { saving = false; b.disabled = false; toast(`That was not saved: ${err.message}`); }
    };
  };
  const saved = (exam, out, time) => {
    const bad = exam.list.filter(t => t.how !== 'fine'), due = bad.filter(t => out.counted.includes(String(t.c.id))), other = bad.filter(t => !due.includes(t)), last = out.last;
    const names = l => l.map(t => esc(x.name(t.c))).join(', ');
    el.innerHTML = `<h3>Saved</h3>${due.length ? `<p>In your reviews of today: ${names(due)}</p>` : `<p>${bad.length ? 'Nothing new for your reviews of today.' : 'Nothing was slow or wrong.'}</p>`}
      ${other.length ? `<p class="muted">Not started yet, so no review is planned: ${names(other)}</p>` : ''}
      ${last ? `<p class="muted">The exam before: ${last.tries} cases, ${last.wrong} wrong${last.ms ? `, ${secs(last.ms / last.tries)} for each case` : ''}.${time ? ` This one: ${exam.list.length} cases, ${exam.list.filter(t => t.how === 'wrong').length} wrong, ${secs(time / exam.list.length)} for each case.` : ''}</p>` : ''}
      <p class="row center">${bad.length ? `<button class="primary" data-drill>Drill these now (${bad.length})</button>` : ''}<button data-again>Another exam</button></p>`;
    const d = el.querySelector('[data-drill]'); if (d) d.onclick = () => x.drill(exam.stage, bad.map(t => t.c.id));
    el.querySelector('[data-again]').onclick = setup;
  };
  const left = waiting.get(held); left ? check(left) : setup();
}
