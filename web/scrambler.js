// Asks the background for random positions, and keeps the next one ready. A few for the 4x4 are kept on this computer, because its
// solver needs some seconds to get going and some positions take it a while. The 4x4 has a worker of its own, so that a quick
// scramble never waits behind a slow one.
import { store } from './store.js';

const SLOW = kind => kind.startsWith('4x4'), KEPT = 5, PATIENCE = 180000, IDLE = 240000;
const read = kind => { try { const l = JSON.parse(store.getItem(`ahead:${kind}`) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch { return []; } };
const keep = (kind, list) => store.setItem(`ahead:${kind}`, JSON.stringify(list.slice(0, KEPT)));

export const canMake = () => typeof Worker === 'function';

/** One worker and the jobs waiting for it. A job someone waits for comes before one that only fills the stock; the time limit
 *  of a job counts from when it starts. */
function line() {
  const jobs = []; let worker = null, now = null, clock = 0, rest = 0, number = 0;
  const end = () => { worker?.terminate(); worker = null; };
  const finish = (how, value) => { const j = now; now = null; clearTimeout(clock); j?.[how](value); next(); };
  const fail = why => { end(); finish('no', new Error(why)); };
  function next() {
    clearTimeout(rest);
    if (now) return;
    if (!jobs.length) { rest = setTimeout(end, IDLE); return; }                 // its tables take some room
    now = jobs.splice(Math.max(0, jobs.findIndex(j => j.wanted)), 1)[0]; const id = ++number;
    try {
      if (!worker) {
        const mine = worker = new Worker(new URL('./scramble-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = e => { if (mine !== worker || e.data.id !== number || !now) return; e.data.error ? finish('no', new Error(e.data.error)) : finish('yes', e.data.scramble); };
        worker.onerror = () => { if (mine === worker) fail('The scrambler could not start.'); };
      }
      clock = setTimeout(() => fail('The scrambler took too long.'), PATIENCE);
      worker.postMessage({ id, kind: now.kind });
    } catch (e) { end(); finish('no', e); }
  }
  return {
    add(kind, wanted) { const j = { kind, wanted }; j.made = new Promise((yes, no) => { j.yes = yes; j.no = no; }); jobs.push(j); next(); return j; },
  };
}
const quick = line(), slow = line(), stock = {}, asked = {};

function fill(kind) {
  if (stock[kind] || SLOW(kind) && read(kind).length >= KEPT) return;
  const j = stock[kind] = (SLOW(kind) ? slow : quick).add(kind, false), mine = () => stock[kind] === j;
  j.made.then(s => { if (!SLOW(kind) || !mine()) return; delete stock[kind]; keep(kind, [...read(kind), s]); fill(kind); }, () => { if (mine()) delete stock[kind]; });
}
/** The next scramble of this kind, usually at once. The one after it is made meanwhile. Asked again before it is there, the
 *  same one is given: pressing a button many times makes no queue. `who` asks: a sheet of paper never gets the timer's. */
export function randomState(kind, who = 'timer') {
  if (!canMake()) return Promise.reject(new Error('No background work here'));
  const list = SLOW(kind) ? read(kind) : [];
  if (list.length) { keep(kind, list.slice(1)); setTimeout(() => fill(kind)); return Promise.resolve(list[0]); }
  const by = `${who} ${kind}`; if (asked[by]) return asked[by];
  const j = stock[kind] || (SLOW(kind) ? slow : quick).add(kind, true); j.wanted = true; delete stock[kind];
  const mine = asked[by] = j.made.finally(() => { if (asked[by] === mine) delete asked[by]; });
  mine.then(() => fill(kind), () => {});
  return mine;
}
