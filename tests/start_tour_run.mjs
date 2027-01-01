// How the app starts and how you find your way, run on the real pages. Called by page_run_start.mjs; see test_pages_run.py.
import { El, wait, web } from './page_stub.mjs';

export async function run(app, out) {
  const { S } = await import(web + 'core.js'), { store } = await import(web + 'store.js'), my = await import(web + 'myevents.js');
  const home = await import(web + 'home.js'), view = document.querySelector('#view');
  const ids = ['333', 'oh', 'two', 'four', 'five', 'six', 'seven', 'pyra', 'skewb', 'mega', 'sq', 'fto', 'bld', 'fourbld', 'fivebld', 'mbld', 'fmc'];
  const names = { two: '2x2', bld: 'Blindfolded' }, tabs = document.querySelector('#tabs'), own = document.querySelectorAll;
  const menu = ids.map(id => Object.assign(new El(), { dataset: { event: id } }));
  menu.forEach(g => { g.querySelector('.evhead').textContent = names[g.dataset.event] || g.dataset.event; });
  // the list of events is read once from the menu, and page_run_start.mjs has read a shorter one: these are enough of it
  const known = my.mine();
  const had = ['startPage', 'lastPage', 'menuMany', 'level', 'routeDone', 'twoOpened', 'myEvents', 'navOpen'].map(k => [k, store.getItem(k)]);
  ['startPage', 'lastPage', 'level', 'routeDone', 'twoOpened', 'myEvents'].forEach(k => store.removeItem(k));

  // where the app opens
  const tab = t => ['timer', 'two', 'oll', 'session', 'lessons'].includes(t), at = (hash = '', reps = false) => home.startTarget(hash, reps, tab);
  const A = out.startAt = {};
  A.plain = at(); A.named = at('#two/library'); A.unknown = at('#nothing');
  store.setItem('level', 'new'); A.firstLesson = at(); A.hasStarted = at('', true);
  store.removeItem('level');
  store.setItem('startPage', 'library'); A.library = at();
  store.setItem('startPage', 'last'); A.nothingLeft = at(); home.noteLast('timer'); A.last = at(); home.noteLast('settings'); A.notSettings = at();
  store.removeItem('startPage'); home.noteLast('two', 'library'); A.offByDefault = JSON.parse(store.getItem('lastPage'))[0];
  const only = event => store.setItem('myEvents', event);
  only('two'); store.setItem('start:two', 'new'); A.otherNew = at(); store.setItem('twoOpened', 'cube'); A.otherBegun = at();
  store.removeItem('start:two'); store.removeItem('twoOpened');

  // Today without the 3x3, for each event that the menu of this run knows
  const T = out.eventToday = {};
  for (const event of known.filter(e => e !== '333')) {
    only(event); await app.switchTab('session'); await wait(100);
    const h = view.innerHTML;
    T[event] = { lesson: /Next lesson: 1\. |Next lesson: \d+\. /.test(h), cases: h.includes('Next cases'), plan: h.includes('data-plan'),
      three: /check-up|Study plan<\/h3>|Your parts|tchoices|OLL \d/.test(h) };
  }
  // the timer opens on that event
  only('two'); S.timerEvent = undefined; await app.switchTab('timer'); await wait(300); out.timerOn = S.timerEvent; S.timerEvent = '3x3';
  store.removeItem('myEvents');
  await app.switchTab('session'); await wait(300); out.with333 = view.innerHTML.includes('check-up');
  // a title that names its event says it once
  store.setItem('leftLibrary', JSON.stringify([{ g: 'two', tab: 'two', arg: 'library', title: '2x2 library' }, { g: '333', tab: 'oll', arg: null, title: 'OLL' }]));
  out.titled = home.homeHtml([], '').includes('>2x2 library<') && !home.homeHtml([], '').includes('2x2: 2x2');

  // one group of the menu open at a time, unless the setting says several
  const fold = id => tabs.onclick({ target: { closest: s => s === '[data-toggle]' ? { dataset: { toggle: id }, blur() {} } : null } });
  store.removeItem('menuMany'); store.setItem('navOpen', '333'); fold('two'); out.oneOpen = store.getItem('navOpen');
  store.setItem('menuMany', '1'); fold('bld'); out.manyOpen = store.getItem('navOpen'); fold('bld'); out.closed = store.getItem('navOpen');
  // the menu scrolls until the marked entry is between its name and its foot
  const bits = { '.brand': { offsetHeight: 90 }, '.navfoot': { offsetHeight: 250 } }, none = tabs.querySelector;       // page_run_start.mjs left the menu without parts
  tabs.querySelector = s => bits[s] || null;
  const scroll = (top, entry) => { Object.assign(tabs, { clientHeight: 800, scrollTop: top }); app.keepInView({ offsetTop: entry, offsetHeight: 30 }); return tabs.scrollTop; };
  const styled = globalThis.getComputedStyle; let holds = 'sticky'; globalThis.getComputedStyle = () => ({ position: holds });
  out.scrolled = [scroll(0, 1795), scroll(1500, 400), scroll(100, 300)]; holds = 'static'; out.scrolled.push(scroll(0, 1795)); globalThis.getComputedStyle = styled;

  // the tour
  const tour = await import(web + 'tour.js');
  globalThis.innerWidth = 1200; globalThis.innerHeight = 800; globalThis.removeEventListener = () => {};
  const made = [], create = document.createElement;
  document.createElement = t => { const el = create(t); if (t === 'dialog') made.push(el); return el; };
  await app.switchTab('settings'); await wait(300);
  const visits = store.getItem('leftLibrary'), missing = document.missing;
  document.missing = s => s !== '#grid' && missing(s);                    // the tour opens the case library too
  tour.startTour(); tour.startTour();
  const dlg = made[0], card = () => dlg.querySelector('.tourcard').innerHTML, count = () => card().match(/(\d+) of (\d+)/)?.slice(1).map(Number);
  const key = (k, target = {}) => dlg.onkeydown({ key: k, target, preventDefault() {}, stopPropagation() {} });
  const R = out.tour = { dialogs: made.length, first: count(), pages: [], titles: [] };
  for (let n = 1; n <= R.first[1]; n++) { R.pages.push(S.tab); R.titles.push(card().match(/<h2[^>]*>([^<]*)/)[1]); await wait(120); if (n < R.first[1]) key('ArrowRight'); }
  key('ArrowRight'); R.stopsAtTheEnd = count()[0] === R.first[1];
  key('ArrowLeft'); R.back = count()[0];
  key('ArrowLeft', { matches: () => true }); R.typing = count()[0];
  key('Escape'); await wait(500);
  R.closed = [tour.touring(), S.tab]; R.visitsKept = store.getItem('leftLibrary') === visits; document.missing = missing;
  document.createElement = create;
  // a guide: it waits, goes on where you left it, and counts the first case once, and only if you did it
  {
    const { startGuide, leftAt, guiding } = await import(web + 'atlas-guide.js'), first = await import(web + 'first-case.js'), { log, hooks } = await import('./page_stub.mjs');
    const dialogs = [], make = document.createElement; document.createElement = t => { const x = make(t); if (t === 'dialog') dialogs.push(x); return x; };
    let act = null; const heard = [];
    const guide = { id: 'test', name: 'Test', steps: [{ id: 'a', pose: 'speak', title: 'A', say: '1' }, { id: 'b', pose: 'turn', waits: true, title: 'B', say: '2', stage: (h, g) => { act = g; return { key: e => { heard.push(e.key); return e.key === 'r'; } }; } },
      { id: 'c', pose: 'done', title: 'C', say: m => m.seen ? 'seen' : 'new' }] };
    const last = () => dialogs[dialogs.length - 1], html = () => last().querySelector('.tourcard').innerHTML, foot = () => last().querySelector('.tourcard').querySelector('.gfoot').innerHTML;
    const press = k => last().onkeydown({ key: k, target: {}, preventDefault() {}, stopPropagation() {} });
    const U = out.guide = {};
    await app.switchTab('settings'); await wait(200); const before = store.getItem('leftLibrary');
    startGuide(guide); startGuide(guide); await wait(50); U.one = [dialogs.length, guiding()];
    press('ArrowRight'); await wait(50); U.waits = foot().includes('Skip this step');
    press('ArrowRight'); await wait(50); U.stays = html().includes('>B<'); press('r'); U.heard = heard.join(' ');
    act.memory.seen = true; press('Escape'); await wait(300); U.left = leftAt('test'); U.closed = guiding();
    startGuide(guide); await wait(50); U.resumed = html().includes('>B<');
    act.done(); U.goesOn = !foot().includes('Skip') && foot().includes('Next'); press('ArrowRight'); await wait(50); U.remembers = last().querySelector('.tourcard').querySelector('#gsay').textContent === 'seen';
    press('Escape'); await wait(300); U.finished = leftAt('test'); U.visits = store.getItem('leftLibrary') === before;
    store.setItem('guide:test', '{broken'); U.broken = leftAt('test'); store.removeItem('guide:test');
    // a live step: the page is free to use, and the guide goes on by itself once you have done it; a page guide is not resumed
    let did = false, gone = 0;
    const live = { id: 'live', name: 'Live', page: true, leave: () => { gone++; }, steps: [{ id: 'a', pose: 'turn', title: 'Do', say: 'x', live: true, until: () => did }, { id: 'b', pose: 'done', title: 'After', say: 'y' }] };
    startGuide(live); await wait(400); U.liveWaits = html().includes('>Do<') && foot().includes('Skip this step'); press('ArrowRight'); await wait(50); U.liveStays = html().includes('>Do<');
    did = true; await wait(400); U.liveGoesOn = html().includes('>After<') && foot().includes('Done');
    press('Escape'); await wait(300); U.liveEnd = [leftAt('live'), gone, guiding()]; store.removeItem('guide:live');
    did = false; startGuide(live); await wait(50); press('Escape'); await wait(300); U.liveLeft = [leftAt('live'), gone, guiding()];
    // the first case
    const key = 'oll:45', had45 = S.user[key]; delete S.user[key]; log.length = 0;
    const sent = () => log.filter(x => x.startsWith('POST /api/review')).length;
    const g = { memory: {} }; await first.learnIt(g); U.notDone = [sent(), g.memory.due];
    S.user[key] = { status: 'learning', reps: 1, due: new Date(Date.now() + 6e5).toISOString() }; g.memory.learned = true; await first.learnIt(g); U.already = [sent(), g.memory.due];
    const fail = u => { if (u === '/api/review') throw new Error('gone'); }; hooks.push(fail); delete S.user[key];
    await first.learnIt(g); U.offline = g.memory.due; hooks.splice(hooks.indexOf(fail), 1);
    // it is sent once, with what you did, and a case you knew or an alg of your own is left alone
    const net = globalThis.fetch, posts = []; globalThis.fetch = async (u, o) => u === '/api/review' ? (posts.push(JSON.parse(o.body)), new Response(JSON.stringify({ status: 'learning', reps: 1, due: new Date(Date.now() + 6e5).toISOString() }), { status: 200, headers: { 'content-type': 'application/json' } })) : net(u, o);
    await first.learnIt(g); await first.learnIt(g); U.once = [posts.length, posts[0]?.case_id, posts[0]?.rating, g.memory.due];
    delete S.user[key]; g.memory.peeked = true; await first.learnIt(g); U.looked = posts[1]?.rating;
    for (const s of [{ status: 'comfortable', reps: 0 }, { status: 'suspended', reps: 0 }, { status: 'unseen', reps: 0, active_alg: 1, custom_algs: [] }]) { S.user[key] = s; await first.learnIt(g); }
    U.leftAlone = posts.length; globalThis.fetch = net; delete S.user[key];
    if (had45) S.user[key] = had45;
    document.createElement = make;
  }
  // placing: the text size, and the four sides
  const view0 = { width: 960, height: 640 }, size = { width: 320, height: 150 };
  const box = tour.boxOf({ left: 125, top: 250, right: 375, bottom: 300 }, 1.25, view0);
  const side = b => tour.placeCard(b, size, view0).side;
  out.placing = { box: [box.left, box.top, box.width, box.height], sides: [side(box), side({ left: 100, top: 500, width: 200, height: 120 }), side({ left: 0, top: 0, width: 200, height: 640 }), side({ left: 700, top: 0, width: 260, height: 640 }), side(null), side({ left: 0, top: 0, width: 960, height: 640 })] };
  // a target must be there, visible and at least 16 px
  const thing = (w, visibility = 'visible') => ({ getBoundingClientRect: () => ({ width: w, height: w }), visibility });
  const style = globalThis.getComputedStyle; globalThis.getComputedStyle = el => el;
  document.querySelectorAll = s => ({ '[data-tour="small"]': [thing(10)], '[data-tour="shut"]': [thing(40, 'hidden')], '[data-tour="good"]': [thing(10), thing(16)] })[s] || [];
  out.target = [tour.findTarget(['missing', 'small', 'shut']) === null, tour.findTarget(['small', 'good'])?.getBoundingClientRect().width];
  document.querySelectorAll = own; globalThis.getComputedStyle = style;

  had.forEach(([k, v]) => v === null ? store.removeItem(k) : store.setItem(k, v));
}
