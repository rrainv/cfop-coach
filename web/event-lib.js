// The library of one event: every case to look up, and the panel of one case. Shared by the events that keep to the common shape.
import { caseTabs, firstOf, wireTabs } from './case-tabs.js';
import { $, esc, api, post, S, STATUSES, head, toast } from './core.js';
import { t } from './lang.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { applyFocus } from './cases.js';
import { copyText, label } from './browse.js';
import { box, modal, showModal, closeModal, CLOSE } from './modal.js';
import { pickHtml } from './pick.js';
import { lean } from './lean.js';
import { notesHtml, allNotes } from './case-notes.js';
import { twoLines } from './charts.js';
import { movesWord, whatsNext, heldText, wholeAlg } from './event-data.js';
import { startTrial, trialButton } from './alg-trial.js';
import { GOALS_OF, likeOf } from './own-goals.js';

const KEY = s => s.toLowerCase().replace(/eg-(\d)/g, 'eg$1').replace(/anti[- ]sune/g, 'antisune').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
let drop = () => {};                                    // forgets the cards of the library drawn last, so only one set is held
/** `p`: { event, title, data, sets: [[id, name, about]], views: [[id, words]], place: { label, options: [[value, words]], of: c => value }, pic: (c, size, view),
 *  angle: (net, size), name, algHtml, player: (host, { setup, alg, ... }), odds: c => words, terms: [[word, sets, meaning]] for the words of the clues (or nothing), setupNote, example, credit, ownExample }.
 *  Where an event needs it: home (the view it starts with), copy: a => what Copy gives, full: c => the name with its set, search: c => the name to search in, look: c => heading of the clue, sides: { title, label: (angle, i) }, others: c => heading of
 *  its group, more: c => [heading, cases], tag: (c, alg) => a remark on an alg, extra: () => html before the search field, body: () => what else goes along with an alg of your own, place.fits: (c, value) for choices that overlap, count: n => how long an alg is in words, find: the words of the button to the finder. `options` can be a function, for a list that is read from the cases. */
export function libraryOf(p) {
  const D = p.data, textOf = p.copy || (a => a.alg), home = p.home || p.views[0][0], full = p.full || (c => c.name), F = { q: '', place: '', status: '' }, setKey = `${p.event}Set`, viewKey = `${p.event}View`;
  // the set you chose; until you choose, the one you are learning. That guess never narrows a search.
  let guess = '', listed = [];
  const setNow = () => { const s = store.getItem(setKey); return s === null ? (F.q || F.place || F.status ? '' : guess) : p.sets.some(x => x[0] === s) ? s : ''; }, view = () => store.getItem(viewKey) || home;
  const learningSet = () => {
    const of = s => D.cases.filter(c => c.set === s), busy = s => of(s).filter(c => ['learning', 'shaky'].includes(D.state(c.id).status)).length;
    const most = p.sets.map(x => x[0]).sort((a, b) => busy(b) - busy(a))[0];
    return busy(most) ? most : p.sets.map(x => x[0]).find(s => of(s).some(c => !D.known(c.id))) || '';
  };
  // which groups are open: what you clicked, else the ones you are working on, else the first with something left
  const chosen = new Map();
  const drill = ids => { S[`${p.event}Ids`] = ids; switchTab(p.event, 'practice:alg'); };
  function matches(c) {
    if (setNow() && c.set !== setNow() || F.place && !(p.place.fits ? p.place.fits(c, F.place) : p.place.of(c) === F.place) || F.status && D.state(c.id).status !== F.status) return false;
    const q = KEY(F.q); if (!q) return true;
    const names = [p.search?.(c) || full(c), c.group, ...c.also || []].map(KEY);
    return names.some(n => n.includes(q)) || q.split(' ').every(w => names.some(n => n.split(/[ -]/).some(x => x.startsWith(w)))) || D.algs(c).some(a => ` ${KEY(a.alg)} `.includes(` ${q} `) || KEY(a.alg).startsWith(q)) || q.length > 2 && allNotes(p.event, c.id).includes(F.q.trim().toLowerCase());
  }
  // pictures already drawn for the list, kept until the page is drawn anew (which a change of hand or of colours does)
  const thumbs = new Map(), thumb = c => { const k = `${c.id} ${view()}`; if (!thumbs.has(k)) thumbs.set(k, lean(p.pic(c, 112, view()))); return thumbs.get(k); };
  const card = c => {
    const st = D.state(c.id), a = D.active(c);
    return `<article class="case-card" role="button" tabindex="0" data-id="${c.id}"><div class="fig">${thumb(c)}</div>
      <div class="hd wraps"><b>${esc(full(c))}</b><span class="nm">${(p.count || movesWord)(a.moves)}</span></div>
      <div class="body">${p.warn?.(c) || ''}${p.algHtml(a)}<div class="setupline alg" title="${esc(p.setupNote)}">${t('Setup')} ${esc(c.setup)} <button class="ghost ic" data-act="setup" title="${t('Copy the setup')}">${t('Copy the setup')}</button></div></div>
      <div class="ctl"><span class="dot st-${st.status}"></span>${pickHtml('status', st.status, 'Status', 'data-act="status"')}
        <span class="acts"><button class="ghost ic" data-act="copy" title="Copy the alg">Copy</button><button class="ghost ic" data-act="drill" title="Drill this case">Drill</button></span></div></article>`;
  };

  async function render(open) {
    const gen = S.gen; thumbs.clear();
    $('#view').innerHTML = `<div class="bar"><div class="head"><h1>${p.title}</h1></div></div>`;                // where the title will be once the cases are here
    await D.load(); if (gen !== S.gen) return;
    $('#view').innerHTML = `<div class="bar"><div class="head"><h1>${p.title}</h1><span class="muted" id="tcount"></span><div class="grow"></div><button class="ghost" data-printsheet>Print</button><button class="ghost" id="tfind">${p.find || 'Find by colours'}</button>
        <div class="seg" id="tview">${p.views.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div><button class="ghost" id="tdrillall"></button><button class="primary" id="tdrill"></button></div>
      <div class="filters"><div class="seg wrapseg" id="tset">${[['', 'All'], ...p.sets].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
        ${p.extra?.() || ''}${GOALS_OF[p.event] ? '<button class="ghost" data-own="new" title="A case of your own, which the app does not have">New case</button>' : ''}<input type="search" id="q" aria-label="Search" placeholder="Search" title="A name or moves, such as ${esc(p.example)}. Press / to jump here" value="${esc(F.q)}">
        <select id="tplace" aria-label="${p.place.label}"><option value="">${p.place.any}</option>${(p.place.options.call ? p.place.options() : p.place.options).map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>
        <select id="tstatus" aria-label="Status"><option value="">Any status</option>${STATUSES.map(s => `<option value="${s}">${label(s)}</option>`).join('')}</select></div></div><div id="tlist"></div>`;
    $('#tplace').value = F.place; $('#tstatus').value = F.status;
    const list = () => D.cases.filter(matches), auto = new Map(); guess = learningSet();
    // the cards already on this page, by case: one is made again only when what it shows has changed, so a search or a new status does not rebuild the whole list
    const kept = new Map(); drop(); drop = () => { kept.clear(); thumbs.clear(); };
    const fill = (grids, rows) => {
      const made = rows.flat().map(c => [c.id, card(c)]), fresh = made.filter(([id, html]) => kept.get(id)?.html !== html), box = document.createElement('template');
      box.innerHTML = fresh.map(x => x[1]).join('');
      [...box.content.children].forEach((node, i) => kept.set(fresh[i][0], { html: fresh[i][1], node }));
      grids.forEach((grid, i) => grid.append(...rows[i].map(c => kept.get(c.id).node)));
    };
    const draw = () => {
      const now = list();
      $('#tset').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === setNow())); $('#tview').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === view()));
      const rows = [], searching = !!(F.q || F.place || F.status);
      listed = [];
      $('#tlist').innerHTML = p.sets.map(([s, name, about]) => {
        const mine = now.filter(c => c.set === s), groups = [...new Set(mine.map(c => c.group))]; if (!mine.length) return '';
        const every = D.cases.filter(c => c.set === s), folds = new Set(every.map(c => c.group)).size > 1, all = g => every.filter(c => c.group === g);
        const busy = g => all(g).some(c => D.due(c.id) || ['learning', 'shaky'].includes(D.state(c.id).status)), first = [...new Set(every.map(c => c.group))].find(g => all(g).some(c => !D.known(c.id)));
        return `<h2 class="tset">${name} <span class="muted">${about}</span></h2>${groups.map(g => {
          const cs = mine.filter(c => c.group === g), grid = `<div class="grid" data-grid="${rows.push(cs) - 1}"></div>`, key = `${s}|${g}`;
          listed.push(...cs.map(c => c.id));
          if (!folds) return grid;
          if (!auto.has(key)) auto.set(key, every.some(c => busy(c.group)) ? busy(g) : g === first);
          const open = searching || (chosen.get(key) ?? auto.get(key));
          return `<details class="fold" data-fold="${esc(key)}" ${open ? 'open' : ''}><summary class="group-head"><h3>${esc(g)}</h3><span>${all(g).filter(c => D.known(c.id)).length} of ${all(g).length} known</span></summary>${grid}</details>`;
        }).join('')}`;
      }).join('') || '<div class="empty">No cases match these filters. Clear the search, or set the filters back to all.</div>';
      // the cards of a closed group are made when it opens: hundreds at once would hold up the page
      const grids = [...$('#tlist').querySelectorAll('[data-grid]')], shut = grids.filter(g => g.closest('details') && !g.closest('details').open), now1 = grids.filter(g => !shut.includes(g));
      fill(now1, now1.map(g => rows[+g.dataset.grid]));
      S.fillList = () => shut.splice(0).forEach(g => fill([g], [rows[+g.dataset.grid]]));
      shut.forEach(g => g.closest('details').addEventListener('toggle', () => { const i = shut.indexOf(g); if (i >= 0) { shut.splice(i, 1); fill([g], [rows[+g.dataset.grid]]); applyFocus(g); } }));
      $('#tcount').textContent = `${now.length} of ${D.cases.length}`; $('#tdrillall').textContent = `Drill all (${now.length})`; $('#tdrillall').disabled = !now.length;
      const due = whatsNext(D, now).length;
      $('#tdrill').textContent = `Practise next${due ? ` (${due})` : ''}`; $('#tdrill').disabled = !due;
      applyFocus($('#tlist'));
    };
    D.redraw = () => { if ($('#tlist')) draw(); };
    $('#q').oninput = e => { F.q = e.target.value; clearTimeout(render.t); render.t = setTimeout(() => $('#tlist') && draw(), 90); };
    $('#tplace').onchange = e => { F.place = e.target.value; draw(); }; $('#tstatus').onchange = e => { F.status = e.target.value; draw(); };
    $('#tset').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem(setKey, b.dataset.v); draw(); } };
    $('#tview').onclick = e => { const b = e.target.closest('button'); if (b) { store.setItem(viewKey, b.dataset.v); draw(); } };
    $('#tdrill').onclick = () => drill(whatsNext(D, list()).map(c => c.id)); $('#tdrillall').onclick = () => drill(list().map(c => c.id));
    document.querySelector('.filters [data-own]')?.addEventListener('click', () => ownCase('new').catch(e => toast(e.message)));
    $('#tfind').onclick = () => { store.setItem(`${p.event}Solver`, 'own'); switchTab(p.event, 'solver'); };
    const el = $('#tlist');
    el.onclick = e => {
      const fold = e.target.closest('summary')?.parentElement;
      if (fold?.dataset?.fold) { if (!(F.q || F.place || F.status)) chosen.set(fold.dataset.fold, !fold.open); return; }        // the click opens or closes it next
      const id = e.target.closest('.case-card')?.dataset.id; if (!id) return;
      const act = e.target.closest('[data-act]')?.dataset.act, c = D.by[id];
      if (!act) return openCase(id);
      if (act === 'copy') copyText(textOf(D.active(c)), e.target); else if (act === 'setup') copyText(c.setup, e.target); else if (act === 'drill') drill([id]);
    };
    el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('case-card')) { e.preventDefault(); openCase(e.target.dataset.id); } };
    el.onchange = async e => { if (e.target.dataset.act !== 'status') return; const id = e.target.closest('.case-card').dataset.id; kept.delete(id); await D.save(id, { status: e.target.value }); toast(`${full(D.by[id])} is now ${e.target.value}`); draw(); };
    draw();
    if (open && D.by[open]) openCase(open);
  }

  // ---- the cases you make yourself
  async function ownCase(what, c) {
    const m = await import('./own-cases.js'), got = what === 'new' ? await m.editCase('', '', p.event) : what === 'edit' ? await m.editCase(c.id, '', p.event) : await m.removeCase(c.id, c.name, p.event);
    if (!got) return;
    if (what === 'new') { store.setItem(setKey, 'own'); Object.assign(F, { q: '', place: '', status: '' }); }
    closeModal(false); switchTab(p.event, what === 'edit' ? `case:${c.id}` : 'library');
  }

  // ---- the panel of one case
  async function openCase(id) { await D.load(); if (!D.by[id]) return; if (modal.hidden) S.stack = []; S.modalKey = [p.event, id]; panel(id); showModal(); box.scrollTop = 0; }
  const order = id => document.querySelector('#tlist .case-card') && listed.includes(id) ? listed : D.cases.map(c => c.id);
  const mini = (c, name = c.name, clue = c.clue) => `<button class="twin" data-to="${c.id}">${p.pic(c, 84, home)}<span><b>${esc(name)}</b>${clue ? `<span class="muted">${esc(clue)}</span>` : ''}</span></button>`;
  function panel(id) {
    const c = D.by[id], st = D.state(id), algs = D.algs(c), use = D.activeIndex(c), a = algs[use], ids = order(id), at = ids.indexOf(id), group = D.cases.filter(x => x.set === c.set && x.group === c.group && x !== c), other = p.more?.(c), does = p.does?.(c, a) || '';
    const means = text => (p.terms || []).filter(([word, sets]) => sets.includes(c.set) && word.test(text)).map(x => x[2]), main = means(c.clue), more = means((c.angles || []).map(x => x.clue).join(' ')).filter(x => !main.includes(x));
    const tag = x => [x.shortest ? 'shortest there is' : '', x.custom ? 'yours' : '', x.from === 'solver' ? 'found by the app' : '', p.tag?.(c, x) || ''].filter(Boolean).join(', ');
    const meta = x => `${(p.count || movesWord)(x.moves)}${tag(x) ? `, ${tag(x)}` : ''}`, redo = () => { panel(id); D.redraw?.(); }, to = next => { S.modalKey = [p.event, next]; panel(next); box.scrollTop = 0; };
    box.innerHTML = `<header class="phead"><div class="ptitle"><h2>${esc(full(c))}</h2>${c.also?.length ? `<span class="muted">Also ${esc(c.also.join(', '))}</span>` : ''}</div>
        <label class="pstatus"><span class="dot st-${st.status}"></span><select id="tst" aria-label="Status">${STATUSES.map(s => `<option value="${s}" ${s === st.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label>
        <div class="grow"></div><button class="ghost ic" data-step="-1" title="Previous case (left arrow)" aria-label="Previous case"></button><span class="muted ppos">${at + 1} of ${ids.length}</span><button class="ghost ic" data-step="1" title="Next case (right arrow)" aria-label="Next case"></button>${CLOSE}</header>
      ${p.warn?.(c) || ''}<section class="panel phero"><div class="pfigs">${[...new Set(p.views.map(v => p.pic(c, 170, v[0])))].join('')}</div>
        <div class="pmain"><div class="bigalg">${p.algHtml(a)}</div>${a.last ? `<div class="muted">Then ${esc(a.last)}</div>` : ''}<p class="oneclue">${esc(firstOf(c.clue))}</p>${heldText(st) ? `<p class="muted pplan">${heldText(st)}</p>` : ''}${notesHtml(p.event, id, a.alg)}
          <div class="row"><button class="primary" id="tdo">${st.status === 'unseen' ? 'Learn it' : 'Drill'}</button><button data-watch="${use}">Watch</button><button class="ghost" data-copy="${use}">Copy</button></div></div></section>
      <div data-under="${use}"></div>
      ${caseTabs([['read', 'Recognise', `<dl class="recog precog">${c.hold ? `<div><dt>How to hold it</dt><dd>${esc(c.hold)}</dd></div>` : ''}${firstOf(c.clue) === c.clue && !main.length ? '' : `<div><dt>${esc(p.look?.(c) || 'What to look for')}</dt><dd>${esc(c.clue)}</dd>${main.length ? `<dd class="muted">${esc(main.join(' '))}</dd>` : ''}</div>`}${c.check ? `<div><dt>What to check</dt><dd>${esc(c.check)}</dd></div>` : ''}${c.way ? `<div><dt>Without its own alg</dt><dd>${esc(c.way)}</dd></div>` : ''}${p.odds(c) ? `<div><dt>How often</dt><dd>${esc(p.odds(c))}</dd></div>` : ''}</dl>
      ${c.angles?.length ? `<details class="sides"><summary>${p.sides?.title || 'The same case with the top turned'}</summary><div class="twins">${c.angles.map((x, i) => `<div class="twin flat">${p.angle(x.net, 84, c)}<span><b>${esc(p.sides?.label(x, i) || `After ${x.turn}`)}</b><span class="muted">${esc(x.clue)}</span></span></div>`).join('')}</div>${more.length ? `<p class="muted">${esc(more.join(' '))}</p>` : ''}</details>` : ''}
      ${other ? `<h3>${esc(other[0])}</h3><div class="twins">${other[1].map(x => mini(x, full(x), '')).join('')}</div>` : ''}
      ${group.length ? `<h3>${esc(!c.like && p.others?.(c) || 'The others of this group')}</h3><div class="twins">${group.map(x => mini(x)).join('')}</div>` : ''}`],
      ['algs', `Algs (${algs.length})`, `<div class="yalg"><h3>Your alg</h3><span class="muted">${esc(meta(a))}</span></div>
      <div class="psetup"><span class="muted">Setup</span> <span class="alg">${esc(c.setup)}</span><button class="ghost sm" id="tsetup">Copy</button></div>
      ${does ? `<h3>What it does</h3>${does}` : ''}
      <h3>Other algs</h3>${algs.length > 1 ? '' : '<p class="muted">None yet.</p>'}
      ${algs.map((x, i) => i === use ? '' : `<div class="algrow"><div class="ralg">${p.algHtml(x)}<div class="muted same">${esc(meta(x))}</div>${notesHtml(p.event, id, x.alg, ['alg'])}</div><span class="acts">${x.custom ? `<button class="ghost sm" data-remove="${i}">Remove</button>` : ''}<button class="ghost sm" data-copy="${i}">Copy</button></span><button class="sm" data-watch="${i}">Watch</button><button class="sm" data-use="${i}">Use</button></div><div data-under="${i}"></div>`).join('')}
      ${trialButton(algs)}<details class="ownalg"><summary class="muted">Add your own alg</summary><div class="row"><input id="town" placeholder="For example ${esc(p.ownExample)}" aria-label="Your own alg"><button id="tadd">Check and add</button></div><div class="bad" id="tmsg" role="alert"></div></details>`],
      ['you', 'You', (st.telemetry?.exec_ms || []).length > 1 ? `<div class="yalg"><h3>Your times</h3><span class="muted">The last ${st.telemetry.exec_ms.length} average ${(st.telemetry.exec_ms.reduce((x, y) => x + y, 0) / st.telemetry.exec_ms.length / 1000).toFixed(2)} s.</span></div>${twoLines([], st.telemetry.exec_ms)}` : '<p class="muted">Drill this case a few times, and your times for it show here.</p>']], (st.telemetry?.exec_ms || []).length > 1 && D.known(id) ? 'you' : 'read')}
      ${p.foot?.(c) || (c.like ? '<p class="row"><button data-own="edit">Change this case</button><button class="ghost" data-own="delete">Delete this case</button></p>' : '')}${c.like ? '' : `<p class="muted credit">${p.credit}</p>`}`;
    wireTabs(box);
    box.querySelectorAll('[data-own]').forEach(b => { b.onclick = () => ownCase(b.dataset.own, c).catch(e => toast(e.message)); });
    $('#tst').onchange = async e => { await D.save(id, { status: e.target.value }); redo(); };
    $('#tdo').onclick = () => { closeModal(); drill([id]); };
    $('#tsetup').onclick = e => copyText(c.setup, e.target);
    box.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => to(ids[(at + +b.dataset.step + ids.length) % ids.length]); });
    box.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => to(b.dataset.to); });
    box.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyText(textOf(algs[+b.dataset.copy]), b); });
    box.querySelectorAll('[data-use]').forEach(b => { b.onclick = async () => { await D.use(id, +b.dataset.use); redo(); }; });
    $('#mtrial')?.addEventListener('click', () => {
      const tab = S.tab, sub = S.sub; closeModal(false);
      startTrial({ key: `${D.stage || p.event}:${id}${p.handed?.() || ''}`, title: full(c), algs: algs.map((x, i) => ({ alg: x.alg, html: p.algHtml(x), moves: meta(x), now: i === use, use: () => D.use(id, i) })),
        back: [`Back to ${full(c)}`, async () => { await switchTab(tab, sub); openCase(id); }] });
    });
    box.querySelectorAll('[data-remove]').forEach(b => { b.onclick = async () => { D.states[id] = await api(`/api/custom_alg/${p.event}/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alg: algs[+b.dataset.remove].alg }) }); await D.reload(); redo(); toast('Alg removed'); }; });
    box.querySelectorAll('[data-watch]').forEach(b => { b.onclick = () => {
      const host = box.querySelector(`[data-under="${b.dataset.watch}"]`), again = !!host.innerHTML, x = algs[+b.dataset.watch];
      box.querySelectorAll('[data-under]').forEach(h => { h.innerHTML = ''; h.className = ''; }); if (again) return;
      host.className = 'panel under'; p.player(host, { setup: c.setup, alg: wholeAlg(x), step: likeOf(c), size: 210 }).play(); host.scrollIntoView({ block: 'nearest' });
    }; });
    $('#tadd').onclick = async () => { try { const r = await post(`/api/custom_alg/${p.event}/${id}`, { alg: $('#town').value, ...p.body?.() }); await D.reload(); redo(); toast(`Checked and added: ${r.alg}`); } catch (e) { $('#tmsg').textContent = e.message; } };
    applyFocus(box);
  }
  return { render, open: openCase, view, drill };
}
