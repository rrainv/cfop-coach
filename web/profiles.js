// Profiles: the list in Settings, the line in the side menu, and the notice for a page left over from another profile.
import { $, esc, api, post, put, toast } from './core.js';
import { ask } from './dialog.js';
import { onStaleProfile } from './net.js';

export const listProfiles = () => api('/api/profiles');
export const openName = data => data.profiles.find(p => p.id === data.open).name;

/** The line in the side menu, only when there is more than one profile. */
export function profileLine(data) {
  const line = $('#who'); if (!line) return;
  line.hidden = data.profiles.length < 2;
  line.textContent = line.hidden ? '' : `Profile: ${openName(data)}`;
}

function showStale(why) {
  if (showStale.shown) return; showStale.shown = true;
  const what = why === 'restore' ? 'This profile was restored from a backup' : 'Another profile has been opened';
  document.body.insertAdjacentHTML('beforeend', `<div id="stale" class="offline" role="alert">${what} since this page was loaded. Nothing is saved from here. <button id="stalereload">Reload</button></div>`);
  $('#stalereload').onclick = () => location.reload();
}

function showUnopened({ name, main }) {
  document.body.insertAdjacentHTML('beforeend', `<div id="unopened" class="offline" role="alert">The profile ${esc(name)} could not be opened, so ${esc(main)} is open. <button id="unopenedok">Close</button></div>`);
  $('#unopenedok').onclick = () => $('#unopened').remove();
}

export function initProfiles(openList) {
  onStaleProfile(showStale);
  const line = $('#who'); if (line) line.onclick = openList;
  return listProfiles().then(data => { profileLine(data); if (data.unopened) showUnopened(data.unopened); }).catch(() => {});
}

const count = n => n === null ? 'cannot be read' : `${n} ${n === 1 ? 'solve' : 'solves'}`;
const when = p => p.last ? `last used ${new Date(p.last).toLocaleDateString()}` : 'not used yet';

export function profilesHtml(data) {
  return `${data.profiles.map(p => `<div class="field" data-profile="${esc(p.id)}"><span>${esc(p.name)}<small>${count(p.solves)}, ${p.id === data.open ? 'open now' : when(p)}</small></span>
    <span class="row">${p.id === data.open ? '' : '<button class="sm" data-do="open">Switch</button>'}<button class="ghost sm" data-do="rename">Rename</button>${p.main || p.id === data.open ? '' : '<button class="ghost sm" data-do="delete">Delete</button>'}</span></div>`).join('')}
    <div class="row" style="margin-top:8px"><button data-do="new">New profile</button></div>${data.removed?.length ? `<details class="gone"><summary>Deleted profiles</summary>
    ${data.removed.map(p => `<div class="field" data-gone="${esc(p.key)}"><span>${esc(p.name)}<small>${p.when ? `deleted ${new Date(p.when).toLocaleDateString()}` : 'deleted'}</small></span><button class="ghost sm" data-do="back">Bring back</button></div>`).join('')}</details>` : ''}`;
}

const switchTo = async (id, name) => {
  await api(`/api/profiles/${encodeURIComponent(id)}/open`, { method: 'POST', headers: { 'x-cfop': '1' } });
  sessionStorage.setItem('said', `Switched to ${name}`); location.reload();       // every page keeps some of the old data, so start afresh
};

export function wireProfiles(host, data) {
  const draw = next => { data = next; host.innerHTML = profilesHtml(data); profileLine(data); };
  host.onclick = async e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const p = data.profiles.find(x => x.id === b.closest('[data-profile]')?.dataset.profile), act = b.dataset.do;
    try {
      if (act === 'new') {
        const name = await ask({ title: 'Name of the new profile', input: '', actions: [{ label: 'Create and switch', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
        if (name) await switchTo((await post('/api/profiles', { name })).id, name);
      } else if (act === 'back') { draw(await post(`/api/profiles/removed/${encodeURIComponent(b.closest('[data-gone]').dataset.gone)}`, {})); toast('The profile is back');
      } else if (act === 'open') await switchTo(p.id, p.name);
      else if (act === 'rename') {
        const name = await ask({ title: `New name for ${p.name}`, input: p.name });
        if (name) draw(await put(`/api/profiles/${encodeURIComponent(p.id)}`, { name }));
      } else if (await ask({ title: `Delete the profile ${p.name}?`,
        body: `<p>Lost from the app: ${p.solves === null ? 'its solves' : esc(count(p.solves))}, its progress and reviews, its own algs and words, its plan and its settings.</p><p>Nothing is erased. You can bring the profile back from the list under Deleted profiles.</p>`,
        actions: [{ label: 'Delete', value: true }, { label: 'Keep it', value: null }] })) {
        draw(await api(`/api/profiles/${encodeURIComponent(p.id)}`, { method: 'DELETE' })); toast('Deleted');
      }
    } catch (err) { toast(err.message); }
  };
}
