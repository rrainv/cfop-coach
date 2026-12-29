// Timed practice for the blindfolded library: a pair comes up, you do its alg from memory, and the app finds the slow ones.
// The times are kept apart from the reviews and never change when a case comes back.
import { $, esc, api, post, S, startTimer, onViewKey, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { SB, SETS, bldState, activeFor, where, written, movesWord } from './bld-data.js';
import { openBld, drillBld } from './bld-lib.js';
import { dealTimed, onceMore, slowOnes, timesOf } from './bld-timed-rules.js';

const secs = ms => `${(ms / 1000).toFixed(2)} s`, FEW = 4;

export async function mountTimed(host, ctx) {
  const gen = S.gen, have = SETS.filter(s => s[0] !== 'letters' || SB.method), here = () => gen === S.gen;
  let set = store.getItem('bldTimed'), all = store.getItem('bldTimedAll') === '1', keys = {};
  if (!have.some(x => x[0] === set)) set = 'corner';
  const rounds = await api('/api/rounds?kind=timed'); if (!here()) return;
  const times = () => timesOf(rounds), of = () => SB.cases.filter(c => c.set === set && (all || bldState(c.id).status !== 'unseen')).map(c => c.id);
  onViewKey(e => { if (e.target.matches?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const f = keys[e.key.toLowerCase()]; if (f && !(e.key === ' ' && e.target.closest?.('button'))) { e.preventDefault(); f(); } });
  const button = (sel, key, fn) => { keys[key] = fn; host.querySelector(sel).onclick = e => { e.currentTarget.blur(); fn(); }; };
  const open = root => root.querySelectorAll('[data-case]').forEach(b => { b.onclick = () => openBld(b.dataset.case, ctx); });
  const row = (id, ms, words = '') => { const c = SB.by[id]; return `<tr><td><button class="ghost sm" data-case="${esc(id)}">${esc(c.name)}</button></td><td class="muted">${esc(where(c))}</td><td>${ms === null ? '' : secs(ms)}</td><td class="muted">${words}</td></tr>`; };

  const start = () => {
    keys = {}; const ids = of(), s = slowOnes(ids, times());
    host.innerHTML = `<div class="panel drill"><div class="seg">${have.map(([k, t]) => `<button data-set="${k}" class="${k === set ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="seg"><button data-all="0" class="${all ? '' : 'on'}">Ones I have practised</button><button data-all="1" class="${all ? 'on' : ''}">All</button></div>
      ${ids.length < FEW ? `<p>You have practised ${ids.length ? `only ${ids.length}` : 'none'} of these so far. Learn a few first. If you know them already, choose All.</p><p class="row center"><button class="primary" data-learn>Practise the algs</button></p>`
    : `<p>A pair comes up, and the clock runs. Do the alg from memory, on any cube, and press Space when your hands are done. Then you see the alg and say whether it went right.</p>
      <p class="muted">A round has ${Math.min(10, ids.length)} cases: your slowest, some you have not timed, and some from long ago.</p><p class="row center"><button class="primary" data-go>Start <kbd>Space</kbd></button></p>`}</div>
      ${s ? `<section class="gstep"><h2>Your times</h2><p>${s.timed} timed. Your usual time for one is ${secs(s.usual)}.</p>${s.slow.length ? `<p>These take clearly longer:</p><div class="wide"><table class="table">${s.slow.slice(0, 8).map(id => row(id, times()[id].ms)).join('')}</table></div><p><button data-slow>Practise these without the clock</button></p>` : '<p>None of them takes clearly longer than the others.</p>'}</section>` : ''}`;
    host.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => { store.setItem('bldTimed', set = b.dataset.set); start(); }; });
    host.querySelectorAll('[data-all]').forEach(b => { b.onclick = () => { all = b.dataset.all === '1'; store.setItem('bldTimedAll', b.dataset.all); start(); }; });
    if (ids.length >= FEW) button('[data-go]', ' ', () => round(ids)); else host.querySelector('[data-learn]').onclick = () => switchTab('bld', `algs:${set}`);
    if (s?.slow.length) host.querySelector('[data-slow]').onclick = () => drillBld(s.slow.slice(0, 8));
    open(host);
  };

  const round = ids => {
    const queue = dealTimed(ids, times()), first = queue.length, tries = [];
    const next = () => {
      if (tries.length === first && queue.length === first) queue.push(...onceMore(tries));
      if (tries.length === queue.length) return finish(tries);
      const c = SB.by[queue[tries.length]], a = activeFor(c);
      const count = tries.length < first ? `${tries.length + 1} of ${first}` : 'Once more';
      host.innerHTML = `<div class="panel drill"><p class="muted">${count}</p><div class="${c.set === 'turned' ? 'bigname' : 'pairc'}">${esc(c.name)}</div>${c.set === 'turned' ? `<p>${esc(where(c))}</p>` : ''}<div class="big" id="clock">0.00</div>
        <div data-out aria-live="polite"></div><p class="row center" data-ask><button class="primary" data-stop>Done <kbd>Space</kbd></button><button class="ghost" data-quit>End the round</button></p></div>`;
      const timer = startTimer($('#clock')); keys = {};
      host.querySelector('[data-quit]').onclick = () => { timer.stop(); tries.length ? finish(tries) : start(); };
      button('[data-stop]', ' ', () => {
        const ms = timer.stop(); $('#clock').textContent = (ms / 1000).toFixed(2); keys = {};
        host.querySelector('[data-out]').innerHTML = `<div class="bigalg">${written(a)}</div>${a.notation || a.setup ? `<div class="alg muted">${esc(a.alg)}</div>` : ''}<p class="muted">${movesWord(a.length)}. ${esc(where(c))}</p>`;
        host.querySelector('[data-ask]').innerHTML = '<button class="primary" data-ok>It went right <kbd>Space</kbd></button><button data-no>It went wrong <kbd>X</kbd></button>';
        let busy = false;
        const say = async ok => {
          if (busy) return; busy = true;
          try { await post('/api/rounds', { kind: 'timed', stage: 'bldalg', ids: [c.id], tries: 1, wrong: ok ? 0 : 1, ms }); } catch (e) { busy = false; return toast(`That did not work: ${e.message}`); }
          rounds.push({ ids: [c.id], tries: 1, wrong: ok ? 0 : 1, ms }); tries.push({ id: c.id, ok, ms }); if (here()) next();
        };
        button('[data-ok]', ' ', () => say(true)); button('[data-no]', 'x', () => say(false));
      });
    };
    next();
  };

  const finish = tries => {
    keys = {}; const good = tries.filter(t => t.ok), wrong = [...new Set(tries.filter(t => !t.ok).map(t => t.id))], s = slowOnes(of(), times()), slow = [...new Set(tries.map(t => t.id))].filter(id => s?.slow.includes(id)), again = [...new Set([...wrong, ...slow])];
    host.innerHTML = `<div class="panel drill"><h3>Done</h3><p>${good.length} of ${tries.length} went right${good.length ? `, ${secs(good.reduce((n, t) => n + t.ms, 0) / good.length)} each on average` : ''}.</p>
      <div class="wide"><table class="table">${[...tries].sort((a, b) => a.ok - b.ok || b.ms - a.ms).map(t => row(t.id, t.ms, t.ok ? '' : 'went wrong')).join('')}</table></div>
      <p class="row center">${again.length ? `<button data-again>Practise ${again.length === 1 ? 'the one' : `the ${again.length}`} that ${wrong.length ? 'went wrong or ' : ''}${again.length === 1 ? 'was' : 'were'} slow</button>` : ''}<button data-over>Your times</button><button class="primary" data-go>Another round <kbd>Space</kbd></button></p></div>`;
    if (again.length) host.querySelector('[data-again]').onclick = () => drillBld(again);
    host.querySelector('[data-over]').onclick = start; button('[data-go]', ' ', () => round(of())); open(host);
  };
  start();
}
