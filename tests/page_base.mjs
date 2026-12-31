// What every part of the page run shares: the page has started, and results are named as they come. See test_pages_run.py.
import { El, hooks, log, wait, web, btn } from './page_stub.mjs';
document.documentElement.style.removeProperty = () => {};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
El.prototype.getContext = () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });      // the 3D player draws on a canvas
export const { S } = await import(web + 'core.js'), app = await import(web + 'app.js');
export const view = document.querySelector('#view');
for (let i = 0; i < 800 && !(S.data && view.innerHTML.includes('Due in your events')); i++) await wait(25);   // the app starts by itself, slower on a busy machine
await wait(300); await app.loadPages();
// each result is named as it comes, so a run that hangs says where
export const out = new Proxy({}, { set(o, k, v) { console.log('AT', k, Math.round(performance.now() / 1000) + ' s'); o[k] = v; return true; } }), J = async u => (await fetch(u)).json();
export const send = (u, b, method = 'PUT') => fetch(u, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
export const total = async (e, s) => (await J(`/api/solve-list?event=${e}&session=${s}`)).total;
export const done = () => { console.log('RESULT' + JSON.stringify(out)); process.exit(0); };
/** A menu with five events. web/myevents.js reads it once, so call this before anything asks for the events. */
export function fakeMenu() {
  const menu = ['333', 'oh', 'two', 'bld', 'fourbld'].map(id => Object.assign(new El(), { dataset: { event: id } }));
  menu.forEach((g, i) => { g.querySelector('.evhead').textContent = ['3x3', 'One-handed', '2x2', 'Blindfolded', '4x4 blindfolded'][i]; });
  document.querySelectorAll = s => s === '#tabs .event' ? menu : [];
  document.querySelector('#tabs').querySelector = () => null;             // the stub has no menu to move about
}
export { El, log, hooks, wait, web, btn };
