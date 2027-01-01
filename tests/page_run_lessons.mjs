// The Timer page, extra sets, the Roux plan, and a lesson of every event. One part of the page run, see test_pages_run.py.
import { El, S, app, btn, done, fakeMenu, hooks, J, log, out, send, total, view, wait, web } from './page_base.mjs';
const { placeOf } = await import(web + 'progress.js'), { store } = await import(web + 'store.js');
const my = await import(web + 'myevents.js'), sd = await import(web + 'sets-data.js');

// The Timer page: keys, undo, any key stops, the large timer, the goal and your own scrambles
{
  const made = [], create = document.createElement;
  document.createElement = t => { const el = create(t); if (t === 'dialog') made.push(el); return el; };
  const until = async f => { for (let i = 0; i < 2400; i++) { if (await f()) return; await wait(25); } throw new Error(`waited too long for ${f}, timer ${S.mounted?.timer?.state()}, scramble ${el('#tScr').textContent}, hint ${el('#tHint').textContent}`); };   // a busy machine is slow, not wrong, and the first Skewb scramble works out a table
  const answer = i => made.at(-1).onclick({ target: { dataset: { i: String(i) } } });
  const press = (k, target = {}) => { const e = { key: k, code: k === ' ' ? 'Space' : '', target, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
    for (const f of document.ls.keydown.slice()) if (!e.stopped) f(e); return e; };
  const release = () => document.ls.keyup.slice().forEach(f => f({ code: 'Space', key: ' ', target: {}, preventDefault() {} }));
  const rows = async () => (await J('/api/solve-list?event=skewb&session=main')).rows;
  const start = async () => { await until(() => S.mounted?.timer?.state() === 'idle' && /^(?!.*…).{6,}/s.test(el('#tScr').textContent || '')); press(' '); await wait(30); release(); await until(() => S.mounted.timer.state() === 'running'); await wait(100); };
  const el = s => document.querySelector('#tmount').querySelector(s);
  const T = out.timer = {};
  S.settings = { ...S.settings, hold_to_start: false, any_key_stop: false };
  globalThis.gone = s => s.includes('details.menu');
  S.timerSession = {}; await app.switchTab('timer', 'skewb'); await wait(700);

  await start(); press('x'); await wait(100); T.otherKeyLeftItRunning = (await rows()).length === 0;
  press(' '); await until(() => S.mounted.timer.state() === 'idle'); release();
  press('d'); await wait(250); T.quietAfterStop = (await rows())[0].penalty;
  await wait(500);
  press('d', { matches: () => true }); await wait(200); T.whileTyping = (await rows())[0].penalty;
  press('d'); await until(async () => (await rows())[0].penalty === 'DNF'); await wait(100); T.dnf = (await rows())[0].penalty;
  press('d'); await until(async () => (await rows())[0].penalty === ''); await wait(100); press('2'); await until(async () => (await rows())[0].penalty === '+2'); T.plus = (await rows())[0].penalty;
  await wait(100); press('Delete'); await until(() => document.querySelector('#toast').innerHTML.includes('data-undo')); T.deleted = (await rows()).length;
  const bar = document.querySelector('#toast'); T.offered = bar.innerHTML.includes('data-undo');
  await bar.querySelector('[data-undo]').onclick(); await until(async () => (await rows()).length); T.restored = (await rows()).length;
  press('c'); await wait(100); made.at(-1).querySelector('.answer').value = 'slipped'; answer(0); await until(async () => (await rows())[0].note); T.comment = (await rows())[0].note;

  await wait(200);
  await send('/api/solve-list/info', { event: 'skewb', session: 'main', goal_ms: 60000 });
  await S.mounted.timer.refresh(); await until(() => el('#tGoal').textContent); T.goal = el('#tGoal').textContent;

  el('#tBig').onclick(); T.big = el('.timer').classList.contains('big');
  press('Escape'); T.left = !el('.timer').classList.contains('big');

  el('#tOwn').onclick(); await wait(50);
  document.querySelector('dialog.ask textarea').value = "R U' B\nR Q"; answer(0); await until(() => made.at(-1).innerHTML.includes('Line 2:'));
  T.problem = made.at(-1).innerHTML.includes('Line 2:');
  document.querySelector('dialog.ask textarea').value = "1) R U' B\n2) L R U\n3) B' L'"; answer(0); await until(() => el('#tScr').textContent === "R U' B");
  T.first = [el('#tScr').textContent, el('#tExtra').innerHTML.includes('1 of 3, 2 left')];
  await app.switchTab('timer', 'skewb'); await until(() => el('#tScr').textContent && el('#tScr').textContent !== '…'); await wait(100); T.again = el('#tScr').textContent;
  await start(); press(' '); await until(() => el('#tScr').textContent === 'L R U' && S.mounted.timer.state() === 'idle'); release(); T.next = [(await rows())[0].scramble, el('#tScr').textContent];
  const stopButton = { target: { dataset: { ownStop: '' }, closest: () => null } };
  el('#tExtra').onclick(stopButton); await until(() => el('#tScr').textContent !== 'L R U'); T.stopped = el('#tScr').textContent !== "L R U";

  S.settings.any_key_stop = true; await app.switchTab('timer', 'skewb'); await wait(700);
  const before = (await rows()).length;
  await start(); press('k'); await until(async () => (await rows()).length > before); T.anyKey = (await rows()).length - before;
  await start(); press('Escape'); await wait(300); T.escCancels = (await rows()).length - before;
  S.settings.any_key_stop = false; document.createElement = create; globalThis.gone = null;

  const more = await import(web + 'timer-more.js');
  T.bar = more.barHtml({ count: 30, best: 9000, mo3: null, ao5: 10000, ao25: 11000, ao50: null, mean: 12000 }, ['mo3', 'ao5', 'ao25', 'ao50', 'mean']);
  T.needed = [more.neededText([14000, 15000, 16000, 15000], 15000), more.neededText([20000, 20000, 20000, 20000], 15000), more.neededText([1, 2, 3], 15000)];
}

fakeMenu();
// angles that look the same are one angle
const { sameAngles } = await import(web + 'angles.js'); out.same = {};
for (const st of ['oll', 'pll']) for (const c of S.data.stages[st]) { const s = sameAngles(st, c); if (s !== '0123') out.same[c.id] = s; }
// only 4x4 blindfolded is picked: its cases are repeated there
{
  const kv = (await import(web + 'store.js')).store, had = kv.getItem('myEvents');
  out.at4 = [placeOf('bigbld', ['wing-KAB']).tab]; my.setMine(['fourbld']);
  out.at4.push(placeOf('bigbld', ['wing-KAB']).tab, placeOf('bigbld', ['wing-KAB', 't-CAB']).tab);
  had === null ? kv.removeItem('myEvents') : kv.setItem('myEvents', had);
}

// ZBLS and SBLS: a round ends on the Done page, and the lesson offers where else to look
out.pairs = {};
for (const [pack, link] of [['zbls', 'data-go="pack:vls"'], ['sbls', '<h2>An order to learn it</h2>']]) {
  S.setsIds = [(await J(`/api/sets/cases?pack=${pack}`)).cases[0].id]; await app.switchTab('sets', `due:${pack}`);
  const el = document.querySelector('#tq'), skip = () => el.querySelector('[data-skip]');
  for (let i = 0; i < 100 && !skip().onclick; i++) await wait(50);
  await skip().onclick(); await wait(50); const done = /<h3>Done/.test(el.innerHTML);
  await app.switchTab('sets', `lesson:${pack}`); out.pairs[pack] = [done, view.innerHTML.includes(link)];
}

// the Roux plan: a COLL case known says nothing about Roux

await send('/api/state/sets/' + (await J('/api/sets/cases?pack=coll')).cases[0].id, { status: 'learning' });
const plan = async () => { await app.switchTab('roux', 'plan'); await wait(600); return document.querySelector('#roux'); };
const first = async () => /data-go="lesson:(\w+)">Open the lessons/.exec((await plan()).innerHTML)?.[1];
store.removeItem('rouxOpened'); out.rouxStart = [await first()]; store.setItem('rouxOpened', 'what'); out.rouxStart.push(await first());
// one case of each pack of the plan to repeat: one round has both, and More sets leads back
for (const pack of ['cmll', 'eo4a']) await send('/api/state/sets/' + (await J(`/api/sets/cases?pack=${pack}`)).cases[0].id, { status: 'learning' });
store.setItem('rouxOpened', 'what,hold,moves');
await (await plan()).onclick({ target: btn({ work: '' }) }); await wait(800);
const SD = sd.SD, round = document.querySelector('#tq');
out.mixed_round = { packs: [...new Set(SD.cases.map(c => c.set))].sort(), back: view.innerHTML.includes('data-go="roux"') };
for (let n = 0; n < 40 && !/<h3>Done/.test(round.innerHTML); n++) { await round.querySelector('[data-skip]').onclick?.(); await wait(80); }
out.mixed_round.done = /<h3>Done/.test(round.innerHTML);
await app.switchTab('stats'); await app.switchTab('sets', 'lesson:sbls'); out.mixed_round.cleared = !view.innerHTML.includes('data-go="roux"');
// a lesson of every event is drawn with its parts, and the tick changes its line in the list
out.lessons = {};
{
  const deep = el => (el.innerHTML || '') + [...el.kids.values()].map(deep).join(''), all = () => deep(view) + [...document.kids.values()].map(deep).join('');
  const until = async f => { let v; for (let t = 0; t < 120 && !(v = f()); t++) await wait(25); return v; };
  const old = new Set();
  for (const ev of ['fto', 'mega', 'sq', 'four', 'two', 'pyra', 'skewb', 'oh', 'fourbld', 'fmc', 'roux', 'mbld', 'bld']) {
    await app.switchTab(ev, ev === 'bld' ? 'course' : 'lessons'); await wait(150);
    const ids = () => [...all().matchAll(ev === 'bld' ? /lesson-row[^>]*data-l="([\w-]+)"/g : /lesson-row[^>]*data-go="lesson:([\w-]+)"/g)].map(x => x[1]);
    const first = await until(() => ids().find(x => !old.has(x))) || ids()[0]; ids().forEach(x => old.add(x));          // the stand-in page keeps the lists of the events before
    app.switchTab(ev, `lesson:${first}`);
    out.lessons[ev] = [first ? !!await until(() => all().includes(`data-did="${ev}:`)) : 'no list']; if (first && !out.lessons[ev][0]) out.lessons[ev].push(first, all().slice(0, 600));
  }
}
{ const P = await import(web + 'lesson-parts.js');
  out.parts = [P.textHtml(['a <b>', ['one', 'two'], { table: [['h'], ['c']] }]), P.partsHtml({ slips: ['s'], doit: [['practice:x', 'Go', 'Do it.']] })];
  document.ls.change?.forEach(f => f({ target: { dataset: { did: 'fto:centre' }, checked: true } })); out.parts.push(P.isDone('fto', 'centre')); P.setDone('fto', 'centre', false); out.parts.push(P.isDone('fto', 'centre')); }

// Film my solves, with a camera that is not there, and a solve on the cube on the screen
{
  const { made, fakeCamera, FakeRecorder } = await import('./film_fake.mjs');
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { value: fakeCamera(), configurable: true }); globalThis.MediaRecorder = FakeRecorder;
  El.prototype.pause = function () { this.paused = true; }; El.prototype.play = function () { this.paused = false; return Promise.resolve(); }; El.prototype.load = () => {};
  const until = async f => { for (let i = 0; i < 2400; i++) { if (await f()) return; await wait(25); } throw new Error(`waited too long for ${f}`); };
  const press = k => { const e = { key: k, code: k === ' ' ? 'Space' : '', target: {}, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
    for (const f of document.ls.keydown.slice()) if (!e.stopped) f(e); };
  const release = () => document.ls.keyup.slice().forEach(f => f({ code: 'Space', key: ' ', target: {}, preventDefault() {} }));
  const mount = () => document.querySelector('#tmount'), F = out.film = {};
  S.timerSession = {}; S.screen = false; S.settings = { ...S.settings, hold_ms: 0, any_key_stop: false }; store.setItem('inspect:skewb', '0');
  await app.switchTab('timer', 'skewb');
  const panel = mount().querySelector('.tfilm'), el = s => panel.querySelector(s), video = el('video');
  await until(() => S.mounted.timer.state() === 'idle' && (mount().querySelector('#tScr').textContent || '').length > 5);
  F.beforeClick = made.asked.length;
  await el('[data-on]').onchange({ target: { checked: true } });
  F.opened = [made.asked.length, made.asked[0].audio, video.srcObject === made.streams[0], el('.filmbody').hidden];
  press(' '); await wait(40); release(); await until(() => S.mounted.timer.state() === 'running'); await wait(80);
  press(' '); release(); await until(() => /^blob:/.test(video.src || ''));
  F.clip = [el('[data-play]').disabled, el('[data-save]').disabled];
  await app.switchTab('stats'); F.closed = [made.streams.every(s => s.track.stopped), made.recorders.every(r => r.state === 'inactive')];

  // the cube on the screen: scrambled, the first turn starts the clock, solved stops it
  const P = out.screen = {};
  S.timerSession = { '3x3': 'on-screen cube' }; store.setItem('inspect:3x3', '0'); await app.switchTab('timer', '3x3');
  const q = s => mount().querySelector(s);
  await until(() => S.mounted?.state?.() === 'ready');
  const back = q('[data-scr]').textContent.trim().split(/\s+/).reverse().map(m => m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : `${m}'`);
  S.mounted.turn('y'); P.rotation = S.mounted.state(); S.mounted.turn("y'");
  S.mounted.turn(back[0]); P.first = S.mounted.state(); await wait(30); back.slice(1).forEach(m => S.mounted.turn(m));
  await until(() => S.mounted.state() === 'done' && q('[data-list]').innerHTML.includes('<td>'));
  const saved = (await J('/api/solves?event=3x3&session=on-screen%20cube')).solves;
  P.saved = [saved.length, saved[0].time_ms > 0, saved[0].extra.turns === back.length, saved[0].extra.moves === ['y', "y'", ...back].join(' ')];
  P.shown = q('[data-result]').innerHTML.includes('turns a second');
  press('n'); await until(() => S.mounted.state() === 'ready'); press('r'); press('Escape'); P.givenUp = [S.mounted.state(), (await J('/api/solves?event=3x3&session=on-screen%20cube')).solves.length];
  S.screen = false; S.timerSession = {}; await app.switchTab('stats');
}

done();
