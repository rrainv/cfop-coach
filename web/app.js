// Start-up, navigation and global keys.
import { store, loadStore } from './store.js';
import { loadNotes } from './case-notes.js';
import { setTriggers, triggers } from './triggers.js';
import { onConnection, connected } from './net.js';
import { arrive, watchValues, watchChoices } from './motion.js';
import { $, api, post, S, cancelTimers, toast } from './core.js';
import { renderBrowse, updateCounts } from './browse.js';
import { modal, box, stepCase, showModal, closeModal, CLOSE } from './modal.js';
import { renderToday } from './today.js';
import { renderWelcome, startDots, markSeen } from './welcome.js';
import { applyColours } from './colours.js';
import { applyIcons } from './icon-style.js';
import { applyLang } from './lang.js';
import { applyTheme } from './theme.js';
import { startGloss } from './gloss.js';
import { tellDamaged, tellRepaired, tellUnmended } from './backups.js';
import { initProfiles } from './profiles.js';
import { FIGURE, MARK } from './logo.js';
import { applyMenu, reveal, isMine } from './myevents.js';
import { noteVisit, noteLast, startTarget } from './home.js';
import { timerOf } from './today-event.js';
import { keepReadBefore } from './skills.js';
import { startTour, touring as onTour } from './tour.js';
import { guiding } from './atlas-guide.js';
import { offerPage, openingGuide, pageButton, wirePageGuides } from './page-guides.js';
import { applyTextSize } from './textsize.js';
import { SUBS } from './subs.js';
import { openReport, watchErrors } from './report.js';
import { menuTab, LIBRARY, inLibrary } from './places.js';
import './printsheet.js';
import { startKeys } from './keys.js';
import { keyTables } from './keys-page.js';

// ---------- keyboard help ----------
function showHelp() {
  box.innerHTML = `<header class="phead"><div class="ptitle"><h2>Keyboard and tips</h2></div><div class="grow"></div>${CLOSE}</header>${keyTables()}
    <p class="row"><button id="helpkeys">Change the keys</button><button id="helptour">Show me around</button><button id="helpall">What can it do?</button><button id="helpreport">Report a problem or suggest something</button></p><p class="muted">Click a case to open it. Its status, flag, copy and drill buttons work without opening it. Rest the pointer on a case or trigger name for a preview.</p>`;
  showModal();
  $('#helpkeys').onclick = () => { closeModal(false); switchTab('settings', 'keys'); };
  $('#helptour').onclick = () => { closeModal(false); startTour(); }; $('#helpall').onclick = () => { closeModal(false); switchTab('features'); };
  $('#helpreport').onclick = () => { closeModal(false); openReport(); };
}

S.pageButton = pageButton; wirePageGuides();
// a page a new user has not opened yet; people who used the app before the dots came are not new
const freshPage = tab => { const seen = store.getItem('seen'); return seen !== null && (tab === 'cases' ? !store.getItem('leftLibrary') : !seen.split(',').includes(tab)); };
// pages that the tour or a guide opens are not your own visits
const touring = () => onTour() || guiding() || openingGuide();

export function applySimple() { if (S.settings?.simple_mode && S.tab === 'learn') switchTab('practice'); else markTab(S.tab); }

// ---------- when something fails ----------
watchErrors();
let missed = null;                                            // the page that could not load while the server was gone
onConnection(ok => {
  const bar = $('#offline'); bar.hidden = ok;
  if (!ok) { bar.textContent = 'The app has lost its connection to the part that stores your data. Until it is back, buttons may not work and nothing is saved. Trying again. If this stays, close the app and open it again.'; return; }
  if (!S.data) return location.reload();                       // it was still starting
  toast('Connected again'); const page = missed; missed = null; if (page && page[0] === S.tab) switchTab(...page);
});
addEventListener('unhandledrejection', e => { if (connected() && e.reason?.name !== 'AbortError') toast(`That did not work: ${e.reason?.message || 'unknown error'}`); });

// ---------- chrome ----------
// Each event is a group in the menu that opens and closes. The one you are in opens by itself.
const openEvents = () => (store.getItem('navOpen') ?? '333').split(',').filter(Boolean);
function foldEvents() {
  const open = openEvents();
  document.querySelectorAll('#tabs .event').forEach(g => { const is = open.includes(g.dataset.event); g.classList.toggle('open', is); g.querySelector('.evhead').setAttribute('aria-expanded', String(is)); });
}
// one group at a time is open, unless Settings says several
const toggleEvent = (id, to) => { const open = openEvents().filter(x => x !== id), kept = to && !store.getItem('menuMany') ? [] : open; store.setItem('navOpen', (to ? [...kept, id] : kept).join(',')); foldEvents(); markTab(S.tab); };
let followUntil = 0;                                  // until when the menu scrolls along with the mark: just after a page change
/** Scrolls the menu, and only the menu, so that `on` is between the name at the top and the buttons at the foot. */
export function keepInView(on) {
  const nav = $('#tabs'), top = nav.querySelector('.brand')?.offsetHeight || 0, foot = nav.querySelector('.navfoot');
  const under = foot && getComputedStyle(foot).position === 'sticky' ? foot.offsetHeight : 0;          // in a low window the foot scrolls along
  const low = on.offsetTop + on.offsetHeight - nav.clientHeight + under + 8, high = on.offsetTop - top - 8;
  if (nav.scrollTop > high) nav.scrollTop = high; else if (nav.scrollTop < low) nav.scrollTop = low;
}
export function markTab(name, sub = S.sub) {
  name = menuTab(name);
  let on = null;
  document.querySelectorAll('#tabs button[data-tab]').forEach(b => { const hit = b.dataset.tab === name && (!b.dataset.sub || b.dataset.sub === sub); b.classList.toggle('on', hit); if (hit) on = b; });
  const group = on?.closest('.event');
  document.querySelectorAll('#tabs .evhead').forEach(h => h.classList.toggle('on', h.parentElement === group && !group.classList.contains('open')));
  if (group && !group.classList.contains('open')) on = group.querySelector('.evhead');
  const m = $('#nav-mark'), foot = !on || !!on.closest('.navfoot'); m.classList.toggle('off', foot);      // the foot stays in view and marks its own buttons
  m.classList.toggle('in', !foot && !!on.closest('.evbody'));
  if (!foot) { m.style.height = on.offsetHeight + 'px'; m.style.transform = `translateY(${on.offsetTop}px)`; if (Date.now() < followUntil) keepInView(on); }
}
// The code of most pages is fetched when you open them, or soon after the start while nothing else goes on: the app opens
// sooner that way. Once it is there a page is drawn at once.
const FILES = ['pages', 'lessons', 'plan', 'levels', 'due', 'settings', 'search', 'practice-page', 'learn-page', 'lookalikes', 'flash', 'type-alg', 'exam-page', 'own-sets', 'mark-known', 'round', 'comp-week', 'judging', 'news', 'features', 'solves', 'thread', 'last-turn', 'roux', 'sets', 'oh', 'two', 'big', 'bld', 'pyra', 'skewb', 'mega', 'sq', 'fto', 'bigbld', 'mbld', 'fmc'], here = {};
const load = async file => here[file] ||= await import(`./${file}.js`);
/** Fetches the code of every page. */
export const loadPages = async (pause = 0) => { for (const f of FILES) { await load(f); if (pause) await new Promise(r => setTimeout(r, pause)); } };
const from = (file, draw) => arg => { if (here[file]) return draw(here[file], arg); const gen = S.gen; return load(file).then(m => { if (gen === S.gen) return draw(m, arg); }); };
const openSearch = from('search', m => m.openSearch());
// 4x4 and 5x5 blindfolded have their levels beside their own pages.
const bigBlind = event => arg => arg === 'levels' ? from('bigbld', m => { m.leaveLibrary(); return from('levels', l => l.renderLevels(event))(); })() : from('bigbld', m => m.renderBigbld(event, arg))();
const event = (file, name) => from(file, (m, arg) => m[name](arg)), big = id => from('big', (m, arg) => m.renderBig(id, arg)), plain = (file, name) => from(file, m => m[name]());
const PAGES = { session: () => renderToday(), practice: plain('practice-page', 'renderPracticePage'), thread: plain('thread', 'renderThread'), lastturn: plain('last-turn', 'renderLastTurn'), roux: event('roux', 'renderRoux'), solves: event('solves', 'renderSolves'),
  lessons: event('lessons', 'renderLessons'), stats: plain('pages', 'renderStats'), cross: plain('pages', 'renderCross'), timer: event('pages', 'renderTimer'), learn: plain('learn-page', 'renderLearn'), sets: event('sets', 'renderSets'),
  due: event('due', 'renderDue'), round: plain('round', 'renderRound'), compweek: plain('comp-week', 'renderCompWeek'), judging: plain('judging', 'renderJudging'), news: plain('news', 'renderNews'), features: plain('features', 'renderFeatures'), flash: event('flash', 'renderFlash'), type: event('type-alg', 'renderType'), exam: event('exam-page', 'renderExamPage'), ownsets: event('own-sets', 'renderOwnSets'), known: event('mark-known', 'renderMarkKnown'), plan: plain('plan', 'renderPlan'), levels: from('levels', m => m.renderLevels('333')),
  lookalikes: event('lookalikes', 'renderLookalikes'), settings: event('settings', 'renderSettings'), oh: event('oh', 'renderOh'), two: event('two', 'renderTwo'), four: big('four'), five: big('five'), six: big('six'), seven: big('seven'),
  pyra: event('pyra', 'renderPyra'), skewb: event('skewb', 'renderSkewb'), mega: event('mega', 'renderMega'), sq: event('sq', 'renderSq'), fto: event('fto', 'renderFto'), bld: event('bld', 'renderBld'), fmc: event('fmc', 'renderFmc'),
  mbld: event('mbld', 'renderMbld'), fourbld: bigBlind('fourbld'), fivebld: bigBlind('fivebld') };
const remembered = {};                                        // filters and scroll position of each case list
// where a page is in the menu, for which way a page change goes
const placeOf = (tab, arg) => { const all = [...document.querySelectorAll('#tabs button[data-tab]')]; tab = menuTab(tab); return all.findIndex(b => b.dataset.tab === tab && (b.dataset.sub || undefined) === (typeof arg === 'string' ? arg : undefined)); };
const turnTo = b => switchTab(b.dataset.tab, b.dataset.sub);
// the parts of the 3x3 library, above the page so that they stay still while it changes
function drawSubtabs(tab) {
  const el = $('#subtabs'), on = inLibrary(tab); el.hidden = !on; if (!on) return;
  if (!el.children.length) {
    el.innerHTML = `<nav aria-label="3x3 library">${LIBRARY.map(([t, name]) => `<button data-to="${t}">${name}${t === 'sets' ? '' : ` <i id="n-${t}" title="Cases you are learning"></i>`}</button>`).join('')}</nav>`;
    el.onclick = e => { const b = e.target.closest('[data-to]'); if (b) switchTab(b.dataset.to); };
  }
  el.querySelectorAll('[data-to]').forEach(b => { const is = b.dataset.to === tab; b.classList.toggle('on', is); is ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  updateCounts();
}
export function switchTab(tab, arg) {
  if (tab === 'ahead') { store.setItem('f2lMode', 'ahead'); tab = 'f2l'; arg = undefined; }      // the look-ahead drills are a part of the F2L page
  if (String(arg || '').startsWith('atlas:')) return import('./guide-list.js').then(m => m.startLearning(arg.slice(6)));      // a link in a lesson, of any event
  if (tab === 'cases') tab = inLibrary(store.getItem('libraryAt')) ? store.getItem('libraryAt') : LIBRARY[0][0];       // the part you had open
  if (inLibrary(tab) && store.getItem('libraryAt') !== tab) store.setItem('libraryAt', tab);
  const drilling = !!document.querySelector('#view .drill');
  if (tab !== 'sets') S.setsFrom = '';                  // the way back that More sets offers ends when you leave it
  const field = document.activeElement; if (field?.matches?.('input,textarea,select') && $('#view').contains(field)) field.blur();        // a field that saves when you leave it gets to save
  const main = $('#main'), again = tab === S.tab;
  if ($('#grid')) remembered[S.tab] = { q: S.q, group: S.group, status: S.status, scroll: main.scrollTop };
  cancelTimers(); S.tab = tab; S.slot = null; const view = $('#view'); view.onclick = view.onchange = null;
  const keep = remembered[tab] || {};
  S.q = keep.q || ''; S.group = keep.group || ''; S.status = keep.status || '';
  if (tab === 'lookalikes' && arg) S.lookStage = arg;
  if (tab === 'timer' && !arg && !S.timerEvent && !isMine('333')) arg = timerOf();
  S.sub = SUBS[tab]?.(arg); const group = document.querySelector(`#tabs button[data-tab="${menuTab(tab)}"]`)?.closest('.event');
  reveal(group);
  followUntil = Date.now() + 700;
  if (group && (!group.classList.contains('open') || !store.getItem('menuMany') && openEvents().length > 1)) toggleEvent(group.dataset.event, true);
  markTab(tab); drawSubtabs(tab); if (!touring()) { offerPage(tab, freshPage(menuTab(tab)), !!arg && tab !== 'timer'); markSeen(menuTab(tab)); }
  const done = (PAGES[tab] || renderBrowse)(arg);
  if (!touring()) { noteVisit(tab, arg, done); noteLast(tab, arg); }        // the tour's visits are not yours
  missed = null; Promise.resolve(done).catch(e => { if (connected()) throw e; missed = [tab, arg]; });
  main.scrollTop = again || PAGES[tab] ? 0 : keep.scroll || 0;
  arrive($('#view'), { tab, arg, place: placeOf(tab, arg) }, done, drilling);
  return done;
}
addEventListener('resize', () => markTab(S.tab));
// while a group slides open or shut the mark stays on its button, without a slide of its own
const following = new ResizeObserver(() => { const m = $('#nav-mark'); m.classList.add('snap'); markTab(S.tab); clearTimeout(following.t); following.t = setTimeout(() => m.classList.remove('snap'), 80); });
document.querySelectorAll('#tabs .evbody').forEach(b => following.observe(b));
document.querySelectorAll('[data-logo]').forEach(x => { x.innerHTML = x.dataset.logo === 'mark' ? MARK : FIGURE; });
$('#tabs').onclick = e => {
  const fold = e.target.closest('[data-toggle]'); if (fold) { if (e.detail) fold.blur(); followUntil = 0; return toggleEvent(fold.dataset.toggle, !openEvents().includes(fold.dataset.toggle)); }
  const b = e.target.closest('button[data-tab]'); if (!b || !S.data) return; /* still starting */ if (e.detail) b.blur(); turnTo(b); };
$('#findall').onclick = () => openSearch();
$('#help').onclick = e => { if (e.detail) e.currentTarget.blur(); showHelp(); };
// window buttons exist only in the desktop shell
function initWindowChrome() {
  if (!window.pywebview?.api?.minimize) return;
  document.documentElement.classList.add('desktop'); $('#titlebar').hidden = false; markTab(S.tab);
  $('#titlebar').onclick = e => { const b = e.target.closest('[data-win]'); if (b) window.pywebview.api[b.dataset.win](); };
  $('#tb-drag').onmousedown = e => { if (e.button === 0) window.pywebview.api[e.detail === 2 ? 'toggle_maximize' : 'drag'](); };
  $('#tb-grip').onmousedown = e => { if (e.button === 0) window.pywebview.api.resize_top(); };
}
window.addEventListener('pywebviewready', initWindowChrome);
// a menu whose button stands at the left edge opens to the right, or it would lie under the menu of the app
document.addEventListener('toggle', e => {
  const box = e.target.matches?.('details.menu[open]') && e.target.querySelector('.menu-body'); if (!box) return;
  box.classList.remove('tostart'); box.classList.toggle('tostart', box.getBoundingClientRect().left < $('#main').getBoundingClientRect().left);
}, true);
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const typing = e.target.matches?.('input,select,textarea');
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); return openSearch(); }
  const undo = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !typing && e.code === 'KeyZ' && document.querySelector('#toast:not([hidden]) [data-undo],#sundo [data-act="undo"]');
  if (undo) { e.preventDefault(); return undo.click(); }
  if (!modal.hidden && !typing && box.querySelector('#mnext') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepCase(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (!modal.hidden && !typing && box.querySelector('[data-step]') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); box.querySelector(`[data-step="${e.key === 'ArrowLeft' ? -1 : 1}"]`).click(); }
  else if (!modal.hidden && !typing && box.querySelector('.cmpc') && ['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) {
    const tiles = [...box.querySelectorAll('.cmpc')], i = tiles.indexOf(document.activeElement);
    if (e.key.startsWith('Arrow')) { e.preventDefault(); tiles[i < 0 ? 0 : (i + (e.key === 'ArrowLeft' ? -1 : 1) + tiles.length) % tiles.length].focus(); }
    else if (i >= 0) { e.preventDefault(); tiles[i].click(); }
  }
  else if ((e.ctrlKey || e.metaKey) && /^[0-9]$/.test(e.key)) {
    e.preventDefault(); const b = [...document.querySelectorAll('#tabs button[data-tab]')].filter(x => !x.hidden && !x.closest('.event:not(.open),[hidden]'))[(+e.key || 10) - 1];
    if (b && S.data) { if (!modal.hidden) closeModal(false); turnTo(b); }
  }
  else if (e.key === 'Escape' && !e.defaultPrevented && !modal.hidden) closeModal();
  else if (e.key === '/' && !typing && modal.hidden) { e.preventDefault(); $('#q')?.focus(); }
  else if (e.key === '?' && modal.hidden && !$('#view .clock.run') && !e.target.matches?.('input,select,textarea')) showHelp();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && S.timers.size) { S.cut = performance.now(); [...S.timers].forEach(h => h.stop()); } });      // S.cut: the try that was running has no true time

(async function init() {
  $('#view').innerHTML = '<div class="empty">Loading…</div>';
  await Promise.all([loadStore(), loadNotes()]); keepReadBefore();
  applyTheme(); await applyLang(); applyColours(); applyIcons(); applyTextSize(); applyMenu();
  initProfiles(() => S.data && switchTab('settings', 'profiles'));
  document.documentElement.dataset.motion = store.getItem('motion') || ''; watchValues($('#view')); watchChoices();
  try { Object.assign(S.views, JSON.parse(store.getItem('views') || '{}')); } catch { } S.physical = !!store.getItem('physical');
  try { S.timerSession = JSON.parse(store.getItem('timerSession') || '{}') || {}; } catch { }
  const [data, user, settings, trig, plan] = await Promise.all([api('/api/dataset'), api('/api/state'), api('/api/settings'), api('/api/triggers'), api('/api/plan')]);
  Object.assign(S, { data, user, settings, plan }); setTriggers(trig);
  window.__S = S; startKeys(); foldEvents(); applySimple(); startGloss(S);
  const hello = await api('/api/welcome');
  if (hello.damaged && !sessionStorage.getItem('damaged')) { sessionStorage.setItem('damaged', '1'); switchTab('settings', 'data'); tellDamaged(hello.damaged); }
  else if (hello.repaired && sessionStorage.getItem('repaired') !== hello.repaired) { sessionStorage.setItem('repaired', hello.repaired); switchTab('settings', 'data'); tellRepaired(hello.repaired).then(() => post('/api/welcome/repaired', {})).catch(() => {}); }
  else if (hello.unmended && !sessionStorage.getItem('unmended')) { sessionStorage.setItem('unmended', '1'); switchTab('settings', 'data'); tellUnmended(); }
  else if (hello.needed) { startDots(); renderWelcome(); } else switchTab(...startTarget(location.hash, Object.values(S.user).some(s => s.reps), t => Object.hasOwn(PAGES, t) || ['oll', 'pll', 'f2l'].includes(t)));
  initWindowChrome(); setTimeout(() => load('settings').then(m => m.autoUpdate()).then(() => loadPages(30)).catch(() => {}), 800);
  const said = sessionStorage.getItem('said'); if (said) { sessionStorage.removeItem('said'); toast(said); }      // left there by a restore
})();
