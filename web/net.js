// Every request goes through here, so the app notices when its own server is gone, says so, and tries again by itself.
let tell = () => {}, every = 1500, lost = false;
export const connected = () => !lost;
/** `fn(false)` once when the server stops answering, `fn(true)` once when it is back. */
export function onConnection(fn, retry = 1500) { tell = fn; every = retry; }

const back = () => { if (lost) { lost = false; tell(true); } };
function look() { setTimeout(() => { if (lost) fetch('/api/prefs').then(back, look); }, every); }
// The page belongs to the profile that answered its first request and says so from then on (see app/profiles.py).
let profile = '', stale = () => {};
export function onStaleProfile(fn) { stale = fn; }
export async function request(url, options) {
  const sent = profile ? { ...options, headers: { ...options?.headers, 'x-profile': profile } } : options;
  try { const r = await fetch(url, sent); back(); profile ||= r.headers?.get('x-profile') || ''; const why = r.headers?.get('x-profile-stale'); if (why) stale(why); return r; }
  catch (e) { if (e.name !== 'AbortError' && !lost) { lost = true; tell(false); look(); } throw e; }
}
