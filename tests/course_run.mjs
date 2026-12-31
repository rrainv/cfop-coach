// Draws the 3x3 course pages against a test server and prints what they showed as JSON. See tests/test_course_3x3_pages.py.
import { El, wait, web } from './page_stub.mjs';
document.documentElement.style.removeProperty = () => {};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
El.prototype.getContext = () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });      // the 3D player draws on a canvas
const { S } = await import(web + 'core.js'), app = await import(web + 'app.js'), { store } = await import(web + 'store.js');
const view = document.querySelector('#view');
for (let i = 0; i < 800 && !(S.data && /id="grid"|Due in your events|class="welcome"/.test(view.innerHTML)); i++) await wait(25);
await wait(300); await app.loadPages();
const until = async f => { for (let i = 0; i < 200 && !f(); i++) await wait(25); return !!f(); };
const route = await import(web + 'route-text.js'), guides = await import(web + 'guide-text.js'), out = { route: {}, guides: {} };
const click = data => { const t = { dataset: data, closest: s => Object.keys(data).some(k => s.includes(`[data-${k}]`)) ? t : null }; return view.onclick({ target: t }); };

await app.switchTab('lessons'); await until(() => view.innerHTML.includes('Putting it together'));
out.list = view.innerHTML;
for (const l of route.THEN) { await app.switchTab('lessons', 'route:' + l.id); out.route[l.id] = view.innerHTML; }
for (const g of guides.GUIDES) { await app.switchTab('lessons', 'guide:' + g.id); out.guides[g.id] = view.innerHTML; }
await app.switchTab('lessons', 'side-apart'); await until(() => view.innerHTML.includes('data-ideas')); out.group = view.innerHTML;

// "Now do it" opens the page it names, in the mode it names
store.setItem('crossPage', 'eo'); await app.switchTab('lessons', 'route:cross-plan'); click({ go: 'cross:inspect' }); await wait(200);
out.inspect = [S.tab, store.getItem('crossPage')];
await app.switchTab('lessons', 'route:cross-order'); click({ go: 'cross' }); await wait(200); out.plain = [S.tab, store.getItem('crossPage')];
await app.switchTab('lessons', 'route:cross-pair'); click({ go: 'cross:plus1' }); await wait(200); out.plus = JSON.parse(store.getItem('crossCfg')).plus1;
await app.switchTab('lessons', 'route:f2l-hide'); click({ go: 'lesson:side-apart' }); await until(() => view.innerHTML.includes('data-ideas')); out.lesson = view.innerHTML.includes('White on a side, pieces apart');
await app.switchTab('lessons', 'guide:learn-alg'); click({ go: 'type' }); await wait(200); out.type = S.tab;
console.log('RESULT' + JSON.stringify(out)); process.exit(0);
