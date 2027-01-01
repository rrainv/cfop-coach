// One search over the whole app: cases of every event, lessons, pages, settings and the words cubers use.
// Opened with Ctrl+K or the Search button. The matching itself is in search-index.js.
import { EVENT_NAMES } from './event-names.js';
import { EVENTS, LEARNING, startLearning } from './guide-list.js';
import { PAGE_GUIDES, startPageGuide } from './page-guides.js';
import { $, esc, api, S, toast } from './core.js';
import { t } from './lang.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { openSetting } from './settings.js';
import { modal, openCase, closeModal } from './modal.js';
import { WORDS } from './glossary.js';
import { LIBRARY } from './places.js';
import { things } from './search-things.js';
import { prepare, search, group, ALIASES, SETTINGS } from './search-index.js';

const RECENT = 'searchRecent', KEPT = 8;
const EVENT = { oh: 'One-handed', two: '2x2', four: '4x4', five: '5x5', six: '6x6', seven: '7x7', pyra: 'Pyraminx', skewb: 'Skewb', mega: 'Megaminx', sq: 'Square-1', fto: 'FTO', bld: 'Blindfolded', fmc: 'Fewest moves', fourbld: '4x4 blindfolded', fivebld: '5x5 blindfolded', mbld: 'Multi-blind' };
const words = (event, ...more) => [event, ...ALIASES[event] || [], ...more].filter(Boolean);
const entry = (kind, key, title, sub, go, o = {}) => ({ kind, key, title, sub, go, ...o, names: [...new Set([title, t(title), ...o.names || []])], words: [...new Set([...o.words || [], t(sub || '')])] });

// ---------- where the entries come from ----------
/** The menu says which pages there are, so a new page or event is found without a change here. */
function pages() {
  const out = [...document.querySelectorAll('#tabs button[data-tab]')].filter(b => !b.hidden).map(b => {
    const title = [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(), event = b.closest('.event')?.querySelector('.evhead').textContent.trim() || '';
    const { tab, sub } = b.dataset;
    return entry('page', `page:${tab}:${sub || ''}`, title, event, () => switchTab(tab, sub), { names: event ? [`${event} ${title}`, `${title} ${event}`] : [], words: event ? words(event) : [] });
  });
  for (const [tab, name] of LIBRARY) out.push(entry('page', `page:${tab}:`, name, '3x3', () => switchTab(tab), { names: [`3x3 ${name}`, `${name} 3x3`], words: words('3x3', 'library', 'cases') }));
  if (!S.settings?.simple_mode) out.push(entry('page', 'page:learn:', 'Learn next', '3x3', () => switchTab('learn'), { names: ['Learn'], words: words('3x3', 'next', 'practice') }));
  for (const stage of ['oll', 'pll']) out.push(entry('page', `page:lookalikes:${stage}`, `${stage.toUpperCase()} lookalikes`, '3x3', () => switchTab('lookalikes', stage), { words: words('3x3', 'compare') }));
  out.push(entry('page', 'page:3style', '3-style groups', 'Blindfolded study plan', () => switchTab('bld', 'plan'), { names: ['3-style', '3style'], words: words('Blindfolded', 'commutator', 'plan') }));
  for (const ev of ['pyra', 'two']) out.push(entry('page', `page:inspect:${ev}`, `${EVENT[ev]} inspection`, 'Practice', () => switchTab(ev, 'practice:inspect'), { names: [`${EVENT[ev]} inspection trainer`], words: words(EVENT[ev], 'one look', 'start', 'case') }));
  out.push(entry('page', 'page:round', 'Competition round', 'Timer', () => switchTab('round'), { words: ['timer', 'average', 'cutoff', 'wca', 'simulation', 'friend', 'same scrambles', 'code', 'compare'] }));
  out.push(entry('page', 'page:ownsets', 'Your own sets', 'Practice', () => switchTab('ownsets'), { words: ['custom', 'list', 'cases', 'collection', 'share', 'friend', 'group'] }));
  out.push(entry('page', 'page:judging', 'You are the judge', 'Timer', () => switchTab('judging'), { words: ['judge', 'judging', 'rules', 'penalty', '+2', 'dnf', 'wca', 'competition', 'regulations'] }));
  out.push(entry('page', 'page:compweek', 'Competition week', 'Timer', () => switchTab('compweek'), { words: ['competition', 'plan', 'checklist', 'pack', 'wca', 'comp'] }));
  out.push(entry('page', 'page:stackmat', 'Stackmat', 'Timer', async () => { await switchTab('timer'); document.querySelector('#tBy [data-by="mat"]')?.click(); }, { words: ['timer', 'microphone', 'cable', 'speed stacks', 'external', 'hardware'] }));
  out.push(entry('page', 'page:mysolve', 'My solve', '3x3', () => { store.setItem('crossPage', 'solve'); switchTab('cross'); }, { names: ['solve step by step'], words: words('3x3', 'reconstruction', 'turns', 'cross') }));
  out.push(entry('page', 'page:lastturn', 'The last turn', 'Practice', () => switchTab('lastturn'), { words: ['auf', 'adjust', 'top', 'after', 'pll', 'prediction', 'final'] }));
  out.push(entry('page', 'page:thread', 'Pick up the thread', 'Practice', () => switchTab('thread'), { words: ['next move', 'middle', 'lost', 'stuck', 'alg'] }));
  for (const ev of ['two', 'four', 'five', 'six', 'seven', 'pyra', 'skewb', 'mega', 'sq', 'fto']) out.push(entry('page', `page:thread:${ev}`, `${EVENT[ev]}: pick up the thread`, 'Practice', () => switchTab(ev, 'practice:thread'), { names: [`${EVENT[ev]} next move`], words: words(EVENT[ev], 'middle', 'lost', 'stuck', 'alg') }));
  out.push(entry('page', 'page:type', 'Type the alg', 'Practice', () => switchTab('type'), { words: ['recall', 'check', 'alg'] }));
  out.push(entry('page', 'page:guides', 'Guides with Atlas', '3x3', () => switchTab('lessons', 'atlas'), { words: ['teacher', 'walkthrough', 'help', 'tutorial', 'tour'] }));
  [...LEARNING, ...EVENTS].forEach(([id, name, , , more]) => out.push(entry('lesson', `guide:${id}`, name.endsWith('?') ? `With Atlas: ${name}` : `${name}, with Atlas`, EVENT[EVENT_NAMES[id.replace(/^(event|read)-/, '')]?.tab] || '3x3', () => startLearning(id), { words: ['guide', ...more.split(' ')] })));
  Object.entries(PAGE_GUIDES).forEach(([id, p]) => out.push(entry('lesson', `guide:${id}`, `Guide: ${p.name}`, 'Atlas', () => startPageGuide(id), { words: ['show me', 'help', 'page'] })));
  out.push(entry('page', 'page:timecost', 'What usually costs time', '3x3', () => switchTab('lessons', 'time'), { words: ['plateau', 'faster', 'average', 'improve'] }));
  if (!document.querySelector('#tabs button[data-tab="flash"]')) out.push(entry('page', 'page:flash', 'Recognition trainer', 'Practice', () => switchTab('flash'), { words: ['flash', 'recognise', 'cases'] }));
  out.push(entry('page', 'page:help', 'Keyboard shortcuts', 'Help', () => $('#help').click(), { words: ['keys', 'help', 'tips'] }));
  return out;
}
// a trainer that has an entry of its own among the pages is not listed twice
const TWICE = new Set(['flash', 'type', 'thread', 'lastturn', 'look-oll', 'look-pll', 'learn', 'solve', 'round', 'cross', 'inspect:pyra', 'inspect:two']);
const trainerEntries = async () => (await (await import('./trainers.js')).trainers()).filter(x => !TWICE.has(x.event === '3x3' ? x.id : `${x.id}:${x.event}`)).map(x => {
  const event = EVENT[x.event] || (x.event === 'roux' ? 'Roux' : '3x3');
  return entry('page', `trainer:${x.event}:${x.id}`, x.name, `${event} practice`, x.open, { names: [`${event} ${x.name}`], words: words(event, 'practice', 'trainer', 'exercise', x.about) });
});
const settings = () => SETTINGS.map(([where, name, section, more]) => entry('setting', `setting:${where}`, name, `Settings, ${section}`, () => openSetting(where, section), { words: ['settings', section, more] }));
const glossary = () => Object.entries(WORDS).map(([id, [name, what]]) => entry('word', `word:${id}`, name, what, async () => {
  await switchTab('lessons', 'guide:words');
  const dt = document.querySelector(`#view [data-word="${id}"] h3`); if (!dt) return;
  dt.tabIndex = -1; dt.scrollIntoView({ block: 'center' }); dt.focus({ preventScroll: true });
}, { names: [id, ...what.match(/(?<=Also written )\w+/g) || []] }));

const lessonOf = (event, l, go) => entry('lesson', `lesson:${event}:${l.id}`, l.title, `${event} lesson`, go, { words: words(event, l.level, l.about, 'lesson guide') });
const SOURCES_LESSONS = {
  trainers: trainerEntries,
  route: async () => (await import('./route-text.js')).LESSONS.map(l => lessonOf('3x3', l, () => switchTab('lessons', `route:${l.id}`))),
  guides: async () => { const g = await import('./guide-text.js'); const { SOLVES } = await import('./example-text.js'); return [...g.GUIDES, ...g.F2L_GUIDES.map(l => ({ ...l, level: 'F2L' })), ...SOLVES].map(l => lessonOf('3x3', l, () => switchTab('lessons', `guide:${l.id}`))); },
  f2l: async () => (await api('/api/lessons')).lessons.map(l => lessonOf('3x3', { id: l.id, title: l.title, about: l.look, level: 'F2L' }, () => switchTab('lessons', l.id))),
  oh: async () => { const [t, d] = await Promise.all([import('./oh-text.js'), import('./oh-data.js')]); return () => t.LESSONS.map(d.forHand).map(l => lessonOf('One-handed', l, () => switchTab('oh', `lesson:${l.id}`))); },
  ...Object.fromEntries(['two', 'pyra', 'skewb', 'mega', 'sq', 'fto', 'bld', 'fmc'].map(e => [e, async () => { const { LESSONS } = await import(`./${e}-text.js`); return () => LESSONS.map(l => lessonOf(EVENT[e], l, () => switchTab(e, `lesson:${l.id}`))); }])),
  sets: async () => Object.entries((await import('./sets-text.js')).PACKS).flatMap(([id, p]) => [
    entry('page', `page:sets:${id}`, p.name, '3x3, More sets', () => switchTab('sets', `pack:${id}`), { names: [id, p.short].filter(Boolean), words: words('3x3', 'more sets', 'library', 'cases', p.about) }),
    entry('lesson', `lesson:sets:${id}`, `${p.name} lesson`, '3x3, More sets', () => switchTab('sets', `lesson:${id}`), { names: [p.name], words: words('3x3', 'more sets', p.short, p.about, 'lesson guide') })]),
  bigbld: async () => Object.entries((await import('./bigbld-text.js')).LESSONS).flatMap(([e, list]) => list.map(l => lessonOf(e === 'fourbld' ? '4x4 blindfolded' : '5x5 blindfolded', l, () => switchTab(e, `lesson:${l.id}`)))),
  examples: async () => { const { loadExamples } = await import('./event-examples.js'), all = await Promise.all(['two', 'pyra', 'oh', 'bld'].map(async e => [e, await loadExamples(e)])); return () => all.flatMap(([e, list]) => list().map(l => lessonOf(e === 'oh' ? 'One-handed' : EVENT[e], l, () => switchTab(e, `example:${l.id}`)))); },
  roux: async () => (await import('./roux-text.js')).LESSONS.map(l => lessonOf('Roux', l, () => switchTab('roux', `lesson:${l.id}`))),
  mbld: async () => (await import('./mbld-text.js')).LESSONS.map(l => lessonOf('Multi-blind', l, () => switchTab('mbld', `lesson:${l.id}`))),
  big: async () => Object.entries((await import('./big-text.js')).LESSONS).flatMap(([e, list]) => list.map(l => lessonOf(EVENT[e], l, () => switchTab(e, `lesson:${l.id}`)))),
};

const caseEntry = (event, id, title, about, go, o) => entry('case', `case:${event}:${id}`, title, about, go, { ...o, words: [...o.words || [], 'cases'] });
function cases333() {
  return ['f2l', 'oll', 'pll'].flatMap(stage => S.data.stages[stage].map(c => {
    const id = String(c.id), up = stage.toUpperCase(), name = String(c.name) !== id ? String(c.name) : '';
    const title = stage === 'pll' ? `${id} perm` : `${up} ${id}${name && name !== `${up} ${id}` ? ` ${name}` : ''}`;
    const names = stage === 'pll' ? [`PLL ${id}`, `${id} PLL`] : [`${up} ${id}`, name].filter(Boolean);
    const own = S.user[`${stage}:${id}`]?.custom_algs || [];
    return caseEntry(stage, id, title, `3x3 ${up}, ${c.group}`, () => { switchTab(stage); openCase(stage, id); },
      { names, words: words('3x3', up, c.group), algs: [...c.algs.map(a => a.alg), ...own] });
  }));
}
/** The events that share one shape: load, then describe each case. */
const common = (event, data, name = c => c.name, extra = () => []) => async () => {
  const D = await data(); await D.load();
  return () => D.cases.filter(c => !c.like).map(c => caseEntry(event, c.id, name(c), `${EVENT[event]}, ${c.group}`, () => switchTab(event, `case:${c.id}`),
    { names: [c.name, ...c.also || [], ...extra(c)], words: words(EVENT[event], c.set, c.group), algs: D.algs(c).map(a => a.then ? a.then[1] : a.alg).filter(Boolean) }));
};
const SHORT = { coll: 'COLL', wv: 'WV', sv: 'SV', zbll: 'ZBLL', vls: 'VLS', hls: 'HLS', ell: 'ELL', cmll: 'CMLL', eo4a: 'EO4a' };
/** The cases you made. They change, so they are asked for every time. */
async function casesOwn() {
  const cases = await api('/api/own-cases'), at = e => e === '333' ? 'sets' : e, states = Object.fromEntries(await Promise.all([...new Set(cases.map(c => at(c.event)))].map(async e => [e, await api(`/api/${e}/states`)])));
  return () => cases.map(c => { const e = at(c.event), puzzle = e === 'sets' ? '3x3' : EVENT[e];
    return caseEntry(e, c.id, c.name, `${puzzle} Your own cases, ${c.group}`, e === 'sets' ? async () => (await import('./sets.js')).openSetCase('own', '', c.id) : () => switchTab(e, `case:${c.id}`),
      { names: [c.name], words: words(puzzle, 'own', c.group), algs: [...c.algs, ...states[e][c.id]?.custom_algs || []] }); });
}
/** The extra 3x3 sets, by name only: the pictures and clues come when a case is opened. */
async function casesSets() {
  const [{ cases }, states, text, data] = await Promise.all([api('/api/sets/names'), api('/api/sets/states'), import('./sets-text.js'), import('./sets-data.js')]);
  return () => cases.map(c => {
    const short = SHORT[c.pack] || c.pack.toUpperCase(), pack = text.infoOf(c.pack).name, bare = c.name.startsWith(`${short} `) ? c.name.slice(short.length + 1) : c.name;
    const title = c.pack === 'wv' || c.pack === 'sv' ? c.name : `${short} ${bare}`;
    return caseEntry('sets', c.id, title, `3x3 ${pack}, ${c.group}`, async () => (await import('./sets.js')).openSetCase(c.pack, c.large ? c.part : '', c.id),
      { names: [`${short} ${bare}`, c.name, `${pack} ${bare}`], words: words('3x3', short, pack, c.group, c.part),
        algs: [...c.algs, ...(data.SD.states[c.id] || states[c.id])?.custom_algs || []] });
  });
}
const SOURCES_CASES = {
  sets: casesSets,
  oh: common('oh', async () => (await import('./oh-data.js')).OH, c => c.name, c => [`${c.set} ${c.ref}`, S.data.stages[c.set]?.find(x => String(x.id) === c.ref)?.name || '', c.set === 'pll' ? `${c.ref} perm` : '']),
  two: async () => { const m = await import('./two-data.js'); return common('two', async () => m.S2, m.fullName, c => [`${m.setName(c.set)} ${c.name}`])(); },
  pyra: common('pyra', async () => (await import('./pyra-data.js')).SP),
  skewb: common('skewb', async () => (await import('./skewb-data.js')).SK),
  mega: common('mega', async () => (await import('./mega-data.js')).MG),
  sq: common('sq', async () => (await import('./sq-data.js')).SQ),
  fto: common('fto', async () => (await import('./fto-data.js')).FT),
  ...Object.fromEntries(['four', 'five', 'six', 'seven'].map(e => [e, common(e, async () => (await import('./big-data.js')).BIG[e].D, c => c.name, c => c.set === 'ollp' ? [`Parity leaves ${c.algs[0].then[0] || 'no OLL'}`] : [])])),
  bld: async () => {
    const m = await import('./bld-data.js'); await m.bldData();
    return () => m.SB.cases.map(c => caseEntry('bld', c.id, m.fullName(c), `Blindfolded, ${m.setName(c.set)}`, async () => {
      const [lib, page] = await Promise.all([import('./bld-lib.js'), import('./bld.js')]);
      await switchTab('bld', 'library'); await lib.openBld(c.id, await page.bldContext());
    }, { names: [c.name, ...c.set === 'turned' ? [] : [m.where(c)]], words: words('Blindfolded', c.kind, c.turn, m.setName(c.set), ...c.pieces, ...c.spots || []), algs: m.algsFor(c).flatMap(a => [a.alg, a.notation]) }));
  },
  ...Object.fromEntries(['fourbld', 'fivebld'].map(e => [e, async () => {
    const m = await import('./bigbld-data.js'); await m.load(e);
    return () => m.BB.events[e].cases.map(c => caseEntry(e, c.id, m.fullName(c), `${EVENT[e]}, ${m.BB.events[e].sets.find(x => x.id === c.set)?.name || c.set}`, async () => {
      const lib = await import('./bigbld-lib.js');
      await switchTab(e, 'library'); await lib.openCase(e, c.id);
    }, { names: [c.name], words: words(EVENT[e], c.set, m.where(c)), algs: m.algsFor(e, c).flatMap(a => [a.alg, a.notation].filter(Boolean)) }));
  }])),
  fmc: async () => {
    const m = await import('./fmc-data.js'); await m.fmcData();
    return () => m.FM.cases.map(c => caseEntry('fmc', c.id, m.fullName(c), `Fewest moves, ${c.group}`, async () => {
      const lib = await import('./fmc-lib.js');
      await switchTab('fmc', 'library'); await lib.openFmc(c.id);
    }, { names: [c.name], words: words('Fewest moves', c.group), algs: m.algsFor(c).map(a => a.alg) }));
  },
};

// ---------- loading ----------
// A source is fetched once. What it gives back is either the entries, or a function that makes them again, so your own algs are found too.
const loaded = {};
let index = prepare([]), busy = null, failed = false, redraw = () => { };
async function fetchSources(sources, prefix) {
  const wanted = Object.entries(sources).filter(([name]) => !loaded[prefix + name]);
  const got = await Promise.allSettled(wanted.map(async ([name, load]) => { loaded[prefix + name] = await load(); }));
  if (got.some(r => r.status === 'rejected')) failed = true;
}
function build() {
  const all = [...Object.values(loaded).flatMap(x => typeof x === 'function' ? x() : x), ...pages(), ...things(entry), ...settings(), ...glossary()];
  // cases first, in the order of the app, so equal matches come out the same every time
  const order = ['case:f2l', 'case:oll', 'case:pll', 'case:sets', 'case:oh', 'case:two', 'case:four', 'case:five', 'case:six', 'case:seven', 'case:pyra', 'case:skewb', 'case:mega', 'case:sq', 'case:fto', 'case:bld', 'case:fourbld', 'case:fivebld', 'case:fmc'];
  const rank = e => { if (e.key.startsWith('trainer:')) return order.length + 1;      // the pages of an event come before its exercises
    const n = order.findIndex(p => e.key.startsWith(p + ':')); return n < 0 ? order.length : n; };
  index = prepare(all.map(e => [rank(e), e]).sort((a, b) => a[0] - b[0]).map(x => x[1]));
  redraw();
}
function load() {
  casesOwn().then(x => { loaded['case:own'] = x; build(); }, () => { failed = true; redraw(); });      // apart from the rest, which may still be on its way from last time
  return busy ||= (async () => {
    failed = false;
    await fetchSources(SOURCES_LESSONS, 'lesson:'); build();
    loaded.case333 ||= cases333;
    // the two big libraries take the server a few seconds, so everything else is shown before them
    const { bld, fmc, fourbld, fivebld, ...quick } = SOURCES_CASES;
    await fetchSources(quick, 'case:'); build();
    await fetchSources({ bld, fmc, fourbld, fivebld }, 'case:'); build();
  })().finally(() => { busy = null; redraw(); });
}

// ---------- recent choices ----------
const recent = () => { try { const x = JSON.parse(store.getItem(RECENT) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
const remember = key => store.setItem(RECENT, JSON.stringify([key, ...recent().filter(k => k !== key)].slice(0, KEPT)));

// ---------- the box ----------
let shut = null;
/** Opens the search. Pressing the shortcut again only selects what is typed. */
export function openSearch() {
  if (!S.data) return;                                          // still starting
  if (shut) return $('#searchq').select();
  if (document.querySelector('dialog[open]')) return;           // a question is waiting for its answer
  const before = document.activeElement, d = document.createElement('dialog');
  d.className = 'ask search'; d.setAttribute('aria-label', 'Search the app');
  d.innerHTML = `<div class="sbox"><input id="searchq" class="answer" type="text" role="combobox" aria-expanded="false" aria-controls="searchlist" aria-autocomplete="list" aria-label="Search cases, lessons, pages, settings and words" placeholder="Search a case, moves, a lesson, a setting" autocomplete="off" spellcheck="false">
    <div id="searchlist" role="listbox" aria-label="Results"></div><p class="muted" id="searchsay" role="status"></p></div>`;
  document.body.append(d);
  const input = d.querySelector('input'), list = d.querySelector('#searchlist'), say = d.querySelector('#searchsay');
  let shown = [], at = 0;
  const select = (n, scroll = true) => {
    at = shown.length ? (n + shown.length) % shown.length : 0;
    list.querySelectorAll('[role=option]').forEach((o, i) => o.setAttribute('aria-selected', String(i === at)));
    const on = list.querySelector('[aria-selected=true]');
    if (on) { input.setAttribute('aria-activedescendant', on.id); if (scroll) on.scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const draw = keep => {
    const was = keep && shown[at]?.entry.key, q = input.value.trim();
    let groups;
    if (q) groups = group(search(index, q));
    else {
      const by = new Map(index.list.map(x => [x.entry.key, x.entry])), items = recent().map(k => by.get(k)).filter(Boolean).map(entry => ({ entry }));
      groups = items.length ? [{ title: 'Recent', items }] : [];
    }
    shown = groups.flatMap(g => g.items);
    let n = 0;
    list.innerHTML = groups.map((g, i) => `<div role="group" aria-labelledby="sg${i}"><div class="shead muted" id="sg${i}" role="presentation">${g.title}${g.more ? `, ${g.more} more` : ''}</div>${g.items.map(r => `<div class="algrow sopt" role="option" id="so${n}" data-n="${n++}"><span class="swhat"><b>${esc(r.entry.title)}</b> <span class="muted">${esc(r.entry.sub || '')}</span></span>${r.alg ? `<span class="alg muted">${esc(r.alg)}</span>` : ''}</div>`).join('')}</div>`).join('');
    input.setAttribute('aria-expanded', String(!!shown.length));
    const wait = busy ? 'Loading the cases…' : failed ? 'Some of the app could not be loaded. Open the search again to retry.' : '';
    say.textContent = q ? [shown.length ? `${shown.length} shown. Enter opens, Escape closes.` : busy ? '' : "Nothing found. Try another spelling, or type moves such as R U R'.", wait].filter(Boolean).join(' ')
      : wait || (shown.length ? '' : "Type a name such as sune or T perm, or moves such as R U R' U'.");
    const again = was ? shown.findIndex(r => r.entry.key === was) : -1;
    select(Math.max(0, again), again >= 0);
  };
  const close = () => { if (!shut) return; shut = null; redraw = () => { }; d.close(); d.remove(); if (before?.isConnected) before.focus?.({ preventScroll: true }); };
  const choose = async n => {
    const found = shown[n]?.entry; if (!found) return;
    close(); remember(found.key);
    if (!modal.hidden) closeModal(false);
    try { await found.go(); } catch (e) { toast(`That did not work: ${e.message}`); }
  };
  shut = close;
  input.oninput = () => draw();
  d.onkeydown = e => {
    e.stopPropagation();                                        // the keys of the page under it stay quiet
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); select(at + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); select(e.key === 'PageDown' ? shown.length - 1 : 0); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(at); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') e.preventDefault();               // the list is worked from the box
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.select(); }
  };
  d.onkeyup = e => e.stopPropagation();
  d.oncancel = e => { e.preventDefault(); close(); };
  d.onclick = e => { if (e.target === d) return close(); const o = e.target.closest('[role=option]'); if (o) choose(+o.dataset.n); };
  list.onmousedown = e => e.preventDefault();                   // the box keeps the focus
  list.onmousemove = e => { const o = e.target.closest('[role=option]'); if (o && +o.dataset.n !== at) select(+o.dataset.n, false); };
  d.showModal(); input.focus();
  redraw = () => draw(true);
  const first = load(); draw();
  if (index.list.length) setTimeout(() => shut === close && build(), 0);   // pick up new algs of your own and a changed menu
  return first;
}
