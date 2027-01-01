// "More sets" of the 3x3: what each pack is for, its cases with practice, and a lesson for it.
import { storyHtml } from './alg-story.js';
import { $, esc, api, S, cancelTimers, head, toast } from './core.js';
import { closeModal } from './modal.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { libraryOf } from './event-lib.js';
import { algDrill, nameDrill, pick } from './event-drill.js';
import { examOf, renderExam } from './exam.js';
import { infoOf } from './sets-text.js';
import { SD, algHtml, answerOf, choose, current, handed, fromCorner, handsHtml, isSlot, odds, picOf, player, setHands } from './sets-data.js';

// 'roux' is the plan we came from, 'tab:f2l' another tab
const go = (arg = '') => arg === 'roux' ? switchTab('roux', 'plan') : arg.startsWith('tab:') ? switchTab(arg.slice(4)) : switchTab('sets', arg);
/** The way back to the Roux plan, for as long as you are in More sets after coming from there. */
const back = () => S.setsFrom === 'roux' ? '<button class="ghost" data-go="roux">Back to the Roux plan</button>' : '';
const nameOf = pack => pack.split('+').map(p => infoOf(p).name).join(' and ');      // a round from the Roux plan may mix packs
const WHOLE = ['zbll', 'ell', '1lll'];                     // sets that end with a solved cube, so the pieces that change places can be named
const BIG = 100;                                          // a larger pack is opened one part at a time

/** What the library of your own cases has above it, and the panel of one of them below it. */
const mine = () => current().pack === 'own';
const ownDo = async (what, id) => {
  const m = await import('./own-cases.js'), done = what === 'new' ? await m.editCase() : what === 'many' ? await m.manyCases() : what === 'edit' ? await m.editCase(id) : await m.removeCase(id, SD.by[id]?.name || '');
  if (!done) return;
  if (what === 'delete') delete SD.by[id];                 // a round you left must not ask for it again
  choose('own'); closeModal(false); go(what === 'edit' ? `case:${id}` : await m.countCases() ? 'pack:own' : '');
};
document.addEventListener('click', e => { const b = e.target.closest?.('[data-owncase]'); if (b) ownDo(b.dataset.owncase, b.dataset.id).catch(err => toast(err.message)); });

const O = {
  event: 'sets', title: 'More sets', noPlan: true, data: SD, sets: [['', '', '']], pic: picOf, algHtml, player, odds, find: 'Lesson',
  views: [['flat', 'Picture']], extra: () => `${back()}${mine() ? '<button data-owncase="new">New case</button><button class="ghost" data-owncase="many">Several at once</button>' : ''}${handed(current().pack) ? handsHtml() : ''}<button class="ghost" data-go="">All sets</button>`,
  place: { label: 'Groups', any: 'Any group', options: () => [...new Set(SD.cases.map(c => c.group))].map(g => [g, g]), of: c => c.group },
  setupNote: 'Do this on a solved cube, yellow on top and green in front, to get the case.', example: "Sune or R U R'", ownExample: "R U R' U R U2 R'",
  get credit() { return mine() ? 'You made this case. Every alg is checked on the simulator.' : 'Every alg is checked on the simulator. Credits for where they come from are in the README.'; },
  foot: c => c.set === 'own' ? `<p class="row"><button data-owncase="edit" data-id="${esc(c.id)}">Change this case</button><button class="ghost" data-owncase="delete" data-id="${esc(c.id)}">Delete this case</button></p>` : '',
  start: 'Start from a solved cube with yellow on top and green in front.',
  task: c => infoOf(c.set).task,
  // the Roux sets leave the middle slice open, so their pairs and cross are not the ones of CFOP
  does: (c, a) => c.set === 'own' ? (c.flat ? !['solved', 'top'].includes(c.goal) : c.goal !== 'f2l') ? '' : storyHtml(c.flat ? c.goal === 'solved' ? 'pll' : 'oll' : 'f2l', `${c.setup} ${a.turn || ''}`, a.alg) : ['cmll', 'eo4a', 'sbls'].includes(c.set) ? '' : storyHtml(WHOLE.some(w => c.set.startsWith(w)) ? 'pll' : isSlot(c.set.split('-')[0]) ? 'f2l' : 'oll', `${c.setup} ${a.turn || ''}`, a.alg),
  tag: (c, a) => ({ app: 'found by the app', joined: 'two algs run together, found by the app', two: 'an OLL then a PLL' })[a.from] || '',
  warn: c => c.set === '1lll' && c.algs[0].from === 'two' ? '<p class="muted">No true one-alg answer has been found for this case yet. The alg here is an OLL then a PLL.</p>' : '',
};
const lib = libraryOf(O);
Object.assign(O, { open: lib.open, view: lib.view });
O.quiz = {
  ...answerOf(SD),
  get ask() { return `Which case is this? ${SD.cases?.some(fromCorner) ? '' : 'The top may be turned. '}Drag the cube to look around it.`; }, few: 6,          // the last slot is always held at the front right
  groups: () => [['all', 'All shown', SD.cases], ...[...new Set(SD.cases.map(c => c.group))].map(g => [g, g, SD.cases.filter(c => c.group === g)])].filter(g => g[2].length > 1),
  turned: c => fromCorner(c) ? '' : pick(['', 'U', 'U2', "U'"]),
};

/** Makes the pack, or one part of it, the one the pages are about. */
function open(pack, group = '') {
  const info = infoOf(pack);
  store.setItem('setsAt', `${pack}|${group}`); choose(pack, group);
  O.title = esc(group ? `${info.name}: ${group}` : info.name);
  O.sets = [[pack, info.name, info.short]];
  O.views = [['flat', isSlot(pack) ? 'Cube' : pack === 'own' ? 'Picture' : 'From above']];
}
/** Opens one case from anywhere in the app. `part` only for a pack that is opened part by part. */
export function openSetCase(pack, part, id, from = '') {
  S.setsFrom = from; if (pack === 'own') choose('');      // read anew, because these change
  store.setItem('setsAt', `${pack}|${part}`); switchTab('sets', `case:${id}`);
}
const at = () => { const [pack, group] = (store.getItem('setsAt') || '').split('|'); return { pack, group: group || '' }; };

const clicks = e => {
  const b = e.target.closest('[data-go]'), h = e.target.closest('[data-hands]');
  if (h) {
    setHands(h.dataset.hands); $('#view').querySelectorAll('[data-hands]').forEach(x => x.classList.toggle('on', x === h));      // only the list is drawn again
    return SD.redraw ? SD.redraw() : cases();
  }
  if (b) go(b.dataset.go);
};
export async function renderSets(arg) {
  if (arg === undefined) S.setsFrom = '';                 // from the menu
  cancelTimers(); SD.redraw = null; $('#view').onkeydown = null; $('#main').scrollTop = 0;
  $('#view').onclick = clicks;
  const [tab, a, ...rest] = (arg || '').split(':');
  if (tab === 'pack') return renderPack(a, rest.join(':'));
  if (tab === 'lesson') return renderLesson(a);
  if (tab === 'due') {                                    // a round of reviews: only the cases it asks for
    open(a.split('+')[0]); store.setItem('setsAt', `${a}|`); choose(a, '', [...S.setsIds || []]);
    O.title = nameOf(a);
    return renderPractice('alg', a.includes('+') ? '' : `pack:${a}`);
  }
  const last = at();
  if (!last.pack || !['library', 'case', 'practice', 'solver'].includes(tab)) return renderOverview();
  if (last.pack.includes('+') && tab !== 'practice') return S.setsFrom === 'roux' ? go('roux') : renderOverview();     // a mixed round has no list of its own
  if (tab === 'solver') return renderLesson(last.pack);
  if (current().pack !== last.pack || current().group !== last.group || current().ids) open(last.pack, last.group);
  if (tab === 'practice') return renderPractice(a);
  return cases(a);
}

async function renderOverview() {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('More sets', back())}</div>`;
  const { packs } = await api('/api/sets/packs'); if (gen !== S.gen) return;
  const own = `<article class="tcard"><div class="ttext"><h2>Your own cases</h2><p>Add cases the app does not have, with your algs. Every alg is checked on the cube of the app.</p><div class="row">${packs.some(p => p.id === 'own') ? '<button class="primary" data-go="pack:own">Open the cases</button>' : ''}<button data-owncase="new">New case</button><button class="ghost" data-owncase="many">Several at once</button></div></div></article>`;
  const card = p => {
    const i = infoOf(p.id);
    return `<article class="tcard"><div class="ttext"><h2>${esc(i.name)}</h2><p>${esc(i.about)}</p>
      <dl class="recog setfacts">${[['Learn first', i.before], ['Cases', String(p.count)], ['How often', i.often], ['What it saves', i.saves], ['Worth it for', i.who], ['You know', `${p.known} of ${p.count}`]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="row"><button class="primary" data-go="pack:${p.id}">Open the cases</button><button data-go="lesson:${p.id}">Lesson</button></div></div></article>`;
  };
  $('#view').innerHTML = `<div class="page">${head('More sets', back())}<p class="muted">Extra alg sets for the 3x3. A good CFOP solve needs none of them: learn full OLL and PLL first.</p>
    <div class="tgrid">${packs.filter(p => p.id !== 'own').map(card).join('') || '<p>No sets are installed.</p>'}${own}</div></div>`;
}

/** "Runway, " for the part "OLL 1": the name the OLL library uses. */
const shapeName = part => { const oll = /^OLL (\d+)$/.exec(part), c = oll && S.data?.stages.oll.find(x => x.id === +oll[1]); return c?.name ? `${esc(c.name)}, ` : ''; };

async function renderPack(pack, group) {
  const gen = S.gen; $('#view').innerHTML = `<div class="page">${head(esc(infoOf(pack).name))}</div>`;
  const { packs } = await api('/api/sets/packs'); if (gen !== S.gen) return;
  const p = packs.find(x => x.id === pack); if (!p) return renderOverview();
  if (pack !== 'own' && !group && p.count > BIG && p.parts.length > 1) {
    $('#view').innerHTML = `<div class="page">${head(esc(infoOf(pack).name), `${back()}<button data-go="">All sets</button><button data-go="lesson:${pack}">Lesson</button>`)}
      <p class="muted">${p.count} cases. Open one part at a time.</p>
      ${p.parts.map(x => `<button class="lesson-row bare${x.pic ? ' shaped' : ''}" data-go="pack:${pack}:${esc(x.name)}">${x.pic ? picOf({ set: pack, pic: x.pic }, 56) : ''}<span class="t"><b>${esc(x.name)}</b><span class="muted">${shapeName(x.name)}${x.count} cases${x.single === undefined ? '' : `, ${x.single} with a one-alg answer`}</span></span><span class="p muted">${x.known} of ${x.count} known</span></button>`).join('')}</div>`;
    return;
  }
  open(pack, group);
  return cases();
}
/** The library of the open pack. There is only one set to choose from, so that switch is not shown. */
async function cases(id) {
  await lib.render(id);
  const only = $('#tset'), lesson = $('#tfind'); if (only) only.style.display = 'none';
  if (lesson && mine()) lesson.hidden = true;              // your own cases have no lesson
}

const MODES = [['alg', 'Do the alg'], ['exam', 'Set exam'], ['name', 'Which case']];
async function renderPractice(want, list = 'library') {
  const mode = MODES.some(m => m[0] === want) ? want : store.getItem('setsMode') || 'alg', gen = S.gen;
  store.setItem('setsMode', mode);
  $('#view').innerHTML = `<div class="page">${head(esc(`Practice: ${O.title}`), `${back()}${list ? `<button data-go="${list}">The cases</button>` : ''}<button data-go="">All sets</button>`)}
    <div class="seg">${MODES.map(([k, l]) => `<button data-go="practice:${k}" class="${k === mode ? 'on' : ''}">${l}</button>`).join('')}</div>${mode === 'alg' && (current().pack || '').split('+').some(handed) ? handsHtml() : ''}<div class="panel drill ftask" id="tq"></div></div>`;
  $('#view').onclick = e => {
    const b = e.target.closest('[data-go]'), h = e.target.closest('[data-hands]');
    if (h) {                                              // the round goes on with the algs of these hands, and the old one hears no more keys
      if (h.classList.contains('on')) return;
      S.setsIds = O.left?.() || null; setHands(h.dataset.hands); cancelTimers(); return renderPractice(mode, list);
    }
    if (b) go(b.dataset.go === 'plan' ? '' : b.dataset.go);
  };
  await SD.load(); if (gen !== S.gen) return;
  return mode === 'exam' ? renderExam($('#tq'), examOf(O)) : mode === 'name' ? nameDrill($('#tq'), O) : algDrill($('#tq'), O);
}

function renderLesson(pack) {
  const i = infoOf(pack), list = x => x.map(t => `<li>${esc(t)}</li>`).join('');
  $('#view').innerHTML = `<div class="page rlesson">${head(esc(i.name), `${back()}<button data-go="">All sets</button>`)}${i.idea.map(p => `<p>${esc(p)}</p>`).join('')}
    ${i.examples.map((c, n) => `<section class="gstep"><h2>${esc(c.t)}</h2><p>${esc(c.p)}</p><div data-case="${n}"></div></section>`).join('')}
    ${i.links ? `<p class="row">${i.links.map(([to, words]) => `<button class="sm" data-go="${esc(to)}">${esc(words)}</button>`).join('')}</p>` : ''}
    <h2>How to recognise a case</h2><ol>${list(i.steps)}</ol><h2>An order to learn it</h2><ol>${list(i.order)}</ol>
    <p class="row rfoot"><span class="grow"></span><button class="primary" data-go="pack:${pack}">Open the cases</button></p></div>`;
  $('#view').querySelectorAll('[data-case]').forEach(el => { const c = i.examples[+el.dataset.case]; player(el, { setup: c.setup, alg: c.alg, size: 210, step: pack }); });
}
