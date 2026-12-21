// Interface preferences. Saved by the app itself: the desktop window has a throwaway browser profile, so localStorage would
// be forgotten on every launch.
let data = {};
export async function loadStore() { data = await fetch('/api/prefs').then(r => r.json()); }
export const store = {
  getItem: k => k in data ? data[k] : null,
  setItem(k, v) { data[k] = String(v); send({ [k]: data[k] }); },
  removeItem(k) { delete data[k]; send({ [k]: null }); },
};
const send = patch => fetch('/api/prefs', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch), keepalive: true });
