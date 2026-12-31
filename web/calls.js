// The calls at 8 and 12 seconds of the inspection: a short beep, or a voice of your computer that says the words a judge says.
import { S } from './core.js';

const WORDS = { 8: '8 seconds', 12: '12 seconds' };
let audio = null;
export function beep() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    g.gain.value = .15; o.frequency.value = 880; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .12);
  } catch { }
}
/** An English voice that is on this computer. One that speaks over the internet is not used: the app works offline. */
export function voiceOf(list) {
  const english = (list || []).filter(v => /^en([-_]|$)/i.test(v.lang) && v.localService !== false);
  return english.find(v => v.default) || english.find(v => /en[-_]US/i.test(v.lang)) || english[0] || null;
}
const synth = () => typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
/** The list of voices arrives late in some windows, so it is asked for before the first call. */
export const wakeVoice = () => { try { synth()?.getVoices(); } catch { } };
/** Says `text`. False when there is no voice for it. */
function say(text) {
  try {
    const s = synth(), voice = s && voiceOf(s.getVoices()); if (!voice) return false;
    const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = 1.15;
    s.cancel(); s.speak(u); return true;
  } catch { return false; }
}
/** `n` is 8 or 12. Without a voice you still get the beep. */
export function callOut(n, how = S.settings?.call_sound) { if (how !== 'voice' || !say(WORDS[n])) beep(); }
/** For the settings: true when the voice spoke. */
export const tryVoice = () => say(WORDS[8]);
/** The solve has begun: a call still being said would be in the way. */
export const hush = () => { try { synth()?.cancel(); } catch { } };
