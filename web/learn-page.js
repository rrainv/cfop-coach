// Learn next: the OLL cases that are next in your plan, how far you are, and algs to practise without scrambling.
import { $, esc, api, caseOf, stateOf, cancelTimers, head, S } from './core.js';
import { activeAlg, chunksHtml, diagram } from './cases.js';
import { setStatus } from './browse.js';
import { openCase } from './modal.js';
import { switchTab } from './app.js';
import { startDrill } from './practice-screens.js';

const mini = (id, size) => { const c = caseOf('oll', id); return diagram('oll', c, activeAlg('oll', c), size, '2d'); };
const ref = id => `<span class="ref" tabindex="0" data-ref="OLL:${id}">OLL ${id}</span>`;
const pct = x => `${Math.round(x)}%`;
const groups = c => !c.groups ? '' : c.readiness === 1 ? 'You know the move groups in it.' : c.readiness ? 'You know some of the move groups in it.' : 'Its move groups are new to you.';
const card = c => `<article class="panel lncard"><div class="lntop">${mini(c.id, 92)}<div><div class="hd"><b>OLL ${c.id}</b> <span class="muted">${esc(c.name)}</span></div>${chunksHtml(activeAlg('oll', caseOf('oll', c.id)))}</div></div>
  <p class="muted"><span>It comes up about once in ${Math.round(216 / c.weight)} solves.</span> <span>${groups(c)}</span></p>
  <div class="row"><button class="primary sm" data-learn="${c.id}">Start learning</button><button class="sm" data-open="${c.id}">Details</button></div></article>`;

export async function renderLearn() {
  cancelTimers(); const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Learn next')}</div>`;
  const [f, loops] = await Promise.all([api('/api/focus?n=4'), api('/api/loops')]);
  if (gen !== S.gen) return;
  const mine = loops.fidget.filter(l => l.alg === Math.min(stateOf('oll', l.case).active_alg, caseOf('oll', l.case).algs.length - 1) && l.visits.some(v => v.oll && v.oll !== l.case));
  const pairs = loops.inverse_pairs.filter((p, i, a) => a.findIndex(q => q.a === p.a && q.b === p.b) === i);
  const alg = (id, n) => `<div class="lnalg">${mini(id, 48)}<div>${ref(id)}<div class="alg">${esc(caseOf('oll', id).algs[n].alg)}</div></div></div>`;
  $('#view').innerHTML = `<div class="page">${head('Learn next', '<button class="ghost" data-go="plan">Study plan</button><button class="ghost" data-go="known:learn">Mark what you know</button>')}
    <p class="muted">The next OLL cases of your study plan.</p>
    <section class="panel"><p>You solve the OLL in one look in about ${pct(f.known_pct)} of your solves.${f.cases.length ? ` <span>With the cases below it is about ${pct(f.after_pct)}.</span>` : ''}</p>
      <div class="progress"><i style="width:${f.known_pct}%"></i><i class="next" style="left:${f.known_pct}%;width:${(f.after_pct - f.known_pct).toFixed(1)}%"></i></div></section>
    <div class="lncards">${f.cases.map(card).join('') || '<p class="muted">Every OLL case is already being learned or known.</p>'}</div>
    <p><button data-go="lessons:guide:reading">How to tell the shapes apart</button></p>
    <h2>Your plan, part by part</h2>
    <table class="table">${[...f.tiers].sort((a, b) => !a.tier - !b.tier).map(t => `<tr><td>${esc(t.name)}</td><td>${t.known}/${t.cases}</td><td style="width:50%"><div class="progress"><i style="width:${(100 * t.known / t.cases).toFixed(0)}%"></i></div></td></tr>`).join('')}</table>
    <h2>Practise without scrambling</h2>
    <details class="fold"><summary><h3>Pairs that undo each other</h3></summary><p class="muted">Start with a solved cube. Do the first alg, then the second, and the cube is solved again.</p>
      <div class="lnpairs">${pairs.map(p => `<div class="panel">${alg(p.a, p.a_alg)}${alg(p.b, p.b_alg)}</div>`).join('')}</div></details>
    <details class="fold"><summary><h3>One alg, again and again</h3></summary><p class="muted">Start with a solved cube and repeat the alg. You meet the cases on the way, and after the number of times shown the cube is solved again.</p>
      <table class="table">${mine.map(l => `<tr><td>${mini(l.case, 40)}</td><td>${ref(l.case)}</td><td>${chunksHtml(caseOf('oll', l.case).algs[l.alg])}</td><td><b>×${l.order}</b></td><td>${l.visits.map(v => v.oll ? ref(v.oll) : '·').join(' → ')}</td></tr>`).join('') || '<tr><td class="muted">None of the algs you use does this.</td></tr>'}</table></details></div>`;
  $('#view').onclick = async e => {
    const { learn, open, go } = e.target.closest('button')?.dataset || {};
    if (learn) { await setStatus('oll', learn, 'learning'); if (gen === S.gen) startDrill([{ kind: 'new', stage: 'oll', case_id: learn, reason: 'learn next' }]); }
    else if (open) openCase('oll', open);
    else if (go) { const [page, ...arg] = go.split(':'); switchTab(page, arg.join(':') || undefined); }
  };
}
