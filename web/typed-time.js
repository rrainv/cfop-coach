// A time you type yourself. "14.52", "14.523", "1:02.30", only digits ("1452" is 14.52), "14.52+" with the two seconds in it, "DNF" or "DNF(14.52)".
const LONGEST = 24 * 3600000;

/** { ms, penalty }, or null when it is not a time. `ms` is without the penalty, as solves are saved. */
export function typedTime(text) {
  let v = String(text ?? '').trim().replace(',', '.'), penalty = '';
  const dnf = v.match(/^dnf(?:\s*\(?\s*([\d:.]+)\s*\)?)?$/i);
  if (dnf) { if (!dnf[1]) return { ms: 0, penalty: 'DNF' }; penalty = 'DNF'; v = dnf[1]; }
  else if (/\d\s*\+(?:2)?$/.test(v)) { penalty = '+2'; v = v.replace(/\s*\+2?$/, ''); }
  if (/^\d{3,8}$/.test(v)) {                                 // from the right: hundredths, seconds, minutes, hours
    const d = v.padStart(8, '0').match(/../g);
    v = `${+d[0]}:${d[1]}:${d[2]}.${d[3]}`;
  }
  const m = v.match(/^(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d*)?|\.\d+)$/);
  if (!m || (m[2] !== undefined && +m[3] >= 60) || (m[1] !== undefined && +m[2] >= 60)) return null;
  const ms = Math.floor(+(((+(m[1] || 0) * 60 + +(m[2] || 0)) * 60 + +m[3]) * 1000).toFixed(3)) - (penalty === '+2' ? 2000 : 0);
  return ms > 0 && ms < LONGEST ? { ms, penalty } : null;
}
