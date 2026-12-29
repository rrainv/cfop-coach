// Opens every "where to practise" button of the step times, and the timer and statistics of a big cube. See tests/test_steps_pages.py.
import { El, hooks, wait, web } from './page_stub.mjs';
document.documentElement.style.removeProperty = () => {};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
// every piece of markup written, whichever element it went into
const nothing = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : nothing, apply: () => nothing, set: () => true });
El.prototype.getContext = () => nothing;                                             // pictures drawn on a canvas
const written = [], html = Object.getOwnPropertyDescriptor(El.prototype, 'innerHTML');
Object.defineProperty(El.prototype, 'innerHTML', { get: html.get, set(v) { written.push(String(v)); html.set.call(this, v); } });
const $ = s => document.querySelector(s), t0 = Date.now();
const { S } = await import(web + 'core.js'), app = await import(web + 'app.js'), steps = await import(web + 'steps.js'), { store } = await import(web + 'store.js');
const view = document.querySelector('#view');
for (let i = 0; i < 800 && !(S.data && view.innerHTML.includes('id="grid"')); i++) await wait(25);
await wait(300);
document.missing = s => /dialog\[open\]|\.modal:not|evhead|\[data-tab="/.test(s);        // the case lists need their grid here
const out = { targets: {} };
for (const [event, kinds] of Object.entries(steps.EVENT_STEPS)) for (const kind of kinds) {
  if (kind === 'pairs') continue;
  for (const [page, arg] of Object.values(steps.practiseAt(event, kind))) {
    const key = `${page}|${arg}`; if (key in out.targets) continue;
    written.length = 0;
    try {
      if (page === 'ahead') { store.setItem('f2lMode', 'ahead'); await app.switchTab('f2l'); } else await app.switchTab(page, arg || undefined);
      await wait(150);
      out.targets[key] = written.join('');
      console.log('AT', key, Date.now() - t0);
    } catch (e) { out.targets[key] = 'FAILED ' + e.message; }
  }
}
// the timer keeps the choice of each event, and the statistics show its steps
await app.switchTab('timer', '4x4'); await wait(400);
$('#tsteps').onchange({ target: { value: 'yau' } }); await wait(500);
out.chosen = [view.innerHTML.includes('value="yau" selected'), $('#tmount').querySelector('#tSteps').innerHTML];
await app.switchTab('timer', '5x5'); await wait(400); out.other = view.innerHTML.includes(' selected>Centres');
await app.switchTab('timer', '4x4'); await wait(400); out.again = view.innerHTML.includes('value="yau" selected');
await app.switchTab('timer', '3x3'); await wait(400); out.three = view.innerHTML.includes('value="roux"') && !view.innerHTML.includes('value="yau"');
S.histEvent = 'skewb'; S.histSession = 'main'; written.length = 0; await app.switchTab('stats'); await wait(800);
out.stats = written.join('');
console.log('RESULT ' + JSON.stringify(out));
process.exit(0);
