// Pick up the thread: the cube in the middle of an alg you know. Which move comes next? For the moment in a solve when the hands stop.
import { $, esc, api, post, S, stateOf, cancelTimers, onViewKey, head } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { activeAlg, setupOf, turnOf } from './cases.js';
import { openCase } from './modal.js';
import { mountPlayer } from './cube3d.js';
import { viewNamed } from './svg.js';
import { story } from './alg-story.js';
import { ask, stops } from './thread-rules.js';
import { OH, handNow } from './oh-data.js';
import { openOh } from './oh-lib.js';
import { SD, handsNow } from './sets-data.js';
import { openSetCase } from './sets.js';

const ROUX = ['cmll', 'eo4a', 'sbls'];
const SETS = [['oll', 'OLL'], ['pll', 'PLL'], ['both', 'OLL and PLL'], ['oh', 'One-handed'], ['sets', 'More sets']], KNOWN = ['learning', 'shaky', 'comfortable', 'mastered'];
const nameOf = (stage, c) => `${stage.toUpperCase()} ${c.id}${String(c.name) !== String(c.id) ? `, ${c.name}` : ''}`;

/** The cases to ask, in one form for every set: { name, started, alg, setup, story, open }. */
async function casesOf(set) {
  if (set === 'oh') {
    await OH.load();
    return OH.cases.map(c => { const a = OH.active(c); return { name: `${c.name}, ${handNow()} hand`, started: OH.state(c.id).status, alg: a.alg, setup: `${c.setup} ${a.turn || ''}`, story: true, open: () => openOh(c.id) }; });
  }
  if (set === 'sets') {                                 // thousands of cases: only those you have started are fetched
    const states = await api('/api/sets/states'), packs = {}; SD.states = states;
    for (const [id, s] of Object.entries(states)) if (KNOWN.includes(s.status)) (packs[id.split('-')[0]] ||= []).push(id);
    const got = await Promise.all(Object.entries(packs).map(([pack, ids]) => post('/api/sets/cases', { pack, ids })));
    return got.flatMap(x => x.cases).map(c => { const a = SD.active(c); return { name: `${c.name}${c.oh && handsNow() !== 'two' ? `, ${handsNow()} hand` : ''}`, started: states[c.id].status, alg: a.alg, setup: `${c.setup} ${a.turn || ''}`, story: !ROUX.includes(c.set), open: () => openSetCase(c.id.split('-')[0], '', c.id) }; });
  }
  return ['oll', 'pll'].filter(s => set === 'both' || s === set).flatMap(stage => S.data.stages[stage].map(c => { const a = activeAlg(stage, c);
    return { name: nameOf(stage, c), started: stateOf(stage, c.id).status, alg: a.alg, setup: `${setupOf(stage, c)} ${turnOf(stage, c, a)}`, story: true, open: () => openCase(stage, c.id) }; }));
}

/** What is away from its place after `at` moves, and with which move it comes back. */
export function awayHtml(setup, alg, at) {
  const { parts, moves } = story(setup, alg), away = parts.flatMap(p => p.trips.filter(t => t.from < at && t.to >= at).map(t => ({ name: p.name, to: t.to })));
  if (!away.length) return 'Every finished pair and the cross are in their places here, so what is left is a part of its own.';
  const back = [...new Set(away.map(x => x.to))].sort((a, b) => a - b), all = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
  return back.map(to => { const xs = away.filter(x => x.to === to).map(x => `the ${x.name}`), s = all(xs);
    return esc(`${s[0].toUpperCase()}${s.slice(1)} ${xs.length > 1 ? 'are' : 'is'} out here and ${xs.length > 1 ? 'come' : 'comes'} back with move ${to + 1}, ${moves[to]}.`); }).join('<br>');
}

export async function renderThread() {
  cancelTimers();
  const gen = S.gen, set = SETS.some(s => s[0] === store.getItem('threadSet')) ? store.getItem('threadSet') : 'both';
  const all = (await casesOf(set)).filter(x => stops(x.alg).length); if (gen !== S.gen) return;
  const known = all.filter(x => KNOWN.includes(x.started)), pool = known.length ? known : all;
  let x = null, q = null, done = false, setup = '', alg = '';
  $('#view').innerHTML = `<div class="page">${head('Pick up the thread')}
    <p>The cube is in the middle of an alg you use. Say which move comes next. Do it with a cube in your hands if you like: your fingers often know it before you do.</p>
    <div class="row"><div class="seg" id="thset" role="group" aria-label="Set">${SETS.map(([v, l]) => `<button data-v="${v}" class="${v === set ? 'on' : ''}" aria-pressed="${v === set}">${l}</button>`).join('')}</div>
      <span class="muted">${known.length ? `${known.length} ${known.length === 1 ? 'case' : 'cases'} you know or are learning` : set === 'sets' ? 'Only cases you have started are asked here' : 'You have not started any of these cases, so all of them are asked'}</span></div>
    <div class="drill" id="thbox"></div></div>`;
  const next = () => {
    const last = x, others = pool.filter(p => p !== last), from = others.length ? others : pool;
    x = from[Math.floor(Math.random() * from.length)]; done = false;
    alg = x.alg; setup = x.setup; q = ask(setup, alg);
    $('#thbox').innerHTML = `<h2>${esc(x.name)}</h2><div class="thpic">${viewNamed(q.view, 210)}</div>
      <p class="thmoves alg" id="thmoves" style="visibility:hidden">${q.moves.map(t => `<b>${esc(t)}</b>`).join(' ')}</p>
      <div class="rate quiz still" id="thopt">${q.options.map((m, i) => `<button data-m="${esc(m)}"><kbd>${i + 1}</kbd> <span class="alg">${esc(m)}</span></button>`).join('')}</div>
      <div class="dbar" id="thbar"></div><div id="thres" class="panel" aria-live="polite" hidden></div>`;
  };
  const answer = m => {
    if (done || gen !== S.gen) return; done = true;
    const ok = m === q.next, res = $('#thres');
    $('#thopt').querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('yes', b.dataset.m === q.next); b.classList.toggle('no', !ok && b.dataset.m === m); });
    $('#thmoves').style.visibility = ''; $('#thmoves').innerHTML = q.moves.map((t, i) => `<b class="${i < q.at ? 'was' : i === q.at ? 'now' : ''}">${esc(t)}</b>`).join(' ');
    res.hidden = false;
    res.innerHTML = `<p>${ok ? `Yes, ${esc(q.next)}.` : `${esc(q.next)} comes next, not ${esc(m)}.`}</p>${x.story ? `<p>${awayHtml(setup, alg, q.at)}</p>` : ''}<div id="thplay"></div>`;
    $('#thbar').innerHTML = '<button class="primary" data-th="next">Another one</button><button data-th="play">Watch the rest</button><button class="ghost" data-th="case">Open the case</button>';
    $('#thbar').querySelector('[data-th=next]').focus({ preventScroll: true });
  };
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { store.setItem('threadSet', b.dataset.v); return renderThread(); }
    if (b.dataset.m) return answer(b.dataset.m);
    if (b.dataset.th === 'next') return next();
    if (b.dataset.th === 'sets') return switchTab('sets');
    if (b.dataset.th === 'case') return x.open();
    if (b.dataset.th === 'play') { b.disabled = true; mountPlayer($('#thplay'), { setup: `${setup} ${q.moves.slice(0, q.at).join(' ')}`, alg: q.moves.slice(q.at).join(' '), size: 200 }); $('#thplay [data-do=play]').click(); }
  };
  onViewKey(e => { if (!q) return; const i = '1234'.indexOf(e.key); if (e.key.length === 1 && i >= 0 && !done && q.options[i]) { e.preventDefault(); answer(q.options[i]); } });
  if (pool.length) next();
  else { $('#thbox').innerHTML = '<p>You have not started a case in More sets. Learn one there, and it is asked here.</p><p><button data-th="sets">Open More sets</button></p>'; }
}
