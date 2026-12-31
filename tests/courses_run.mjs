// Opens the lessons of one event and plays rounds of each kind. See tests/test_courses.py, which gives EVENT, FILE.
import { El, wait, web } from './page_stub.mjs';
document.documentElement.style.removeProperty = () => {};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
const nothing = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : nothing, apply: () => nothing, set: () => true });
El.prototype.getContext = () => nothing;
globalThis.CustomEvent = class { constructor(type, o) { Object.assign(this, { type }, o); } stopPropagation() {} preventDefault() {} };
const { S } = await import(web + 'core.js'), app = await import(web + 'app.js'), view = document.querySelector('#view');
for (let i = 0; i < 800 && !(S.data && /id="grid"|Due in your events|class="welcome"/.test(view.innerHTML)); i++) await wait(25);
await wait(200); await app.loadPages();
const C = (await import(web + process.env.FILE + '-course.js')).courseOf(process.env.EVENT), rules = await import(web + 'course-rules.js'), more = await import(web + 'stuck-more.js'), { runRound } = await import(web + 'course-rounds.js');
if (C.p?.data?.load) await C.p.data.load();
const out = { event: C.event, scramble: C.scramble || '', lessons: C.lessons.map(l => l.id), titles: C.lessons.map(l => l.title), keys: C.keys, rounds: {}, played: {}, check: C.check, stuck: [], watch: Object.keys({ ...more.WATCH, ...C.watch }), kinds: more.KINDS.map(k => k[0]), slips: {}, text: [] };
for (const l of C.lessons) out.slips[l.id] = Object.keys(rules.slipsOf(l));
const none = { slips: {}, lately: null, before: null, share: () => null }, some = { ...none, slips: { misread: 9 }, share: () => .2, lately: { solves: 20, worked: 20, total: 9000 }, before: { solves: 20, worked: 20, total: 9000 } };
for (const t of more.topicsOf(C.event, C.stuck)) {
  let points; try { points = [t.points(none), t.points(some)].map(x => typeof x); } catch (e) { points = String(e); }
  out.stuck.push({ id: t.id, title: t.title, watch: t.watch, stages: t.stages, kind: t.kind, not: t.not, points, links: t.plan.map(p => p[2]?.to || null) });
  out.text.push(t.title, ...t.why, ...t.test, ...t.plan.flatMap(p => [p[0], p[1], p[2]?.words || '']), t.stop);
}
for (const [id, w] of Object.entries(C.watch)) { try { out.watch.push([id, w.read(none), typeof w.show(.5)]); } catch (e) { out.watch.push([id, String(e)]); } }
out.text.push(...Object.values(C.keys));
for (const [id, r] of Object.entries(C.rounds)) {
  const l = C.lessons.find(x => x.id === id), kinds = typeof r.do[0] === 'string' ? [r.do] : r.do; out.rounds[id] = [];
  for (const [n, [kind, a, b]] of kinds.entries()) {
    const row = { kind, bar: r.bar || null };
    if (kind === 'read' || kind === 'next') row.cases = rules.casesOf(C.p.data.cases, a).length;
    if (kind === 'do') { row.text = a; if (b?.scramble && b.scramble !== true) row.cases = rules.casesOf(C.p.data.cases, b.scramble).length; row.asks = b || {}; out.text.push(a); }
    if (kind === 'move') row.moves = a;
    if (kind === 'ask') { row.questions = a.map(([q, answers, why]) => [q, answers.length, new Set(answers).size, !!why]); out.text.push(...a.flatMap(([q, answers, why]) => [q, ...answers, why])); }
    if (kind === 'task') row.task = a;
    const host = new El('round'), heard = [];
    try {
      await runRound(host, C, l, { n, warm: false, fresh: 'Next round', next() {}, trouble() {}, why() {}, done: x => heard.push(x) });
      for (let i = 0; i < 200 && /One moment/.test(host.innerHTML); i++) await wait(25);
      row.html = host.innerHTML.slice(0, 260);
      if (/That did not work/.test(host.innerHTML)) row.failed = host.innerHTML.slice(0, 300);
    } catch (e) { row.failed = e.stack?.slice(0, 500) || String(e); }
    out.rounds[id].push(row);
  }
}
// a check-up goes on with the number of rounds you have done, and still asks only what the app can judge
out.selfJudged = [];
for (const id of C.check) for (const n of [1, 2]) {
  const host = new El('check'); await runRound(host, C, C.lessons.find(l => l.id === id), { n, judged: true, warm: false, fresh: 'Go on', next() {}, trouble() {}, why() {}, done() {} });
  if (/data-ok/.test(host.innerHTML)) out.selfJudged.push([id, n]);
}
const deep = el => (el.innerHTML || '') + [...(el.kids?.values() || [])].map(deep).join('');                    // the stub keeps what was put into an inner element there
const inner = () => { const id = /id="(\w+)"><\/div><\/div>$/.exec(view.innerHTML)?.[1]; return id ? deep(document.querySelector('#' + id)) : view.innerHTML.split('</h1>').pop(); };
const pages = {};
for (const at of ['lessons', 'checkup', 'stuck', ...C.lessons.map(l => 'lesson:' + l.id)]) { try { await app.switchTab(C.tab || C.event, at); await wait(at.startsWith('lesson:') ? 40 : 250); pages[at] = at === 'stuck' && !/<button|<details/.test(inner()) || /no such event|That did not work/.test(deep(view) + inner()) ? 'BROKEN ' + inner().slice(0, 400) : view.innerHTML.length; } catch (e) { pages[at] = 'FAILED ' + e.stack; } }
out.pages = pages;
console.log('RESULT ' + JSON.stringify(out)); process.exit(0);
