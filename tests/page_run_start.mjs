// Setting up, how the app starts, Today without the 3x3, the menu and the tour. One part of the page run, see test_pages_run.py.
import { El, S, app, btn, done, fakeMenu, hooks, J, log, out, send, total, view, wait, web } from './page_base.mjs';

fakeMenu();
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
  // a beginner is not asked about events: the menu starts with the 3x3, and the others wait under More events
  const { store } = await import(web + 'store.js'); out.newMenu = store.getItem('myEvents'); store.removeItem('myEvents');
  document.documentElement.classList.remove('welcoming');
}

// Reviews with nothing started lead to the study plan of your first event
{
  const real = globalThis.fetch, { S } = await import(web + 'core.js');
  globalThis.fetch = async (u, o) => { const r = await real(u, o); if (String(u) !== '/api/due') return r; const body = await r.json(); body.events = body.events.map(e => ({ ...e, due: [], learning: [], known: 0, unasked: [], touched: false, next_due: null })); return { ok: true, status: 200, headers: { get: () => null }, json: async () => body }; };
  await app.switchTab('due'); await wait(500); const offered = view.innerHTML.includes('data-firstplan');
  if (offered) view.onclick({ target: btn({ firstplan: '' }) }); await wait(300); out.firstPlan = [offered, S.tab]; globalThis.fetch = real;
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

done();
