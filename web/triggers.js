// Trigger detection happens here, on the alg text, so custom algs and custom triggers work the same as built-in ones.
const TOKEN = /([RLUDFBMESxyzrludfb])(w)?(2'|2|3|')?/g;
export function parseMoves(s) {
  return [...String(s).replace(/[()[\]]/g, ' ').matchAll(TOKEN)].map(m => {
    const base = m[2] ? m[1].toLowerCase() : m[1];
    const mod = m[3] === "2'" ? '2' : m[3] === '3' ? "'" : m[3] || '';
    return base + mod;
  });
}

let list = [], patterns = [], cache = new Map();
export function setTriggers(triggers) {
  list = triggers;
  // longest pattern wins, so "R U R' U" (yours) beats "R U R'" (built in); ties keep list order
  patterns = triggers.map(t => ({ t, m: parseMoves(t.moves) })).filter(p => p.m.length > 1).sort((a, b) => b.m.length - a.m.length);
  cache = new Map();
}
export const triggers = () => list;
export const triggerById = id => list.find(t => t.id === id);

export function chunkAlg(alg) {
  let out = cache.get(alg);
  if (out) return out;
  const tok = parseMoves(alg); out = [];
  let plain = [];
  const flush = () => { if (plain.length) { out.push({ text: plain.join(' '), trigger: null }); plain = []; } };
  for (let i = 0; i < tok.length;) {
    const hit = patterns.find(p => p.m.every((m, k) => tok[i + k] === m));
    if (hit) { flush(); out.push({ text: hit.m.join(' '), trigger: hit.t }); i += hit.m.length; }
    else plain.push(tok[i++]);
  }
  flush();
  cache.set(alg, out);
  return out;
}
