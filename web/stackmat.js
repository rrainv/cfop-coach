// Reads a Stackmat timer from the sound of its data cable. The timer sends its display about ten times a second: a letter for what
// the hands do, five or six digits, a check character and a line end, as serial data with 1200 bits a second.
// Own work from the public description of the signal. No page code: tests/test_stackmat.py feeds it made-up signals.
const BAUD = 1200, STATES = 'IACLRS ';

/** Text from the timer to { state, ms }, or null. A line is only believed when its check character fits. */
export function readLine(text) {
  const m = text.match(/([IACLRS ])(\d{5,6})([@-z])$/);
  if (!m) return null;
  const digits = [...m[2]].map(Number);
  if (m[3].charCodeAt(0) !== 64 + digits.reduce((a, b) => a + b, 0) || +m[2].slice(1, 3) > 59) return null;
  return { state: m[1], ms: digits[0] * 60000 + +m[2].slice(1, 3) * 1000 + (digits.length === 6 ? +m[2].slice(3) : +m[2].slice(3) * 10) };
}

/** One way round of the signal: finds the bytes in a stream of levels. Some cables turn the signal over, so two of these listen. */
class Serial {
  constructor(rate, flip, line) { this.bit = rate / BAUD; this.flip = flip; this.line = line; this.last = 1; this.at = -1; this.text = ''; }
  push(raw) {
    const level = this.flip ? 1 - raw : raw;
    if (this.at < 0) { if (this.last === 1 && level === 0) { this.at = 0; this.n = 0; this.byte = 0; } }     // the first bit is always low
    else if (++this.at >= (this.n + .5) * this.bit) {
      if (this.n === 0 && level) this.at = -1;                                // too short, only a crackle
      else if (this.n === 9) { this.at = -1; if (level) this.got(this.byte); else this.text = ''; }
      else { if (this.n) this.byte |= level << (this.n - 1); this.n++; }
    }
    this.last = level;
  }
  got(code) {
    if (code === 10 || code === 13) { if (this.text) this.line(this.text); this.text = ''; }
    else this.text = code < 32 || code > 126 ? '' : (this.text + String.fromCharCode(code)).slice(-9);
  }
}

/** Feed it sound with push(samples); `say({ state, ms })` is called for every line that is right. */
export class Decoder {
  constructor(rate, say) {
    const line = text => { const r = readLine(text); if (r) say(r); };
    this.both = [new Serial(rate, false, line), new Serial(rate, true, line)];
    // only the jumps count, over half a bit: a sound card lets a steady level drift away, but not that fast
    this.half = Math.max(2, Math.round(rate / BAUD / 2)); this.ring = new Float32Array(this.half); this.n = 0; this.level = 1; this.loud = 0;
  }
  push(samples) {
    for (const x of samples) {
      const at = this.n++ % this.half, jump = x - this.ring[at]; this.ring[at] = x;
      this.loud = Math.max(Math.abs(jump), this.loud * .99997);
      if (Math.abs(jump) > .005 && Math.abs(jump) > this.loud * .45) this.level = jump > 0 ? 1 : 0;       // silence keeps the level it had
      for (const s of this.both) s.push(this.level);
    }
  }
}

/** Several channels of one input. The first one with a timer on it speaks, the others keep quiet: the same line heard twice would look like a stop. */
export class Channels {
  constructor(rate, say) { this.rate = rate; this.say = say; this.all = []; this.on = -1; }
  push(channels) {
    channels.forEach((samples, i) => {
      this.all[i] ||= new Decoder(this.rate, line => { if (this.on < 0) this.on = i; if (this.on === i) { this.heard = 0; this.say(line); } });
      this.all[i].push(samples);
    });
    if (this.on >= 0 && (this.heard += channels[0].length) > this.rate * 1.5) this.on = -1;      // quiet for a while: any channel may speak again
  }
  /** Does any sound come in at all? */
  get loud() { return Math.max(0, ...this.all.map(d => d.loud)); }
}

/** What the lines mean for a clock: 'reset', 'hands' (ready at zero), 'run', 'tick' (still running), 'stop'. Told from the time, because timers
 *  differ in their letters. A run only counts when the timer was seen at zero before it: a time that stood there already, a run from before
 *  this page and a misread line after the stop are no solves. */
export class Watch {
  constructor(tell) { this.tell = tell; this.was = null; this.now = ''; this.zero = false; }
  see({ state, ms }) {
    const before = this.was; this.was = ms;
    let to = this.now;
    if (!ms) { this.zero = true; to = state === 'A' ? 'hands' : 'reset'; }
    else if (!this.zero) return;
    else if (this.now === 'run' && (ms === before || (state === 'S' && this.letter !== 'S'))) to = 'stop';      // some timers send S all the time
    else if (ms > before) { if (this.now !== 'run') this.letter = state; to = 'run'; }
    if (to === 'stop') this.zero = false;
    if (to !== this.now) { this.now = to; this.tell(to, ms); }
    else if (to === 'run') this.tell('tick', ms);
  }
}
