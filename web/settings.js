// Settings: a list of tabs at the left and the open one beside it. Only the open tab is built.
import { tryVoice, wakeVoice } from './calls.js';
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
import { enter } from './motion.js';
import { setOffers } from './atlas-prefs.js';
import { PALETTES, FACE_NAMES, coloursNow, setColours, setScheme } from './colours.js';
import { SCHEMES, schemeOf } from './schemes.js';
import { leftHtml, wireLeft } from './left-hand.js';
import { LANGS, langNow, setLang, t } from './lang.js';
import { themeHtml, wireTheme } from './theme.js';
import { iconPicker, wireIconPicker } from './icon-style.js';
import { supportHtml } from './support.js';
import { listProfiles, openName, profilesHtml, wireProfiles } from './profiles.js';
import { mountMyEvents } from './myevents.js';
import { startTour } from './tour.js';
import { SIZES, sizeNow, setTextSize } from './textsize.js';
import { openReport } from './report.js';
import { WAYS } from './lesson-depth.js';
import { dataHtml, wireData } from './backups.js';
import { keysHtml, wireKeys } from './keys-page.js';
import { SETTINGS, prepare, search } from './search-index.js';

// ---------- the tabs ----------
const PRACTICE = [['new_per_day', 'New cases learned at once', 'int'], ['daily_goal', 'Daily review goal', 'int'], ['suggest', 'Suggest what to practise on the Today page', 'bool'], ['simple_mode', 'Simple mode (hides the Learn section and status line)', 'bool']];
const TIMES = [['target_f2l', 'F2L pair target', 'number'], ['target_oll', 'OLL target', 'number'], ['target_pll', 'PLL target', 'number'], ['two_look_f2l', 'Unlearned F2L pair time', 'number'], ['two_look_oll', 'Two-look OLL time', 'number'], ['two_look_pll', 'Two-look PLL time', 'number']];
const TIMER = [['hold_ms', 'How long you hold Space before the clock is ready', [[0, 'No wait'], [300, '0.3 seconds'], [550, '0.55 seconds'], [1000, '1 second']]],
  ['running_clock', 'What the clock shows while a solve is running', [['tenths', 'Tenths'], ['hundredths', 'Hundredths'], ['seconds', 'Whole seconds'], ['inspection', 'Only the inspection'], ['nothing', 'Nothing']]],
  ['time_digits', 'Decimals of a time. Times are saved to the thousandth either way', [[3, 'Thousandths'], [2, 'Hundredths']]],
  ['scramble_size', 'Size of the scramble', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['largest', 'Very large']]],
  ['inspection_calls', 'Call 8 and 12 seconds of the inspection', 'bool'],
  ['call_sound', 'How the inspection is called, here and in a competition round', [['beep', 'A short beep'], ['voice', 'A voice, in English as at competitions']]], ['any_key_stop', 'Any key stops the timer (Esc still cancels)', 'bool']];
const UPDATE_FIELD = ['auto_update', 'Install new versions automatically', 'bool'];
const fieldHtml = (cfg, [k, l, t]) => `<div class="field"><label for="set-${k}">${l}</label>${Array.isArray(t) ? `<select id="set-${k}" data-k="${k}" data-t="${typeof t[0][0] === 'number' ? 'int' : 'text'}">${t.map(([v, name]) => `<option value="${v}" ${cfg[k] === v ? 'selected' : ''}>${name}</option>`).join('')}</select>` : t === 'bool' ? `<input id="set-${k}" type="checkbox" data-k="${k}" ${cfg[k] ? 'checked' : ''}>` : `<input id="set-${k}" data-k="${k}" data-t="${t}" type="number" min="0" step="${t === 'int' ? 1 : 0.1}" value="${cfg[k]}">`}</div>`;
const triggerRow = t => `<div class="trow" data-id="${esc(t.id || '')}"><input type="color" class="co" value="${t.color}" aria-label="Colour"><input class="nm" value="${esc(t.name)}" placeholder="Name" maxlength="30" aria-label="Name"><input class="mv" value="${esc(t.moves)}" placeholder="R U R' U" aria-label="Moves"><button class="ghost sm" data-remove>Remove</button></div>`;
const fieldsHtml = list => list.map(f => fieldHtml(S.settings, f)).join('');
const seg2 = (key, options) => options.map(([v, l]) => `<button data-v="${v}" class="${(store.getItem(key) || '') === v ? 'on' : ''}">${l}</button>`).join('');
/** One tab: its name, a line about it, what it shows, and what to do once that is on the page. */
const TABS = {
  atlas: ['Atlas', 'The teacher who guides you through the app.', () => `
      <div class="field"><span>Atlas<small>With the figure, or only what he says</small></span><div class="seg" data-atlas-set="atlasShow">${seg2('atlasShow', [['', 'Show him'], ['words', 'Words only']])}</div></div>
      <div class="field"><span>His words<small>All at once, or one after the other</small></span><div class="seg" data-atlas-set="atlasPace">${seg2('atlasPace', [['', 'At once'], ['words', 'Word by word']])}</div></div>
      <div class="field"><span>Offer his help<small>On pages that are new to you, once each time the app starts. He stops after you pass him over twice</small></span><div class="seg" data-atlas-set="atlasOffers">${seg2('atlasOffers', [['', 'On'], ['off', 'Off']])}</div></div>
      <div class="field"><span>All guides<small>Start any of them, also one you have finished</small></span><button id="atlasguides">Open the list</button></div>`, () => {
    $('#atlasguides').onclick = () => switchTab('lessons', 'atlas');
    $('#setpanel').querySelectorAll('[data-atlas-set]').forEach(seg => seg.onclick = e => {
      const v = e.target.dataset.v, key = seg.dataset.atlasSet; if (v === undefined) return;
      if (key === 'atlasOffers') setOffers(v !== 'off'); else v ? store.setItem(key, v) : store.removeItem(key);
      seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target));
    });
  }],
  look: ['Appearance', 'Theme, size and how cases are drawn.', () => { return `${langHtml()}${themeHtml()}
      <div class="field"><span>Motion<small>Reduced turns every animation into a plain cut</small></span><div class="seg" data-seg="motion">${[['', 'Full'], ['off', 'Reduced']].map(([v, l]) => `<button data-v="${v || 'on'}" class="${(store.getItem('motion') || '') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="field"><span>Text size<small>Makes the whole app smaller or larger</small></span><div class="seg" data-seg="textsize">${SIZES.map(([v, l]) => `<button data-v="${v}" class="${v === sizeNow()[0] ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${['f2l', 'oll', 'pll'].map(st => `<div class="field">${st.toUpperCase()} diagrams<div class="seg" data-seg="${st}">${[['top', 'Top down'], ['3d', '3D']].map(([v, l]) => `<button data-v="${v}" class="${v === S.views[st] ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}
      ${iconPicker()}
      <div class="field"><span>Cube colours<small>Colour-blind friendly keeps all six apart for the common kinds of colour blindness</small></span><div class="seg" data-seg="palette">${Object.entries(PALETTES).map(([k, p]) => `<button data-v="${k}">${p.name}</button>`).join('')}</div></div>
      <div class="field"><span>Or match your own stickers</span><span class="row" id="stickers">${FACE_NAMES.map(([k, n]) => `<button type="button" class="swatch" data-face="${k}" aria-label="${n}" title="${n}"></button>`).join('')}</span></div>
      <h3>Other puzzles</h3><p class="muted">Some are sold with another colour on one side. The pictures, the clues and the lessons follow what you choose.</p>
      ${Object.entries(SCHEMES).map(([ev, s]) => `<div class="field">${s.label}<div class="seg" data-seg="${ev}-scheme">${Object.keys(s.of).map(c => `<button data-v="${c}" class="${c === schemeOf(ev) ? 'on' : ''}">${label(c)}</button>`).join('')}</div></div>`).join('')}`; }, wireLook],
  events: ['My events', 'Which events the menu shows, and in what order. The others wait under More events and stay in Search.', () => '<div id="myevents"></div>', () => mountMyEvents($('#myevents'))],
  practice: ['Practice', 'What the daily queue asks of you.', () => `${fieldsHtml(PRACTICE)}
      <div class="field"><span>How much a lesson tells you<small>By your level: what lies behind you opens in short. In the lesson you can change it at any time. For the 3x3, blindfolded and multi-blind</small></span><div class="seg" id="lessondepth">${seg2('lessonDepth', [['', 'By your level'], ...WAYS])}</div></div><h3>Times</h3><p class="muted">In seconds. Used to rank which case saves you the most time.</p>${fieldsHtml(TIMES)}${leftHtml()}`, () => {
    wireLeft($('#setpanel'));
    $('#lessondepth').onclick = e => { const v = e.target.dataset.v; if (v === undefined) return; v ? store.setItem('lessonDepth', v) : store.removeItem('lessonDepth'); $('#lessondepth').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target)); };
  }],
  timer: ['Timer', 'How the timer starts, stops and counts.', () => fieldsHtml(TIMER)],
  keys: ['Keys', 'Choose your own keys. Click a key, then press the one you want.', keysHtml, () => wireKeys($('#setpanel'))],
  triggers: ['Triggers', 'Move groups that are highlighted in every alg, including your own. The longest match wins.', () => `<div id="trows">${triggers().map(triggerRow).join('')}</div>
      <div class="row" style="margin-top:10px"><button id="tadd">Add trigger</button><button class="primary" id="tsave">Save triggers</button><div class="grow"></div><button class="ghost" id="treset">Restore built-in triggers</button></div><p class="bad" id="terr"></p><div id="ideas"></div><div id="trigmore"></div>
      <h3>Or paint one from an alg</h3><input id="pfrom" class="mv" style="width:100%" placeholder="Paste or type an alg, for example R U R' U R U2 R'"><div id="spainter"></div>`, wireTriggers],
  profiles: ['Profiles', 'Separate data for each person on this computer. No password.', who => `<div id="plist">${profilesHtml(who)}</div>`, who => wireProfiles($('#plist'), who)],
  data: ['Your data', 'Everything is stored on this computer.', who => dataHtml(openName(who)), wireData],
  updates: ['Updates', 'New versions come from the project page on GitHub.', () => `<div class="field"><span id="upstate">Version <b id="upver"></b><small id="upmsg"></small></span>
      <span class="row"><button class="ghost" id="upnews">What is new</button><button id="upcheck">Check for updates</button><button class="primary" id="upgo" hidden></button></span></div>${fieldHtml(S.settings, UPDATE_FIELD)}`, wireUpdates],
  help: ['Help', 'Find your way, start again, or write to the maker of the app.', () => `<div class="field"><span>Show me around<small>A short walk through the places of the app</small></span><button id="tourgo">Show me around</button></div>
      <div class="field"><span>What can it do?<small>Everything in the app on one page</small></span><button id="seeall">Show the list</button></div>
      <div class="field"><span>Set up again<small>Answer the first questions once more and get a new plan. Times and reviews stay.</small></span><button id="setupagain">Set up again</button></div>
      <div class="field"><span>Keyboard shortcuts<small>Every key the app listens to</small></span><button id="showkeys">Show them</button></div>
      <div class="field"><span>Report a problem<small>With the latest errors, which you see before you send them</small></span><button id="reportbug">Report a problem</button></div>
      <div class="field"><span>Suggest something<small>An idea, a wish or a missing alg</small></span><button id="reportidea">Write a suggestion</button></div>`, () => {
    $('#setupagain').onclick = () => renderWelcome(true); $('#tourgo').onclick = () => startTour(); $('#showkeys').onclick = () => $('#help').click(); $('#seeall').onclick = () => switchTab('features');
    $('#reportbug').onclick = () => openReport('bug'); $('#reportidea').onclick = () => openReport('idea');
  }],
  about: ['About', 'Where things come from.', () => `<div class="plate">${PLATE}<div><h3>Cubing Atlas</h3><p class="muted">Atlas was the Titan who held up the sky. An atlas is also a book of maps, to look things up in and to find your way. This app was called CFOP Coach before.</p></div></div>
      <p>The PLL and F2L algs, and the order they are listed in, come from <a href="https://speedcubedb.com" target="_blank" rel="noopener">SpeedCubeDB</a>. The F2L case finder also has algs from <a href="http://algs.expertcuber.by/" target="_blank" rel="noopener">Expert F2L</a> by Viktor Danilov and from the ZZ sheet by Brant Holbein. Every case links to its page there, where you find more algs, videos and votes. Thank you to the people who run it and to everyone who submits algs.</p>
      <p class="muted">The event icons are from <a href="https://github.com/cubing/icons" target="_blank" rel="noopener">cubing/icons</a>, the set used at competitions (MIT licence).</p>
      <p class="muted">This app is not affiliated with SpeedCubeDB. Every alg is checked again by the app's own cube simulator, so mistakes in what is shown here are ours. Scrambles use Herbert Kociemba's two-phase method. The app is free software under GPL-3.0.</p>
      <h3 id="online">What goes over the internet</h3><p>Two things. The app asks GitHub for new versions and downloads them. And it fetches the list of words for letter pairs, but only when you ask for it. Your solves, notes, words and films stay on this computer, and nobody counts what you do here.</p>
      <p><button id="audit">Check every 3x3 alg now</button> <span id="auditres" class="muted" aria-live="polite"></span></p>${supportHtml()}`, () => {
    $('#audit').onclick = async e => { const b = e.target, out = $('#auditres'); b.disabled = true; out.textContent = 'Checking…'; try { const r = await api('/api/audit'); out.textContent = r.failures.length ? `${r.failures.length} algs are wrong. Please report this under Help.` : `All ${r.algs_checked} algs solve their cases.`; } catch (x) { out.textContent = x.message; } b.disabled = false; };
  }],
};
const GROUPS = [['The app', ['look', 'events', 'atlas']], ['Practice', ['practice', 'timer', 'keys', 'triggers']], ['System', ['profiles', 'data', 'updates', 'help', 'about']]];
let at = 'look';                                               // the tab you had open, until the app closes
// made on first use: when this file loads, the words of another language are not here yet
let made = null;
const places = () => made ||= prepare(SETTINGS.map(([where, title, name, more]) => ({ kind: 'setting', key: where, title, where, name, names: [...new Set([title, t(title)])], words: [name, t(name), more] })));

export async function renderSettings(want) {
  wakeVoice();
  cancelTimers(); const gen = S.gen;
  if (TABS[want]) at = want;
  $('#view').innerHTML = `<div class="page setpage">${head('Settings')}</div>`;
  const [cfg, who] = await Promise.all([api('/api/settings'), listProfiles()]); if (gen !== S.gen) return; S.settings = cfg;
  $('#view').innerHTML = `<div class="page setpage">${head('Settings')}<div class="setgrid">
    <div class="setside"><input type="search" id="setfind" placeholder="Find a setting" aria-label="Find a setting" autocomplete="off">
      <div role="tablist" aria-label="Settings" aria-orientation="vertical" id="settabs">${GROUPS.map(([name, ids]) => `<p>${name}</p>${ids.map(id => `<button role="tab" id="tab-${id}" data-set="${id}" aria-controls="setpanel">${TABS[id][0]}</button>`).join('')}`).join('')}</div></div>
    <section class="setpanel" id="setpanel" role="tabpanel" tabindex="-1"></section></div></div>`;
  const panel = $('#setpanel'), tabs = [...$('#settabs').querySelectorAll('[data-set]')];
  const mark = id => tabs.forEach(b => { const on = b.dataset.set === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on || !id && b === tabs[0] ? 0 : -1; });
  const fill = id => { const [name, about, html, wire] = TABS[id]; panel.setAttribute('aria-labelledby', `tab-${id}`); panel.innerHTML = `<header><h2>${name}</h2><p class="muted">${about}</p></header>${html(who)}`; wire?.(who); };
  const show = (id, quiet) => { at = id; mark(id); $('#setfind').value = ''; if (!quiet) $('#main').scrollTop = 0; quiet ? fill(id) : enter(panel, () => fill(id)); };
  $('#settabs').onclick = e => { const id = e.target.closest('[data-set]')?.dataset.set; if (id) show(id); };
  $('#settabs').onkeydown = e => {
    const i = tabs.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (i < 0 || to === undefined) return;
    e.preventDefault(); const b = tabs[(to + tabs.length) % tabs.length]; show(b.dataset.set); b.focus();
  };
  // ---- finding a setting by its name
  const jump = place => { show(tabOf(place.name)); showSetting(place.where); };
  $('#setfind').oninput = e => {
    const q = e.target.value.trim(); if (!q) return show(at, true);
    const found = search(places(), q).slice(0, 12).map(r => r.entry); mark('');
    panel.removeAttribute('aria-labelledby');
    panel.innerHTML = `<header><h2>${found.length ? 'Found' : 'No setting has that name'}</h2></header>${found.map((f, i) => `<button class="lesson-row bare" data-found="${i}"><span class="t"><b>${esc(f.title)}</b></span><span class="muted">${esc(f.name)}</span></button>`).join('') || '<button class="ghost" data-clear>Clear the search</button>'}`;
    panel.onclick = ev => { const b = ev.target.closest('[data-found],[data-clear]'); if (!b) return; panel.onclick = null; if ('clear' in b.dataset) { show(at, true); $('#setfind').focus(); } else jump(found[+b.dataset.found]); };
  };
  $('#setfind').onkeydown = e => { if (e.key === 'Enter') panel.querySelector('[data-found]')?.click(); else if (e.key === 'Escape' && e.target.value) { e.preventDefault(); show(at, true); } };
  $('#view').onchange = async e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.dataset.t === 'int' ? parseInt(e.target.value) : e.target.dataset.t === 'text' ? e.target.value : parseFloat(e.target.value);
    const back = () => { const was = S.settings[k]; if (e.target.type === 'checkbox') e.target.checked = was; else e.target.value = was; };
    if (Number.isNaN(v) || v < 0) { back(); return toast('That needs a number, 0 or more'); }
    try { S.settings = await put('/api/settings', { [k]: v }); if (k === 'simple_mode') applySimple(); toast(k === 'call_sound' && v === 'voice' && !tryVoice() ? 'Saved, but this computer has no English voice. You will hear the beep.' : 'Saved'); } catch (err) { back(); toast(err.message); } };
  show(at, true);
}
const tabOf = name => Object.keys(TABS).find(id => TABS[id][0] === name);
function showSetting(where) {
  const el = $(where); if (!el) return;
  const row = el.closest('.field') || el;
  row.scrollIntoView({ block: 'center' }); row.classList.add('here'); setTimeout(() => row.classList.remove('here'), 1600);
  (row.matches('button,input') ? row : row.querySelector('input,button'))?.focus({ preventScroll: true });
}
/** Opens the tab a setting is in and puts you on it. `name` is the tab as search-index.js calls it. */
export async function openSetting(where, name) { await switchTab('settings', tabOf(name)); showSetting(where); }

// ---------- what the tabs do ----------
const langHtml = () => { const now = langNow(); return `<div class="field"><span>Language<small>${LANGS.find(l => l[0] === now)[2] || 'Russian covers the menus, the lessons and the hints. Names of cases and algs stay English'}</small></span><select id="lang" data-raw aria-label="Language">${LANGS.map(([k, name]) => `<option value="${k}" ${k === now ? 'selected' : ''}>${name}</option>`).join('')}</select></div>`; };
function wireLook() {
  $('#setpanel').querySelectorAll('[data-seg]:not(#iconstyles)').forEach(seg => seg.onclick = e => {
    const v = e.target.dataset.v; if (!v) return;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (seg.dataset.seg === 'motion') { const m = v === 'off' ? v : ''; document.documentElement.dataset.motion = m; store.setItem('motion', m); }
    else if (seg.dataset.seg === 'textsize') setTextSize(v);
    else if (seg.dataset.seg.endsWith('-scheme')) setScheme(seg.dataset.seg.split('-')[0], v);
    else if (seg.dataset.seg === 'palette') { setColours(PALETTES[v].colours); paintColours(); } else setView(seg.dataset.seg, v);
  });
  $('#lang').onchange = e => setLang(e.target.value); wireTheme($('#setpanel')); wireIconPicker($('#iconstyles'));
  const paintColours = () => { const now = coloursNow(); document.querySelectorAll('#stickers .swatch').forEach(b => { b.style.background = now[b.dataset.face]; });
    document.querySelectorAll('[data-seg=palette] button').forEach(b => b.classList.toggle('on', JSON.stringify(PALETTES[b.dataset.v].colours) === JSON.stringify(now))); };
  paintColours();
  // a colour field of the browser takes long to build, so there is one, made when you want it
  $('#stickers').onclick = e => {
    const face = e.target.dataset.face; if (!face) return;
    $('#stickers input')?.remove();
    const field = document.createElement('input'); field.type = 'color'; field.tabIndex = -1; field.setAttribute('aria-hidden', 'true'); field.value = coloursNow()[face];
    field.oninput = () => { setColours({ ...coloursNow(), [face]: field.value }); paintColours(); };
    e.target.after(field); field.click();
  };
}
function wireTriggers() {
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
  const drawMore = groups => {
    const host = $('#trigmore'); if (!host) return;
    host.innerHTML = `<h3>More triggers</h3><p class="muted">Groups that many people turn as one motion. Add those that feel like one to you.</p>${groups.filter(g => g.triggers.length).map(g => `<h4>${g.group}</h4><div class="trigcards">${g.triggers.map(t => `<div data-moves="${esc(t.moves)}" data-name="${esc(t.name)}">
      <b translate="no">${esc(t.name)}</b><span class="alg">${esc(t.moves)}</span><small class="muted">${t.cases ? `In ${t.cases} of the first algs for OLL, PLL and F2L` : 'In none of the first algs, only in others'}</small><button class="sm" data-more aria-label="Add ${esc(t.name)}, ${esc(t.moves)}">Add</button></div>`).join('')}</div>`).join('')}`;
  };
  const showIdeas = () => { api('/api/trigger_ideas').then(drawIdeas).catch(() => {}); api('/api/trigger_library').then(drawMore).catch(() => {}); };
  const add = async (name, moves) => {
    const used = triggers().map(t => t.color), color = ['#2dd4bf', '#a78bfa', '#f06ba8', '#ef6b6b', '#3cc5d6', '#9bd16b', '#c9a0dc'].find(c => !used.includes(c)) || '#8ab4a8';
    try { saved(await put('/api/triggers', [...triggers(), { id: '', name, moves, color }]), 'Trigger added'); } catch (err) { $('#terr').textContent = err.message; }
  };
  $('#trigmore').onclick = e => { const row = e.target.closest('[data-more]')?.parentElement; if (row) add(row.dataset.name, row.dataset.moves); };
  $('#ideas').onclick = async e => {
    const b = e.target.closest('[data-idea]'), row = e.target.closest('.idea'); if (!b) return;
    if (b.dataset.idea === 'no') return drawIdeas(await post('/api/trigger_ideas/no', { moves: row.dataset.moves }));
    const name = row.querySelector('.nm').value.trim(); if (!name) return row.querySelector('.nm').focus();
    add(name, row.dataset.moves);
  };
  showIdeas();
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
      const i = await api('/api/update/check'); if (!msg.isConnected) return; $('#upver').textContent = i.current;
      if (i.ready) return waiting(i.ready);
      if (!i.newer) { msg.textContent = 'You have the newest version.'; return; }
      msg.textContent = i.installable ? `Version ${i.latest} is available.` : `Version ${i.latest} is available. This copy can't update itself.`;
      if (!i.installable) return;
      go.textContent = 'Install'; go.hidden = false; go.disabled = false;
      go.onclick = async () => { go.disabled = true; msg.textContent = 'Downloading…'; try { waiting((await updateCall('install')).ready); } catch (e) { msg.textContent = e.message; go.disabled = false; } };
    } catch (e) { msg.textContent = e.message; }
  };
  api('/api/version').then(v => { if (msg.isConnected) $('#upver').textContent = v.version; }, () => {});
  $('#upcheck').onclick = check; $('#upnews').onclick = () => switchTab('news');
}
