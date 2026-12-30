// Hands the sound of the data cable to the page, in pieces of about a twentieth of a second.
registerProcessor('stackmat', class extends AudioWorkletProcessor {
  constructor() { super(); this.box = new Float32Array(2048); this.n = 0; }
  process([input]) {
    const sound = input[0]; if (!sound) return true;
    for (const x of sound) { this.box[this.n++] = x; if (this.n === this.box.length) { this.port.postMessage(this.box.slice()); this.n = 0; } }
    return true;
  }
});
