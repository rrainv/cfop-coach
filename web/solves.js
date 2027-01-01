// Every solve of a session, and the tools for sessions.
import { cut } from './html.js';
import { $, esc, api, post, put, S, cancelTimers, keyed, onViewKey, chooseSession, head, toast } from './core.js';
import { ask } from './dialog.js';
import { fmt, plainTime, single } from './clock-text.js';
import { nameOf, own, readKey } from './own-averages.js';
import { showSheet } from './average-sheet.js';
import { drawTrash } from './solve-trash.js';
import { STEPS, stripHtml } from './steps.js';
import { relayNames } from './relay.js';
import { store } from './store.js';
import { switchTab } from './app.js';
import { EVENTS, eventOptions, NO_FILTERS, ODD, parseTime, solveText, averageText, query, filtered, leftOut, goalText, solves } from './solve-list.js';
import { effective } from './solve-stats.js';
import { download } from './download.js';

const NO_TIMER = ['cross', 'bld-memo', 'free'];                          // the timer page has no such event
const HAS_MOVES = ['3x3', '3x3-oh'];                                      // where a solution can be split into steps
const NOTE_MOST = 2000;

// kept while the app runs, so that leaving the page does not lose the way back
let undo = null;                                                 // {event, rows} of the last delete
const view = { event: '3x3', session: 'main', filters: { ...NO_FILTERS }, page: 0, open: null, marked: new Set(), record: null };

const send = (method, url, body) => api(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const when = ts => { const d = new Date(ts); if (!ts || isNaN(d)) return '-'; const two = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

const fresh = () => { view.filters = { ...NO_FILTERS }; view.page = 0; view.open = null; view.record = null; view.marked.clear(); };

/** arg: an event, or {event, session}. Without one the page opens on what the timer is set to. */
export async function renderSolves(arg) {
  cancelTimers();
  const event = (typeof arg === 'string' ? arg : arg?.event) || S.timerEvent || view.event;
  const session = arg?.session || S.timerSession?.[event] || (event === view.event ? view.session : 'main');
  if (event !== view.event || session !== view.session) fresh();
  const events = EVENTS[event] ? EVENTS : { ...EVENTS, [event]: event };          // never another event than the one asked for: the tools here change its solves
  Object.assign(view, { event, session });
  const gen = S.gen;
  let data = null, asked = 0, typing = 0;

  const was = document.activeElement?.id, counts = await api('/api/solve-list/events').catch(() => ({}));
  if (gen !== S.gen) return;
  $('#view').innerHTML = `${head('All solves', `<label>Event <select id="sev">${eventOptions(events, view.event, counts)}</select></label>
      <label>Session <select id="sses"></select></label>${NO_TIMER.includes(view.event) ? '' : '<button id="stimer" class="ghost">Timer</button>'}`)}
    <div class="panel">
      <div class="row"><span id="sgoaltext"></span><div class="grow"></div><label class="muted">Goal time <input id="sgoal" inputmode="decimal" style="width:90px" placeholder="15.00"></label></div>
      <textarea id="snote" rows="2" maxlength="20000" style="width:100%;margin:10px 0" placeholder="Note for this session" aria-label="Note for this session"></textarea>
      <div class="row"><button id="sren">Rename</button><button id="smerge">Merge into another</button><button id="sodd" title="Solves far slower or faster than those around them, such as a timer left running">Check for odd times</button><button id="sdel" class="ghost">Delete session</button><button id="strash" class="ghost">Trash</button><div class="grow"></div><button data-export="csv" class="ghost">Export CSV</button><button data-export="txt" class="ghost">Export text</button></div>
    </div>
    <div class="row" id="srec" style="margin:14px 0"></div>
    <div class="filters">
      <select id="fpen" aria-label="Penalty"><option value="all">All penalties</option><option value="ok">No penalty</option><option value="+2">+2</option><option value="dnf">DNF</option></select>
      <input type="search" id="ftext" placeholder="Comment" aria-label="Comment contains">
      <label>From <input type="date" id="ffrom"></label><label>To <input type="date" id="fto"></label>
      <label>Under <input id="funder" inputmode="decimal" style="width:74px"></label><label>Over <input id="fover" inputmode="decimal" style="width:74px"></label>
      <select id="fodd" aria-label="Odd times">${ODD.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <button id="fclear" class="ghost">Clear filters</button>
    </div>
    <div id="sundo"></div><div id="sbar" class="row" style="margin:8px 0"></div><div id="slist" class="muted">loading…</div>
    <div id="strashed" hidden></div>`;
  const root = $('#view'); if (was === 'sev' && keyed()) $('#sev').focus({ preventScroll: true });
  const fill = () => { const f = view.filters; $('#fpen').value = f.penalty; $('#ftext').value = f.text; $('#ffrom').value = f.from; $('#fto').value = f.to; $('#funder').value = f.under; $('#fover').value = f.over; $('#fodd').value = f.odd; };
  fill();

  // ---- loading ----
  async function load() {
    const n = ++asked;
    const r = await api('/api/solve-list?' + query(view.event, view.session, view.filters, view.page));
    if (gen !== S.gen || n !== asked) return;
    data = r; view.page = r.page;
    const names = [...new Set([view.session, ...r.sessions.map(x => x.name), 'main'])];
    $('#sses').innerHTML = names.map(name => `<option value="${esc(name)}" ${name === view.session ? 'selected' : ''}>${esc(name)} (${r.sessions.find(x => x.name === name)?.count || 0})</option>`).join('');
    $('#sgoaltext').textContent = `${solves(r.total)}, ${r.dnf} DNF. ${goalText(r.under_goal, r.total, r.info.goal_ms, plainTime)}`;
    $('#strash').textContent = r.trash ? `Trash (${r.trash})` : 'Trash';
    if (document.activeElement !== $('#sgoal')) $('#sgoal').value = r.info.goal_ms ? plainTime(r.info.goal_ms) : '';
    if (document.activeElement !== $('#snote')) $('#snote').value = r.info.note;
    $('#sren').disabled = $('#smerge').disabled = $('#sdel').disabled = !r.total && !r.info.note && !r.info.goal_ms;
    if (view.event === 'relay' || view.session === 'warm-up' || view.session === 'on-screen cube') $('#sren').disabled = true;      // the name of a relay is its mix, and warm-up goes by its name
    root.querySelectorAll('[data-export]').forEach(b => { b.disabled = !r.total; });
    draw();
  }
  async function loadRecords() {
    const at = `${view.event} ${view.session}`;
    const r = await api('/api/solve-list/records?' + new URLSearchParams({ event: view.event, session: view.session, keys: own().join(',') }));
    if (gen !== S.gen || at !== `${view.event} ${view.session}`) return;
    loadRecords.last = r;
    const found = Object.entries(r).filter(([, x]) => x);
    $('#srec').innerHTML = found.length ? `<table class="table precords"><tr><th>Personal records</th><th>Best</th><th>Date</th><th></th></tr>${found.map(([k, x]) => `<tr><td>${k === 'single' ? 'Single' : nameOf(k)}</td><td class="alg">${(k === 'single' ? single : fmt)(x.value)}</td><td class="muted">${esc(when(x.ts).slice(0, 10))}</td><td><button class="sm" data-record="${k}" aria-label="Show the solves of the best ${nameOf(k)}">Show ${k === 'single' ? 'the solve' : 'the solves'}</button></td></tr>`).join('')}</table>` : '';
  }
  const reload = () => Promise.all([load(), loadRecords()]);
  // nobody asked for this session by name, and it is empty: the fullest one, such as the one you brought from another timer
  const fullest = () => { if (arg?.session || S.timerSession?.[event] || data?.total) return null; return data?.sessions.filter(x => x.count).sort((a, b) => b.count - a.count)[0]?.name || null; };

  // ---- drawing ----
  function draw() {
    const on = keyed() && document.activeElement, row = on && $('#slist')?.contains(on) ? on.closest('tr[data-row]') || on.closest('tr')?.previousElementSibling : null;
    const at = row ? [...$('#slist').querySelectorAll('tr[data-row]')].indexOf(row) : on && $('#sbar,#sundo') && on.closest('#sbar,#sundo') ? 0 : -1, act = row && ['act', 'pen'].find(k => on.dataset[k] !== undefined), what = act && on.dataset[act];
    paint();
    if (at < 0 || document.activeElement !== document.body) return;              // the redraw keeps the keyboard where it was: on the same button, the same solve or the one now in its place
    const rows = [...$('#slist').querySelectorAll('tr[data-row]')], same = rows.find(x => x.dataset.row === row?.dataset.row) || rows[Math.min(at, rows.length - 1)];
    ((act && [...$('#slist').querySelectorAll(`[data-detail] [data-${act}]`)].find(b => b.dataset[act] === what)) || same?.querySelector('[data-toggle]'))?.focus({ preventScroll: true });
  }
  function paint() {
    const r = data, f = view.filters, narrowed = filtered(f), trim = readKey(view.record)?.trim || 0;
    $('#sundo').innerHTML = undo && undo.event === view.event ? `<div class="panel row" style="margin-bottom:8px"><span>${solves(undo.rows.length)} moved to the trash.</span><button data-act="undo">Undo</button><div class="grow"></div><button class="ghost sm" data-act="noundo">Close</button></div>` : '';
    const n = view.marked.size; $('#sbar').classList.toggle('marked', n > 0);
    $('#sbar').innerHTML = `<span class="muted">${view.record ? `${view.record === 'single' ? 'Best single' : 'Best ' + nameOf(view.record)}: ${solves(r.matching)}. ${!trim || r.rows.length < r.matching ? '' : ' Times in brackets are left out of the average.'}` : narrowed ? `${r.matching} of ${solves(r.total)} shown` : ''}</span>
      ${view.record && view.record !== 'single' ? '<button class="sm" data-act="sheet">Copy these solves</button>' : ''}${view.record ? '<button class="sm" data-act="all">Show all solves</button>' : ''}<div class="grow"></div>
      ${n ? `<b>${n} marked</b><button class="sm" data-act="move">Move to…</button><button class="sm danger" data-act="delete" title="Delete key">Delete</button><button class="sm ghost" data-act="unmark">Unmark</button>` : ''}
      ${r.matching > r.rows.length ? `<button class="sm ghost" data-act="markall">Mark all ${r.matching}</button>` : ''}`;
    if (!r.rows.length) { $('#slist').innerHTML = `<div class="empty">${r.total && f.odd ? 'No solve is that far from the ones around it.' : r.total ? 'No solve matches these filters. Clear them to see all.' : 'No solves in this session. Time one in the Timer and it appears here.'}</div>`; return; }
    const out = trim && r.rows.length === r.matching ? leftOut(r.rows.map(effective), trim) : new Set();
    const cell = 'style="padding:6px 8px;white-space:nowrap"';
    $('#slist').className = '';
    $('#slist').innerHTML = `<div style="overflow-x:auto"><table class="table"><tr><th ${cell}><input type="checkbox" id="smarkpage" aria-label="Mark this page" ${r.rows.every(x => view.marked.has(x.id)) ? 'checked' : ''}></th><th ${cell}>#</th><th ${cell}>Time</th><th ${cell}>ao5</th><th ${cell}>ao12</th><th ${cell}>Date</th><th ${cell}>Comment</th></tr>
      ${r.rows.map((x, i) => `<tr data-row="${x.id}" style="cursor:pointer"><td ${cell}><input type="checkbox" data-mark="${x.id}" aria-label="Mark solve ${x.number}" ${view.marked.has(x.id) ? 'checked' : ''}></td><td ${cell}>${x.number}</td>
        <td ${cell}><button class="sm ghost" data-toggle="${x.id}" aria-expanded="${view.open === x.id}" style="font-family:var(--mono);color:var(${x.penalty === 'DNF' ? '--bad' : '--fg'})">${out.has(i) ? `(${solveText(x, single)})` : solveText(x, single)}</button>${x.around ? ` <small class="muted">around it ${fmt(x.around)}</small>` : ''}</td>
        <td ${cell}>${averageText(x.ao5, x.number, 5, fmt)}</td><td ${cell}>${averageText(x.ao12, x.number, 12, fmt)}</td><td ${cell}><span class="muted">${esc(when(x.ts))}</span></td>
        <td style="padding:6px 8px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(x.note || '')}">${esc(x.note || '')}</td></tr>${view.open === x.id ? `<tr><td colspan="7"><div data-detail style="position:sticky;left:10px">${detail(x)}</div></td></tr>` : ''}`).join('')}</table></div>
      ${r.pages > 1 ? `<div class="row center" style="margin-top:12px"><button class="sm" data-page="0" ${r.page ? '' : 'disabled'}>Newest</button><button class="sm" data-page="${r.page - 1}" ${r.page ? '' : 'disabled'}>Newer</button><span class="muted">page ${r.page + 1} of ${r.pages}</span><button class="sm" data-page="${r.page + 1}" ${r.page + 1 < r.pages ? '' : 'disabled'}>Older</button><button class="sm" data-page="${r.pages - 1}" ${r.page + 1 < r.pages ? '' : 'disabled'}>Oldest</button></div>` : ''}`;
    const open = $('#slist [data-detail]');                       // on a narrow window the table scrolls sideways; this stays in view
    if (open) open.style.width = `${$('#slist').clientWidth - 20}px`;
  }
  const detail = x => {
    const kind = STEPS[x.extra?.steps];
    return `<div class="alg${x.scramble?.includes('\n') ? ' scrlines' : ''}" style="overflow-wrap:anywhere">${esc(x.scramble || 'No scramble was saved.')}</div>
      ${kind && x.splits.length ? stripHtml(kind.names, x.splits) : x.extra?.relay?.length === x.splits?.length && x.splits.length ? stripHtml(relayNames(x.extra.relay), x.splits) : x.splits?.length === 2 && ['3bld', '4bld', '5bld'].includes(view.event) ? `<div class="muted">Memo ${single(x.splits[0])}, execution ${single(x.splits[1])}</div>` : ''}
      ${x.note ? `<p class="scrlines">${esc(x.note)}</p>` : ''}
      <div class="row" style="margin-top:8px"><button class="sm" data-pen="">${x.penalty ? 'OK' : '<b>OK</b>'}</button><button class="sm" data-pen="+2">${x.penalty === '+2' ? '<b>+2</b>' : '+2'}</button><button class="sm" data-pen="DNF">${x.penalty === 'DNF' ? '<b>DNF</b>' : 'DNF'}</button>
      <button class="sm" data-act="note">${x.note ? 'Edit comment' : 'Comment'}</button>${x.scramble ? '<button class="sm" data-act="copy">Copy scramble</button>' : ''}${x.scramble && !NO_TIMER.includes(view.event) && view.event !== 'relay' ? '<button class="sm" data-act="again">Scramble again</button>' : ''}
      ${HAS_MOVES.includes(view.event) && x.scramble ? `<button class="sm" data-act="moves">${x.extra?.solution ? 'Your moves' : 'Enter your moves'}</button>` : ''}<button class="sm" data-act="picture">Picture</button><button class="sm" data-act="split">Split the session here</button><button class="sm danger" data-act="one">Delete</button></div><div data-moves></div>`;
  };

  // ---- following a session that changes its name ----
  function moveTimer(from, to) {
    if ((S.timerSession?.[view.event] || 'main') === from) S.timerSession = { ...S.timerSession, [view.event]: to };
    if (undo?.event === view.event) undo.rows.forEach(x => { if (x.session === from) x.session = to; });
    if (view.event === '3x3') {
      let steps = {}; try { steps = JSON.parse(store.getItem('timerSteps') || '{}'); } catch { }
      if (steps[from]) { steps[to] ??= steps[from]; delete steps[from]; store.setItem('timerSteps', JSON.stringify(steps)); }
    }
  }
  const go = session => { view.session = session; chooseSession(view.event, session); fresh(); fill(); return reload(); };

  async function remove(ids) {
    const r = await post('/api/solve-list/delete', { ids });
    undo = { event: view.event, rows: r.deleted }; ids.forEach(id => view.marked.delete(id)); view.open = null;
    await reload();
  }

  /** A dialog with a list to choose a session from. Resolves to {pick, name}. */
  async function choose(title, body, names, label) {
    const answer = ask({ title, body: `${body}<p><select aria-label="${esc(title)}" style="width:100%">${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></p>`,
      actions: [{ label, value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null }] });
    const select = document.querySelector('dialog.ask select');
    return { pick: await answer, name: select.value };
  }
  const askName = async title => cut(await ask({ title, input: '' }) || '', 40).trim();

  const acts = {
    async undo() { const u = undo; if (!u) return; await post('/api/solve-list/restore', { rows: u.rows }); if (undo === u) undo = null; await reload(); },     // forgotten only once they are back
    noundo() { undo = null; draw(); },
    all() { view.filters = { ...NO_FILTERS }; view.record = null; view.page = 0; fill(); return load(); },
    unmark() { view.marked.clear(); draw(); },
    async markall() {
      const asks = () => query(view.event, view.session, view.filters), was = asks(), r = await api('/api/solve-list/ids?' + was);
      if (gen !== S.gen || was !== asks()) return;                // the page shows another list by now
      r.ids.forEach(id => view.marked.add(id)); draw();
    },
    async delete() {
      const ids = [...view.marked];
      if (await ask({ title: `Delete ${solves(ids.length)}?`, body: ids.length === 1 ? 'It goes to the trash, where you can take it back.' : 'They go to the trash, where you can take them back.', actions: [{ label: `Delete ${solves(ids.length)}`, value: true, kind: 'danger' }, { label: 'Keep', value: null }] })) await remove(ids);
    },
    async sheet() {
      const at = view.record, where = { event: view.event, session: view.session }, { first, last } = view.filters, rows = [];
      for (let page = 0, pages = 1; page < pages; page++) { const r = await api('/api/solve-list?' + new URLSearchParams({ ...where, first, last, page, size: 500 })); rows.push(...r.rows); pages = r.pages; }
      if (gen === S.gen) await showSheet({ key: at, ...where, rows: rows.reverse() });
    },
    async move() {
      const ids = [...view.marked], NEW = ' new';
      const names = [...data.sessions.map(x => x.name), 'main'].filter((n, i, a) => n !== view.session && a.indexOf(n) === i);
      const answer = ask({ title: `Move ${solves(ids.length)}`, body: `<p><select aria-label="Session" style="width:100%">${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}<option value="${NEW}">A new session…</option></select></p>`,
        actions: [{ label: 'Move', value: 'ok', kind: 'primary' }, { label: 'Cancel', value: null }] });
      const select = document.querySelector('dialog.ask select');
      if (!await answer) return;
      const to = select.value === NEW ? await askName('Name of the new session') : select.value;
      if (!to || to === view.session) return;
      const r = await post('/api/solve-list/move', { ids, session: to });
      view.marked.clear(); view.open = null; toast(`${solves(r.moved)} moved to ${r.session}`); await reload();
    },
    async note() {
      const x = data.rows.find(y => y.id === view.open);
      const answer = ask({ title: 'Comment on this solve', body: `<textarea rows="4" maxlength="${NOTE_MOST}" style="width:100%" aria-label="Comment">${esc(x.note || '')}</textarea>`,
        actions: [{ label: 'Save', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
      const box = document.querySelector('dialog.ask textarea'); box.focus();
      if (!await answer) return;
      await send('PATCH', `/api/solve-list/solve/${x.id}`, { note: box.value.trim() }); await load();
    },
    copy() { const x = data.rows.find(y => y.id === view.open); navigator.clipboard?.writeText(x.scramble).then(() => toast('Scramble copied'), () => toast('Could not copy')); },
    again() {
      const x = data.rows.find(y => y.id === view.open), { case: c = null, oll = null, pll = null, random_state } = x.extra;
      S.nextScramble = { event: view.event, scramble: x.scramble, extra: { case: c, oll, pll, random_state, repeat: true } };
      chooseSession(view.event, view.session);
      switchTab('timer', view.event);
    },
    async split() {
      const x = data.rows.find(y => y.id === view.open);
      const name = await ask({ title: `Split from solve ${x.number}`, body: `Solve ${x.number} and every later one go to a new session (${solves(data.total - x.number + 1)}). Name of the new session:`, input: '' });
      if (!name) return;
      const r = await post('/api/solve-list/split', { event: view.event, session: view.session, from_id: x.id, name: cut(name, 40) });
      toast(`${solves(r.moved)} moved to ${r.session}`); await go(r.session);
    },
    async moves() {
      const x = data.rows.find(y => y.id === view.open), host = $('#slist [data-moves]');
      if (host.childElementCount) return host.replaceChildren();
      const { mountSolution } = await import('./my-solve.js');
      if (gen === S.gen && host.isConnected) { mountSolution(host, x); if (!x.extra?.solution) host.querySelector('textarea').focus(); }
    },
    async picture() { const x = data.rows.find(y => y.id === view.open); (await import('./result-picture.js')).sharePicture({ event: view.event, session: view.session, rows: [x] }); },
    one() { return remove([view.open]); },
  };

  /** The trash takes the place of the list and its tools. */
  const trash = async on => {
    for (const el of root.children) if (!el.matches('.bar')) el.hidden = el.id === 'strashed' ? !on : on;
    if (on) return drawTrash($('#strashed'), when, () => trash(false));
    undo = null; await reload();
  };

  // ---- events ----
  root.onclick = async e => {
    const t = e.target;
    if (t.dataset.mark) { view.marked[t.checked ? 'add' : 'delete'](+t.dataset.mark); draw(); return $(`[data-mark="${t.dataset.mark}"]`)?.focus(); }     // the redraw keeps the keyboard where it was
    if (t.id === 'smarkpage') { data.rows.forEach(x => view.marked[t.checked ? 'add' : 'delete'](x.id)); draw(); return $('#smarkpage').focus(); }
    const b = t.closest('button');
    if (b?.dataset.act) return acts[b.dataset.act]();
    if (b?.dataset.page !== undefined) { view.page = +b.dataset.page; view.open = null; return load(); }
    if (b?.dataset.pen !== undefined) { await send('PATCH', `/api/solve-list/solve/${view.open}`, { penalty: b.dataset.pen }); return reload(); }
    if (b?.dataset.record) {
      const x = loadRecords.last[b.dataset.record];
      view.filters = { ...NO_FILTERS, first: x.first, last: x.last }; view.record = b.dataset.record; view.page = 0; view.open = null; fill(); return load();
    }
    if (b?.dataset.export) {
      return download('/api/solve-list/export?' + new URLSearchParams({ event: view.event, session: view.session, kind: b.dataset.export }))
        .then(() => toast('Saved to your downloads'), err => toast('Not saved: ' + err.message));
    }
    if (b?.id === 'stimer') { chooseSession(view.event, view.session); return switchTab('timer', view.event); }
    if (b?.id === 'fclear') return acts.all();
    if (b?.id === 'sodd') { view.filters = { ...NO_FILTERS, odd: 's1.8f0.5' }; view.record = null; view.page = 0; view.open = null; view.marked.clear(); fill(); await load(); return $('#sbar').scrollIntoView({ block: 'nearest' }); }
    if (b?.id === 'strash') return trash(true);
    if (b?.id === 'sren') {
      const name = await ask({ title: 'Rename this session', input: view.session });
      if (!name || name === view.session) return;
      const old = view.session, r = await post('/api/solve-list/rename', { event: view.event, session: old, name: cut(name, 40) }).catch(err => (toast(err.message), null));
      if (r) { moveTimer(old, r.session); await go(r.session); }
      return;
    }
    if (b?.id === 'sdel' && data) {
      const old = view.session;
      if (!await ask({ title: `Delete "${old}"?`, body: `${data.total === 1 ? 'The 1 solve in it goes' : `All ${data.total} solves in it go`} to the trash, where you can take them back. Its note and goal time are deleted.`, actions: [{ label: 'Delete', value: true, kind: 'danger' }, { label: 'Keep', value: null }] })) return;
      const r = await api(`/api/sessions/${view.event}/${encodeURIComponent(old)}`, { method: 'DELETE' }).catch(err => (toast(err.message), null));
      if (!r) return;
      if (S.timerSession?.[view.event] === old) S.timerSession = { ...S.timerSession, [view.event]: 'main' };     // the timer does not go on in a session that is gone
      return go('main');
    }
    if (b?.id === 'smerge' && data) {                                      // pressed before the list came: nothing to choose from yet
      const old = view.session, names = [...data.sessions.map(x => x.name), 'main'].filter((n, i, a) => n !== old && a.indexOf(n) === i);
      if (!names.length) return toast('There is no other session to merge into');
      const { pick, name } = await choose(`Merge "${old}" into`, `<p>Everything in "${esc(old)}" (${solves(data.total)}) goes to the session you choose, and "${esc(old)}" is gone. This cannot be undone.</p>`, names, 'Merge');
      if (!pick) return;
      const r = await post('/api/solve-list/merge', { event: view.event, session: old, into: name });
      moveTimer(old, r.session); toast(`${solves(r.moved)} moved to ${r.session}`); return go(r.session);
    }
    const toggle = b?.dataset.toggle || (!t.closest('input,button,td[colspan]') && t.closest('tr[data-row]')?.dataset.row);
    if (toggle) { view.open = view.open === +toggle ? null : +toggle; draw(); $(`#slist [data-toggle="${toggle}"]`)?.focus({ preventScroll: true }); }
  };
  root.onchange = async e => {
    const t = e.target;
    if (t.id === 'sev') return renderSolves({ event: t.value, session: S.timerSession?.[t.value] || 'main' });
    if (t.id === 'sses') { view.session = t.value; fresh(); fill(); return reload(); }
    if (t.id === 'sgoal') {
      const ms = t.value.trim() ? parseTime(t.value) : null;
      if (t.value.trim() && ms == null) return toast('That is not a time. Use something like 14.52 or 1:02.30');
      await put('/api/solve-list/info', { event: view.event, session: view.session, goal_ms: ms }); return load();
    }
    if (t.id === 'snote') { await put('/api/solve-list/info', { event: view.event, session: view.session, note: t.value }); return toast('Note saved'); }
    const key = { fodd: 'odd', fpen: 'penalty', ffrom: 'from', fto: 'to' }[t.id];
    if (key) { view.filters[key] = t.value; view.page = 0; view.record = null; view.open = null; view.marked.clear(); return load(); }
  };
  // the text fields filter as you type
  ['ftext', 'funder', 'fover'].forEach(id => $('#' + id).addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      if (gen !== S.gen) return;
      Object.assign(view.filters, { text: $('#ftext').value, under: $('#funder').value, over: $('#fover').value });
      view.page = 0; view.record = null; view.open = null; view.marked.clear(); load();
    }, 250);
  }));
  // the bar with what you can do stands above the list, far from a row you marked with the keyboard
  onViewKey(e => { if (e.key === 'Delete' && !e.repeat && view.marked.size && !e.target.matches?.('input:not([type=checkbox]),textarea,select')) { e.preventDefault(); acts.delete(); } });
  await reload();
  const to = gen === S.gen && fullest(); if (to) { view.session = to; fresh(); fill(); await reload(); }
}
