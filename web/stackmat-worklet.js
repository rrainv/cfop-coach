// Hands the sound of the data cable to the page, in pieces of about a twentieth of a second: one array for each channel,
// because an adapter may put the timer on either of them.
registerProcessor('stackmat', class extends AudioWorkletProcessor {
  constructor() { super(); this.start(1); }
  start(channels) { this.box = Array.from({ length: channels }, () => new Float32Array(2048)); this.n = 0; }
  process([input]) {
    if (!input.length) return true;
    if (input.length !== this.box.length) this.start(input.length);
    for (let i = 0; i < input[0].length; i++) {
      for (let c = 0; c < input.length; c++) this.box[c][this.n] = input[c][i];
      if (++this.n === 2048) { this.port.postMessage(this.box.map(b => b.slice())); this.n = 0; }
    }
    return true;
  }
});
