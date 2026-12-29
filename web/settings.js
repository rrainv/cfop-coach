// Settings, backups and updates.
import { store } from './store.js';
import { setTriggers, triggers } from './triggers.js';
import { mountPainter } from './painter.js';
import { ask } from './dialog.js';
import { $, esc, api, put, post, S, cancelTimers, head, toast } from './core.js';
import { setView } from './cases.js';
import { label } from './browse.js';
import { applySimple, switchTab } from './app.js';
import { renderWelcome } from './welcome.js';
import { PLATE } from './logo.js';
import { still } from './motion.js';
import { PALETTES, FACE_NAMES, coloursNow, setColours } from './colours.js';
import { iconPicker, wireIconPicker } from './icon-style.js';
import { listProfiles, openName, profilesHtml, wireProfiles } from './profiles.js';
import { mountMyEvents } from './myevents.js';
import { startTour } from './tour.js';
import { SIZES, sizeNow, setTextSize } from './textsize.js';
import { openReport } from './report.js';

// ---------- Settings ----------
const SETTING_SECTIONS = [
  ['Practice', 'What the daily queue asks of you.', [['new_per_day', 'New cases learned at once', 'int'], ['daily_goal', 'Daily review goal', 'int']]],
  ['Times', 'Used to rank which case saves you the most time.', [['target_oll', 'OLL target', 'number'], ['target_pll', 'PLL target', 'number'], ['target_f2l', 'F2L pair target', 'number'], ['two_look_oll', 'Two-look OLL time', 'number'], ['two_look_pll', 'Two-look PLL time', 'number'], ['two_look_f2l', 'Unlearned F2L pair time', 'number']]],
  ['Behaviour', 'How the app and the timer act.', [['suggest', 'Suggest what to practise on the Today page', 'bool'], ['hold_to_start', 'Hold Space briefly before the timer arms', 'bool'], ['inspection_calls', 'Call 8 and 12 seconds of the inspection, with a short beep', 'bool'], ['hide_running', 'Hide the time while a solve is running', 'bool'], ['any_key_stop', 'Any key stops the timer (Esc still cancels)', 'bool'], ['simple_mode', 'Simple mode (hides the Learn section and status line)', 'bool']]]];
const UPDATE_FIELD = ['auto_update', 'Install new versions automatically', 'bool'];
const fieldHtml = (cfg, [k, l, t]) => `<div class="field"><label for="set-${k}">${l}</label>${t === 'bool' ? `<input id="set-${k}" type="checkbox" data-k="${k}" ${cfg[k] ? 'checked' : ''}>` : `<input id="set-${k}" data-k="${k}" data-t="${t}" type="number" min="0" step="${t === 'int' ? 1 : 0.1}" value="${cfg[k]}">`}</div>`;
export const section = (title, note, body, id = '') => `<section class="set" ${id ? `id="${id}"` : ''}><header><h2>${title}</h2><p>${note}</p></header><div>${body}</div></section>`;
const triggerRow = t => `<div class="trow" data-id="${esc(t.id || '')}"><input type="color" class="co" value="${t.color}" aria-label="Colour"><input class="nm" value="${esc(t.name)}" placeholder="Name" maxlength="30" aria-label="Name"><input class="mv" value="${esc(t.moves)}" placeholder="R U R' U" aria-label="Moves"><button class="ghost sm" data-remove>Remove</button></div>`;
export async function renderSettings(jump) {
  cancelTimers(); const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Settings')}</div>`;
  const [cfg, who] = await Promise.all([api('/api/settings'), listProfiles()]); if (gen !== S.gen) return; S.settings = cfg;
  const theme = document.documentElement.dataset.theme;
  $('#view').innerHTML = `<div class="page">${head('Settings')}
    ${section('Appearance', 'Theme and how cases are drawn.', `<div class="field">Theme<div class="seg" data-seg="theme">${['dark', 'light'].map(t => `<button data-v="${t}" class="${t === theme ? 'on' : ''}">${label(t)}</button>`).join('')}</div></div>
      <div class="field"><span>Motion<small>Reduced turns every animation into a plain cut</small></span><div class="seg" data-seg="motion">${[['', 'Full'], ['off', 'Reduced']].map(([v, l]) => `<button data-v="${v || 'on'}" class="${(store.getItem('motion') || '') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="field"><span>Text size<small>Makes the whole app smaller or larger</small></span><div class="seg" data-seg="textsize">${SIZES.map(([v, l]) => `<button data-v="${v}" class="${v === sizeNow()[0] ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${['oll', 'pll', 'f2l'].map(st => `<div class="field">${st.toUpperCase()} diagrams<div class="seg" data-seg="${st}">${[['top', 'Top down'], ['3d', '3D']].map(([v, l]) => `<button data-v="${v}" class="${v === S.views[st] ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}
      ${iconPicker()}
      <div class="field"><span>Cube colours<small>Colour-blind friendly keeps all six apart for the common kinds of colour blindness</small></span><div class="seg" data-seg="palette">${Object.entries(PALETTES).map(([k, p]) => `<button data-v="${k}">${p.name}</button>`).join('')}</div></div>
      <div class="field"><span>Or match your own stickers</span><span class="row" id="stickers">${FACE_NAMES.map(([k, n]) => `<input type="color" data-face="${k}" aria-label="${n}" title="${n}">`).join('')}</span></div>`)}
    ${section('My events', 'Which events the side menu shows, and in what order. The others wait under More events and stay in Search.', '<div id="myevents"></div>', 'myevents-set')}
    ${section('Getting started', 'What you know and how you turn.', `<div class="field"><span>Set up again<small>Answer the first questions once more and get a new plan. Times and reviews stay.</small></span><button id="setupagain">Set up again</button></div>
      <div class="field"><span>Show me around<small>A short walk through the places of the app</small></span><button id="tourgo">Show me around</button></div>`)}
    ${SETTING_SECTIONS.map(([t, n, fields]) => section(t, n, fields.map(f => fieldHtml(cfg, f)).join(''))).join('')}
    ${section('Triggers', 'Move groups that are highlighted in every alg, including your own. The longest match wins.', `<div id="trows">${triggers().map(triggerRow).join('')}</div>
      <div class="row" style="margin-top:10px"><button id="tadd">Add trigger</button><button class="primary" id="tsave">Save triggers</button><div class="grow"></div><button class="ghost" id="treset">Restore built-in triggers</button></div><p class="bad" id="terr"></p><div id="ideas"></div>
      <h3>Or paint one from an alg</h3><input id="pfrom" class="mv" style="width:100%" placeholder="Paste or type an alg, for example R U R' U R U2 R'"><div id="spainter"></div>`, 'triggers')}
    ${section('Updates', 'New versions come from the project page on GitHub.', `<div class="field"><span id="upstate">Version <b id="upver"></b><small id="upmsg"></small></span>
      <span class="row"><button id="upcheck">Check for updates</button><button class="primary" id="upgo" hidden></button></span></div>${fieldHtml(cfg, UPDATE_FIELD)}`, 'updates')}
    ${section('Profiles', 'Separate data for each person on this computer. No password.', `<div id="plist">${profilesHtml(who)}</div>`, 'profiles')}
    ${section('Your data', 'Everything is stored on this computer.', `<div class="field"><span>Backup<small>Progress, solves and triggers of the profile ${esc(openName(who))} in one file</small></span><button id="export">Download</button></div>
      <div class="field"><span>Import<small>A backup from this app, or from the v4 trainer, into the profile ${esc(openName(who))}</small></span><button id="import">Choose file</button><input type="file" id="importFile" accept=".json" hidden></div>`)}
    ${section('Feedback', 'Tell the maker of the app what is wrong or missing.', `<div class="field"><span>Report a problem<small>With the latest errors, which you see before you send them</small></span><button id="reportbug">Report a problem</button></div>
      <div class="field"><span>Suggest something<small>An idea, a wish or a missing alg</small></span><button id="reportidea">Write a suggestion</button></div>`, 'feedback')}
    ${section('About', 'Where things come from.', `<div class="plate">${PLATE}<div><h3>Cubing Atlas</h3><p class="muted">Atlas was the Titan who held up the sky. An atlas is also a book of maps, to look things up in and to find your way. This app was called CFOP Coach before.</p></div></div>
      <p>The PLL and F2L algs, and the order they are listed in, come from <a href="https://speedcubedb.com" target="_blank" rel="noopener">SpeedCubeDB</a>. The F2L case finder also has algs from <a href="http://algs.expertcuber.by/" target="_blank" rel="noopener">Expert F2L</a> by Viktor Danilov and from the ZZ sheet by Brant Holbein. Every case links to its page there, where you find more algs, videos and votes. Thank you to the people who run it and to everyone who submits algs.</p>
      <p class="muted">The event icons are from <a href="https://github.com/cubing/icons" target="_blank" rel="noopener">cubing/icons</a>, the set used at competitions (MIT licence).</p>
      <p class="muted">This app is not affiliated with SpeedCubeDB. Every alg is checked again by the app's own cube simulator, so mistakes in what is shown here are ours. Scrambles use Herbert Kociemba's two-phase method. The app is free software under GPL-3.0.</p>`, 'about')}
  </div>`;
  $('#view').onchange = async e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.dataset.t === 'int' ? parseInt(e.target.value) : parseFloat(e.target.value);
    try { S.settings = await put('/api/settings', { [k]: v }); applySimple(); toast('Saved'); } catch (err) { toast(err.message); } };
  $('#view').querySelectorAll('[data-seg]:not(#iconstyles)').forEach(seg => seg.onclick = e => {
    const v = e.target.dataset.v; if (!v) return;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (seg.dataset.seg === 'motion') { const m = v === 'off' ? v : ''; document.documentElement.dataset.motion = m; store.setItem('motion', m); }
    else if (seg.dataset.seg === 'textsize') setTextSize(v);
    else if (seg.dataset.seg === 'palette') { setColours(PALETTES[v].colours); paintColours(); } else if (seg.dataset.seg === 'theme') { document.documentElement.dataset.theme = v; store.setItem('theme', v); } else setView(seg.dataset.seg, v);
  });
  wireIconPicker($('#iconstyles'));
  const paintColours = () => { const now = coloursNow(); document.querySelectorAll('#stickers input').forEach(i => { i.value = now[i.dataset.face]; });
    document.querySelectorAll('[data-seg=palette] button').forEach(b => b.classList.toggle('on', JSON.stringify(PALETTES[b.dataset.v].colours) === JSON.stringify(now))); };
  paintColours();
  mountMyEvents($('#myevents'));
  $('#stickers').oninput = e => { setColours({ ...coloursNow(), [e.target.dataset.face]: e.target.value }); paintColours(); };
  $('#setupagain').onclick = () => renderWelcome(true);
  $('#tourgo').onclick = () => startTour();
  $('#reportbug').onclick = () => openReport('bug');
  $('#reportidea').onclick = () => openReport('idea');
  $('#trows').onclick = e => { if (e.target.dataset.remove !== undefined) e.target.closest('.trow').remove(); };
  $('#tadd').onclick = () => { $('#trows').insertAdjacentHTML('beforeend', triggerRow({ id: '', name: '', moves: '', color: '#8ab4a8' })); $('#trows').lastElementChild.querySelector('.nm').focus(); };
  const saved = (list, msg) => { setTriggers(list); S.focus.clear(); $('#trows').innerHTML = list.map(triggerRow).join(''); $('#terr').textContent = ''; toast(msg); showIdeas(); };
  $('#pfrom').oninput = e => mountPainter($('#spainter'), e.target.value, list => { saved(list, 'Trigger saved'); e.target.value = ''; $('#spainter').innerHTML = ''; });
  $('#tsave').onclick = async () => {
    const list = [...document.querySelectorAll('.trow')].map(r => ({ id: r.dataset.id, name: r.querySelector('.nm').value, moves: r.querySelector('.mv').value, color: r.querySelector('.co').value }));
    try { saved(await put('/api/triggers', list), 'Triggers saved'); } catch (err) { $('#terr').textContent = err.message; }
  };
  $('#treset').onclick = async () => { if (await ask({ title: 'Restore the built-in triggers?', body: 'Your own triggers are replaced.' })) saved(await api('/api/triggers', { method: 'DELETE' }), 'Built-in triggers restored'); };
  const drawIdeas = ideas => {
    const host = $('#ideas'); if (!host) return;
    host.innerHTML = ideas.length ? `<h3>Found in your algs</h3><p class="muted">Groups of moves that keep coming back in the algs you use. Add one if your hands already do it as one motion.</p>${ideas.map(i => `<div class="idea" data-moves="${esc(i.moves)}">
      <span class="alg">${esc(i.moves)}</span><span class="muted">In ${i.cases.length} of your algs: ${i.cases.slice(0, 5).map(k => esc(k.replace(':', ' ').toUpperCase().replace(/^PLL .*/, () => 'PLL ' + k.slice(4)))).join(', ')}${i.cases.length > 5 ? ' and more' : ''}</span>
      <input class="nm" value="${esc(i.name)}" placeholder="Give it a name" maxlength="30" aria-label="Name for ${esc(i.moves)}"><button class="sm" data-idea="add">Add</button><button class="ghost sm" data-idea="no">No thanks</button></div>`).join('')}` : '';
  };
  const showIdeas = () => api('/api/trigger_ideas').then(drawIdeas).catch(() => {});
  $('#ideas').onclick = async e => {
    const b = e.target.closest('[data-idea]'), row = e.target.closest('.idea'); if (!b) return;
    if (b.dataset.idea === 'no') return drawIdeas(await post('/api/trigger_ideas/no', { moves: row.dataset.moves }));
    const name = row.querySelector('.nm').value.trim(); if (!name) return row.querySelector('.nm').focus();
    const used = triggers().map(t => t.color), color = ['#2dd4bf', '#a78bfa', '#f06ba8', '#ef6b6b', '#3cc5d6', '#9bd16b', '#c9a0dc'].find(c => !used.includes(c)) || '#8ab4a8';
    try { saved(await put('/api/triggers', [...triggers(), { id: '', name, moves: row.dataset.moves, color }]), 'Trigger added'); } catch (err) { $('#terr').textContent = err.message; }
  };
  showIdeas();
  wireUpdates();
  wireProfiles($('#plist'), who);
  $('#export').onclick = exportBackup;
  $('#import').onclick = () => $('#importFile').click();
  $('#importFile').onchange = importBackup;
  if (jump) $('#' + jump)?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
}
async function exportBackup() {
  const b = new Blob([JSON.stringify(await api('/api/export'))], { type: 'application/json' }), a = document.createElement('a');
  const who = await listProfiles(), tag = who.profiles.length > 1 ? openName(who).replace(/[^\p{L}\p{N}]+/gu, '-') + '-' : '';
  a.href = URL.createObjectURL(b); a.download = `cubing-atlas-backup-${tag}${new Date().toISOString().slice(0, 10)}.json`; a.click();
}
async function importBackup(e) {
  let said;
  try {
    const j = JSON.parse(await e.target.files[0].text());
    if (j.format === 'cfop-coach-backup') {
      if (!await ask({ title: 'Restore this backup?', body: `It replaces all progress, solves and triggers of the profile ${esc(openName(await listProfiles()))}.` })) return;
      const c = await post('/api/import/backup', j); said = `Restored ${c.case_state} cases and ${c.solves} solves`;
    } else { const r = await post('/api/import/v4', j); said = `Imported ${r.imported} cases${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}`; }
    sessionStorage.setItem('said', said); return location.reload();       // every page keeps some of the old data, so start afresh
  } catch (err) { toast('Import failed: ' + err.message); }
  e.target.value = '';
}

// ---------- updates ----------
const updateCall = path => api('/api/update/' + path, { method: 'POST', headers: { 'x-cfop': '1' } });
const restartApp = () => updateCall('restart').catch(e => toast(e.message));
function updateBar(text, action, run) {
  let bar = $('#updbar');
  if (!bar) { document.body.insertAdjacentHTML('beforeend', '<div id="updbar" role="status"><span></span><button class="primary sm" data-run></button><button class="ghost sm" data-x>Later</button></div>'); bar = $('#updbar'); }
  bar.querySelector('span').textContent = text;
  const go = bar.querySelector('[data-run]'); go.textContent = action; go.hidden = !action; go.onclick = run || null;
  bar.querySelector('[data-x]').onclick = () => bar.remove();
}
async function installUpdate(version) {
  updateBar(`Downloading version ${version}…`, '', null);
  const { ready } = await updateCall('install');
  updateBar(`Version ${ready} is installed.`, 'Restart now', restartApp);
}
/** Stays quiet unless there is something to say. Runs at start-up, every few hours, and when you come back to the window:
 *  the app is often left open for days, and a release published meanwhile has to be noticed. */
let lastCheck = 0, offered = '';
export async function autoUpdate() {
  if (!S.settings || Date.now() - lastCheck < 30 * 60e3) return;   // GitHub allows 60 anonymous requests an hour
  lastCheck = Date.now();
  let info;
  try { info = await api('/api/update/check'); } catch { return; }
  if (!info.newer || info.ready || !info.installable || info.latest === offered) return;
  offered = info.latest;                                   // one offer per version: "Later" means later
  const go = () => installUpdate(info.latest).catch(e => updateBar(e.message, '', null));
  if (S.settings.auto_update) go();
  else updateBar(`Version ${info.latest} is available.`, 'Update', go);
}
setInterval(autoUpdate, 3 * 3600e3);
window.addEventListener('focus', autoUpdate);
function wireUpdates() {
  const msg = $('#upmsg'), go = $('#upgo');
  const waiting = v => { msg.textContent = `Version ${v} is installed and starts next time.`; go.textContent = 'Restart now'; go.hidden = false; go.disabled = false; go.onclick = restartApp; };
  const check = async () => {
    msg.textContent = 'Checking…'; go.hidden = true;
    try {
      const i = await api('/api/update/check'); $('#upver').textContent = i.current;
      if (i.ready) return waiting(i.ready);
      if (!i.newer) { msg.textContent = 'You have the newest version.'; return; }
      msg.textContent = i.installable ? `Version ${i.latest} is available.` : `Version ${i.latest} is available. This copy can't update itself.`;
      if (!i.installable) return;
      go.textContent = 'Install'; go.hidden = false; go.disabled = false;
      go.onclick = async () => { go.disabled = true; msg.textContent = 'Downloading…'; try { waiting((await updateCall('install')).ready); } catch (e) { msg.textContent = e.message; go.disabled = false; } };
    } catch (e) { msg.textContent = e.message; }
  };
  api('/api/version').then(v => { $('#upver').textContent = v.version; });
  $('#upcheck').onclick = check;
}
