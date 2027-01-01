// Filming a solve: which recorder runs when. No page code, so the tests drive it with a camera that is not there.
// While the camera waits, a new recorder is begun every two seconds and only the last two are kept: when the clock starts, the
// older one goes on, and so the clip begins two to four seconds before the clock does. A recording cannot be cut at its start.
export const ROLL = 2000, TAIL = 1000;
const TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
export const typeFor = can => TYPES.find(t => can?.(t)) || '';
export const ending = type => /mp4/.test(type) ? 'mp4' : 'webm';

const WHY = { NotAllowedError: 'The app may not use the camera. Allow it when Windows or the browser asks.', SecurityError: 'The app may not use the camera. Allow it when Windows or the browser asks.',
  NotFoundError: 'There is no camera on this computer.', OverconstrainedError: 'There is no camera on this computer.', NotReadableError: 'Another program is using the camera.', AbortError: 'Another program is using the camera.' };
export const why = e => WHY[e?.name] || 'The camera could not be opened.';

/** What the clock showed at this place in the clip, in milliseconds. `offset`: the seconds of the clip before the clock started. */
export const clockAt = (seconds, offset, total) => Math.max(0, Math.min(total, Math.round((seconds - offset) * 1000)));

/** `tell`: { live(stream), clip({ blob, offset, total, type }), none(), say(text), off() }. Nothing is opened before on(). No sound. */
export function createFilm({ devices, Recorder, tell, now = () => performance.now(), later = (f, ms) => setTimeout(f, ms), never = id => clearTimeout(id), every = (f, ms) => setInterval(f, ms), stopEvery = id => clearInterval(id) }) {
  let stream = null, turn = 0, pool = [], solve = null, tail = 0, beat = 0, type = '';
  const drop = r => { if (!r) return; r.rec.ondataavailable = r.rec.onstop = r.rec.onstart = null; try { if (r.rec.state !== 'inactive') r.rec.stop(); } catch { /* the camera is gone */ } };
  function begin() {
    const r = { chunks: [], at: now(), rec: new Recorder(stream, type ? { mimeType: type } : undefined) };
    r.rec.ondataavailable = e => { if (e.data?.size) r.chunks.push(e.data); };
    r.rec.onstart = () => { r.at = now(); };
    r.rec.start();
    return r;
  }
  const stopPool = () => { stopEvery(beat); beat = 0; pool.forEach(drop); pool = []; };
  function fail() { off(); tell.say('This computer cannot record the camera.'); tell.off(); }
  function roll() { try { pool.push(begin()); while (pool.length > 2) drop(pool.shift()); } catch { fail(); } }
  function startPool() { stopPool(); roll(); if (stream) beat = every(roll, ROLL); }
  const dropSolve = () => { never(tail); tail = 0; drop(solve); solve = null; };
  function off() {
    turn++; stopPool(); dropSolve();
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null;
  }
  return {
    get open() { return !!stream; },
    async on() {
      off(); const mine = turn;
      if (!devices?.getUserMedia || !Recorder) { tell.say('This computer cannot record the camera.'); return false; }
      let got;
      try { got = await devices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
      catch (e) { if (mine === turn) tell.say(why(e)); return false; }
      if (mine !== turn) { got.getTracks().forEach(t => t.stop()); return false; }         // switched off or left while it was opening
      stream = got; type = typeFor(Recorder.isTypeSupported?.bind(Recorder));
      stream.getTracks().forEach(t => { t.onended = () => { off(); tell.say('The camera stopped.'); tell.off(); }; });
      tell.say(''); tell.live(stream); startPool();
      return !!stream;
    },
    off,
    /** The clock started. The clip of the solve before goes. */
    run() {
      if (!stream) return;
      dropSolve();
      try { solve = pool.shift() || begin(); } catch { return fail(); }
      stopPool(); tell.none(); tell.live(stream);
    },
    /** The clock stopped: `t0` when it started, on the same clock as now(), `total` what it showed. The clip goes on for a moment. */
    stop({ t0, total }) {
      const s = solve; if (!stream || !s || tail) return;
      startPool();                                            // the next solve has its two seconds from now on
      tail = later(() => {
        tail = 0; solve = null;
        s.rec.onstop = () => { const kind = s.rec.mimeType || type || 'video/webm'; tell.clip({ blob: new Blob(s.chunks, { type: kind }), offset: Math.max(0, t0 - s.at) / 1000, total, type: kind }); };
        try { s.rec.stop(); } catch { drop(s); }
      }, TAIL);
    },
    /** The run was given up: nothing is kept of it. */
    cancel() { if (!stream || !solve) return; dropSolve(); startPool(); },
  };
}
