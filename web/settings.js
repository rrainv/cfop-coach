// Settings, backups and updates.
import { store } from './store.js';
import { setTriggers, triggers } from './triggers.js';
import { mountPainter } from './painter.js';
import { ask } from './dialog.js';
import { $, esc, api, put, post, S, cancelTimers, head, toast } from './core.js';
import { setView } from './cases.js';
import { label } from './browse.js';
import { applySimple, switchTab } from './app.js';

// ---------- Settings ----------
const SETTING_SECTIONS = [
  ['Practice', 'What the daily queue asks of you.', [['new_per_day', 'New cases learned at once', 'int'], ['daily_goal', 'Daily review goal', 'int']]],
  ['Times', 'Used to rank which case saves you the most time.', [['target_oll', 'OLL target', 'number'], ['target_pll', 'PLL target', 'number'], ['target_f2l', 'F2L pair target', 'number'], ['two_look_oll', 'Two-look OLL time', 'number'], ['two_look_pll', 'Two-look PLL time', 'number'], ['two_look_f2l', 'Unlearned F2L pair time', 'number']]],
  ['Behaviour', 'How the app and the timer act.', [['hold_to_start', 'Hold Space briefly before the timer arms', 'bool'], ['simple_mode', 'Simple mode (hides the Learn section and status line)', 'bool']]]];
const UPDATE_FIELD = ['auto_update', 'Install new versions automatically', 'bool'];
const fieldHtml = (cfg, [k, l, t]) => `<div class="field"><label for="set-${k}">${l}</label>${t === 'bool' ? `<input id="set-${k}" type="checkbox" data-k="${k}" ${cfg[k] ? 'checked' : ''}>` : `<input id="set-${k}" data-k="${k}" data-t="${t}" type="number" min="0" step="${t === 'int' ? 1 : 0.1}" value="${cfg[k]}">`}</div>`;
export const section = (title, note, body, id = '') => `<section class="set" ${id ? `id="${id}"` : ''}><header><h2>${title}</h2><p>${note}</p></header><div>${body}</div></section>`;
const triggerRow = t => `<div class="trow" data-id="${esc(t.id || '')}"><input type="color" class="co" value="${t.color}" aria-label="Colour"><input class="nm" value="${esc(t.name)}" placeholder="Name" maxlength="30" aria-label="Name"><input class="mv" value="${esc(t.moves)}" placeholder="R U R' U" aria-label="Moves"><button class="ghost sm" data-remove>Remove</button></div>`;
export async function renderSettings(jump) {
  cancelTimers(); const gen = S.gen; $('#view').innerHTML = `<div class="page">${head('Settings')}</div>`;
  const cfg = await api('/api/settings'); if (gen !== S.gen) return; S.settings = cfg;
  const theme = document.documentElement.dataset.theme;
  $('#view').innerHTML = `<div class="page">${head('Settings')}
    ${section('Appearance', 'Theme and how cases are drawn.', `<div class="field">Theme<div class="seg" data-seg="theme">${['dark', 'light'].map(t => `<button data-v="${t}" class="${t === theme ? 'on' : ''}">${label(t)}</button>`).join('')}</div></div>
      ${['oll', 'pll', 'f2l'].map(st => `<div class="field">${st.toUpperCase()} diagrams<div class="seg" data-seg="${st}">${[['top', 'Top down'], ['3d', '3D']].map(([v, l]) => `<button data-v="${v}" class="${v === S.views[st] ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}`)}
    ${SETTING_SECTIONS.map(([t, n, fields]) => section(t, n, fields.map(f => fieldHtml(cfg, f)).join(''))).join('')}
    ${section('Triggers', 'Move groups that are highlighted in every alg, including your own. The longest match wins.', `<div id="trows">${triggers().map(triggerRow).join('')}</div>
      <div class="row" style="margin-top:10px"><button id="tadd">Add trigger</button><button class="primary" id="tsave">Save triggers</button><div class="grow"></div><button class="ghost" id="treset">Restore built-in triggers</button></div><p class="bad" id="terr"></p>
      <h3>Or paint one from an alg</h3><input id="pfrom" class="mv" style="width:100%" placeholder="Paste or type an alg, for example R U R' U R U2 R'"><div id="spainter"></div>`, 'triggers')}
    ${section('Updates', 'New versions come from your GitHub releases.', `<div class="field"><span id="upstate">Version <b id="upver"></b><small id="upmsg"></small></span>
      <span class="row"><button id="upcheck">Check for updates</button><button class="primary" id="upgo" hidden></button></span></div>${fieldHtml(cfg, UPDATE_FIELD)}`, 'updates')}
    ${section('Your data', 'Everything is stored on this computer.', `<div class="field"><span>Backup<small>Progress, solves and triggers in one file</small></span><button id="export">Download</button></div>
      <div class="field"><span>Import<small>A backup from this app, or from the v4 trainer</small></span><button id="import">Choose file</button><input type="file" id="importFile" accept=".json" hidden></div>`)}
  </div>`;
  $('#view').onchange = async e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.dataset.t === 'int' ? parseInt(e.target.value) : parseFloat(e.target.value);
    try { S.settings = await put('/api/settings', { [k]: v }); applySimple(); toast('Saved'); } catch (err) { toast(err.message); } };
  $('#view').querySelectorAll('[data-seg]').forEach(seg => seg.onclick = e => {
    const v = e.target.dataset.v; if (!v) return;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (seg.dataset.seg === 'theme') { document.documentElement.dataset.theme = v; store.setItem('theme', v); } else setView(seg.dataset.seg, v);
  });
  $('#trows').onclick = e => { if (e.target.dataset.remove !== undefined) e.target.closest('.trow').remove(); };
  $('#tadd').onclick = () => { $('#trows').insertAdjacentHTML('beforeend', triggerRow({ id: '', name: '', moves: '', color: '#8ab4a8' })); $('#trows').lastElementChild.querySelector('.nm').focus(); };
  const saved = (list, msg) => { setTriggers(list); S.focus.clear(); $('#trows').innerHTML = list.map(triggerRow).join(''); $('#terr').textContent = ''; toast(msg); };
  $('#pfrom').oninput = e => mountPainter($('#spainter'), e.target.value, list => { saved(list, 'Trigger saved'); e.target.value = ''; $('#spainter').innerHTML = ''; });
  $('#tsave').onclick = async () => {
    const list = [...document.querySelectorAll('.trow')].map(r => ({ id: r.dataset.id, name: r.querySelector('.nm').value, moves: r.querySelector('.mv').value, color: r.querySelector('.co').value }));
    try { saved(await put('/api/triggers', list), 'Triggers saved'); } catch (err) { $('#terr').textContent = err.message; }
  };
  $('#treset').onclick = async () => { if (await ask({ title: 'Restore the built-in triggers?', body: 'Your own triggers are replaced.' })) saved(await api('/api/triggers', { method: 'DELETE' }), 'Built-in triggers restored'); };
  wireUpdates();
  $('#export').onclick = exportBackup;
  $('#import').onclick = () => $('#importFile').click();
  $('#importFile').onchange = importBackup;
  if (jump) $('#' + jump)?.scrollIntoView({ behavior: 'smooth' });
}
async function exportBackup() {
  const b = new Blob([JSON.stringify(await api('/api/export'))], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = `cfop-coach-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
}
async function importBackup(e) {
  try {
    const j = JSON.parse(await e.target.files[0].text());
    if (j.format === 'cfop-coach-backup') {
      if (!await ask({ title: 'Restore this backup?', body: 'It replaces all current progress, solves and triggers.' })) return;
      const c = await post('/api/import/backup', j); toast(`Restored ${c.case_state} cases and ${c.solves} solves`);
    } else { const r = await post('/api/import/v4', j); toast(`Imported ${r.imported} cases${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}`); }
    [S.user, S.settings] = await Promise.all([api('/api/state'), api('/api/settings')]); setTriggers(await api('/api/triggers')); applySimple(); switchTab('oll');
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
