// Your letter-pair images: every pair from AA to ZZ, typed by you or imported from a CSV file.
import { appear } from './motion.js';
import { $, esc, api, put, post, S } from './core.js';
import { download } from './download.js';

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Offers the words of CoLPI for the pairs you have no word for, or says that they are in use. `changed` hears when they came or went. */
export async function mountColpi(el, changed, quiet = false) {
  const have = Object.keys(await api('/api/bld/defaults')).length; if (!el?.isConnected || (quiet && have)) return;
  if (!have && Object.keys(await api('/api/bld/words')).length > 600) return;                          // your own list is there already
  if (!el.isConnected) return;
  const again = () => { changed?.(); return mountColpi(el, changed, quiet); };
  el.innerHTML = have ? `<details class="wgiven"><summary class="muted">${have} words come from CoLPI. A word of your own always comes first.</summary><p class="row"><button class="sm" data-get>Fetch them again</button><label><input type="checkbox" data-all> Also the crude ones</label><button class="ghost sm" data-drop>Take them out</button></p><p class="bad" data-err></p></details>`
    : `<section class="gstep upnext"><div><h2>A word for every pair, to begin with</h2><p>CoLPI is a list of words cubers voted for, collected by Roman Strakhov. The app fetches it once from bestsiteever.net. After that you change any pair you like, one by one.</p><p><label><input type="checkbox" data-all> Also the crude ones</label></p><p class="bad" data-err></p></div><button class="primary" data-get>Fetch the words</button></section>`;
  const q = s => el.querySelector(s);
  q('[data-get]').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { await post('/api/bld/defaults', { all: q('[data-all]').checked }); if (el.isConnected) { el.innerHTML = ''; again(); } } catch (err) { if (el.isConnected) { b.disabled = false; q('[data-err]').textContent = err.message; } } };
  if (q('[data-drop]')) q('[data-drop]').onclick = async () => { await api('/api/bld/defaults', { method: 'DELETE' }); again(); };
}
export async function bldWords() {
  const body = $('#pairsbody'), gen = S.gen;
  const words = await api('/api/bld/words'); let given = await api('/api/bld/defaults');
  if (gen !== S.gen || !body.isConnected) return;
  let pick = 'AA';
  const count = () => { const mine = Object.keys(words).length, all = new Set([...Object.keys(words), ...Object.keys(given)]).size; return all > mine ? `${all} of ${AZ.length ** 2} pairs have a word, ${mine} of them your own` : `${mine} of ${AZ.length ** 2} pairs have a word`; };
  body.innerHTML = `<div id="wcolpi"></div><div class="row" style="justify-content:space-between"><span class="muted" id="wcount">${count()}</span>
      <div class="row"><label><input type="checkbox" id="wreplace"> Replace my words on import</label><button id="wimport">Import a list</button><button id="wexport">Export CSV</button></div></div>
    <input type="file" id="wfile" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden><div id="wmsg" class="muted" aria-live="polite"></div>
    <div class="panel wedit"><b class="pairc" id="wpair"></b><input id="wword" maxlength="120" placeholder="your word or image" autocomplete="off" aria-label="Word for this pair">
      <span class="muted">Enter saves and moves to the next pair.</span><a class="muted" id="wlook" target="_blank" rel="noopener">See ideas on CoLPI ↗</a><div id="wideas" class="row"></div></div>
    <div class="wgrid"><table><tr><th></th>${[...AZ].map(c => `<th>${c}</th>`).join('')}</tr>${[...AZ].map(a => `<tr><th>${a}</th>${[...AZ].map(b => `<td><button data-p="${a + b}" title="${a + b}">${a + b}</button></td>`).join('')}</tr>`).join('')}</table></div>`;
  const cell = p => body.querySelector(`[data-p="${p}"]`);
  const paint = p => { const b = cell(p); b.classList.toggle('has', !!words[p]); b.classList.toggle('given', !words[p] && !!given[p]); b.title = words[p] || given[p] ? `${p}: ${words[p] || given[p]}` : p; };
  const open = (p, focus) => {
    cell(pick)?.classList.remove('on'); pick = p; cell(p).classList.add('on');
    $('#wpair').textContent = p; $('#wword').value = words[p] || ''; $('#wword').placeholder = given[p] || 'your word or image';
    $('#wlook').href = 'https://bestsiteever.net/colpi/?lp=' + p;
    if (focus) { $('#wword').focus(); $('#wword').select(); }
    ideas(p);
  };
  const ideas = async p => {
    const list = await api('/api/bld/ideas/' + p);
    if (p !== pick || !body.isConnected) return;
    $('#wideas').innerHTML = list.map(x => `<button class="sm" data-idea="${esc(x)}">${esc(x)}</button>`).join('');
  };
  const save = async () => {
    const p = pick, word = $('#wword').value.trim();
    if (word === (words[p] || '')) return;
    await put('/api/bld/word/' + p, { word });
    if (word) words[p] = word; else delete words[p];
    if (body.isConnected) { paint(p); $('#wcount').textContent = count(); }
  };
  AZ.split('').forEach(a => AZ.split('').forEach(b => paint(a + b)));
  open('AA');
  mountColpi($('#wcolpi'), async () => { given = await api('/api/bld/defaults'); if (!body.isConnected) return; AZ.split('').forEach(a => AZ.split('').forEach(b => paint(a + b))); $('#wcount').textContent = count(); open(pick); });
  $('#wideas').onclick = e => { const x = e.target.dataset.idea; if (x) { $('#wword').value = x; save(); } };
  body.querySelector('.wgrid').onclick = e => { const p = e.target.dataset.p; if (p) open(p, true); };
  $('#wword').onchange = save;
  $('#wword').onkeydown = async e => {
    if (e.key !== 'Enter') return;
    await save();
    const i = AZ.indexOf(pick[0]) * 26 + AZ.indexOf(pick[1]) + 1;
    if (i < 676) open(AZ[Math.floor(i / 26)] + AZ[i % 26], true);
  };
  $('#wimport').onclick = () => $('#wfile').click();
  $('#wexport').onclick = async () => {
    try { await save(); await download('/api/bld/words.csv'); $('#wmsg').textContent = 'Saved to your downloads'; }
    catch (err) { $('#wmsg').textContent = 'Not saved: ' + err.message; }
  };
  $('#wfile').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const r = await post('/api/bld/words/import', { text: await file.text(), replace: $('#wreplace').checked });
      Object.assign(words, await api('/api/bld/words'));
      AZ.split('').forEach(a => AZ.split('').forEach(b => paint(a + b)));
      $('#wcount').textContent = count(); open(pick);
      $('#wmsg').textContent = `Added ${r.added}, kept ${r.kept} you already had, skipped ${r.skipped} rows that were not a pair and a word.`;
    } catch (err) { $('#wmsg').textContent = '✗ ' + err.message; }
    e.target.value = '';
  };
  appear(body);
}
