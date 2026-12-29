// "My events": which events the side menu shows, and in what order. The others wait under one "More events" line.
// The menu's own groups are only moved, so their names and attributes stay as they are, and Search still finds them.
import { $, esc, toast } from './core.js';
import { store } from './store.js';

let order = null, names = {};                                  // every event of the menu, read once in its built-in order
function all() {
  if (order) return order;
  const groups = [...document.querySelectorAll('#tabs .event')];
  if (!groups.length) return [];
  groups.forEach(g => { names[g.dataset.event] = g.querySelector('.evhead').textContent.trim(); });
  return order = groups.map(g => g.dataset.event);
}
export const eventName = id => names[id] || id;
/** The events you picked, in your order; null while you have picked none, which means all of them. */
export function picked() {
  const saved = (store.getItem('myEvents') || '').split(',').filter(id => all().includes(id));
  return saved.length ? saved : null;
}
export const mine = () => picked() || all();
export const isMine = id => !picked() || picked().includes(id);
export function setMine(list) {
  const same = !list || (list.length === all().length && list.every((id, i) => id === all()[i]));
  same ? store.removeItem('myEvents') : store.setItem('myEvents', list.join(','));
  applyMenu();
}

let open = false;                                              // the "More events" line, kept while the app is open
function showMore(to) {
  open = to; const head = $('#tabs .morehead'), box = $('#tabs .morebox');
  if (head) { head.setAttribute('aria-expanded', String(to)); box.hidden = !to; }
}
/** Opens "More events" when the page you are going to is under it. */
export const reveal = group => { if (group && picked() && !picked().includes(group.dataset.event)) showMore(true); };
export function applyMenu() {
  const nav = $('#tabs'), grow = nav?.querySelector('.grow'); if (!grow || !all().length) return;
  const groups = Object.fromEntries([...nav.querySelectorAll('.event')].map(g => [g.dataset.event, g]));
  nav.querySelector('.morehead')?.remove();
  const shown = mine(), rest = all().filter(id => !shown.includes(id)), old = nav.querySelector('.morebox');
  shown.forEach(id => grow.before(groups[id]));
  if (rest.length) {
    const head = document.createElement('button'), box = document.createElement('div');
    head.type = 'button'; head.className = 'morehead'; head.textContent = 'More events'; box.className = 'morebox';
    head.onclick = () => showMore(!open);
    rest.forEach(id => box.append(groups[id]));
    grow.before(head, box);
  }
  old?.remove();
  showMore(open);
  // Today sits in the 3x3 group. Without the 3x3 in view it needs a place of its own.
  const had = nav.querySelector('.homebtn');
  if (rest.includes('333') && !had) {
    const b = document.createElement('button'); b.className = 'homebtn'; b.dataset.tab = 'session'; b.textContent = 'Today';
    nav.querySelector('.navfoot [data-tab=timer]').before(b);
  } else if (!rest.includes('333')) had?.remove();
}

// ---------- the section in Settings ----------
export function mountMyEvents(host) {
  if (!host) return;
  const draw = focus => {
    const shown = mine(), rest = all().filter(id => !shown.includes(id));
    const row = (id, i) => `<div class="myrow"><label><input type="checkbox" data-ev="${id}" ${i < 0 ? '' : 'checked'}> ${esc(eventName(id))}</label><span class="grow"></span>${i < 0 ? '<span class="muted">under More events</span>'
      : `<button class="sm" data-move="${id}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Move ${esc(eventName(id))} up">Up</button><button class="sm" data-move="${id}" data-d="1" ${i < shown.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(eventName(id))} down">Down</button>`}</div>`;
    const at = store.getItem('startPage') || '';
    host.innerHTML = `${shown.map(row).join('')}${rest.map(id => row(id, -1)).join('')}<p class="row"><button class="ghost" data-all ${picked() ? '' : 'disabled'}>Show all, in the usual order</button></p>
      <div class="field"><label for="startpage">The app opens on</label><select id="startpage">${[['', 'Today'], ['last', 'The page you left'], ['library', 'The library']].map(([v, l]) => `<option value="${v}" ${v === at ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label for="menumany">Keep several events open in the menu</label><input type="checkbox" id="menumany" ${store.getItem('menuMany') ? 'checked' : ''}></div>`;
    if (focus) { const el = host.querySelector(focus); (el?.disabled ? host.querySelector(focus.replace(/\[data-d="-?1"\]/, ':not([disabled])')) : el)?.focus(); }
  };
  host.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('all' in b.dataset) { setMine(null); return draw(); }
    if (!b.dataset.move) return;
    const list = [...mine()], i = list.indexOf(b.dataset.move), j = i + +b.dataset.d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; setMine(list); draw(`[data-move="${b.dataset.move}"][data-d="${b.dataset.d}"]`);
  };
  host.onchange = e => {
    const { id: field, value, checked } = e.target;
    if (field === 'startpage' || field === 'menumany') {
      e.stopPropagation();
      const key = field === 'startpage' ? 'startPage' : 'menuMany', v = field === 'startpage' ? value : checked ? '1' : '';
      return v ? store.setItem(key, v) : store.removeItem(key);
    }
    const id = e.target.dataset.ev; if (!id) return;
    e.stopPropagation();                                       // not a setting of the server
    const list = e.target.checked ? [...mine(), id] : mine().filter(x => x !== id);
    if (!list.length) { toast('Keep at least one event in the menu'); return draw(`[data-ev="${id}"]`); }
    setMine(list); draw(`[data-ev="${id}"]`);
  };
  draw();
}

// ---------- asked once by the welcome ----------
/** Which events do you do? Shows only those in the menu, or keeps all. Resolves once you have answered, with true
 *  when you asked to be shown around. */
export function askMine(host, chosen) {
  const on = new Set(picked() || chosen);
  return new Promise(done => {
    host.innerHTML = `<div class="welcome"><h1 tabindex="-1">Which events do you do?</h1><p class="muted">The side menu can show only these. The others stay one click away under More events, and in Search. You can change this in Settings.</p>
      <div class="picks">${all().map(id => `<button type="button" class="pick" data-ev="${id}" aria-pressed="${on.has(id)}">${esc(eventName(id))}</button>`).join('')}</div>
      <div class="row wfoot"><button class="primary" data-mine="set">Show these in the menu</button><button class="ghost" data-mine="all">Skip, keep all</button><div class="grow"></div><button class="ghost" data-mine="tour">Show me around</button></div></div>`;
    $('.welcome h1')?.focus({ preventScroll: true });
    host.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ev) { on.has(b.dataset.ev) ? on.delete(b.dataset.ev) : on.add(b.dataset.ev); return b.setAttribute('aria-pressed', String(on.has(b.dataset.ev))); }
      if (!b.dataset.mine) return;
      const how = b.dataset.mine;
      if (how === 'set' || how === 'tour' && on.size) { if (!on.size) return toast('Pick at least one, or skip'); setMine([...(picked() || []).filter(id => on.has(id)), ...all().filter(id => on.has(id) && !(picked() || []).includes(id))]); }
      else setMine(null);
      host.onclick = null; done(how === 'tour');
    };
  });
}
