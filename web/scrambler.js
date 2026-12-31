// Asks the background for random positions, and keeps the next one ready. A few for the 4x4 are kept on this computer, because its
// solver needs some seconds to get going.
import { store } from './store.js';

const waiting = new Map(), ahead = {}; let worker = null, number = 0, rest = 0;
const SLOW = kind => kind.startsWith('4x4'), KEPT = 2, PATIENCE = 90000, IDLE = 240000;
const read = kind => { try { const l = JSON.parse(store.getItem(`ahead:${kind}`) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch { return []; } };
const keep = (kind, list) => store.setItem(`ahead:${kind}`, JSON.stringify(list.slice(0, KEPT)));

export const canMake = () => typeof Worker === 'function';
function stop(why) { worker?.terminate(); worker = null; const all = [...waiting.values()]; waiting.clear(); all.forEach(w => { clearTimeout(w.clock); w.no(new Error(why)); }); }
function ask(kind) {
  return new Promise((yes, no) => {
    clearTimeout(rest); rest = setTimeout(() => { if (!waiting.size) stop('idle'); }, IDLE);        // its tables take some room
    try {
      if (!worker) {
        worker = new Worker(new URL('./scramble-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = e => { const w = waiting.get(e.data.id); if (!w) return; waiting.delete(e.data.id); clearTimeout(w.clock); e.data.error ? w.no(new Error(e.data.error)) : w.yes(e.data.scramble); };
        worker.onerror = () => stop('The scrambler could not start.');
      }
      const id = ++number; waiting.set(id, { yes, no, clock: setTimeout(() => stop('The scrambler took too long.'), PATIENCE) });
      worker.postMessage({ id, kind });
    } catch (e) { no(e); }
  });
}
const fill = kind => {
  if (ahead[kind] || SLOW(kind) && read(kind).length >= KEPT) return;
  const mine = ahead[kind] = ask(kind); mine.catch(() => { if (ahead[kind] === mine) delete ahead[kind]; });
  if (SLOW(kind)) mine.then(s => { if (ahead[kind] !== mine) return; delete ahead[kind]; keep(kind, [...read(kind), s]); fill(kind); }, () => {});
};
/** The next scramble of this kind, usually at once. The one after it is made meanwhile. */
export async function randomState(kind) {
  if (!canMake()) throw new Error('No background work here');
  const list = SLOW(kind) ? read(kind) : [];
  if (list.length) { keep(kind, list.slice(1)); setTimeout(() => fill(kind)); return list[0]; }
  const mine = ahead[kind] || ask(kind); delete ahead[kind];
  const got = await mine; fill(kind); return got;
}
