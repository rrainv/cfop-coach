// The Stackmat at the microphone input. It listens only while a timer is on the page, and the sound goes nowhere but into the decoder.
import { Decoder, Watch } from './stackmat.js';
import { store } from './store.js';
import { ask } from './dialog.js';
import { esc } from './html.js';

const KEY = 'stackmat', QUIET = 1500;                       // a timer that is on sends about ten lines a second
const saved = () => { try { return JSON.parse(store.getItem(KEY)); } catch { return null; } };
export const hasMat = () => !!saved();
/** How you time: 'space', 'type' or 'mat'. One choice for every timer in the app. */
export const timeBy = () => { const v = store.getItem('timeBy'); return v === 'mat' && !hasMat() ? 'space' : ['space', 'type', 'mat'].includes(v) ? v : hasMat() ? 'mat' : 'space'; };
export const wantsMat = () => timeBy() === 'mat';
const WHY = { NotAllowedError: 'The app may not use the microphone. Allow it when Windows or the browser asks.', NotFoundError: 'There is no microphone input on this computer.', NotReadableError: 'Another program is using this input.',
  OverconstrainedError: 'The input you chose is not there any more. Choose another one.' };

const take = id => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(id && id !== 'default' ? { deviceId: { exact: id } } : {}) } });
const inputs = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
/** Opens the input `want` { id, name }. The window of the app gives the inputs new numbers at every start, so the name decides then. */
async function openInput({ id, name }) {
  try { return await take(id); }
  catch (e) {
    if (e.name !== 'OverconstrainedError' || !name) throw e;
    const any = await take(), same = (await inputs()).find(d => d.label === name);               // names can only be read once an input is open
    any.getTracks().forEach(t => t.stop());
    if (!same) throw e;
    return take(same.deviceId);
  }
}
/** Listens to one input and calls `seen({ state, ms })` for every line. Answers { alive(), live(), stop() }, or throws an Error with words for the page. */
async function listen(want, seen) {
  let stream;
  try { stream = await openInput(want); }
  catch (e) { throw new Error(WHY[e.name] || 'The microphone input could not be opened.'); }
  let sound, node; const end = () => { stream.getTracks().forEach(t => t.stop()); sound?.close().catch(() => {}); };
  try {
    sound = new AudioContext(); await sound.audioWorklet.addModule('/stackmat-worklet.js'); node = new AudioWorkletNode(sound, 'stackmat');
    const mute = sound.createGain(); mute.gain.value = 0; sound.createMediaStreamSource(stream).connect(node).connect(mute).connect(sound.destination);
  } catch { end(); throw new Error('The microphone input could not be opened.'); }
  const wake = () => sound.resume().catch(() => {});             // a page that was just opened may have to wait for the first click or key
  let last = -1e9;
  const decoder = new Decoder(sound.sampleRate, line => { last = performance.now(); seen(line); });
  node.port.onmessage = e => decoder.push(e.data);
  if (sound.state !== 'running') { wake(); document.addEventListener('pointerdown', wake); document.addEventListener('keydown', wake); }
  return { alive: () => performance.now() - last < QUIET, live: () => stream.getTracks().every(t => t.readyState === 'live'), stop() { document.removeEventListener('pointerdown', wake); document.removeEventListener('keydown', wake); node.port.onmessage = null; end(); } };
}

/** For a timer on the page. `on.run(ms)`, `on.stop(ms)`, `on.hands()`, `on.reset()`; `say(text)` puts the state of the cable on the page. */
export function matFor(on, say) {
  let line = null, dead = false, turn = 0, clock = 0;
  const watch = new Watch((what, ms) => on[what === 'tick' ? 'run' : what]?.(ms));         // kept when the input is opened again in the middle of a solve
  const show = () => say(line ? line.alive() ? 'Stackmat connected' : 'Stackmat: no signal. Is the timer on and the cable plugged in?' : '');
  const close = () => { line?.stop(); line = null; };
  async function open() {
    const mine = ++turn; close(); clearInterval(clock);
    if (!wantsMat()) return say('');
    try { const got = await listen(saved(), l => watch.see(l)); if (dead || mine !== turn) return got.stop(); line = got; clock = setInterval(show, 1000); setTimeout(() => { if (line === got) show(); }, 400); }
    catch (e) { if (!dead && mine === turn) say(`Stackmat: ${e.message}`); }
  }
  const plugged = () => { if (wantsMat() && !line?.live()) open(); };                     // a sound adapter was put back
  navigator.mediaDevices?.addEventListener?.('devicechange', plugged);
  open();
  return { open, see: l => watch.see(l), alive: () => !!line?.alive(), pause() { turn++; close(); clearInterval(clock); say(''); }, destroy() { dead = true; turn++; navigator.mediaDevices?.removeEventListener?.('devicechange', plugged); clearInterval(clock); close(); } };
}

const plain = ms => `${ms >= 60000 ? `${Math.floor(ms / 60000)}:` : ''}${(ms % 60000 / 1000).toFixed(2).padStart(ms >= 60000 ? 5 : 4, '0')}`;
/** Choose the input and see at once whether the timer is heard. Answers when the window is closed. */
export async function chooseMat() {
  let line = null, turn = 0, device = saved() || { id: 'default', name: '' }, heard = '';
  const answer = ask({ title: 'Stackmat', body: `<p>Connect the data port of the timer to the microphone input of the computer with an audio cable, and switch the timer on. The app then starts, stops and saves with the timer. Space goes on working.</p>
      <p><label>Input <select data-mat-in><option value="">Looking for inputs</option></select></label></p><p role="status" data-mat-say>Waiting for the microphone.</p>
      <p class="muted">The sound is only read on this computer, and only while a timer is open. Nothing is recorded.</p>`,
    actions: [{ label: 'Use the Stackmat', value: 'on', kind: 'primary' }, ...(hasMat() ? [{ label: 'Turn it off', value: 'off' }] : []), { label: 'Cancel', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1), select = box.querySelector('[data-mat-in]'), say = t => { box.querySelector('[data-mat-say]').textContent = t; };
  async function open() {
    const mine = ++turn; line?.stop(); line = null; heard = ''; say('Waiting for the microphone.');
    try {
      const got = await listen(device, x => { heard = plain(x.ms); });
      if (mine !== turn) return got.stop();
      line = got;
      const all = await inputs(); if (mine !== turn || !all.length) return;
      const now = all.find(d => d.label && d.label === device.name) || all.find(d => d.deviceId === device.id) || all[0]; device = { id: now.deviceId, name: now.label };
      select.innerHTML = all.map((d, i) => `<option value="${esc(d.deviceId)}" data-name="${esc(d.label)}"${d === now ? ' selected' : ''}>${esc(d.label || `Input ${i + 1}`)}</option>`).join('');
    } catch (e) { if (mine === turn) say(e.message); }
  }
  const clock = setInterval(() => { if (line) say(line.alive() ? `The timer is heard. It shows ${heard}.` : 'No timer is heard yet. Try another input, and check that the timer is on.'); }, 300);
  select.onchange = () => { device = { id: select.value, name: select.selectedOptions[0].dataset.name }; open(); };
  open();
  const did = await answer;
  turn++; clearInterval(clock); line?.stop();
  if (did === 'on') { store.setItem(KEY, JSON.stringify(device)); store.setItem('timeBy', 'mat'); }
  else if (did === 'off') { store.removeItem(KEY); if (store.getItem('timeBy') === 'mat') store.setItem('timeBy', 'space'); }
  return did;
}
