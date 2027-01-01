// Whether an update has news to tell of. Apart from news.js, so that it can be tested without a page.
const numbers = v => String(v).split('.').map(Number);
export const older = (a, b) => { const [x, y] = [numbers(a), numbers(b)]; for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
/** The running version, when it has news (`versions`) that were not opened yet. Somebody who just started has nothing to catch up with. */
export const unseen = (versions, version, seen, starting) => versions.includes(version) && !starting && (!seen || older(seen, version)) ? version : '';
