// Runs the real pages against a test server and prints what happened as JSON. See tests/test_pages_run.py.
import { El, log, hooks, wait, web, btn } from './page_stub.mjs';
document.documentElement.style.removeProperty = () => {};
const { S } = await import(web + 'core.js'), app = await import(web + 'app.js');
const view = document.querySelector('#view');
for (let i = 0; i < 800 && !(S.data && view.innerHTML.includes('Due in your events')); i++) await wait(25);   // the app starts by itself, slower on a busy machine
await wait(300);
// each result is named as it comes, so a run that hangs says where
const out = new Proxy({}, { set(o, k, v) { console.log('AT', k); o[k] = v; return true; } }), J = async u => (await fetch(u)).json();
const send = (u, b, method = 'PUT') => fetch(u, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const total = async (e, s) => (await J(`/api/solve-list?event=${e}&session=${s}`)).total;

// every alg drill, from its last case to the Done page
const { EVENT } = await import(web + 'progress.js');
out.drills = {};
for (const [event, id] of Object.entries(JSON.parse(process.env.DRILLS))) {
  const v = EVENT[event] || { tab: 'sets', page: 'due:coll', ids: 'setsIds' };
  S[v.ids] = [id]; await app.switchTab(v.tab, v.page);
  const el = document.querySelector('#tq'), skip = () => el.querySelector('[data-skip]');
  for (let i = 0; i < 100 && !skip().onclick; i++) await wait(50);
  try { await skip().onclick(); for (let i = 0; i < 100 && !/<h3>Done/.test(el.innerHTML); i++) await wait(50); out.drills[event] = [/<h3>Done/.test(el.innerHTML), /data-go="plan"/.test(el.innerHTML)]; }
  catch (e) { out.drills[event] = e.message; }
}

// All solves opens the event it was asked for
out.asked = {};
for (const ev of ['fto', '4bld', '5bld', 'free', 'something']) { log.length = 0; S.timerSession = {}; await app.switchTab('solves', { event: ev, session: 'main' }); out.asked[ev] = log.find(x => x.includes('/api/solve-list?')); }

// a failed undo can be tried again
await app.switchTab('solves', { event: '3x3', session: 'other' });
const id = (await J('/api/solve-list?event=3x3&session=other')).rows[0].id;
await view.onclick({ target: btn({ toggle: String(id) }) }); await view.onclick({ target: btn({ act: 'one' }) });
out.deleted = await total('3x3', 'other');
hooks.push(u => { if (u.includes('/restore')) throw new TypeError('Failed to fetch'); });
await view.onclick({ target: btn({ act: 'undo' }) }).catch(() => {}); hooks.length = 0;
await view.onclick({ target: btn({ act: 'undo' }) }); out.undone = await total('3x3', 'other');

// Mark all, and another session before the answer
let go; hooks.push(u => u.includes('/ids') ? new Promise(r => { go = r; }) : null);
const marking = view.onclick({ target: btn({ act: 'markall' }) }); await wait(50);
await view.onchange({ target: { id: 'sses', value: 'main', dataset: {} } }); go(); await marking; await wait(50); hooks.length = 0;
out.marked = /\d+ marked/.test(document.querySelector('#sbar').innerHTML);

// Next scramble, and the solve starts before it has come
const { mountTimer } = await import(web + 'timer.js'), root = new El('t'); let slow = null, k = 0;
const t = mountTimer(root, { event: 'fto', session: 'race', hold: 0, scramble: () => ++k === 1 ? Promise.resolve({ scramble: 'first', extra: {} }) : new Promise(r => { slow = () => r({ scramble: 'second', extra: {} }); }) });
const key = n => document.ls[n].slice().forEach(f => f({ code: 'Space', key: ' ', target: {}, preventDefault() {} }));
await wait(200); root.querySelector('#tNew').onclick(); await wait(20); key('keydown'); await wait(40); key('keyup'); await wait(60);
slow(); await wait(60); key('keydown'); await wait(20); key('keyup'); await wait(400);
out.raced = (await J('/api/solve-list?event=fto&session=race')).rows.map(x => x.scramble); t.destroy();

// where the 4x4 corner parity is repeated
const { placeOf } = await import(web + 'progress.js');
await send('/api/state/bigbld/cpar-4', { status: 'learning' });
const v = placeOf('bigbld', ['cpar-4']); S[v.ids] = ['cpar-4']; await app.switchTab(v.tab, v.page); await wait(500);
out.parity = [v.tab, document.querySelector('#bbdr').innerHTML.includes('No case is due')];
out.mixed = placeOf('bigbld', ['cpar-4', 't-CAB']).tab;

// the plan of big blindfolded does not draw over another page
const { BB } = await import(web + 'bigbld-data.js'); BB.redraw = () => {}; await app.switchTab('fourbld', 'lessons'); out.redraw = BB.redraw;
BB.redraw = () => {}; await app.switchTab('fivebld', 'levels'); out.levelsRedraw = BB.redraw;

// 1LLL: the OLL shapes first, then the cases of one shape
await app.switchTab('sets', 'pack:1lll'); await wait(500);
const shapes = view.innerHTML; out.shapes = [(shapes.match(/data-go="pack:1lll:OLL /g) || []).length, shapes.includes('with a one-alg answer'), shapes.includes('case-card')];
await app.switchTab('sets', 'pack:1lll:OLL 1'); await wait(1500);
out.lll = (await (await import(web + 'sets-data.js')).SD.load()).cases.map(c => c.set);
// a slow pack does not replace the one that is open
const sd = await import(web + 'sets-data.js'); let rel; hooks.push(u => u.includes('pack=ollcp') ? new Promise(r => { rel = r; }) : null);
sd.choose('ollcp'); const a = sd.SD.load(); await wait(20); sd.choose('coll'); await sd.SD.load(); rel(); await a; hooks.length = 0;
out.pack = sd.SD.cases[0].set;
// a click on an icon style applies it at once and keeps it
await app.switchTab('settings'); await wait(500);
const offered = view.innerHTML.match(/data-icons="(\w+)"/g)?.length;
document.querySelector('#iconstyles').onclick({ target: btn({ v: 'puzzle' }) }); await wait(300);
out.icons = [offered, document.documentElement.dataset.icons, (await J('/api/prefs')).icons];
// profiles: a name is text and never markup, the side line comes with a second one, and a page left behind says so
const kid = (await (await send('/api/profiles', { name: '<b>Kid</b>' }, 'POST')).json()).id;
await app.switchTab('settings'); await wait(500);
const pf = await import(web + 'profiles.js'); pf.profileLine(await pf.listProfiles());
out.profiles = [view.innerHTML.includes('&lt;b&gt;Kid&lt;/b&gt;'), view.innerHTML.includes('<b>Kid</b>'), document.querySelector('#who').textContent];
const { api } = await import(web + 'core.js'), own = p => fetch(`/api/profiles/${p}/open`, { method: 'POST', headers: { 'x-cfop': '1' } });
await own(kid); out.stale = [await api('/api/prefs').then(() => 'answered', e => e.message), document.body.innerHTML.includes('id="stale"')];
await own('main'); await fetch(`/api/profiles/${kid}`, { method: 'DELETE' });
// the trainers beside the Cross page
out.openings = await (await import('./openings_run.mjs')).run(app, (await import(web + 'store.js')).store);
// Type the alg: the page, a wrong alg, the right one
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
El.prototype.getContext = () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });      // the 3D player draws on a canvas
const tq = s => document.querySelector(s);
await app.switchTab('type', '333:pll:T'); await wait(300);
const form = () => tq('#tform'), res = () => tq('#tres').innerHTML;
tq('#tin').value = "R U R' U'"; await form().onsubmit({ preventDefault() {} }); await wait(200);
out.typed = [/<h2>PLL T/.test(tq('#tcase').innerHTML), res().includes('Not solved')];
tq('#tin').value = S.data.stages.pll.find(c => c.id === 'T').algs[0].alg; await form().onsubmit({ preventDefault() {} }); await wait(200);
out.typed.push(res().includes('Solved.'));

// recognition with only the corners in view lists what cannot be told apart
const { store } = await import(web + 'store.js'); store.setItem('flashPick', JSON.stringify({ event: '333', set: 'pll', view: 'corners' }));
await app.switchTab('flash'); await wait(300);
out.alike = [view.innerHTML.includes('Look the same from here'), view.innerHTML.includes('Corners only')];

// More sets in the recognition trainer: a small pack whole, a large one part by part, and a round of it
out.flashSets = [];
for (const set of ['coll', 'zbll.1', 'vls.0']) {
  store.setItem('flashPick', JSON.stringify({ event: 'sets', set })); await app.switchTab('flash');
  for (let t = 0; t < 80 && !/\d+ cases\. Choose/.test(view.innerHTML); t++) await wait(25);
  const at = [+/(\d+) cases\. Choose/.exec(view.innerHTML)?.[1], view.innerHTML.includes('id="fpart"')];
  document.querySelector('#fgo').onclick(); await wait(100); at.push((view.innerHTML.match(/<button data-key=/g) || []).length); out.flashSets.push(at);
}

// what usually costs time: a step's button opens its drill
await app.switchTab('lessons', 'time'); await wait(500);
out.time = view.innerHTML.includes('1. ');
view.onclick({ target: btn({ range: '15' }) }); await wait(500);
view.onclick({ target: btn({ step: '1' }) }); await wait(300); out.timeGo = S.tab;
// My events, the home view on Today, the print sheet and "you are here" without a time
const my = await import(web + 'myevents.js'), home = await import(web + 'home.js');
const menu = ['333', 'oh', 'two', 'bld', 'fourbld'].map(id => Object.assign(new El(), { dataset: { event: id } }));
menu.forEach((g, i) => { g.querySelector('.evhead').textContent = ['3x3', 'One-handed', '2x2', 'Blindfolded', '4x4 blindfolded'][i]; });
document.querySelectorAll = s => s === '#tabs .event' ? menu : [];
document.querySelector('#tabs').querySelector = () => null;             // the stub has no menu to move about
const all = my.mine(), events = ['333', 'two', 'pairs'].map(event => ({ event, due: ['a'] }));
out.fresh = [my.picked(), home.homeHtml(events, '').match(/<b>[^<]*<\/b>/g)];
my.setMine(['two', 'bld', 'gone']); out.mine = [my.mine(), my.isMine('333'), home.homeHtml(events, '').match(/<b>[^<]*<\/b>/g), home.mineLeft({ type: 'timer', event: '3x3' }), home.mineLeft({ type: 'timer', event: '2x2' })];
my.setMine(all); out.back = store.getItem('myEvents');
// the last lesson of a hidden event is not offered
S.tab = 'two'; document.querySelector('#view h1').textContent = '1. Only <corners>';
home.noteVisit('two', 'lesson:cube'); await wait(100);
out.left = [home.lastOf('Lesson')?.arg, /Only &lt;corners&gt;/.test(home.homeHtml([], ''))];
my.setMine(['bld']); out.leftHidden = home.lastOf('Lesson') ?? null; my.setMine(null);
await app.switchTab('session'); await wait(800); out.today = view.innerHTML.includes('Due in your events');
await app.switchTab('two', 'library'); await wait(800); out.printButton = view.innerHTML.includes('data-printsheet');
await app.switchTab('settings'); await wait(500); out.settings = ['id="myevents"', 'data-seg="textsize"'].every(x => view.innerHTML.includes(x));
const { sheetHtml } = await import(web + 'printsheet.js');
out.sheet = sheetHtml('A <b>', [{ name: '<i>', more: '', alg: 'R U', pic: '<svg/>' }]);
await send('/api/solves', { event: '4bld', session: 'main', scramble: 'R', time_ms: 600000, penalty: '', splits: [], extra: {} }, 'POST');
await app.switchTab('fourbld', 'levels'); await wait(1500); out.levels = view.innerHTML.match(/you are at level \d|, you are here/g);
// The Timer page: keys, undo, any key stops, the large timer, the goal and your own scrambles
{
  const made = [], create = document.createElement;
  document.createElement = t => { const el = create(t); if (t === 'dialog') made.push(el); return el; };
  const until = async f => { for (let i = 0; i < 400 && !await f(); i++) await wait(25); };   // a busy machine is slow, not wrong
  const answer = i => made.at(-1).onclick({ target: { dataset: { i: String(i) } } });
  const press = (k, target = {}) => { const e = { key: k, code: k === ' ' ? 'Space' : '', target, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
    for (const f of document.ls.keydown.slice()) if (!e.stopped) f(e); return e; };
  const release = () => document.ls.keyup.slice().forEach(f => f({ code: 'Space', key: ' ', target: {}, preventDefault() {} }));
  const rows = async () => (await J('/api/solve-list?event=skewb&session=main')).rows;
  const start = async () => { await until(() => S.mounted?.timer?.state() === 'idle' && el('#tScr').textContent?.length > 5); press(' '); await wait(30); release(); await until(() => S.mounted.timer.state() === 'running'); await wait(100); };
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
  for (const ev of ['fto', 'mega', 'sq', 'four', 'two', 'pyra', 'skewb', 'oh', 'fourbld', 'fmc', 'roux', 'mbld', 'bld']) {
    app.switchTab(ev, ev === 'bld' ? 'course' : 'lessons');
    const first = await until(() => all().match(ev === 'mbld' || ev === 'bld' ? /lesson-row[^>]*data-l="([\w-]+)"/ : /lesson-row[^>]*data-go="lesson:([\w-]+)"/)?.[1]);
    app.switchTab(ev, `lesson:${first}`);
    out.lessons[ev] = [first ? !!await until(() => all().includes(`data-did="${ev}:`)) : 'no list'];
  }
}
{ const P = await import(web + 'lesson-parts.js');
  out.parts = [P.textHtml(['a <b>', ['one', 'two'], { table: [['h'], ['c']] }]), P.partsHtml({ slips: ['s'], doit: [['practice:x', 'Go', 'Do it.']] })];
  document.ls.change?.forEach(f => f({ target: { dataset: { did: 'fto:centre' }, checked: true } })); out.parts.push(P.isDone('fto', 'centre')); P.setDone('fto', 'centre', false); out.parts.push(P.isDone('fto', 'centre')); }

// setting up: every step can be drawn and passed, for each of the answers
{
  const { renderWelcome } = await import(web + 'welcome.js'); out.welcome = {};
  for (const level of ['beginner', 'twolook', 'some', 'all', 'other']) {
    const steps = out.welcome[level] = [], h1 = () => view.innerHTML.match(/<h1[^>]*>([^<]*)/)?.[1];
    try {
      await renderWelcome(true);
      const pick = { target: { closest: s => s === '[data-level]' ? { dataset: { level } } : null } }, next = { detail: 1, target: { closest: s => s === '[data-w]' ? { dataset: { w: 'next' } } : null } };
      await document.querySelector('.choices').onclick(pick); await wait(150); steps.push(h1());
      for (let i = 0; i < 5 && !view.innerHTML.includes('>Finish</button>'); i++) { const was = h1(); view.onclick(next); view.onclick({ ...next, detail: 2 }); for (let t = 0; t < 60 && h1() === was; t++) await wait(50); steps.push(h1()); }     // twice: a double click skips nothing
    } catch (e) { steps.push(e.message); }
  }
  // a double click on the first answer saves one plan, not two: the second would replace the plan you can go back to
  await renderWelcome(true); log.length = 0;
  const pickNew = { target: { closest: s => s === '[data-level]' ? { dataset: { level: 'new' } } : null } }, choices = document.querySelector('.choices');
  choices.onclick(pickNew); choices.onclick(pickNew); await wait(900);
  out.plansSaved = log.filter(x => x.startsWith('POST /api/program ')).length;
  document.documentElement.classList.remove('welcoming');
}

// a button of an exercise inside a blindfolded lesson has no page to go to, so it stays in the lesson
{
  const inside = async word => { for (let t = 0; t < 120 && !document.querySelector('#bldbody')?.innerHTML.includes(word); t++) await wait(25); };
  await app.switchTab('bld', 'course'); await inside('lesson-row');
  const id = /lesson-row[^>]*data-l="([\w-]+)"/.exec(view.innerHTML + document.querySelector('#bldbody')?.innerHTML)?.[1];
  const body = document.querySelector('#bldbody'); body.onclick({ target: { closest: s => s === '[data-l]' ? { dataset: { l: id } } : null } }); await inside('rlesson'); await wait(300);
  const seen = log.length;
  body?.onclick({ target: { closest: s => s === '[data-go]' ? { dataset: { go: '' } } : null } }); await wait(200);
  out.staysInLesson = [body.innerHTML.includes('rlesson') && /dataset\.go/.test(String(body.onclick)), log.length === seen];
}

// how the app starts, Today without the 3x3, the menu and the tour
await (await import('./start_tour_run.mjs')).run(app, out);

// Data safety: failed saves, cancelled runs, saved files, a profile that did not open, a restore. Last: it leaves the page stale.
{
  const D = out.safety = {};
  const until = async f => { for (let i = 0; i < 400 && !await f(); i++) await wait(25); };
  const press = k => { const e = { key: k, code: k === ' ' ? 'Space' : '', target: {}, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
    for (const f of document.ls.keydown.slice()) if (!e.stopped) f(e); };
  const release = () => document.ls.keyup.slice().forEach(f => f({ code: 'Space', key: ' ', target: {}, preventDefault() {} }));
  globalThis.gone = s => s.includes('details.menu');
  S.settings = { ...S.settings, hold_to_start: false, any_key_stop: false };
  S.timerSession = { skewb: 'safety' }; await app.switchTab('timer', 'skewb');
  const el = s => document.querySelector('#tmount').querySelector(s), timer = () => S.mounted.timer;
  const rows = async () => (await J('/api/solve-list?event=skewb&session=safety')).rows;
  const ready = () => until(() => timer().state() === 'idle' && el('#tScr').textContent && el('#tScr').textContent !== '…');
  const start = async () => { await ready(); press(' '); await until(() => timer().state() === 'ready'); release(); await until(() => timer().state() === 'running'); };
  const saved = async () => { const n = (await rows()).length; await start(); press(' '); release(); await until(async () => (await rows()).length > n && timer().state() === 'idle' && el('#tPlus').disabled === false); };
  const late = () => until(() => performance.now() - timer().stopped() > 700);            // keys are dead just after a stop
  const buttons = () => ['#tPlus', '#tDnf', '#tDel'].map(s => el(s).disabled);
  const touched = () => { log.length = 0; press('2'); press('d'); press('Delete'); return log.filter(x => /^(PATCH|DELETE)|\/delete/.test(x)); };

  await saved();
  hooks.push((u, o) => { if (u === '/api/solves' && o?.method === 'POST') throw new TypeError('Failed to fetch'); });
  await start(); press(' '); release(); await until(() => el('#tAfter').innerHTML.includes('not saved')); hooks.length = 0;
  await late(); D.failed = [buttons(), touched()];
  await saved();
  await start(); press('Escape'); release(); await late(); D.cancelled = [buttons(), touched()];
  D.kept = (await rows()).map(x => x.penalty);
  // a solve deleted, a run cancelled, then the delete undone: the solve comes back but is not "the one you just did"
  await saved(); await late();
  const bar = document.querySelector('#toast'), was = bar.sets || 0;
  press('Delete'); await until(() => (bar.sets || 0) > was && bar.innerHTML.includes('data-undo'));
  const undo = bar.querySelector('[data-undo]').onclick;
  await start(); press('Escape'); release(); await undo(); D.undone = [(await rows()).length, timer().last()];
  globalThis.gone = null;

  // saved files: fetched like everything else, under the name the server gives
  const made = [], create = document.createElement;
  document.createElement = t => { const a = create(t); if (t === 'a') made.push(a); return a; };
  const said = () => bar.textContent + bar.innerHTML;
  const exportCsv = async () => { bar.innerHTML = ''; bar.textContent = ''; await view.onclick({ target: btn({ export: 'csv' }) }); await until(() => /saved/i.test(said())); return said(); };
  await app.switchTab('solves', { event: '3x3', session: 'main' });
  const ok = await exportCsv();
  D.csv = [made.map(a => [a.href.startsWith('blob:'), a.download]), ok.includes('Saved to your downloads')];
  made.length = 0;
  const { bldWords } = await import(web + 'bld-words.js'); await bldWords();
  const exportWords = document.querySelector('#wexport').onclick; await exportWords?.();
  D.words = [made.map(a => a.download), document.querySelector('#wmsg').textContent];
  D.unopened = document.body.innerHTML.match(/<div id="unopened"[^>]*>(.*?)<button/)?.[1];

  // another window restores a backup: this one is refused, and saves no file
  await send('/api/import/backup', await J('/api/export'), 'POST');
  D.restored = await api('/api/prefs').then(() => 'answered', e => e.message);
  await app.switchTab('solves', { event: '3x3', session: 'main' }).catch(() => {});
  made.length = 0;
  await bldWords().catch(() => {});
  await exportWords?.();
  D.staleWords = [made.length, document.querySelector('#wmsg').textContent];
  document.createElement = create;
}

console.log('RESULT' + JSON.stringify(out)); process.exit(0);
