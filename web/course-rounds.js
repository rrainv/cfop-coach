// The kinds of rounds a lesson can have (`do` in a course file), one round at a time. Each calls how.done({ ok, slip, ms }) once.
//   ['read', which, { turned, words, ask }]   which case is this? `which` as in casesOf(); the puzzle may be turned
//   ['next', which]                           the puzzle stands still in the middle of an alg: which move comes next?
//   ['move', ['R', "R'", ...], { from }]      which move was done? `from`: moves that make the puzzle it starts from
//   ['task', kind, mount(host, kind)]         a task of the Practice page, which the app judges (web/judged.js)
//   ['ask', [[question, [right, wrong, ...], why], ...]]    questions about the lesson, each with its reason
//   ['do', text, { scramble: true | which, setups, clock, from, hold }]         on your own puzzle; you say how it went. `from`: another event for the scramble, `setups`: one of these instead
import { esc, api, failed, S } from './core.js';
import { nameDrill, choose, pick } from './event-drill.js';
import { threadDrill } from './event-thread.js';
import { casesOf, choicesOf, other, slipsOf } from './course-rules.js';
import { listen } from './judged.js';
import { fmt } from './timer.js';

const lately = new Map();                                     // what each lesson asked last, so that the next round is another one
const remember = (C, l, x) => { lately.set(`${C.event}:${l.id}`, x); return x; }, before = (C, l) => lately.get(`${C.event}:${l.id}`);
const nextRow = (how, more = '') => `<p class="row center">${more}<button class="primary" data-next>${esc(how.fresh)}</button></p>`;

const KINDS = {
  read(host, C, l, how, which, o = {}) {
    const every = casesOf(C.p.data.cases, which), c = remember(C, l, other(every, before(C, l))), list = every.filter(x => x.set === c.set);      // sets number their cases alike
    const turned = o.turned || C.p.quiz?.turned || C.turned;
    nameDrill(host, { ...C.p, quiz: { ...C.p.quiz, ask: o.ask || 'Which case is this?', words: o.words ?? C.p.quiz?.words, groups: () => [['x', '', list]], only: c, near: (a, b) => a.group === b.group, few: o.few || 4, turned, judged: ok => how.done({ ok, slip: ok ? '' : 'misread' }), go: how.next, fresh: how.fresh, extra: o.extra ?? C.p.quiz?.extra, alg: o.alg ?? C.p.quiz?.alg } });
  },
  next(host, C, l, how, which) {
    const list = casesOf(C.p.data.cases, which);
    threadDrill(host, { ...C.p, only: list, last: before(C, l), chose: c => remember(C, l, c), judged: ok => how.done({ ok, slip: ok ? '' : 'thread' }), go: how.next, fresh: how.fresh });
  },
  move(host, C, l, how, moves, { from = '', n = 4 } = {}) {
    const m = remember(C, l, other(moves, before(C, l)));
    host.innerHTML = `<p>One move was done on the puzzle below. Which one?</p><div class="row center mvpair"><figure><div data-was></div><figcaption class="muted">Before</figcaption></figure><figure><div data-is></div><figcaption class="muted">After</figcaption></figure></div><div class="rate quiz still" data-ans></div><div data-out aria-live="polite"></div>`;
    C.p.player(host.querySelector('[data-was]'), { setup: from, alg: '', size: 190, bare: true }); C.p.player(host.querySelector('[data-is]'), { setup: `${from} ${m}`.trim(), alg: '', size: 190, bare: true });
    choose(host.querySelector('[data-ans]'), choicesOf(moves, m, n).map(x => [x, x]), m, ok => {
      host.querySelector('[data-out]').innerHTML = `<p>${ok ? `Yes, ${esc(m)}.` : `It was ${esc(m)}.`}</p><div data-play></div>${nextRow(how)}`; host.querySelector('[data-next]').onclick = how.next;
      if (!ok) C.p.player(host.querySelector('[data-play]'), { setup: from, alg: m, size: 190 });
      how.done({ ok, slip: ok ? '' : 'misread' });
    }, how.next, x => `<span class="alg">${esc(x)}</span>`);
  },
  task(host, C, l, how, kind, mount) {
    let tries = 0;
    listen(host, ({ ok, help, once }) => {
      if (ok) return how.done({ ok: tries < 2, slip: tries < 2 ? '' : 'moves' });      // one slip of the pen is no miss
      if (help) return how.done({ ok: false, slip: 'help' });
      if (once || host.querySelector('[data-ans]')) return how.done({ ok: false, slip: 'misread' });      // a question is answered once
      tries++; how.trouble('moves');
    }, () => { if (tries) how.done({ ok: false, slip: 'moves' }); how.next(); });
    return mount(host, kind);
  },
  ask(host, C, l, how, questions) {
    const q = remember(C, l, other(questions, before(C, l))), [ask, [right, ...wrong], why] = q, list = [right, ...wrong].map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    host.innerHTML = `<h3 class="qask">${esc(ask)}</h3><div class="twoans" data-ans></div><div data-out aria-live="polite"></div>`;
    choose(host.querySelector('[data-ans]'), list.map((x, i) => [String(i), x]), String(list.indexOf(right)), ok => {
      host.querySelector('[data-out]').innerHTML = `<p><b>${ok ? 'Yes.' : 'Not quite.'}</b> ${esc(why)}</p>${nextRow(how)}`; host.querySelector('[data-next]').onclick = how.next; how.done({ ok, slip: '' });
    }, how.next);
  },
  async do(host, C, l, how, text, { scramble, setups, clock = false, from = C.scramble, hold = C.hold || '' } = {}) {
    const gen = S.gen; let line = '', c = null, got = null;
    if (setups) line = remember(C, l, other(setups, before(C, l)));
    if (scramble) {
      host.innerHTML = '<p class="muted">One moment</p>';
      try {
        if (scramble === true) line = (await api('/api/scramble?event=' + from)).scramble;
        else { c = remember(C, l, other(casesOf(C.p.data.cases, scramble), before(C, l))); got = await api(`/api/${C.event}/drill?case=${encodeURIComponent(c.id)}${C.p.query?.() || ''}`); line = got.scramble; }
      } catch (e) { if (gen === S.gen) failed(host, e, how.next); return; }
      if (gen !== S.gen || !host.isConnected) return;
    }
    let began = 0, ms = null;
    const slips = Object.entries(slipsOf(l)).filter(([k]) => k.startsWith(`${l.id}-`));
    host.innerHTML = `<p class="muted">On your own puzzle${line ? `. ${esc(c ? C.p.start || '' : hold)}` : ''}</p>${line ? `<div class="scrline alg${line.includes('\n') ? ' lines' : ''}">${esc(line)}</div>` : ''}<p class="dotext">${esc(text)}</p><p class="row center" data-ask>${clock ? '<button class="primary" data-start>Start the clock</button>' : ''}<button data-ok class="${clock ? '' : 'primary'}">It worked</button><button data-no>It did not work</button></p><div data-out></div>`;
    const q = s => host.querySelector(s), out = q('[data-out]'), ask = q('[data-ask]');
    const about = () => c ? `<p>${esc(C.p.full?.(c) || c.name)}</p><div class="bigalg">${C.p.algOf ? C.p.algOf(c, got) : C.p.algHtml(C.p.data.active(c))}</div>${C.p.came?.(c, got) || ''}` : '';
    const end = (ok, slip = '') => { ask.innerHTML = nextRow(how).replace(/<\/?p[^>]*>/g, ''); q('[data-next]').onclick = how.next; how.done({ ok, slip, ms }); };
    if (clock) q('[data-start]').onclick = e => { if (!began) { began = performance.now(); e.currentTarget.textContent = 'Stop'; return; } ms = performance.now() - began; e.currentTarget.style.visibility = 'hidden'; out.innerHTML = `<p><b>${esc(fmt(ms))}</b></p>`; q('[data-ok]').classList.add('primary'); };
    q('[data-ok]').onclick = () => { out.insertAdjacentHTML('beforeend', about()); end(true); };
    q('[data-no]').onclick = () => {
      if (!slips.length) { out.insertAdjacentHTML('beforeend', about()); return end(false, 'moves'); }
      out.insertAdjacentHTML('beforeend', about()); how.trouble('');
      ask.innerHTML = `<span class="whyrow"><span>What did you see?</span>${slips.map(([k, s]) => `<button data-slip="${k}">${esc(s.what)}</button>`).join('')}<button data-slip="moves">Something else</button></span>`;
      ask.querySelectorAll('[data-slip]').forEach(b => { b.onclick = () => end(false, b.dataset.slip); });
    };
  },
};
/** One round of lesson `l`. A lesson with several kinds takes them in turn. `how.judged`: only rounds that the app can judge, for a check-up. */
export async function runRound(host, C, l, how) {
  if (C.p?.data?.load) { const gen = S.gen; await C.p.data.load(); if (gen !== S.gen || !host.isConnected) return; }
  const r = C.rounds[l.id], list = typeof r.do[0] === 'string' ? [r.do] : r.do, fair = how.judged ? list.filter(k => k[0] !== 'do') : list, [kind, ...args] = (fair.length ? fair : list)[how.n % (fair.length || list.length)];
  return KINDS[kind](host, C, l, how, ...args);
}
