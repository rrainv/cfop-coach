// The search over the whole app, the part without a page: how text is made comparable, scored and grouped.
// An entry: { key, kind: 'case'|'lesson'|'page'|'setting'|'word', title, names: [...], words: [...], algs: [...], ... }.
// `names` are what the thing is called, `words` what goes with it (event, set, group), `algs` its moves.

/** Lower case, one spelling for the things people write in several ways, and only letters and digits, of any alphabet. */
export function normalise(text) {
  return String(text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'")
    .replace(/\bcolor/g, 'colour').replace(/\bcenter/g, 'centre').replace(/\b(memori|recogni)z/g, '$1s')                 // American and British spelling
    .replace(/\btcll\s*\+/g, 'tcllplus ').replace(/\btcll\s*-/g, 'tcllminus ')
    .replace(/\banti[\s-]+(?=[a-z])/g, 'anti')
    .replace(/\beg[\s-]*([12])\b/g, 'eg$1')
    .replace(/\b(?:2|two)[\s-]*look\b/g, '2look')
    .replace(/\bsquare[\s-]*(?:1|one)\b/g, 'square1').replace(/\bsq[\s-]*1\b/g, 'square1')
    .replace(/\b([aefghjnrtuvyz][abcd]?)[\s-]*perm\b/g, '$1 perm')
    .replace(/'/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
/** Without spaces, so "tperm" finds "t perm". Two numbers stay apart: 7-1 is not 71. */
export const squash = s => s.replace(/(\D) (?=.)|(\d) (?=\D)/g, '$1$2');

const MOVE = /\d?[RLUDFBrludfbMESxyz]w?(?:\d'?|'\d?|\+\+|--)?/g;
/** The moves in a text, one space apart, or '' when the text is something else. */
export function movesOf(text) {
  const bare = String(text).replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'").replace(/[()\[\]]/g, ' ').trim();
  if (!bare || bare.replace(MOVE, '').replace(/\s/g, '')) return '';
  return bare.match(MOVE).join(' ');
}
/** Square-1 moves are pairs of numbers and slashes. */
const slashes = text => /[\/]|-?\d\s*,\s*-?\d/.test(text) && /^[\s\d,\/()-]+$/.test(text) ? text.replace(/[\s()]/g, '') : '';

export function prepare(entries) {
  const vocab = new Map(), id = w => { let n = vocab.get(w); if (n === undefined) vocab.set(w, n = vocab.size); return n; };
  const list = entries.map((e, order) => {
    const names = [...new Set((e.names?.length ? e.names : [e.title]).map(normalise).filter(Boolean))];
    const inName = new Set(names.flatMap(n => n.split(' ')).map(id));
    const inWords = new Set((e.words || []).flatMap(w => normalise(w).split(' ')).filter(Boolean).map(id));
    const algs = (e.algs || []).filter(Boolean).map(raw => {
      const m = movesOf(raw), text = m ? ` ${m} ` : ` ${raw} `;
      return { raw, text, low: text.toLowerCase(), tight: String(raw).replace(/[\s()]/g, '') };
    });
    return { entry: e, order, names, tight: names.map(squash), inName, inWords, algs };
  });
  return { list, vocab: [...vocab.keys()], asked: new Map() };
}

/** How many letters are wrong (a swap of two neighbours counts once), or `max + 1` when more than `max`. */
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let two = null, one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (two && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
      row.push(v); if (v < best) best = v;
    }
    if (best > max) return max + 1;
    two = one; one = row;
  }
  return Math.min(one[b.length], max + 1);
}

/** For one word of the query: the words of the index it stands for. 3 the word itself, 2 its start, 1 with a typing slip. */
function hits(q, { vocab, asked }, loose = false) {
  const key = `${+loose}${q}`; if (!asked.has(key)) { if (asked.size > 300) asked.clear(); asked.set(key, meant(q, vocab, loose)); }
  return asked.get(key);
}
function meant(q, vocab, loose) {
  const found = new Map();
  vocab.forEach((w, i) => { if (w === q) found.set(i, 3); else if (w.startsWith(q)) found.set(i, 2); });
  if (!found.size && q.length >= 4 && !/\d/.test(q)) {
    const max = q.length >= 8 ? 2 : 1;
    vocab.forEach((w, i) => { if (w.length > 2 && distance(q, w, max) <= max) found.set(i, 1); });
  }
  // nothing so far: short words and beginnings may hold a slip as well ("t prm", "skwe")
  if (!found.size && loose && q.length >= 3 && !/\d/.test(q)) vocab.forEach((w, i) => { if (w.length > 2 && (distance(q, w, 1) < 2 || q.length > 3 && distance(q, w.slice(0, q.length), 1) < 2)) found.set(i, 1); });
  return found;
}

function nameScore(item, q, tight, found) {
  const { names } = item;
  if (names.includes(q) || item.tight.includes(tight)) return 1000;
  if (names.some(n => n.startsWith(q))) return 800;
  if (names.some(n => ` ${n} `.includes(` ${q} `))) return 750;
  if (item.tight.some(n => n.startsWith(tight))) return 700;
  let low = 3, named = false;
  for (const map of found) {
    // over the few words of the entry, not over every word the query could stand for: "t" stands for hundreds
    let best = 0, own = false;
    for (const i of item.inName) { const level = map.get(i); if (level) { own = true; if (level > best) best = level; } }
    for (const i of item.inWords) { const level = map.get(i); if (level > best) best = level; }
    if (!best) { low = 0; break; }
    named ||= own; if (best < low) low = best;
  }
  if (low > 1 && named) return low === 3 ? 620 : 600;
  if (tight.length >= 3 && item.tight.some(n => n.includes(tight))) return 500;
  if (low === 1 && named) return 300;
  return low ? 150 : 0;
}

const FILLER = new Set(('a an the wat how what why when where which who is are do does did can could i you me my it its to of for in on and or with about please find show '
  + 'что такое это как где когда почему зачем какой какая какие кто мне я мой моя мои меня в на с со для и или про о об по из к до за не ли найти наити покажи показать можно нужно'.replace(/й/g, 'и') ).split(' '));
/** Every entry that answers the query, the best first. Each: { entry, score, alg } (`alg` when the moves matched).
 *  When nothing does, it asks again in a kinder way: more typing slips, then without the small words, then without one of the words. */
export function search(index, query) {
  const first = ask(index, query); if (first.length || !String(query).trim() || movesOf(query) || slashes(String(query).trim())) return first;      // moves are meant exactly
  const words = normalise(query).split(' ').filter(Boolean).slice(0, 12), main = words.filter(w => !FILLER.has(w)).slice(0, 5);
  for (const loose of [false, true]) for (const list of [words, main]) if (list.length && (loose || list !== words)) { const r = ask(index, list.join(' '), loose); if (r.length) return r; }
  // a word that stands for nothing here only gets in the way; after that, the best two of the words decide
  const known = main.filter(w => hits(w, index, true).size);
  if (known.length && known.length < main.length) { const r = ask(index, known.join(' '), true); if (r.length) return r; }
  const pairs = known.length < 3 ? [] : known.flatMap((a, i) => known.slice(i + 1).map(b => ask(index, `${a} ${b}`, true))).filter(r => r.length);
  return pairs.sort((a, b) => b[0].score - a[0].score || a.length - b.length)[0] || [];
}

function ask(index, query, loose = false) {
  const raw = String(query).trim(), slash = slashes(raw), moves = slash ? '' : movesOf(raw);
  const q = normalise(raw), tight = squash(q);
  // several moves in a row are meant as moves, not as letters that start some words
  // only a clear run of moves leaves the names out: "UFR FDL" is letters of moves too, and names three places
  const clear = /['\u2019\d]/.test(raw) || raw.split(/\s+/).every(t => !movesOf(t).includes(' '));
  const asMoves = !!slash || moves.includes(' ') || /['2]/.test(moves), strict = !!slash || clear && (moves.split(' ').length > 2 || moves.includes("'"));
  if (!q && !asMoves) return [];
  const found = q && !strict ? q.split(' ').map(w => hits(w, index, loose)) : [];
  const want = ` ${moves}`, low = want.toLowerCase(), out = [];
  for (const item of index.list) {
    // "1LLL" is letters of moves as well, so what is called exactly that is always found
    let score = !q ? 0 : !strict ? nameScore(item, q, tight, found) : item.names.includes(q) ? 1000 : 0, alg = null, size = 0;
    if (asMoves && score < 300) for (const a of item.algs) {
      const s = slash ? (a.tight.startsWith(slash) ? 220 : a.tight.includes(slash) ? 200 : 0)
        : a.text === `${want} ` ? 260 : a.text.startsWith(want) ? 230 : a.text.includes(want) ? 210 : a.low.startsWith(low) ? 190 : a.low.includes(low) ? 170 : 0;
      if (s > score || s && s === score && alg && a.raw.length < size) { score = s; alg = a.raw; size = a.raw.length; }
    }
    if (score) out.push({ entry: item.entry, score, alg, size, order: item.order });
  }
  // equal matches keep the order of the app; for moves the shorter alg comes first
  return out.sort((a, b) => b.score - a.score || (a.alg && b.alg ? a.size - b.size : 0) || a.order - b.order);
}

export const KINDS = [['case', 'Cases', 7], ['lesson', 'Lessons', 4], ['page', 'Pages', 4], ['setting', 'Settings', 3], ['word', 'Words', 2]];
/** By kind, a few of each. The kind with the best match comes first. */
export function group(results) {
  return KINDS.map(([kind, title, most], at) => { const all = results.filter(r => r.entry.kind === kind); return { kind, title, at, items: all.slice(0, most), more: Math.max(0, all.length - most) }; })
    .filter(g => g.items.length).sort((a, b) => b.items[0].score - a.items[0].score || a.at - b.at);
}

/** Other names people use for an event, by the name of its menu group. */
export const ALIASES = { '3x3': ['333', '3x3x3', 'cfop', 'кубик рубика', 'тройка'], 'One-handed': ['oh', 'one handed', '3x3 oh', 'одна рука'], '2x2': ['222', '2x2x2', 'pocket cube', 'двойка'], '4x4': ['444', 'revenge', 'четверка'], '5x5': ['555', 'professor', 'пятерка'], '6x6': ['666', 'шестерка'], '7x7': ['777', 'семерка'],
  Pyraminx: ['pyra', 'пираминкс', 'пирамидка'], Skewb: ['скьюб'], Megaminx: ['mega', 'minx', 'мегаминкс'], 'Square-1': ['sq1', 'square one', 'скваер', 'скваир'], FTO: ['face turning octahedron', 'octahedron', 'фто', 'октаэдр'], Blindfolded: ['bld', '3bld', 'blind', 'блайнд'], 'Fewest moves': ['fmc', 'fewest moves'], 'Multi-blind': ['mbld', 'multi bld', 'multiblind', 'мультиблайнд'] };

/** The settings, as the page words them: [where on the page, name, section, other words]. */
export const SETTINGS = [
  ['#lang', 'Language', 'Appearance', 'russian русский язык english translation'], ['#thememode', 'Theme', 'Appearance', 'dark light mode colour windows system'], ['#themes', 'Tone', 'Appearance', 'black slate blue forest green dusk violet mist attic paper marble grey theme'], ['#contrast', 'Contrast', 'Appearance', 'strong high readable accessibility'], ['[data-seg=oll]', 'OLL, PLL and F2L diagrams', 'Appearance', 'top down 3d pictures'],
  ['[data-seg=icons]', 'Icon style', 'Appearance', 'menu pictures solid puzzle words'],
  ['[data-seg=motion]', 'Motion', 'Appearance', 'animation reduced movement'], ['[data-seg=textsize]', 'Text size', 'Appearance', 'bigger smaller font zoom'], ['#myevents', 'My events', 'My events', 'menu hide show order more'],
  ['[data-seg=sq-scheme]', 'Square-1 colours', 'Appearance', 'sq1 black yellow scheme'], ['[data-seg=mega-scheme]', 'Megaminx colours', 'Appearance', 'black grey gray scheme'], ['[data-seg=fto-scheme]', 'FTO colours', 'Appearance', 'brown grey gray scheme'],
  ['[data-seg=palette]', 'Cube colours', 'Appearance', 'colour blind color blindness stickers palette'], ['#setupagain', 'Set up again', 'Help', 'welcome questions plan reset'],
  ['[data-atlas-set=atlasShow]', 'Atlas', 'Atlas', 'teacher coach guide figure hide show'], ['[data-atlas-set=atlasPace]', 'His words', 'Atlas', 'teacher speed typing word by word'], ['[data-atlas-set=atlasOffers]', 'Offer his help', 'Atlas', 'teacher guide suggestions stop off'],
  ['#lefthand', 'Left hand', 'Practice', 'left handed lefty mirror algs'], ['#set-new_per_day', 'New cases learned at once', 'Practice', 'per day'], ['#set-daily_goal', 'Daily review goal', 'Practice', ''],
  ['#set-target_oll', 'OLL target', 'Practice', 'time'], ['#set-target_pll', 'PLL target', 'Practice', 'time'], ['#set-target_f2l', 'F2L pair target', 'Practice', 'time'],
  ['#set-two_look_oll', 'Two-look OLL time', 'Practice', ''], ['#set-two_look_pll', 'Two-look PLL time', 'Practice', ''], ['#set-two_look_f2l', 'Unlearned F2L pair time', 'Practice', ''],
  ['#lessondepth', 'How much a lesson tells you', 'Practice', 'in short step by step why it works level depth detail'],
  ['#set-suggest', 'Suggest what to practise on the Today page', 'Practice', 'suggestions'], ['#set-hold_ms', 'How long you hold Space', 'Timer', 'timer delay arm start hold'], ['#set-time_digits', 'Decimals of a time', 'Timer', 'thousandths hundredths milliseconds exact digits'], ['#set-scramble_size', 'Size of the scramble', 'Timer', 'text bigger smaller font'],
  ['#set-inspection_calls', 'Call 8 and 12 seconds of the inspection', 'Timer', 'timer beep sound'], ['#set-call_sound', 'How the inspection is called', 'Timer', 'timer voice speak spoken say sound beep'], ['#set-running_clock', 'What the clock shows while a solve is running', 'Timer', 'timer hide time tenths seconds'], ['#set-any_key_stop', 'Any key stops the timer', 'Timer', 'timer keyboard stop'],
  ['#ownkeys', 'Keys', 'Keys', 'keyboard shortcuts hotkeys change own key bindings rebind'],
  ['#set-simple_mode', 'Simple mode', 'Practice', 'hide learn'], ['#triggers', 'Triggers', 'Triggers', 'colours move groups highlight'],
  ['#set-auto_update', 'Install new versions automatically', 'Updates', 'update'], ['#upcheck', 'Check for updates', 'Updates', 'version'],
  ['#export', 'Backup', 'Your data', 'export download save'], ['#import', 'Import a backup', 'Your data', 'restore file'], ['#backups', 'Automatic backups', 'Your data', 'restore copy folder cloud onedrive google drive'], ['#factory', 'Reset to factory settings', 'Your data', 'delete all data erase start over new'],
  ['#reportbug', 'Report a problem', 'Help', 'bug error log broken crash contact email help'], ['#reportidea', 'Suggest something', 'Help', 'idea request feature wish contact email'], ['#about', 'About', 'About', 'credits licence'],
];
