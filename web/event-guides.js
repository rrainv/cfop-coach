// The first guide of every other event, put together from event-guide-text.js: things to watch, to turn and to answer.
import { esc, caseOf } from './core.js';
import { topSvg } from './svg.js';
import { CUBE, mountPlayer } from './cube3d.js';
import { PAINT, puzzle as bigCube } from './big3d.js';
import { PUZZLE as PYRA } from './pyra3d.js';
import { PUZZLE as SKEWB } from './skewb3d.js';
import { PUZZLE as SQ } from './sq3d.js';
import { PUZZLE as MEGA } from './mega3d.js';
import { PUZZLE as FTO } from './fto3d.js';
import { only as ftoOnly } from './fto-rules.js';
import { lessonPaint } from './mega-data.js';
import { forHand } from './oh-data.js';
import { mountTurner, SAY } from './turner.js';
import { reply } from './first-case.js';
import { switchTab } from './app.js';
import { leftAt, startGuide } from './atlas-guide.js';
import { EVENT_NAMES } from './event-names.js';
import { EVENT_GUIDES, follow, pathOf } from './event-guide-text.js';

// what each letter turns; the words of the 3x3 are in turner.js
const NAMES = {
  pyra: { U: 'the top corner', L: 'the left corner', R: 'the right corner', B: 'the back corner', u: 'the tip at the top', l: 'the tip on the left', r: 'the tip on the right', b: 'the tip at the back' },
  skewb: { R: 'the half around the upper corner at the back right', B: 'the half around the upper corner at the back left', L: 'the half around the upper left corner in front', F: 'the half around the upper right corner in front',
    r: 'the half around the lower corner at the back right', b: 'the half around the lower corner at the back left' },
  mega: { U: 'the top', F: 'the front', R: 'the right side', L: 'the left side' },
  fto: { U: 'the top face', R: 'the right face', F: 'the face below', L: 'the left face', BR: 'the face at the back right', BL: 'the face at the back left' } };
const WIDE = { Rw: 'Turn the two right layers up.', "Rw'": 'Turn the two right layers down.', Uw: 'Turn the two top layers to the left.', "Uw'": 'Turn the two top layers to the right.',
  '2R': 'Turn only the second layer from the right, up.', "2R'": 'Turn only the second layer from the right, down.', '2U': 'Turn only the second layer from the top, to the left.', "2U'": 'Turn only the second layer from the top, to the right.' };
const steps = n => ({ 1: 'one step', 3: 'a quarter turn', 6: 'half a turn' })[Math.abs(n)] || `${Math.abs(n)} steps`;
function sayPair(m) {
  if (m === '/') return 'Slice: turn the right half over.';
  const [t, b] = m.split(',').map(Number), way = n => n > 0 ? 'like a clock' : 'against the clock';
  return t && b ? `Turn both layers ${steps(t)}, ${way(t)}.` : t ? `Turn the top ${steps(t)}, ${way(t)}.` : `Turn the bottom ${steps(b)}, ${way(b)} as seen from below.`;
}
/** A move in words, for each puzzle. */
export function wordsFor(event) {
  if (event === 'sq') return sayPair;
  if (!NAMES[event]) return m => WIDE[m] || (m.endsWith('2') && WIDE[m.slice(0, -1)] ? WIDE[m.slice(0, -1)].replace('.', ', twice.') : SAY[m]);
  return m => { const [, f, k] = /^([A-Za-z]+)(.*)$/.exec(m); return `Turn ${NAMES[event][f]} ${k.includes('2') ? 'two fifths ' : ''}${k.includes("'") ? 'against the clock' : 'like a clock'}.`; };
}
const PUZZLES = { pyra: PYRA, skewb: SKEWB, sq: SQ, mega: MEGA, fto: FTO, big: bigCube(4), bigbld: bigCube(4) };
const paintFor = (event, m) => event === 'big' || event === 'bigbld' ? PAINT[m.show || 'all'] : event === 'mega' && m.held ? lessonPaint(m) : event === 'fto' && m.see ? ftoOnly(m.see) : s => s;
const KEYS = keys => [...keys].map(k => Array.isArray(k) ? k : [k, `${k}'`]);

/** A step for one hand, the other way round for the right hand. */
function handed(s) {
  if (!s.turn) return s;
  const l = forHand({ title: s.title, about: s.say, text: [s.done], cases: [{ t: '', p: '', setup: s.turn.setup, alg: s.turn.alg }] });
  return { ...s, title: l.title, say: l.about, done: l.text[0], turn: { ...s.turn, setup: l.cases[0].setup, alg: l.cases[0].alg } };
}
function turning(event, s) {
  return (host, g) => {
    const t = mountTurner(host, { setup: s.turn.setup, alg: s.turn.alg, two: s.turn.two, left: s.turn.left, puzzle: PUZZLES[event] || CUBE, keys: KEYS(s.keys), words: wordsFor(event), paint: paintFor(event, s.turn),
      tell: a => { g.tell(...reply(a, false, s.done)); if (a.kind !== 'blocked') t.hint(); if (a.kind === 'done') g.done(); } });
    if (s.id !== 'stuck') t.hint();                          // there he asks you to try the wrong one first
    return t;
  };
}
const watching = (event, m) => host => { host.innerHTML = '<div class="gone"></div>'; mountPlayer(host.firstChild, { setup: m.setup, alg: m.alg, size: 190, two: m.two, puzzle: PUZZLES[event] || CUBE, paint: paintFor(event, m) }); };

/** Buttons with answers. The wrong ones say why; the right one lets you go on. */
function answers(host, g, options, then) {
  host.querySelector('[data-choices]').innerHTML = options.map(([words], i) => [Math.random(), `<button data-i="${i}">${esc(words)}</button>`]).sort((a, b) => a[0] - b[0]).map(x => x[1]).join('');
  host.onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return;
    const why = options[+b.dataset.i][1];
    if (why) { b.disabled = true; b.classList.add('no'); return g.tell(why, 'think'); }
    host.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; }); b.classList.add('yes'); then();
  };
}
const asking = s => (host, g) => { host.innerHTML = '<div class="gopts one" data-choices></div>'; answers(host, g, s.ask, () => { g.tell(s.done, 'speak'); g.done(); }); };

/** Three edges of the last layer, followed from one to the next. */
function tracing(host, g) {
  const c = ['Ua', 'Ub'].map(id => caseOf('pll', id)).find(x => follow(pathOf(x.view, x.bl), 'right').length === 3), way = follow(pathOf(c.view, c.bl), 'right'); let n = 0;
  host.innerHTML = `<div class="gturns"><div>${topSvg(c.view, c.bl, 180)}<div class="muted">The front is at the lower edge</div></div><div class="gopts" data-choices></div></div>`;
  const next = () => {
    const [at, to] = way[n];
    answers(host, g, ['back', 'left', 'right', 'front'].map(p => [p[0].toUpperCase() + p.slice(1), p === to ? '' : p === at ? 'It is there now, and it does not fit the corners beside it.' : 'The corners there have another colour. Look for the side whose corners have the colour of this edge.']), () => {
      n++;
      if (n === way.length) { g.tell('Back on the right, where we began. The circle is closed. This way through the cube is what you remember.', 'speak'); return g.done(); }
      g.tell(`Yes, to the ${to}. But there is another edge in that place. It has to leave, so it is the next one. Where does the edge at the ${to} belong?`, 'think'); next();
    });
  };
  next();
}
const NEXT = { oh: 'One hand, one step after the other.', bld: 'Letters, following, remembering, solving.' };
const goOn = (tab, about) => (host, g) => {
  host.innerHTML = `<div class="choices small"><button class="choice"><b>Open the lessons</b><span class="muted">${esc(about)}</span></button></div>`;
  host.onclick = e => { if (e.target.closest('button')) g.finish(() => switchTab(tab, tab === 'bld' ? 'course' : 'lessons')); };
};
const stage = (event, s, tab) => s.turn ? turning(event, s) : s.watch ? watching(event, s.watch) : s.ask ? asking(s) : s.trace ? tracing : s.id === 'end' ? goOn(tab, NEXT[event] || 'Every step again, with all the ways it can look.') : null;
export function startEventGuide(event, page = EVENT_NAMES[event].tab) {
  const id = `event-${event}`;
  startGuide({ id, name: EVENT_NAMES[event].name, steps: EVENT_GUIDES[event].map(event === 'oh' ? handed : s => s).map(s => ({ id: s.id, pose: s.pose, title: s.title, big: s.big, next: s.next, waits: !!(s.turn || s.ask || s.trace),
    say: s.turn && s.id !== 'stuck' ? `${s.say} ${firstWords(event, s)}` : s.say, stage: stage(event, s, page) })) }, { afresh: leftAt(id) === 'done' });
}
const firstWords = (event, s) => wordsFor(event)((PUZZLES[event] || CUBE).parse(s.turn.alg)[0]);
