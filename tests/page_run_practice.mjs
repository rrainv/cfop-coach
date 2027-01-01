// Practice and libraries, My solve, the inspection trainers. Data safety comes last: it leaves the page stale. One part of the page run, see test_pages_run.py.
import { El, S, app, btn, done, fakeMenu, hooks, J, log, out, send, total, view, wait, web } from './page_base.mjs';
const { api } = await import(web + 'core.js'), my = await import(web + 'myevents.js'), { store } = await import(web + 'store.js');
fakeMenu();

// Practice and libraries: teaching before asking, the next step, the memo, the setup line, folding, the finder, the net, Statistics
{
  const P = out.practice = {};
  const until = async f => { for (let i = 0; i < 300 && !await f(); i++) await wait(25); };
  const press = k => { const e = { key: k, code: k === ' ' ? 'Space' : '', target: {}, preventDefault() {}, stopPropagation() {} }; for (const f of document.ls.keydown.slice()) f(e); };
  const $ = s => document.querySelector(s), { store } = await import(web + 'store.js');
  globalThis.gone = s => s.includes('details.menu');

  // a case never seen is taught first, and a finished round names the next step
  const two = (await J('/api/two/cases')).cases[2].id;
  S.twoIds = [two]; await app.switchTab('two', 'practice:alg'); const tq = $('#tq'), at = s => tq.querySelector(s);
  await until(() => at('[data-try]').onclick);
  P.teach = [tq.innerHTML.includes('New case'), tq.innerHTML.includes('class="bigalg"'), tq.innerHTML.includes('scrline')];
  at('[data-try]').onclick(); P.asked = [tq.innerHTML.includes('scrline'), tq.innerHTML.includes('class="bigalg"')];
  press(' '); press('3'); await until(() => /<h3>Done/.test(tq.innerHTML));
  P.done = [/comes back (tomorrow|in \d|later today)/.test(tq.innerHTML), tq.innerHTML.includes('Same case again'), /data-step="0">(Next: |\d+ more (is|are) due)/.test(tq.innerHTML)];

  // the same for a 3x3 case
  const { startDrill, pick } = await import(web + 'practice-screens.js');
  const oll = S.data.stages.oll[3].id; startDrill([pick('oll', oll)]); await until(() => $('#go').onclick);
  const go = () => $('#go').onclick({ currentTarget: { blur() {} } }); await wait(100);
  go(); if (!$('#view').innerHTML.includes('I know it')) await wait(20); go(); go(); press('3'); await until(() => /<h3>Done/.test(view.innerHTML));
  P.done3 = [view.innerHTML.includes(`OLL ${oll} comes back`), view.innerHTML.includes('Same case again'), view.innerHTML.includes('id="nextstep"')];

  // timed algs: nothing met yet, then a whole round with the two slow ones once more
  store.setItem('bldTimedAll', '0'); await app.switchTab('bld', 'timed'); const tb = () => $('#bldbody').innerHTML;
  await until(() => tb().includes('data-learn')); P.timed = [tb().includes('Learn a few first')];
  store.setItem('bldTimedAll', '1'); await app.switchTab('bld', 'timed'); await until(() => tb().includes('data-go'));
  press(' '); let went = 0;
  for (; went < 20 && !tb().includes('<h3>Done'); went++) { const was = tb(); press(' '); press(went === 2 ? 'x' : ' '); await until(() => tb() !== was); }
  P.timed.push(went, tb().includes('11 of 12 went right'), tb().includes('went wrong'), (await J('/api/rounds?kind=timed')).length);
  // multi-blind: the route that rested is offered, and starting the clock marks it as used
  const mb = () => $('#mbody').innerHTML, today = new Date().toISOString(), places = n => Array.from({ length: n }, (_, i) => `spot ${i + 1}`);
  store.setItem('mbldRoutes', JSON.stringify([{ id: 'r1', name: 'Home', places: places(8), used: today }, { id: 'r2', name: 'School', places: places(12), used: null }]));
  store.setItem('mbldCount', '2'); await app.switchTab('mbld', 'attempt'); const mq = s => $('#mbody').querySelector(s); await until(() => mq('[data-make]').onclick);
  P.routes = [mq('[data-route]').value, mq('[data-advice]').textContent];
  mq('[data-n]').value = '2'; mq('[data-make]').onclick(); await until(() => mb().includes('data-go')); P.routes.push(mb().includes('School: spot 5, spot 6, spot 7, spot 8'));
  mq('[data-go]').onclick({ target: { blur() {} } }); await until(async () => (await J('/api/mbld/current')).attempt?.phase === 'memo');
  P.routes.push(mb().includes('School: spot 1, spot 2'), JSON.parse(store.getItem('mbldRoutes')).map(r => !!r.used && r.used >= today));
  await send('/api/mbld/current', {}, 'DELETE'); store.removeItem('mbldRoutes');

  // the memo: the cube goes away, an empty answer saves nothing, one result for each scramble
  const memos = async () => (await J('/api/solves/series?event=bld-memo&session=main')).times.length;
  await app.switchTab('bld', 'memo'); await until(() => $('#mdone').onclick);
  const done = () => $('#mdone').onclick({ target: { blur() {} } }); done(); await wait(30); done();
  P.hidden = [$('#mscr').hidden, $('#mtools').hidden]; $('#mcube').onclick(); P.shown = !$('#mscr').hidden;
  const before = await memos(); $('#mc').value = ''; $('#me').value = ' '; await $('#mchk').onclick(); const empty = await memos() - before;
  $('#mc').value = 'AB'; await $('#mchk').onclick(); await $('#mchk').onclick();
  P.memo = [empty, await memos() - before, $('#mnext').textContent !== null && !$('#mnext').hidden];

  // letters on the net
  $('#bcs').value = $('#bes').value = 'ABCDEFGHIJKLMNOPQRSTUVWX'; $('#bsetup').open = true; $('#bsetup').ontoggle();
  const net = () => $('#bnetbox').querySelector('[data-net]');
  await until(() => net().innerHTML.includes('lnet'));
  net().onkeydown({ key: 'z', target: {}, preventDefault() {}, stopPropagation() {} });
  net().onkeydown({ key: 'z', target: {}, preventDefault() {}, stopPropagation() {} });
  P.net = [$('#bcs').value.slice(0, 3), net().innerHTML.includes('class="piece buffer"'), /data-i="2"[^>]*aria-pressed="true"/.test(net().innerHTML)];

  // the setup line is text with a button of its own
  const missing = document.missing; document.missing = s => s !== '#grid' && missing(s);          // the stub leaves the 3x3 list out otherwise
  await app.switchTab('oll'); await until(() => $('#grid').innerHTML.includes('setupline'));
  P.setup = [/<div class="setupline[^>]*>Setup [^<]+<button[^>]*data-act="copysetup"/.test($('#grid').innerHTML), /<button class="setupline/.test($('#grid').innerHTML)];
  document.missing = missing;

  // a long library opens folded, on one set; a search opens what it finds
  store.removeItem('sqSet'); await app.switchTab('sq', 'library'); await until(() => $('#tlist').innerHTML.includes('case-card') || $('#tlist').innerHTML.includes('tset'));
  const folds = () => [...$('#tlist').innerHTML.matchAll(/<details class="fold"[^>]*?( open)?>/g)].map(m => !!m[1]), headings = () => ($('#tlist').innerHTML.match(/class="tset"/g) || []).length;
  P.library = [headings(), folds().length > 1, folds().filter(Boolean).length, /\d+ of \d+ known/.test($('#tlist').innerHTML), $('#tdrill').textContent, /^Drill all \(\d+\)$/.test($('#tdrillall').textContent)];
  $('#q').oninput({ target: { value: 'a' } }); await wait(300);
  P.searched = [headings() > 1, folds().length > 0 && folds().every(Boolean)];
  $('#q').oninput({ target: { value: '' } }); await wait(300);

  // the Megaminx finder says why nothing can look like that
  const { TOP, isEdge } = await import(web + 'mega-rules.js');
  store.setItem('megaFind', 'grey'); await app.switchTab('mega', 'solver'); const mega = () => $('#mega'), part = s => mega().querySelector(s);
  await until(() => part('[data-board]').querySelector('svg').onclick);
  const tap = i => part('[data-in]').querySelector('[data-board]').querySelector('svg').onclick({ target: { closest: () => ({ dataset: { at: String(i) } }) } });
  const edges = TOP.filter(isEdge); tap(edges[0]); tap(edges[1]);
  P.mega = [part('[data-out]').innerHTML.includes('One, three or five edges are grey'), mega().innerHTML.includes('data-pairs')];

  // the star of the Megaminx: a wrong word, half a star, a detour and the shortest way
  store.setItem('megaStar', '{"size":"2"}'); await app.switchTab('mega', 'practice:star');
  const sb = () => $('#tq').querySelector('[data-body]'), ss = q => sb().querySelector('[data-side]').querySelector(q), so = () => sb().querySelector('[data-out]').innerHTML;
  await until(() => sb()?.querySelector('[data-side]')?.querySelector('form')?.onsubmit);
  const { DONE, after, named, shortest, turnsOf } = await import(web + 'star-solve.js'), scr = sb().innerHTML.match(/scrline alg">([^<]*)</)[1].replace(/&#39;/g, "'"), way = named(shortest(after(DONE, turnsOf(scr))).ways[0]);
  const type = async t => { ss('input').value = t; ss('form').onsubmit({ preventDefault() {} }); await until(() => !so().includes('One moment') && so().length > 20); await wait(150); return so(); };
  P.star = [(await type('R++')).includes('R++ is not a move here'), (await type(way.split(' ')[0])).includes('still needs 1 turn.'), (await type(`D ${way} D'`)).includes('2 turns brought the star no closer to done: turn 1, D; and turn 4, D'), (await type(way)).includes('There is no shorter way')];

  // Statistics: times first, a line for each event, pictures when asked
  my.setMine(['two']); await app.switchTab('stats'); await until(() => view.innerHTML.includes('Your cases'));
  const two_ = view.innerHTML; my.setMine(null); await app.switchTab('stats'); await until(() => view.innerHTML.includes('Your cases'));
  const all_ = view.innerHTML; view.querySelector('#allcases').onclick();
  P.stats = [all_.indexOf('Solve history') < all_.indexOf('Your cases'), all_.includes('class="map"'), view.querySelector('#casemap').innerHTML.includes('class="map"'), two_.includes('<b>2x2</b>'), two_.includes('<b>3x3</b>'), two_.includes('allcases')];
  // the 3x3 alg is hidden while it is timed, and a try you peeked in gives no time and only Again or Hard
  const sent = []; hooks.push((u, o) => { if (u === '/api/review') sent.push(JSON.parse(o.body)); });
  const rev = () => $('#reveal').innerHTML, start = async items => { const was = view.sets; startDrill(items); await until(() => view.sets > was && $('#go').onclick); };
  const review = id => ({ kind: 'review', stage: 'oll', case_id: id, reason: 'x' }), ids = S.data.stages.oll.slice(10, 15).map(c => String(c.id));
  await start([review(ids[0])]); go(); P.blind = [rev().includes(`<b>OLL ${ids[0]}`), /Turn the top|No turn of the top/.test(rev())]; go();
  P.blind.push(rev().includes(`<b>OLL ${ids[0]}`)); press('3'); await until(() => sent.length === 1); await wait(100);
  P.blind.push(sent[0].exec_ms > 0);
  await start([review(ids[1])]); go(); press('h'); const looked = rev().includes(`<b>OLL ${ids[1]}`); go();
  const rate = $('#rate').innerHTML; press('3'); await wait(150); const refused = sent.length === 1; press('2'); await until(() => sent.length === 2); await wait(100);
  P.peek = [looked, /data-r="3" disabled/.test(rate) && /data-r="4" disabled/.test(rate) && !/data-r="2" disabled/.test(rate), refused, sent[1].rating, sent[1].exec_ms, sent[1].total_ms, sent[1].recog_ms !== null];

  // Again: back after three others, the count grows with it, and no more than twice
  const one = async rating => { const n = sent.length, was = view.sets; go(); go(); press(rating); await until(() => sent.length > n && view.sets > was); };
  sent.length = 0; await start(ids.map(review)); const counts = [];
  for (const r of ['1', '3', '3', '3', '3', '3']) { counts.push(/(\d+ of \d+)\./.exec(view.innerHTML)?.[1]); await one(r); }
  P.again = [sent.map(x => ids.indexOf(String(x.case_id))), counts, view.innerHTML.includes('5 cases reviewed')];
  sent.length = 0; await start([review(ids[0])]); for (let i = 0; i < 3; i++) await one('1');
  P.twice = [sent.length, /<h3>Done/.test(view.innerHTML)];

  // the same in the event drill
  const five = (await J('/api/two/cases')).cases.slice(4, 9).map(c => c.id); sent.length = 0;
  S.twoIds = [...five]; let was = 0; await app.switchTab('two', 'practice:alg'); const box = $('#tq'), seen = [];
  for (const r of ['1', '4', '4', '4', '3', '4']) {              // easy, since a new case that only went well comes back too
    await until(() => (box.sets || 0) > was && /data-try|data-show/.test(box.innerHTML)); was = box.sets;
    if (box.innerHTML.includes('data-try')) { box.querySelector('[data-try]').onclick(); was = box.sets; }
    seen.push(/(\d+ of \d+)/.exec(box.innerHTML)?.[1]);
    const n = sent.length; press(' '); press(r); await until(() => sent.length > n);
  }
  await until(() => /<h3>Done/.test(box.innerHTML));
  const first = sent[0].case_id;
  P.againEvent = [sent.map(x => x.case_id === first), seen, box.innerHTML.includes('5 cases practised')];
  hooks.length = 0;
  globalThis.gone = null;
}

// My solve, step by step: a solve is split, a wrong word is named, the texts stay
{
  store.setItem('crossPage', 'solve'); await app.switchTab('cross'); await wait(100);
  const el = s => document.querySelector(s), form = () => el('#mys-form'), send = () => form().onsubmit({ preventDefault() {} });
  el('#mys-scramble').value = "F R U' R' U R U R2 F' R U R U' R' R U R' U' y' R U R' U' y' R U R' U' y' R U R' U' D' L' F R D' D' D' D' U U' R' F'";
  el('#mys-solution').value = "F R U U' D D D D R' F' L D U R U' R' y U R U' R' y U R U' R' y U R U' R' R U R' U' R' F R2 U' R' U' R U R' F' // done";
  await send();
  const made = el('#mys-out').innerHTML;
  await el('#mys-out').onclick({ target: btn({ show: '1' }) });
  const copied = []; const was = navigator.clipboard;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { copied.push(t); } } });
  const copy = btn({ doCopy: '' }); copy.classList = new El('copy').classList;
  await el('#mys-out').onclick({ target: copy });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: was });
  el('#mys-solution').value = 'R <b>';
  await send();
  const wrong = el('#mys-msg').textContent, cleared = el('#mys-out').innerHTML === '';
  el('#mys-solution').value = 'U'; await send();
  store.setItem('crossPage', '');
  out.mysolve = { made, copied: copied[0], wrong, cleared, left: el('#mys-out').innerHTML };
}
// the inspection trainers of the Pyraminx and the 2x2, every grade
out.inspect = await (await import('./inspect_run.mjs')).run(app, (await import(web + 'store.js')).store);

// Which alg is faster: a round to warm up, six that count, a failed try done again, and the alg taken over.
{
  const press = k => { const e = { key: k, target: {}, preventDefault() {}, stopPropagation() {} }; for (const f of document.ls.keydown.slice()) f(e); };
  const { startTrial } = await import(web + 'alg-trial.js'), { store } = await import(web + 'store.js'), used = [], calls = []; let left = 0;
  hooks.push((u, o) => { if (o?.method && o.method !== 'GET') calls.push(u); });
  startTrial({ key: 'oll:27', title: 'OLL 27', algs: ['one', 'two', 'three'].map((alg, i) => ({ alg, html: `<i>${alg}</i>`, moves: '7 moves', now: i === 1, use: () => { used.push(alg); } })), back: ['Back', () => { left++; }] });
  const first = view.innerHTML; press(' ');
  const warm = view.innerHTML.includes('Warming up'); press(' '); press('x'); let tries = 1;
  while (!view.innerHTML.includes('trialres') && tries < 40) { press(' '); await wait(2); press(' '); tries++; }
  const shown = view.innerHTML, kept = JSON.parse(store.getItem('algTrials'))['oll:27'];
  press(' '); const more = view.innerHTML.includes('Round 7 of 12'); press('Escape');
  out.trial = { first: (first.match(/data-pick/g) || []).length, now: (first.match(/The one you use/g) || []).length, warm, tries, take: (shown.match(/data-take/g) || []).length, rows: kept.rows.length, more, left, used, calls: [...calls] };
}

// The last turn: one question, its answer, the next one.
{
  const calls = [], $ = s => document.querySelector(s), click = d => view.onclick({ target: { closest: () => ({ dataset: d }) } }); hooks.push((u, o) => { if (o?.method === 'POST') calls.push(u); });
  const shut = () => /id="ltres"[^>]*hidden/.test($('#ltbox').innerHTML);
  await app.switchTab('lastturn'); await wait(100);
  const options = ($('#ltbox').innerHTML.match(/data-t="/g) || []).length, hidden = shut(), groups = ($('#view').innerHTML.match(/ltgroup/g) || []).length;
  click({ t: '0' });
  const said = /sticker of the top layer/.test($('#ltres').innerHTML) && !$('#ltres').hidden; click({ lt: 'next' });
  out.lastturn = { options, hidden, said, groups, next: shut(), calls: calls.filter(u => !u.includes('prefs')) };
}
// a wrong answer brings the case back after three others, in every quiz that asks at random
{
  const $ = s => document.querySelector(s), click = d => view.onclick({ target: { closest: () => ({ dataset: d }) } }), until = async f => { for (let i = 0; i < 200 && !f(); i++) await wait(10); };
  const name = s => /<h[23]>(.*?)<\/h[23]>/.exec($(s).innerHTML)?.[1], six = async (at, miss, next) => { const seen = []; for (let i = 0; i < 6; i++) { seen.push(at()); if (!i) await miss(); await next(); } return seen; };
  out.comeback = { thread: [], type: [], puzzle: [] };
  await app.switchTab('thread'); await wait(100);
  for (let i = 0; i < 4; i++) out.comeback.thread.push(await six(() => name('#thbox'), () => click({ m: 'none' }), () => click({ th: 'next' })));
  await app.switchTab('type', '333:pll'); await wait(100);
  for (let i = 0; i < 4; i++) out.comeback.type.push(await six(() => name('#tcase'), async () => { $('#tres').innerHTML = ''; $('#tin').value = 'R'; await $('#tform').onsubmit({ preventDefault() {} }); }, () => $('#tnext').onclick()));
  const { threadDrill } = await import(web + 'event-thread.js'), host = new El('host'), cases = 'abcdefghijklmn'.split('').map(id => ({ id, name: id, set: 'x', setup: '' })); host.isConnected = true;
  const fake = [new El('say')], find = host.querySelector.bind(host); fake[0].dataset.say = 'none'; host.querySelector = q => { const x = find(q); if (q === '[data-ans]') x.querySelectorAll = () => fake; return x; };
  threadDrill(host, { event: 'two', data: { cases, active: () => ({ alg: "R U R' U' R U R' U'" }), state: () => ({}) }, player() {}, open() {} });
  const wrong = () => fake[0].onclick({ currentTarget: fake[0] }), answered = () => host.querySelector('[data-out]').querySelector('[data-next]').onclick;
  for (let i = 0; i < 4; i++) out.comeback.puzzle.push(await six(() => /<h3>(.*?)<\/h3>/.exec(host.innerHTML)?.[1], wrong, () => { if (!answered()) wrong(); answered()(); }));
  await app.switchTab('lastturn'); await wait(100);                       // a speed round left with Esc goes back to this page
}
// A speed round: 2 slow, 5 fast, then from memory among other cases. It saves one round and never reviews.
{
  const until = async f => { for (let i = 0; i < 300 && !await f(); i++) await wait(25); };
  const press = (k, repeat = false) => { const e = { key: k, repeat, target: {}, preventDefault() {}, stopPropagation() {} }; for (const f of document.ls.keydown.slice()) f(e); };
  const $ = s => document.querySelector(s), { startSpeedRound } = await import(web + 'speed-round.js');
  const sent = []; hooks.push((u, o) => { if (u === '/api/review' || u === '/api/rounds') sent.push([u, o?.body && JSON.parse(o.body)]); });
  const [id, ...more] = S.data.stages.oll.slice(20, 24).map(c => String(c.id));
  for (const x of more) S.user[`oll:${x}`] = { ...S.user[`oll:${x}`], status: 'comfortable' };
  const n = () => /(\d+ of \d+)<\/div>/.exec(view.innerHTML)?.[1];
  const round = async rate => {
    startSpeedRound('oll', id, ['Back to Today', () => {}]);
    const P = [n(), view.innerHTML.includes('class="chunk'), view.innerHTML.includes('id="clock"')];
    press(' '); press(' ', true); press(' ');                                             // a held key does not count
    for (let i = 0; i < 5; i++) { press(' '); press(' '); }
    P.push(n(), view.innerHTML.includes('class="chunk'), view.innerHTML.includes('Your fast tries'));
    let own = 0;
    const steps = +n().split(' of ')[1];
    for (let i = 7; i < steps; i++) {
      press(' '); press(' '); press(' ');
      const x = $('#reveal').innerHTML.includes(`<b>OLL ${id}</b>`);
      press(x && !rate(own++) ? 'x' : ' ');
    }
    await until(() => view.innerHTML.includes('Round done'));
    return P;
  };
  const first = await round(() => true), a = view.innerHTML, second = await round(i => i === 0), b = view.innerHTML;
  out.speed = {
    first, a: [a.includes('Turning time'), a.includes('4 of 4 worked'), a.includes('Last round')],
    b: [b.includes('Turning time'), b.includes('1 of 4 worked'), b.includes('too high'), b.includes('Last round')],
    sent: sent.map(([u, x]) => [u, x.kind, x.ids, x.tries, x.wrong, x.ms === null]),
  };
  const before = sent.length; startSpeedRound('f2l', S.data.stages.f2l[0].id); press(' '); press('Escape'); press(' ');
  out.speed.left = [sent.length - before, view.innerHTML.includes('Speed round')];
  hooks.length = 0;
}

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

done();
