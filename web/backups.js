// "Your data" in Settings: automatic backups, taking your data with you, and the factory reset.
import { $, esc, api, post, put, toast } from './core.js';
import { ask } from './dialog.js';
import { openName, listProfiles } from './profiles.js';

const FEW = 3, OWN = { headers: { 'x-cfop': '1', 'content-type': 'application/json' } };
const size = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} kB` : `${(n / 1e6).toFixed(1)} MB`;
const when = iso => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const startAgain = said => { sessionStorage.setItem('said', said); location.reload(); };      // every page keeps some of the old data

export const dataHtml = name => `<h3 class="first">Backups</h3><div id="backups"><p class="muted">Looking for backups…</p></div>
  <h3>Take your data with you</h3>
  <div class="field"><span>Backup file<small>Progress, solves and triggers of the profile ${esc(name)} in one file</small></span><button id="export">Download</button></div>
  <div class="field"><span>Import<small>A backup from this app, or from the v4 trainer, into the profile ${esc(name)}</small></span><button id="import">Choose file</button><input type="file" id="importFile" accept=".json" hidden></div>
  <h3>Start over</h3>
  <div class="field"><span>Reset to factory settings<small>Deletes the data of every profile and all settings. The app starts as if it were new.</small></span><button id="factory" class="danger">Reset the app</button></div>`;

/** Asks for a folder: with the window of Windows in the app, by its path in a browser. */
async function askFolder(now) {
  const pick = window.pywebview?.api?.pick_folder;
  if (pick) return pick(now);
  return ask({ title: 'Folder for a second copy', body: 'The full path of a folder that exists, for example one in OneDrive or Google Drive.', input: now });
}
function mountBackups(host) {
  let all = false;
  const draw = d => {
    if (!host.isConnected) return;
    const list = all ? d.backups : d.backups.slice(0, FEW), rest = d.backups.length - list.length;
    host.innerHTML = `<p class="muted">The app writes one a day while it is open, when something has changed, and keeps those of the last ten days. They are in <code>${esc(d.folder)}</code>.</p>
      ${d.problem ? `<p class="bad" role="alert">${esc(d.problem)}</p>` : ''}
      ${list.map(b => `<div class="field"><span>${esc(when(b.when))}<small>${b.solves === null ? 'cannot be read' : `${b.solves} ${b.solves === 1 ? 'solve' : 'solves'}`}, ${size(b.size)}</small></span><button class="sm" data-restore="${esc(b.name)}">Restore</button></div>`).join('') || '<p>No backup has been made yet.</p>'}
      <div class="row">${rest > 0 ? `<button class="ghost" data-older>Show ${rest} older</button>` : ''}<button data-now>Back up now</button></div>
      <div class="field"><span>Second copy<small>${d.second ? esc(d.second) : 'Choose a folder in OneDrive, Google Drive or Dropbox, and every backup is put there too. That way it survives a broken computer.'}</small></span>
        <span class="row">${d.second ? '<button class="ghost sm" data-nofolder>Stop</button>' : ''}<button data-folder>${d.second ? 'Change' : 'Choose folder'}</button></span></div>`;
    host.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      try {
        if ('older' in b.dataset) { all = true; draw(d); }
        else if ('now' in b.dataset) { b.disabled = true; draw(await api('/api/backups', { method: 'POST', ...OWN })); toast('Backed up'); }
        else if ('nofolder' in b.dataset) draw(await api('/api/backups/folder', { method: 'PUT', ...OWN, body: JSON.stringify({ path: '' }) }));
        else if ('folder' in b.dataset) { const path = await askFolder(d.second); if (path) draw(await api('/api/backups/folder', { method: 'PUT', ...OWN, body: JSON.stringify({ path }) })); }
        else if (b.dataset.restore) {
          const one = d.backups.find(x => x.name === b.dataset.restore);
          if (!await ask({ title: 'Go back to this backup?', body: `Everything in this profile becomes as it was on ${esc(when(one.when))}. What you have now is backed up first, so you can come back to it.`, actions: [{ label: 'Restore', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] })) return;
          await api(`/api/backups/${encodeURIComponent(one.name)}/restore`, { method: 'POST', ...OWN }); startAgain('Restored');
        }
      } catch (err) { b.disabled = false; toast(err.message); }
    };
  };
  api('/api/backups').then(draw).catch(e => { if (host.isConnected) host.innerHTML = `<p class="bad">${esc(e.message)}</p>`; });
}

const tell = (title, text) => ask({ title, body: `<p>${esc(text)}</p>`, actions: [{ label: 'OK', value: true, kind: 'primary' }] });
const PHRASE = 'DELETE EVERYTHING';
async function factoryReset() {
  const said = await ask({ title: 'Reset the app to factory settings?', danger: true, phrase: PHRASE, check: ['Keep a copy of the old data in the app folder', true],
    body: '<p>This deletes, for every profile on this computer: all solves and sessions, progress, reviews and study plans, your own algs, words and triggers, and all settings.</p><p>With the box below ticked, a copy stays in the app folder. Without it, the backups there are deleted too, and nothing can be brought back.</p>',
    actions: [{ label: 'Reset the app', value: true, kind: 'danger' }, { label: 'Cancel', value: null }] });
  if (!said) return;
  try {
    const r = await api('/api/reset', { method: 'POST', ...OWN, body: JSON.stringify({ phrase: PHRASE, keep: said.checked }) });
    if (r.kept || r.elsewhere) await tell('The app is new again', r.kept ? `Your old data is in ${r.kept}` : `The copies in ${r.elsewhere} are still there. Delete them yourself if you want them gone.`);
    startAgain('The app is new again');
  } catch (err) { await tell('The reset did not go through', err.message); location.reload(); }      // some of it may be gone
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
      if (!await ask({ title: 'Restore this backup?', body: `It replaces all progress, solves and triggers of the profile ${esc(openName(await listProfiles()))}. What you have now is backed up first.` })) return;
      const c = await post('/api/import/backup', j); said = `Restored ${c.case_state} cases and ${c.solves} solves`;
    } else { const r = await post('/api/import/v4', j); said = `Imported ${r.imported} cases${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}`; }
    return startAgain(said);
  } catch (err) { toast('Import failed: ' + err.message); }
  e.target.value = '';
}
export function wireData() {
  mountBackups($('#backups'));
  $('#export').onclick = () => exportBackup().catch(e => toast(e.message));
  $('#import').onclick = () => $('#importFile').click();
  $('#importFile').onchange = importBackup;
  $('#factory').onclick = factoryReset;
}
