// "Show me this page": what each page is for and how to use it, in a few steps, by Atlas. The words are in page-steps.js; a step
// that points at something which is not there now is left out. The engine is atlas-guide.js.
import { $, S } from './core.js';
import { switchTab } from './app.js';
import { findAny, focusPage, guiding, leftAt, startGuide } from './atlas-guide.js';
import { answered, offers } from './atlas-prefs.js';
import { guideFor, startEvent } from './event-names.js';
import { PAGE_GUIDES } from './page-steps.js';
export { PAGE_GROUPS, PAGE_GUIDES } from './page-steps.js';

const tabsOf = p => p.tabs || [p.tab];
/** The guide of the page that has this heading and is open now, as its id. */
export function guideOf(title) {
  const fit = Object.keys(PAGE_GUIDES).filter(id => PAGE_GUIDES[id].titles.includes(title) && tabsOf(PAGE_GUIDES[id]).includes(S.tab));
  return fit.find(id => PAGE_GUIDES[id].when?.()) || fit.find(id => !PAGE_GUIDES[id].when);
}
/** The button in the head of a page. */
export const pageButton = title => { const id = guideOf(title); return id ? `<button class="ghost sm pguide" data-pageguide="${id}">Show me this page</button>` : ''; };
export const seenGuide = id => leftAt(`page-${id}`) === 'done';

let opening = false;
/** True while a guide opens its page: that is not a visit of yours, and nothing is offered on it. */
export const openingGuide = () => opening;
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function startPageGuide(id) {
  const p = PAGE_GUIDES[id]; if (!p) return;
  if (guiding()) return;
  dropOffer();
  // its button is in the head of the page itself, but not on a page below it, such as one lesson, or in a drill
  const here = () => tabsOf(p).includes(S.tab), button = `#view [data-pageguide="${id === 'case' ? 'library' : id}"]`;
  const at = document.querySelector(button);          // while an exam or a round runs the button is hidden
  if (!here() || !at || getComputedStyle(at).visibility === 'hidden') { opening = true; let done; try { done = p.open ? p.open() : switchTab(p.tab); } finally { opening = false; } await done; if (!here()) return; }
  const gen = S.gen; await p.begin?.();
  // the page may still be drawing: wait for the things the guide points at, then leave out what is not there
  const wanted = p.steps.filter(s => s.targets.length && !s.later), there = () => wanted.filter(s => findAny(s.targets)).length;
  // a part that is on the page but still empty is on its way, such as the history of many thousand solves
  const coming = () => wanted.some(s => !findAny(s.targets) && s.targets.some(n => /^[#.[]/.test(n) && (el => el?.childElementCount === 0 && !el.hidden)(document.querySelector(n))));
  for (let i = 0; wanted.length && gen === S.gen && (i < 20 && (!there() || i < 8 && there() < wanted.length) || i < 60 && coming()); i++) await wait(50);
  if (gen !== S.gen || !here()) return;
  const steps = p.steps.filter(s => s.later || !s.targets.length || findAny(s.targets));
  if (steps.length) startGuide({ id: `page-${id}`, name: p.name, steps, leave: p.leave, page: true });
}

// ---------- his offer, above a page you open for the first time ----------
let offered = false, line = null, lineTab = '';                             // once each time the app starts
export function dropOffer(passed = false) {
  if (!line) return;
  const held = line.contains(document.activeElement); line.remove(); line = null; if (passed) answered(false);
  if (held) focusPage();
}
/** Called when a page is opened. `fresh`: a page that a new user has not opened before. `below`: a part of it, such as one lesson. */
export function offerPage(tab, fresh, below) {
  if (line && tab === lineTab && !below) return;             // the same page, drawn again
  dropOffer(true);
  // a guide for one part of an event is offered by its button only
  const fit = Object.keys(PAGE_GUIDES).filter(k => { const g = PAGE_GUIDES[k]; return g.titles.length && k !== 'cards' && tabsOf(g).includes(tab); });
  const id = fit.find(k => PAGE_GUIDES[k].when?.()) || fit.find(k => !PAGE_GUIDES[k].when);
  if (!fresh || below || offered || !id || id === 'today' || !offers() || seenGuide(id)) return;
  offered = true; lineTab = tab;
  line = document.createElement('div'); line.className = 'atlasoffer'; line.setAttribute('role', 'note');
  line.innerHTML = `<span>You are here for the first time. Atlas can show you this page.</span><button class="sm" data-pageguide="${id}">Show me this page</button><button class="ghost sm" data-notnow>Not now</button>`;
  $('#view').before(line);
}
/** One place for the buttons of the pages and of the offer. */
export function wirePageGuides() {
  document.addEventListener('click', e => {
    const page = e.target.closest?.('[data-eventguide]')?.dataset.eventguide;
    if (page) { e.stopPropagation(); return startEvent(guideFor(page), page); }
    if (e.target.closest?.('[data-notnow]')) return dropOffer(true);
    const id = e.target.closest?.('[data-pageguide]')?.dataset.pageguide; if (!id) return;
    e.stopPropagation(); if (line?.contains(e.target)) answered(true); startPageGuide(id);
  }, true);
}
