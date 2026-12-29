// Your routes for multi-blind: several walks with places on them, when each was used, and which one has rested.
import { esc, toast } from './core.js';
import { store } from './store.js';
import { PER, cubesIn, daysSince, placesOf, usedText } from './mbld-rules.js';

const parse = text => { try { const v = JSON.parse(text); return Array.isArray(v) ? v.filter(r => r && r.id && Array.isArray(r.places)) : null; } catch { return null; } };
/** All routes. The one list of places from before there were routes becomes the first. */
export function routes() {
  const list = parse(store.getItem('mbldRoutes')); if (list) return list;
  const old = placesOf(store.getItem('mbldPlaces') || '');
  return old.length ? [{ id: 'r1', name: 'My route', places: old, used: null }] : [];
}
const MOST = 20000;                                          // as LONG_PREFS in app/main.py
function save(list) {
  const text = JSON.stringify(list); if (text.length > MOST) { toast('Your routes are too long to save. Shorten the names, or delete a route.'); return false; }
  store.setItem('mbldRoutes', text); return true;
}
export const perCubePlaces = () => { const n = +store.getItem('mbldPer'); return PER.includes(n) ? n : 4; };
/** The route of the open attempt as it was when you made the scrambles, so that later changes do not move your places. */
export const keepRoute = (r, n, per) => { const text = r ? JSON.stringify({ id: r.id, name: r.name, per, places: r.places.slice(0, n * per) }) : ''; store.setItem('mbldRoute', text.length > MOST ? '' : text); };
export function keptRoute() { try { const r = JSON.parse(store.getItem('mbldRoute')); return r && Array.isArray(r.places) ? r : null; } catch { return null; } }
export function markUsed(id, when = new Date()) { save(routes().map(r => r.id === id ? { ...r, used: when.toISOString() } : r)); }

export function mountPlaces(el) {
  let at = routes()[0]?.id || '';
  const draw = focus => {
    const list = routes(), r = list.find(x => x.id === at) || list[0], per = perCubePlaces(), now = new Date(); at = r?.id || '';
    const room = x => { const n = cubesIn(x, per); return `${x.places.length} ${x.places.length === 1 ? 'place' : 'places'}, enough for ${n} ${n === 1 ? 'cube' : 'cubes'}`; };
    el.innerHTML = `<div class="panel"><p>A route is a walk you know well, with places in a fixed order. With several routes, the pictures of one attempt can fade before you use the same places again.</p>
      <p class="row"><label>Places for each cube <select data-per>${PER.map(n => `<option ${n === per ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button data-new>New route</button></p>
      ${list.length ? `<div class="tablebox"><table class="table"><tr><th>Route</th><th>Places</th><th>Last used</th></tr>${list.map(x => `<tr><td><button class="${x.id === at ? '' : 'ghost '}sm" data-route="${esc(x.id)}" aria-pressed="${x.id === at}">${esc(x.name)}</button></td><td class="muted" data-room="${esc(x.id)}">${room(x)}</td><td class="muted">${usedText(daysSince(x.used, now))}</td></tr>`).join('')}</table></div>` : '<p class="muted">You have no route yet.</p>'}
      ${r ? `<p class="row"><label>Name <input data-name maxlength="40" value="${esc(r.name)}"></label></p><p class="muted">One place on a line, in the order you walk it.</p><textarea rows="12" style="width:100%" aria-label="Places of ${esc(r.name)}">${esc(r.places.join('\n'))}</textarea>
      <p class="row"><button data-used>I used it today</button><button class="ghost" data-gone>Delete this route</button></p><p class="muted">Saved when you leave the field. An attempt marks its route as used by itself.</p>` : ''}</div>`;
    const q = s => el.querySelector(s), change = patch => save(routes().map(x => x.id === at ? { ...x, ...patch } : x));
    q('[data-per]').onchange = e => { store.setItem('mbldPer', e.target.value); draw(); };
    q('[data-new]').onclick = () => {
      const have = routes(), id = `r${Date.now()}`;                 // never one that a deleted route had
      if (save([...have, { id, name: `Route ${have.length + 1}`, places: [], used: null }])) at = id;
      draw('[data-name]');
    };
    el.querySelectorAll('[data-route]').forEach(b => { b.onclick = () => { at = b.dataset.route; draw(`[data-route="${at}"]`); }; });
    if (!r) return;
    // only the words change here: drawing the page again would swallow the click that left the field
    q('[data-name]').onchange = e => { const name = e.target.value.trim() || routes().find(x => x.id === at).name; if (!change({ name })) return; e.target.value = name; q(`[data-route="${at}"]`).textContent = name; };
    q('textarea').onchange = e => { const places = placesOf(e.target.value); if (change({ places })) q(`[data-room="${at}"]`).textContent = room({ places }); };
    q('[data-used]').onclick = () => { markUsed(at); draw('[data-used]'); };
    q('[data-gone]').onclick = e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Click again to delete it'; return; } save(routes().filter(x => x.id !== at)); at = ''; draw(); };
    if (focus) q(focus)?.focus();
  };
  draw();
}
