// The trash of the page with all solves: what you deleted, to take back or to delete for good.
import { $, S, api, post, esc, toast } from './core.js';
import { ask } from './dialog.js';
import { EVENTS, solves, solveText } from './solve-list.js';
import { single } from './clock-text.js';

const NO_TIME = ['fmc', 'mbld'];                               // kept as solves, but their result is not a time
const NAMES = { ...EVENTS, fmc: 'Fewest moves', mbld: 'Multi-blind' };

/** Draws the trash in `host`. `when` writes a date, `back` returns to the solves. */
export async function drawTrash(host, when, back) {
  const gen = S.gen, r = await api('/api/solve-list/trash'); if (gen !== S.gen) return;
  const rest = r.total - r.rows.length;
  host.innerHTML = `<div class="row"><button data-t="back">Back to all solves</button><div class="grow"></div>${r.total ? '<button data-t="all">Restore all</button><button class="danger" data-t="empty">Empty the trash</button>' : ''}</div>
    <h3>Trash</h3><p class="muted">Solves you deleted, from every event and session. They stay here until you empty the trash.</p>
    ${r.rows.length ? `<div class="scrollx"><table class="table"><tr><th>Time</th><th>Event</th><th>Session</th><th>Solved</th><th>Deleted</th><th></th></tr>${r.rows.map(x => `<tr><td class="alg" title="${esc(x.scramble || '')}">${NO_TIME.includes(x.event) ? '-' : solveText(x, single)}</td><td>${esc(NAMES[x.event] || x.event)}</td><td>${esc(x.session)}</td>
      <td class="muted">${esc(when(x.ts))}</td><td class="muted">${esc(when(x.deleted))}</td><td><button class="sm" data-t="one" data-id="${x.id}">Restore</button></td></tr>`).join('')}</table></div>${rest ? `<p class="muted">And ${rest} older. Restore all brings those back too.</p>` : ''}` : '<div class="empty">The trash is empty.</div>'}`;
  host.onclick = async e => {
    const b = e.target.closest('[data-t]'); if (!b) return; e.stopPropagation();
    const what = b.dataset.t; if (what === 'back') return back();
    if (what === 'empty' && !await ask({ title: 'Empty the trash?', body: `${solves(r.total)} deleted for good. This cannot be undone.`, actions: [{ label: 'Empty the trash', value: true, kind: 'danger' }, { label: 'Keep', value: null }] })) return;
    b.disabled = true;
    try {
      if (what === 'empty') await post('/api/solve-list/trash/empty', { all: true });
      else { const { restored } = await post('/api/solve-list/trash/restore', what === 'one' ? { ids: [+b.dataset.id] } : { all: true }); toast(`${solves(restored)} restored`); }
    } catch (err) { toast(err.message); }
    if (gen === S.gen) drawTrash(host, when, back);
  };
}
