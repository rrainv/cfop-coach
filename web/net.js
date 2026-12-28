// Every request goes through here, so the app notices when its own server is gone, says so, and tries again by itself.
let tell = () => {}, every = 1500, lost = false;
export const connected = () => !lost;
/** `fn(false)` once when the server stops answering, `fn(true)` once when it is back. */
export function onConnection(fn, retry = 1500) { tell = fn; every = retry; }

const back = () => { if (lost) { lost = false; tell(true); } };
function look() { setTimeout(() => { if (lost) fetch('/api/prefs').then(back, look); }, every); }
export async function request(url, options) {
  try { const r = await fetch(url, options); back(); return r; }
  catch (e) { if (e.name !== 'AbortError' && !lost) { lost = true; tell(false); look(); } throw e; }
}
