// Lessons you practise in, for the events that are a library with lessons: the list with what is next, the steps Read and Do it,
// a check-up, and Stuck. What an event puts in is in a file of its own, such as two-course.js:
//   event, name, lessons, p (as in event-lib.js), scramble: name of the event for /api/scramble
//   keys:   { lesson: the one thing to keep }
//   rounds: { lesson: { do: [kind, ...], bar } }, the kinds are in course-rounds.js
//   check:  lessons for the check-up, each with rounds the app can judge      stuck, watch: see stuck.js
import { listExamples, hasExamples } from './event-examples.js';
import { $, esc, S, api } from './core.js';
import { switchTab } from './app.js';
import { isDone } from './lesson-parts.js';
import { beginFromTimer, mountStart, nextLesson } from './events.js';
import { mountSteps } from './lesson-steps.js';
import { mountRounds, dots, inShort } from './skill-rounds.js';
import { mountCheckup } from './checkup.js';
import { mountStuck } from './stuck.js';
import { comesBack, loadTries, openedOf, settled, stateFor, triesOf } from './skills.js';
import { slipsOf } from './course-rules.js';
import { runRound } from './course-rounds.js';
import { depthOf, learnLevel, showDepth } from './lesson-depth.js';
import { drawFigs, thumbHtml } from './lesson-figs.js';

const withBar = (C, l) => C.rounds[l.id] ? { ...l, bar: C.rounds[l.id].bar || {} } : l;
const all = C => C.lessons.map(l => withBar(C, l));

/** The list of lessons. `opened(id)`: was it opened? The page's own click handler follows data-go. */
export async function courseList(el, C, opened) {
  const gen = S.gen; await Promise.all([loadTries(C.event).catch(() => {}), beginFromTimer(C.event, C.lessons.filter(l => opened(l.id)))]); if (gen !== S.gen) return;
  const list = all(C), first = nextLesson(C.event, list, id => settled(C.event, list.find(l => l.id === id), opened)), due = list.filter(l => comesBack(C.event, l)), main = due[0] || first; let level = '';
  const pics = list.some(l => depthOf(`${C.event}:${l.id}`));
  const state = l => {
    const s = l.bar && stateFor(C.event, l);
    if (s && s.rounds) return `${s.passed && !s.isDue ? '' : dots(s)}<span>${inShort(s)}</span>`;
    return isDone(C.event, l.id) ? 'I can do this' : l === first ? 'Up next' : !opened(l.id) ? '' : l.bar ? 'Opened' : 'Read';
  };
  el.innerHTML = `${main ? `<section class="gstep upnext"><div><h2>${due.length ? 'Time to check' : 'Next'}: ${esc(main.title)}</h2><p>${esc(due.length && C.keys[main.id] || main.about)}</p>${due.length > 1 ? `<p class="muted">After that: ${due.slice(1).map(l => esc(l.title)).join(', ')}.</p>` : ''}</div><button class="primary" data-go="lesson:${main.id}">${due.length ? 'Check it' : main.bar && stateFor(C.event, main).rounds ? 'Go on' : 'Open lesson'}</button></section>` : ''}
    <div class="lhelp"><button data-go="checkup"><b>Check-up</b><span class="muted">Five minutes, and you know what to practise.</span></button><button data-go="stuck"><b>Stuck?</b><span class="muted">What to do when it does not get better.</span></button></div><div id="tstart"></div>
    ${list.map((l, i) => `${l.level !== level ? `<h2>${esc(level = l.level)}</h2>` : ''}<button class="lesson-row flesson${pics ? ' pic' : ''}${l === first ? ' next' : ''}" data-go="lesson:${l.id}"><span class="n">${i + 1}</span>${pics ? thumbHtml(depthOf(`${C.event}:${l.id}`)?.thumb) : ''}<span class="t"><b>${esc(l.title)}</b><span class="muted">${esc(l.about)}</span></span><span class="p muted">${state(l)}</span></button>`).join('')}<div data-examples></div>`;
  drawFigs(el);
  if (hasExamples(C.event)) listExamples(el.querySelector('[data-examples]'), C.event).catch(() => {});
  mountStart($('#tstart'), C.event, () => courseList(el, C, opened));
}

/** Turns the lesson that is on the page into the steps Read and Do it. */
export async function courseLesson(C, plain) {
  const page = $('#view .rlesson'), foot = page?.querySelector('.rfoot'), l = withBar(C, plain), key = C.keys[l.id], gen = S.gen; if (!foot) return;
  if (depthOf(`${C.event}:${l.id}`)) { showDepth(page); learnLevel(C.event); }
  const top = page.firstElementChild, body = []; for (let x = top?.nextElementSibling; x && x !== foot; x = x.nextElementSibling) body.push(x);
  const mark = key ? `<div class="lkey"><span>The one thing to keep</span><p>${esc(key)}</p></div>` : '';
  if (!l.bar) { top?.insertAdjacentHTML('afterend', mark); return; }
  const host = document.createElement('div'); host.className = 'coursesteps'; foot.before(host);
  const read = box => { box.innerHTML = mark; box.append(...body); };
  read(host); await loadTries(C.event).catch(() => {}); if (gen !== S.gen) return;
  const onward = foot.querySelector('.primary'), slips = slipsOf(l), known = foot.querySelector('label'), s = stateFor(C.event, l);
  if (known?.lastChild) known.lastChild.textContent = ' I know this already';
  let steps;
  const rounds = box => { box.innerHTML = '<section class="gstep"><div data-rounds></div></section>';
    mountRounds(box.querySelector('[data-rounds]'), { event: C.event, skill: l.id, bar: l.bar, slips, after: onward ? [onward.textContent, () => onward.click()] : null, learn: () => steps.go('read'), stuck: () => switchTab(C.tab || C.event, 'stuck'), run: (at, how) => runRound(at, C, l, how) }); };
  host.innerHTML = '';
  steps = mountSteps(host, [['read', 'Read', read, true], ['do', 'Do it', rounds]], s.rounds && !(s.again && !s.last.length) ? 'do' : 'read');
}

/** The pages Check-up and Stuck. `el` is the body under the title. */
export async function coursePage(el, C, kind, opened = id => openedOf(C.event).includes(id)) {
  const gen = S.gen, go = to => switchTab(C.tab || C.event, to), back = () => go('lessons'); await loadTries(C.event).catch(() => {}); if (gen !== S.gen) return;
  if (kind === 'stuck') return mountStuck(el, { event: C.event, topics: C.stuck, watch: C.watch, back }).catch(e => { if (gen === S.gen) el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; });
  const list = all(C), next = nextLesson(C.event, list, id => settled(C.event, list.find(l => l.id === id), opened));
  mountCheckup(el, { event: C.event, slips: Object.assign({}, ...list.map(slipsOf)), open: id => go(`lesson:${id}`), back, fine: next ? [`Next lesson: ${next.title}`, () => go(`lesson:${next.id}`)] : ['Practice', () => go('practice')],
    tasks: C.check.map(id => { const l = list.find(x => x.id === id); return { id, title: l.title, n: triesOf(C.event, id).length, run: (host, how) => runRound(host, C, l, { ...how, judged: true }) }; }) });
}
