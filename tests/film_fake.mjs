// A camera and a recorder that are not there: no test opens a real one.
export const made = { asked: [], streams: [], recorders: [] };
export function fakeCamera(refuse) {
  return { async getUserMedia(what) {
    made.asked.push(what);
    if (refuse?.()) throw Object.assign(new Error('no'), { name: refuse() });
    const track = { stopped: false, stop() { this.stopped = true; }, getSettings: () => ({ frameRate: 25 }) }, stream = { track, getTracks: () => [track], getVideoTracks: () => [track] };
    made.streams.push(stream); return stream;
  } };
}
export class FakeRecorder {
  static isTypeSupported(t) { return t === 'video/webm'; }
  constructor(stream, opts) { this.stream = stream; this.mimeType = opts?.mimeType || 'video/webm'; this.state = 'inactive'; this.n = made.recorders.length; made.recorders.push(this); }
  start() { this.state = 'recording'; this.onstart?.(); }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob([`clip ${this.n}`]) }); this.onstop?.(); }
}
