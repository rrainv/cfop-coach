// The language of the app. The pages are written in English; with another language on, every text that appears is looked up in
// lang/<code>.json and replaced. What the list does not have stays English. Algs, letters and what you typed are never touched.
//
// The list: { "English": "Translated" }. A number, also the one in 3x3 or F2L, stands for any number; both have as many, in the same order. {} is any other word, such as the name of a
// case, and {0}, {1} are parts of a sentence with a look of their own, such as a bold word or a button; they may change places.
// Russian counts in three ways: "5 [ход|хода|ходов]" picks the word that fits the number before it.
import { request } from './net.js';
import { store } from './store.js';

export const LANGS = [['en', 'English', ''], ['ru', 'Русский', 'Меню, гиды Атласа, уроки и подсказки всех дисциплин. Названия случаев и алгоритмов остаются на английском.']];
export const langNow = () => LANGS.some(([k]) => k === store.getItem('lang')) ? store.getItem('lang') : 'en';
const SKIP = '.alg,.mv,.memo,.pairc,.scr,script,style,textarea,[contenteditable],[data-raw]', ATTRS = ['title', 'placeholder', 'aria-label'];
const NUM = /\d+(?:[.:,]\d+)*/g, WORD = /[A-Za-z]{2}/;
const SCHEME = [['black', 'yellow', 'жёлт', 'чёрн'], ['black', 'grey', 'сер', 'чёрн'], ['brown', 'grey', 'сер', 'коричнев']], up = w => w[0].toUpperCase() + w.slice(1);
const LINES = /^(?:(?:To repeat|Learning|New): [^.]+\.(?: |$))+$/;       // the names a plan puts in one line: "Learning: Pi, Peanut. New: T perm."
const NAME = /^(?:[A-Z\d](?!.*[.!?] )[^]{0,39}|[−+]\d[\d:.,]*|(?:ao|mo)\d+|main|[rludfbmesxyz][2']{0,2}|[A-Z]:\\[^]{0,240})$/;  // what {} may be: a name such as T perm or OLL 45, a move or a folder, never half a sentence
const was = new WeakMap();                 // text node: { en, now }
/** Texts that were met and are not in the list, for whoever writes one. */
export const missing = new Set();

let words = null, open = [], known = new Map();
const made = new Set();                   // our own translations, which the page shows us again
/** Reads a list, for the page and for the tests. */
export function useWords(list) {
  const plain = s => s.replace(/\{\d\}|\d+(?:[.:,]\d+)*/g, m => m[0] === '{' ? m : '#');
  words = list && new Map(Object.entries(list).map(([k, v]) => [plain(k), plain(v)])); known = new Map();
  const fixed = k => k.replaceAll('{}', '').length;                                                // the sentence with the most words of its own first
  open = [...(words || [])].filter(([k]) => k.includes('{}')).sort(([a], [b]) => fixed(b) - fixed(a)).map(([k, v]) => [new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}/g, '(.+?)')}$`), v]);
}
const fill = (text, sign, values) => { let i = 0; return text.replaceAll(sign, () => values[i++] ?? ''); };
/** "5 [ход|хода|ходов]": the word that goes with the last number before the brackets. */
const counted = text => { let now = text, was; while (now.includes('|') && now !== was) { was = now; now = choose(now); } return now; };         // one number can have two words that go with it
const choose = text => text.replace(/(\d+(?:[.:,]\d+)*)([^\d[\]]*)\[([^|[\]]+)\|([^|[\]]+)\|([^|[\]]+)\]/g, (_, n, gap, one, few, many) => {
  const a = n % 10, b = n % 100;
  return n + gap + (/\D/.test(n) ? few : a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many);
});
/** A sentence of the list in which {} stands for a name, or null. */
function named(core) {
  const nums = core.match(NUM) || [], key = core.replace(NUM, '#');
  for (const [re, v] of open) {
    if (!re.test(key)) continue;
    // the numbers inside the open words come back first, then those of the sentence itself
    let n = 0; const own = [];
    const at = core.match(new RegExp(re.source.replace(/#/g, '(?:\\d+(?:[.:,]\\d+)*)')));
    if (!at) continue;
    const parts = at.slice(1); if (!parts.every(p => NAME.test(p))) continue;
    const inside = parts.flatMap(p => p.match(NUM) || []);
    for (const x of nums) if (x === inside[n]) n++; else own.push(x);
    return counted(fill(counted(fill(v, '#', own)), '{}', parts.map(p => t(p))));      // the number may be in an open place as well
  }
  return null;
}
/** Titles with commas between them, in the language that is on, or null. A title may have a comma of its own. */
function names(text) {
  const all = text.split(', ');
  for (let n = all.length; n; n--) {
    const first = all.slice(0, n).join(', '); if (!words.has(first.replace(NUM, '#'))) continue;
    if (n === all.length) return t(first);
    const rest = names(all.slice(n).join(', ')); if (rest) return `${t(first)}, ${rest}`;
  }
  return null;
}
/** One text in the language that is on. Unknown texts come back as they are. */
export function t(text) {
  if (!words || !WORD.test(text)) return text;
  if (known.has(text)) return known.get(text);
  const core = text.trim().replace(/\s+/g, ' '), nums = core.match(NUM) || [], key = core.replace(NUM, '#');
  let to = words.has(key) ? counted(fill(words.get(key), '#', nums)) : null;
  // a lesson with its number: "4. The last corners", "Next: 5. The seven tops", "Pyraminx: 9. Find the yellow edge first"
  const h = to === null && core.match(/^([^.:]{2,30}: )?(\d+\. )(\S[^]*)$/);
  if (h && (words.has(h[3].replace(NUM, '#')) || named(h[3]) !== null)) to = `${h[1] ? h[1] === 'Next: ' ? `${t('Next:')} ` : `${t(h[1].slice(0, -2))}: ` : ''}${h[2]}${t(h[3])}`;
  const go = to === null && core.match(/^Next: (\S[^]*)$/);        // the button at the end of a lesson: "Next: Planning the cross"
  if (go && (words.has(go[1].replace(NUM, '#')) || named(go[1]) !== null)) to = `${t('Next:')} ${t(go[1])}`;
  // a word before names of lessons: "Open: The last corners", "After that: Free pairs, An even pace."
  const list = to === null && core.match(/^(After that|Open|Next lesson): (\S[^]*?)(\.?)$/), had = list && names(list[2]);
  if (had) to = `${t(`${list[1]}:`)} ${had}${list[3]}`;
  const opens = to === null && core.startsWith('Open: ') && core.slice(6), says = opens && t(opens);              // what a screen reader says for a button: "Open: " and a whole sentence
  if (opens && says !== opens) to = `${t('Open:')} ${says}`;
  // a button of the cube you turn: the move, then the move in words
  const b = to === null && core.match(/^((?:\d?[A-Z]{1,2}w?|[a-z]|[-\d,]+|\/)[2']{0,2}\. )(\S[^]*)$/);
  if (b && words.has(b[2].replace(NUM, '#'))) to = b[1] + t(b[2]);
  to ??= named(core);
  if (to === null && LINES.test(core)) to = core.replace(/(To repeat|Learning|New): ([^.]+)\./g, (_, label, names) => `${t(`${label}:`)} ${names.split(', ').map(t).join(', ')}.`);
  // a clue is put together from sentences: it is translated when every one of them is known, never by half
  if (to === null) {
    const parts = core.split(/(?<=[.?]|Then:) (?=[A-Z\d])/);
    const each = parts.length > 1 ? parts.map(p => words.has(p.replace(NUM, '#')) ? t(p) : named(p)) : [null];
    if (each.every(p => p !== null)) to = each.join(' ');
  }
  // a puzzle with black where others have yellow or grey, or brown for grey, says so in its texts, and every form of the word goes the same way
  for (const [is, was, stem, other] of SCHEME) {
    if (to !== null || !new RegExp(`\\b${is}\\b`, 'i').test(core)) continue;
    const usual = core.replaceAll(is, was).replaceAll(up(is), up(was)), said = t(usual);
    missing.delete(usual.replace(NUM, '#')); if (said !== usual) to = said.replace(new RegExp(`(${stem}|${up(stem)})(?=(?:ый|ые|ым|ыми|ых|ую|ое|ого|ая|ому|ой|ом|о)(?![а-яё]))`, 'g'), x => x === stem ? other : up(other));
  }
  if (to === null) { if (!made.has(text)) missing.add(key); } else made.add(to);
  const out = to === null ? text : text.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + to + b);
  if (known.size > 20000) { known.clear(); made.clear(); }
  known.set(text, out); return out;
}
/** The English behind a text on the page, for code that looks for one. */
export const english = el => [...el.childNodes].map(n => n.nodeType === 3 ? was.get(n)?.now === n.data ? was.get(n).en : n.data : english(n)).join('');

function textNode(n) {
  if (was.get(n)?.now === n.data) return;
  const to = t(n.data); if (to === n.data) return;
  was.set(n, { en: n.data, now: to }); n.data = to;
}
/** The same for a text with parts of their own: each sentence counts its {0}, {1} from the start, as it stands in the list. */
function bySentence(key) {
  const list = key.split(/(?<=[.?]) (?=[A-Z{])/); if (list.length < 2) return null;
  const out = list.map(s => {
    const own = []; const plain = s.replace(/\{(\d)\}/g, (_, n) => { if (!own.includes(n)) own.push(n); return `{${own.indexOf(n)}}`; });
    return words.get(plain)?.replace(/\{(\d)\}/g, (_, n) => `{${own[n]}}`);
  });
  return out.every(Boolean) ? out.join(' ') : null;
}
/** A sentence with bold words or buttons in it is one text: "Turn {0} once." */
function sentence(el) {
  if (el.children.length === 0 || el.children.length > 9) return;
  const kids = [...el.childNodes], own = kids.filter(n => n.nodeType === 3 && WORD.test(n.data)); if (!own.length || own.some(n => was.get(n)?.now === n.data)) return;
  let i = 0; const text = kids.map(n => n.nodeType === 3 ? n.data : `{${i++}}`).join('').trim().replace(/\s+/g, ' ');
  const nums = text.replace(/\{\d\}/g, '').match(NUM) || [], key = text.replace(/\{\d\}|\d+(?:[.:,]\d+)*/g, m => m[0] === '{' ? m : '#'), to = words.get(key) ?? bySentence(key);
  if (!to) {
    // the glossary may have marked a word first: a sentence the list has only as plain text gives the marks up
    const marks = kids.filter(n => n.nodeType === 1 && n.classList.contains('gl'));
    if (marks.length) {
      let j = 0; const plain = kids.map(n => n.nodeType === 3 ? n.data : marks.includes(n) ? n.textContent : `{${j++}}`).join('').trim().replace(/\s+/g, ' '), bare = plain.replace(/\{\d\}|\d+(?:[.:,]\d+)*/g, m => m[0] === '{' ? m : '#');
      if (j ? words.has(bare) || bySentence(bare) : t(plain) !== plain) { marks.forEach(m => m.replaceWith(m.textContent)); el.normalize(); return sentence(el); }
    }
    return void missing.add(key);
  }
  const parts = [...el.children], pieces = counted(fill(to, '#', nums)).split(/(\{\d\})/).filter(Boolean);
  el.replaceChildren(...pieces.map(p => { const m = p.match(/^\{(\d)\}$/); if (m) return parts[+m[1]]; const n = document.createTextNode(p); was.set(n, { en: text, now: p }); return n; }));
}
const attributes = el => ATTRS.forEach(a => { const v = el.getAttribute(a); if (v) { const to = t(v); if (to !== v) el.setAttribute(a, to); } });
function walk(node) {
  if (node.nodeType === 3) return node.parentElement && !node.parentElement.closest(SKIP) ? textNode(node) : undefined;
  if (node.nodeType !== 1 || node.closest('svg')) return;
  if (!node.closest(SKIP)) { sentence(node); }
  attributes(node);
  if (node.matches(SKIP)) return;
  for (const n of [...node.childNodes]) n.nodeType === 3 ? textNode(n) : walk(n);
}
let watching = null;
/** Turns the chosen language on. English needs nothing at all. */
export async function applyLang() {
  const lang = langNow(); document.documentElement.lang = lang;
  if (lang === 'en') return;
  try { const r = await request(`lang/${lang}.json`); useWords(await r.json()); } catch { return; }
  walk(document.body);
  watching?.disconnect();
  watching = new MutationObserver(list => {
    for (const m of list) if (m.type === 'childList') { if (m.addedNodes.length > 1 && m.target.isConnected && !m.target.closest(SKIP)) sentence(m.target); m.addedNodes.forEach(n => n.isConnected && walk(n)); } else if (m.type === 'characterData') walk(m.target); else attributes(m.target);
  });
  watching.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
export function setLang(lang) { store.setItem('lang', lang); location.reload(); }
