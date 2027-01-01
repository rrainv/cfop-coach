// The texts of web/*-text.js and web/*-course.js and the example solves that Russian does not have. Run by tests/test_lang.py, which gives `web`.
const fs = await import('node:fs'), url = await import('node:url'), folder = url.fileURLToPath(web + '/');
await import(web.replace(/web$/, 'tests') + '/page_stub.mjs');
const L = await import(web + '/lang.js'); L.useWords(JSON.parse(fs.readFileSync(folder + 'lang/ru.json', 'utf8')));
const left = {}, seen = new Set(), known = s => L.t(s) !== s;
const CODE = /^(?:id|setup|alg|ends|shape|stage|to|event|from|mark|pic|group|set|goto|keep|check|scramble|name|watch)$/, MOVES = /^(?:[RLUDFBMESxyzrludfbTw][w2'3]*\s*)+$/;
for (const f of fs.readdirSync(folder).filter(f => /-(?:text|course)\.js$|^example-(?:two|pyra|oh|bld)\.js$/.test(f))) {
  const m = await import(`${web}/${f}`), out = new Set();
  const add = text => {
    const s = text.replace(/<[^>]+>/g, ''); if (!/[a-z]{3}/.test(s) || /^[a-z0-9][\w:.\/+{}-]*$/.test(s) || MOVES.test(s) || known(s)) return;
    for (const x of s.split(/(?<=[.?]) (?=[A-Z])/)) if (/[a-z]{3}/.test(x) && !/^[a-z]+:[A-Z]/.test(x) && !known(x)) out.add(x);
  };
  const walk = (v, key = '') => {
    if (typeof v === 'string') return CODE.test(key) ? undefined : add(v);
    if (Array.isArray(v)) return v.forEach(x => walk(x));
    if (!v || typeof v !== 'object' || seen.has(v) || key === 'p' && v.data) return;
    seen.add(v); Object.entries(v).forEach(([k, x]) => walk(x, k));
  };
  for (const [k, v] of Object.entries(m)) if (typeof v !== 'function') walk(v, k);
  for (const e of m.courseOf ? { big: ['four', 'five', 'six', 'seven'], bigbld: ['fourbld', 'fivebld'] }[f.split('-')[0]] || [] : []) { const C = m.courseOf(e); [C.keys, C.rounds, C.stuck].forEach(x => walk(x)); }
  if (out.size) left[f] = [...out];
}
console.log(JSON.stringify(left)); process.exit(0);
