// Drills, lost requests, 1LLL, Square-1 parity, settings and profiles, the trainers beside the Cross page, the home views. One part of the page run, see test_pages_run.py.
import { El, S, app, btn, done, fakeMenu, hooks, J, log, out, send, total, view, wait, web } from './page_base.mjs';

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
// Square-1 parity: the lesson, one position answered and counted to the end, and both ways of a marked shape
await app.switchTab('sq', 'parity'); await wait(800);
const sqp = () => document.querySelector('#sqpbody').innerHTML, sqq = () => document.querySelector('#sqpq').innerHTML;
out.sqParity = { learn: [S.sub, (sqp().match(/<li>/g) || []).length, /Show the 73 marked shapes/.test(sqp()), (sqp().match(/<\/text>/g) || []).length] };
await app.switchTab('sq', 'parity:exercise'); await wait(500);
const sqAsked = [document.querySelector('#sqpset summary').textContent, /data-answer="1"/.test(sqq())];
view.onclick({ target: btn({ answer: '1' }) }); const one = [/Right|Not right/.test(sqq()), (sqq().match(/<li>/g) || []).length];
view.onclick({ target: btn({ step: 'all' }) }); const whole = [(sqq().match(/<li>/g) || []).length, /listed way ends (in|without) parity/.test(sqq())];
view.onclick({ target: btn({ next: '1' }) }); out.sqParity.exercise = [...sqAsked, ...one, ...whole, /data-answer="0"/.test(sqq())];
await app.switchTab('sq', 'parity:ways:cs-36'); await wait(500);
out.sqParity.ways = [/option value="cs-36" selected/.test(sqp()), /This shape has a mark/.test(sqp()), sqp().split('Six numbers even')[1]?.split('Six numbers odd')[0].includes('the other way')];

// a click on an icon style applies it at once and keeps it
const settab = async id => { await app.switchTab('settings', id); await wait(500); return document.querySelector('#setpanel').innerHTML; };
const offered = (await settab('look')).match(/data-icons="(\w+)"/g)?.length;
document.querySelector('#iconstyles').onclick({ target: btn({ v: 'puzzle' }) }); await wait(300);
out.icons = [offered, document.documentElement.dataset.icons, (await J('/api/prefs')).icons];
// profiles: a name is text and never markup, the side line comes with a second one, and a page left behind says so
const kid = (await (await send('/api/profiles', { name: '<b>Kid</b>' }, 'POST')).json()).id;
await settab('profiles'); const people = document.querySelector('#setpanel').innerHTML;
const pf = await import(web + 'profiles.js'); pf.profileLine(await pf.listProfiles());
out.profiles = [people.includes('&lt;b&gt;Kid&lt;/b&gt;'), people.includes('<b>Kid</b>'), document.querySelector('#who').textContent];
const { api } = await import(web + 'core.js'), own = p => fetch(`/api/profiles/${p}/open`, { method: 'POST', headers: { 'x-cfop': '1' } });
await own(kid); out.stale = [await api('/api/prefs').then(() => 'answered', e => e.message), document.body.innerHTML.includes('id="stale"')];
await own('main'); await fetch(`/api/profiles/${kid}`, { method: 'DELETE' });
// the trainers beside the Cross page
out.openings = await (await import('./openings_run.mjs')).run(app, (await import(web + 'store.js')).store);
// Type the alg: the page, a wrong alg, the right one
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
out.time = view.innerHTML.includes('class="rank">1<');
view.onclick({ target: btn({ range: '15' }) }); await wait(500);
view.onclick({ target: btn({ step: '1' }) }); await wait(300); out.timeGo = S.tab;
// My events, the home view on Today, the print sheet and "you are here" without a time
const my = await import(web + 'myevents.js'), home = await import(web + 'home.js');
fakeMenu();
const all = my.mine(), events = ['333', 'two', 'pairs'].map(event => ({ event, due: ['a'] }));
out.fresh = [my.picked(), home.homeHtml(events, '').match(/<b>[^<]*<\/b>/g)];
my.setMine(['two', 'bld', 'gone']); out.mine = [my.mine(), my.isMine('333'), home.homeHtml(events, '').match(/<b>[^<]*<\/b>/g), home.mineLeft({ type: 'timer', event: '3x3' }), home.mineLeft({ type: 'timer', event: '2x2' })];
my.setMine(all); out.back = store.getItem('myEvents');
// the last lesson of a hidden event is not offered
S.tab = 'two'; Object.defineProperty(document.querySelector('#view h1'), 'childNodes', { value: [{ nodeType: 3, data: '1. Only <corners>' }] });
home.noteVisit('two', 'lesson:cube'); S.gen++; await wait(100);      // as when the code of a page arrives late
out.left = [home.lastOf('Lesson')?.arg, /Only &lt;corners&gt;/.test(home.homeHtml([], ''))];
my.setMine(['bld']); out.leftHidden = home.lastOf('Lesson') ?? null; my.setMine(null);
await app.switchTab('session'); await wait(800); out.today = view.innerHTML.includes('Due in your events');
{ // the mixed session asks for no new cases in the week before a competition
  const { store } = await import(web + 'store.js'), day = new Date(), train = async () => { const at = log.length; await document.querySelector('#train').ls.click.at(-1)(); await wait(300); const u = log.slice(at).find(x => x.includes('/api/coach/plan')); await app.switchTab('session'); await wait(500); return u; };
  day.setDate(day.getDate() + 4); const plain = await train(); store.setItem('compWeek', JSON.stringify({ date: day.toLocaleDateString('en-CA'), events: ['3x3'] })); await app.switchTab('session'); await wait(500);
  out.compTrain = [plain, await train()]; store.removeItem('compWeek');
}
await app.switchTab('two', 'library'); await wait(800); out.printButton = view.innerHTML.includes('data-printsheet');
out.settings = (await settab('events')).includes('id="myevents"') && (await settab('look')).includes('data-seg="textsize"') && (await settab('data')).includes('id="factory"')
  && !(await settab('nonsense')).includes('undefined');
const { sheetHtml } = await import(web + 'printsheet.js');
out.sheet = sheetHtml('A <b>', [{ name: '<i>', more: '', alg: 'R U', pic: '<svg/>' }]);
await send('/api/solves', { event: '4bld', session: 'main', scramble: 'R', time_ms: 600000, penalty: '', splits: [], extra: {} }, 'POST');
await app.switchTab('fourbld', 'levels'); await wait(1500); out.levels = view.innerHTML.match(/you are at level \d|, you are here/g);

done();
