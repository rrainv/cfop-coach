// Type the alg: a case is shown without its alg, you type one, and the simulator says whether it does the case.
// Any alg that does it counts, from any turn of the top and held any way round. The checking is in app/type_api.py.
import { $, esc, api, post, S, cancelTimers, head } from './core.js';
import { chunksHtml } from './cases.js';
import { mine } from './myevents.js';
import { mountPlayer } from './cube3d.js';
import { player as ohPlayer } from './oh-data.js';
import { comeback } from './case-choice.js';
import { EVENTS, itemsOf, draw } from './flash.js';

const STILL = { k: 0, y: 0, before: '', after: '' };
const LEARNT = ['learning', 'shaky', 'comfortable', 'mastered'];
const PACKS = { own: 'Your own cases', coll: 'COLL', wv: 'Winter Variation', sv: 'Summer Variation', cls: 'CLS', ollcp: 'OLLCP', zbll: 'ZBLL', vls: 'VLS', hls: 'HLS', ell: 'ELL', cmll: 'CMLL', eo4a: 'Roux corners and orientation' };
const ALL = '*';
export const stageOf = (ev, x) => ev === '333' ? x.set : ev;
const events = () => [...Object.entries(EVENTS).map(([k, e]) => [k, e.name]).slice(0, 1), ['sets', 'More 3x3 sets'], ...Object.entries(EVENTS).map(([k, e]) => [k, e.name]).slice(1).filter(([k]) => k !== 'sets')];

async function setsOf(ev) {
  if (ev === 'sets') return (await api('/api/sets/packs')).packs.map(p => [p.id, PACKS[p.id] || p.id.toUpperCase()]);
  await EVENTS[ev].load();
  return [...EVENTS[ev].sets().map(s => [s[0], s[1]]), [ALL, 'All sets']];
}
async function casesOf(ev, set, setName) {
  if (ev !== 'sets') return itemsOf(ev, set);
  const { cases } = await api(`/api/sets/cases?pack=${encodeURIComponent(set)}`);
  return cases.map(c => ({ key: `${set}|${c.id}`, set, setName, id: String(c.id), c, label: `${setName} ${c.name}` }));
}
const statusOf = (ev, x, states) => ev === 'sets' ? states[x.id]?.status || 'unseen' : EVENTS[ev].status(x.set, x.c);

/** The puzzle of case `x` after `moves`, or the case as it is. */
export function picture(host, ev, x, moves = '') {
  const c = x.c, small = !!moves, pose = { ...STILL, after: moves };
  const cube = setup => mountPlayer(host, { alg: '', bare: true, size: small ? 150 : 210, setup: `${setup} ${moves}`.trim() });
  if (ev === 'sets') return cube(c.setup);
  if (ev === '333' && x.set !== 'f2l' && moves) return cube(x.set === 'oll' ? c.fixed_setup : c.setup);
  if (ev === 'oh' && ['oll', 'pll'].includes(x.set) && moves) return ohPlayer(host, { alg: '', bare: true, size: 150, case: c, setup: `${c.setup ?? ''} ${moves}`.trim() });
  return draw(host, ev, x, pose, true, small);
}

export function resultHtml(r) {
  if (r.ok) return '<b class="good">Solved.</b> <span class="muted">The simulator finds that this alg does the case.</span>';
  const where = !r.matched ? 'No known alg for this case begins like that.'
    : r.at === null ? 'Every move is right as far as it goes, and the alg goes on from there.'
      : `It matches the nearest known alg up to move ${r.at - 1}. Move ${r.at}, ${esc(r.typed)}, is where they part.`;
  return `<b class="bad">Not solved.</b> <span>${where}</span>
    <div class="typed"><figure><div id="tpart"></div><figcaption class="muted">${r.before ? `After ${esc(r.before)}` : 'The case, before any move'}</figcaption></figure>
    <figure><div id="tend"></div><figcaption class="muted">What your moves leave</figcaption></figure></div>
    <p><button class="sm" id="tshow" aria-expanded="false">Show the nearest alg</button> <span id="talg"></span></p>`;
}

export async function renderType(arg = '') {
  cancelTimers(); const gen = S.gen; $('#view').onclick = $('#view').onchange = null;
  const [wantEvent, wantSet, wantId] = String(arg || '').split(':');
  const ev = wantEvent === 'sets' || EVENTS[wantEvent] ? wantEvent : mine().find(e => EVENTS[e]) || '333';
  const sets = await setsOf(ev);
  const set = sets.some(s => s[0] === wantSet) ? wantSet : sets[0][0], setName = sets.find(s => s[0] === set)[1];
  const [all, states] = await Promise.all([casesOf(ev, set, setName), ev === 'sets' ? api('/api/sets/states') : {}]);
  if (gen !== S.gen) return;
  const learnt = all.filter(x => LEARNT.includes(statusOf(ev, x, states)));
  const turn = comeback(); let only = false, x = all.find(i => i.id === wantId);
  const field = (label, id, options, now) => `<label class="row"><span class="muted">${label}</span><select id="${id}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === now ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const next = () => { x = turn.next(only ? learnt : all, x); show(); };
  const show = () => {
    $('#tcase').innerHTML = `<h2>${esc(x.label)}</h2><div id="tpic"></div>
      <form class="row center" id="tform"><input id="tin" class="alg" aria-label="Your alg for this case" placeholder="Type an alg for this case" autocomplete="off" spellcheck="false" size="36"><button class="primary">Check</button></form>
      <div class="dbar"><button id="tnext">Another case</button></div><div id="tres" class="panel" aria-live="polite" hidden></div>`;
    picture($('#tpic'), ev, x);
    $('#tnext').onclick = next;
    const at = x;
    $('#tform').onsubmit = async e => {
      e.preventDefault();
      const out = $('#tres'), alg = $('#tin').value;
      if (!alg.trim()) return;
      let r;
      try { r = await post('/api/type/check', { stage: stageOf(ev, at), case_id: at.id, alg }); }
      catch (err) { if (gen === S.gen && at === x) { out.hidden = false; out.innerHTML = `<span class="bad">${esc(err.message)}</span>`; } return; }
      if (gen !== S.gen || at !== x) return;
      out.hidden = false; out.innerHTML = resultHtml(r);
      if (r.ok) return $('#tnext').focus();
      turn.judged(at, false);                                              // asked again later, also when the next try is right
      picture($('#tpart'), ev, at, r.before || ' '); picture($('#tend'), ev, at, r.moves);
      $('#tshow').onclick = b => { b.currentTarget?.setAttribute('aria-expanded', 'true'); $('#talg').innerHTML = chunksHtml({ alg: r.nearest }); };
    };
    $('#tin').focus();
  };
  $('#view').innerHTML = `<div class="page">${head('Type the alg')}
    <p>A case is shown without its alg. Type an alg for it and the simulator checks it. Any alg that does the case counts, from any turn of the top and held any way round.</p>
    <div class="row">${field('Event', 'tevent', events(), ev)}${field('Set', 'tset', sets, set)}
      <label class="row"><input type="checkbox" id="tonly" ${learnt.length ? '' : 'disabled'}> <span>Only cases I know or am learning (${learnt.length})</span></label></div>
    <div class="drill" id="tcase"></div></div>`;
  $('#view').onchange = e => {
    const t = e.target;
    if (t.id === 'tevent') renderType(t.value);
    else if (t.id === 'tset') renderType(`${ev}:${t.value}`);
    else if (t.id === 'tonly') { only = t.checked; next(); }
  };
  if (x) show(); else next();
}
