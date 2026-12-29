// The inspection trainers on the page: every grade of both events. Called by page_run_practice.mjs.
import { El, wait, web, btn } from './page_stub.mjs';

export async function run(app, store) {
  const { whyShorter } = await import(web + 'inspect-short.js'), out = {};
  const until = async f => { let v; for (let i = 0; i < 400 && !(v = f()); i++) await wait(25); return !!v; };
  const key = k => { const e = { key: k, code: k === ' ' ? 'Space' : '', target: { matches: () => false, closest: () => null }, preventDefault() {}, stopPropagation() { this.stopped = true; } };
    for (const f of document.ls.keydown.slice()) if (!e.stopped) f(e); };
  for (const ev of ['pyra', 'two']) {
    out[ev] = {};
    for (const grade of ['start', 'case', 'solve']) {
      // a case can only be asked where one follows: the V of the Pyraminx and CLL nearly always leave one
      store.setItem(`${ev}Inspect`, JSON.stringify({ grade, method: ev === 'pyra' ? 'v' : 'cll' }));
      await app.switchTab(ev, 'practice:inspect');
      const host = document.querySelector('#tq'), body = () => host.querySelector('[data-body]'), plan = () => body().querySelector('[data-plan]'), res = () => body().querySelector('[data-out]');
      await until(() => body().innerHTML.includes('scrline'));
      const got = out[ev][grade] = [];
      if (grade === 'solve') {
        const clock = body().querySelector('[data-clock]'), go = clock.querySelector('[data-go-on]');
        go.onclick({}); await wait(120); key(' '); await wait(120); key(' ');
        got.push(/Inspection \d\.\d s, solve \d\.\d\d s\./.test(clock.innerHTML));
      }
      plan().querySelector('[data-pick]').onclick();
      const list = plan().querySelector('[data-list]'), first = /<span class="alg">([^<]*)<\/span>/.exec(list.innerHTML)?.[1].replace(/&#39;/g, "'");
      if (grade === 'solve') list.onclick({ target: { closest: () => ({ dataset: { own: '0' } }) } });
      else {
        plan().querySelector('[data-text]').value = first === 'no move' ? "U U'" : first;
        await plan().querySelector('form').onsubmit({ preventDefault() {} });
      }
      // grade "case" asks first: any answer by its number key shows the result
      const answer = () => res().querySelector('[data-after]');
      if (grade === 'case') { got.push(res().innerHTML.includes('Which case comes out?')); key('1'); got.push(await until(() => /it is /.test(answer().innerHTML))); }
      const shown = grade === 'case' ? answer() : res();
      got.push(await until(() => shown.innerHTML.includes('data-why') && shown.querySelector('[data-rows]').innerHTML.includes('in all')));
      if (grade === 'start') { shown.querySelector('[data-picture]').onclick(); got.push(shown.querySelector('[data-net]').innerHTML.startsWith('<svg')); }
    }
  }
  const E = { startName: e => e.start };
  out.why = [whyShorter(E, { total: 9, moves: 2, after: 7 }, { total: 9, moves: 3, after: 6 }),
    whyShorter(E, { total: 11, moves: 2, after: 9 }, { total: 8, moves: 4, after: 4, start: 'B', case: 'x', name: 'X' }),
    whyShorter(E, { total: 9, moves: 4, after: 5 }, { total: 6, moves: 3, after: 3, start: 'C', case: null }, false)];
  return out;
}
