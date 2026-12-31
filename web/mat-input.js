// The Stackmat at the microphone input. It listens only while a timer is on the page, and the sound goes nowhere but into the decoder.
import { Channels, Watch } from './stackmat.js';
import { store } from './store.js';
import { ask } from './dialog.js';
import { esc } from './html.js';

const KEY = 'stackmat', AUTO = 'auto', QUIET = 1500;                       // a timer that is on sends about ten lines a second
const saved = () => { try { return JSON.parse(store.getItem(KEY)); } catch { return null; } };
export const hasMat = () => !!saved();
/** How you time: 'space', 'type' or 'mat'. One choice for every timer in the app. */
export const timeBy = () => { const v = store.getItem('timeBy'); return v === 'mat' && !hasMat() ? 'space' : ['space', 'type', 'mat'].includes(v) ? v : hasMat() ? 'mat' : 'space'; };
export const wantsMat = () => timeBy() === 'mat';
const WHY = { NotAllowedError: 'The app may not use the microphone. Allow it when Windows or the browser asks.', NotFoundError: 'There is no microphone input on this computer.', NotReadableError: 'Another program is using this input.',
  OverconstrainedError: 'The input you chose is not there any more. Choose another one.' };

const take = id => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, ...(id && id !== 'default' ? { deviceId: { exact: id } } : {}) } });
const inputs = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
/** Every input once. Windows names its favourites a second time, as "default" and "communications". */
const single = all => { const own = all.filter(d => !['default', 'communications'].includes(d.deviceId)); return own.length ? own : all; };
/** Asks for the microphone. That the usual input is taken by another program says nothing about the others. */
async function allowed() {
  try { (await take()).getTracks().forEach(t => t.stop()); }
  catch (e) { if (['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(e.name)) throw e; }
}
/** Calls `run` when an input came or went, once for a burst of changes. `had()` is the list that is known. Answers a function that ends it. */
const ids = async () => single(await inputs()).map(d => d.deviceId).sort().join();
function onPlug(had, run) {
  let wait = 0; const heard = () => { clearTimeout(wait); wait = setTimeout(async () => { if (await ids() !== had()) run(); }, 400); };
  navigator.mediaDevices?.addEventListener?.('devicechange', heard);
  return () => { clearTimeout(wait); navigator.mediaDevices?.removeEventListener?.('devicechange', heard); };
}
/** Opens the input `want` { id, name }. The window of the app gives the inputs new numbers at every start, so the name decides then. */
async function openInput({ id, name }) {
  try { return await take(id); }
  catch (e) {
    if (e.name !== 'OverconstrainedError' || !name) throw e;
    await allowed(); const same = (await inputs()).find(d => d.label === name);               // names can only be read after a yes
    if (!same) throw e;
    return take(same.deviceId);
  }
}
/** Listens to one input, or with the id 'auto' to all of them until the timer is heard on one, and calls `seen({ state, ms })` for every line. Answers { alive(), live(), stop(), sound(): the names of the inputs
 *  with sound on them, count, found: { id, name } once it is known }, or throws an Error with words for the page. Once `wanted()` is false no line is
 *  passed on, and what is still opening is closed. */
async function listen(want, heard, wanted = () => true) {
  const seen = x => { if (wanted()) heard(x); };
  if (want.id !== AUTO) return one(want, seen, wanted);
  try { await allowed(); } catch (e) { throw new Error(WHY[e.name] || 'The microphone input could not be opened.'); }     // names and numbers are only given after a yes
  const got = { found: null, count: 0 }; let lines = [], done = false;
  const opened = await Promise.all(single(await inputs()).map(async d => {
    const at = { id: d.deviceId, name: d.label };
    try {
      const line = await one(at, x => {
        if (done || got.found && got.found !== at) return;
        if (!got.found) { got.found = at; lines.filter(l => l !== line).forEach(l => l.stop()); lines = [line]; }
        seen(x);
      }, wanted);
      return line;
    } catch { return null; }                                      // an input that is taken by another program, or has nothing plugged in
  }));
  const all = opened.filter(Boolean);
  if (!all.length) throw new Error('None of the inputs could be opened.');
  got.count = all.length;
  if (got.found) { lines = all.filter(l => l.at === got.found.id); all.filter(l => !lines.includes(l)).forEach(l => l.stop()); } else lines = all;
  return Object.assign(got, { alive: () => lines.some(l => l.alive()), live: () => lines.some(l => l.live()), sound: () => lines.flatMap(l => l.sound()), stop() { done = true; lines.forEach(l => l.stop()); } });
}
async function one(want, seen, wanted = () => true) {
  let stream;
  try { stream = await openInput(want); }
  catch (e) { throw new Error(WHY[e.name] || 'The microphone input could not be opened.'); }
  let sound, node; const end = () => { stream.getTracks().forEach(t => t.stop()); sound?.close().catch(() => {}); };
  if (!wanted()) { end(); throw new Error('The microphone input could not be opened.'); }
  try {
    sound = new AudioContext(); await sound.audioWorklet.addModule('/stackmat-worklet.js'); node = new AudioWorkletNode(sound, 'stackmat');
    const mute = sound.createGain(); mute.gain.value = 0; sound.createMediaStreamSource(stream).connect(node).connect(mute).connect(sound.destination);
  } catch { end(); throw new Error('The microphone input could not be opened.'); }
  const wake = () => sound.resume().catch(() => {});             // a page that was just opened may have to wait for the first click or key
  let last = -1e9;
  const decoder = new Channels(sound.sampleRate, line => { last = performance.now(); seen(line); });
  node.port.onmessage = e => decoder.push(e.data);
  if (sound.state !== 'running') { wake(); document.addEventListener('pointerdown', wake); document.addEventListener('keydown', wake); }
  return { at: want.id, found: want, count: 1, sound: () => decoder.loud > .02 ? [want.name] : [], alive: () => performance.now() - last < QUIET, live: () => stream.getTracks().every(t => t.readyState === 'live'), stop() { document.removeEventListener('pointerdown', wake); document.removeEventListener('keydown', wake); node.port.onmessage = null; end(); } };
}

/** For a timer on the page. `on.run(ms)`, `on.stop(ms)`, `on.hands()`, `on.reset()`; `say(text)` puts the state of the cable on the page. */
export function matFor(on, say) {
  let line = null, dead = false, turn = 0, clock = 0, had = '', searching = false;
  const watch = new Watch((what, ms) => on[what === 'tick' ? 'run' : what]?.(ms));         // kept when the input is opened again in the middle of a solve
  const show = () => { if (searching && line?.found) { searching = false; store.setItem(KEY, JSON.stringify({ ...line.found, by: 'search' })); } say(line ? line.alive() ? 'Stackmat connected' : 'Stackmat: no signal. Is the timer on and the cable plugged in?' : ''); };
  const close = () => { line?.stop(); line = null; };
  /** `by` says who chose the input: 'you' or 'search'. Without it, it is from a version that could only take the usual input of Windows, so it is searched for. */
  async function open(anew = false) {
    const mine = ++turn, mineStill = () => !dead && mine === turn; close(); clearInterval(clock);
    if (!wantsMat()) return say('');
    const want = saved(), all = anew === true || want.id === AUTO || !want.by; searching = all;
    try {
      const got = await listen(all ? { id: AUTO, name: '' } : want, l => watch.see(l), mineStill), now = await ids(); if (!mineStill()) return got.stop();
      had = now; line = got; clock = setInterval(show, 1000); setTimeout(() => { if (line === got) show(); }, 400);
    } catch (e) {
      if (!mineStill()) return;
      if (!all && want.by === 'search') return open(true);                                // the input it was found on is gone: the cable may be in another one
      had = await ids().catch(() => ''); if (mineStill()) say(`Stackmat: ${e.message}`);
    }
  }
  const unplug = onPlug(() => had, () => { if (wantsMat() && !line?.alive()) open(); });   // a sound adapter was put in or taken out
  open();
  return { open, see: l => watch.see(l), alive: () => !!line?.alive(), pause() { turn++; close(); clearInterval(clock); say(''); }, destroy() { dead = true; turn++; unplug(); clearInterval(clock); close(); } };
}

const plain = ms => `${ms >= 60000 ? `${Math.floor(ms / 60000)}:` : ''}${(ms % 60000 / 1000).toFixed(2).padStart(ms >= 60000 ? 5 : 4, '0')}`;
/** Choose the input and see at once whether the timer is heard. Answers when the window is closed. */
export async function chooseMat() {
  let line = null, turn = 0, device = saved() || { id: AUTO, name: '' }, heard = '', since = performance.now(), picked = false, had = '';
  const answer = ask({ title: 'Stackmat', body: `<p>Connect the data port of the timer to the microphone input of the computer with an audio cable, and switch the timer on. The app then starts, stops and saves with the timer. Space goes on working.</p>
      <p><label>Input <select data-mat-in><option value="${AUTO}">Find it for me</option></select></label></p><p role="status" class="matsay" data-mat-say>Waiting for the microphone.</p>
      <p class="muted">The sound is only read on this computer, and only while a timer is open. Nothing is recorded.</p>`,
    actions: [{ label: 'Use the Stackmat', value: 'on', kind: 'primary' }, ...(hasMat() ? [{ label: 'Turn it off', value: 'off' }] : []), { label: 'Cancel', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1), select = box.querySelector('[data-mat-in]'), words = box.querySelector('[data-mat-say]');
  let said = ''; const say = (t, html = esc(t)) => { if (said !== html) { said = html; words.innerHTML = html; } };
  async function open() {
    const mine = ++turn; line?.stop(); line = null; heard = ''; say('Waiting for the microphone.');
    try {
      const got = await listen(device, x => { heard = plain(x.ms); }, () => mine === turn);
      if (mine !== turn) return got.stop();
      line = got;
      const all = single(await inputs()); if (mine !== turn || !all.length) return;
      had = all.map(d => d.deviceId).sort().join();
      const now = device.id === AUTO ? null : all.find(d => d.deviceId === device.id) || all.find(d => d.label && device.name.endsWith(d.label)); if (now) device = { id: now.deviceId, name: now.label };
      select.innerHTML = `<option value="${AUTO}">Find it for me</option>` + all.map((d, i) => `<option value="${esc(d.deviceId)}" data-name="${esc(d.label)}"${d === now ? ' selected' : ''}>${esc(d.label || `Input ${i + 1}`)}</option>`).join('');
    } catch (e) { if (mine === turn) { say(e.message); had = await ids().catch(() => ''); } }
  }
  const clock = setInterval(() => {
    if (!line) return;
    if (device.id === AUTO && line.found) { device = line.found; if ([...select.options].some(o => o.value === device.id)) select.value = device.id; }
    if (line.alive()) return say(`The timer is heard. It shows ${heard}.`);
    if (!picked && device.id !== AUTO && performance.now() - since > 3000) { device = { id: AUTO, name: '' }; select.value = AUTO; return open(); }      // the input of last time is silent
    const sound = line.sound().filter(Boolean).join(', ');
    say(sound ? '' : `No sound comes in yet${line.count > 1 ? ` on any of the ${line.count} inputs` : ''}. Switch the timer on and check the cable.`,
      sound ? `Sound comes in from <b data-raw>${esc(sound)}</b>, but no timer is heard in it yet. Is the timer on, and the cable in its data port?` : undefined);
  }, 300);
  select.onchange = () => { picked = true; device = { id: select.value, name: select.selectedOptions[0].dataset.name || '' }; open(); };
  const unplug = onPlug(() => had, () => { if (!line?.alive()) open(); });
  open();
  const did = await answer;
  turn++; unplug(); clearInterval(clock); line?.stop();
  if (did === 'on') { store.setItem(KEY, JSON.stringify({ id: device.id, name: device.name, by: picked ? 'you' : 'search' })); store.setItem('timeBy', 'mat'); }
  else if (did === 'off') { store.removeItem(KEY); if (store.getItem('timeBy') === 'mat') store.setItem('timeBy', 'space'); }
  return did;
}
