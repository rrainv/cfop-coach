// Your own keys. The pages listen to the usual keys and know nothing of this: a key you chose is passed on as the usual one, before
// any page hears it, and a usual key that no longer means anything is kept from them. Also lets letter keys work while the keyboard
// is set to another alphabet, by where they lie.
import { store } from './store.js';
import { blocked } from './dialog.js';

/** id: [where, the usual keys, what it does, a button to press in place of a key]. The first usual key is the one the pages get. */
export const ACTIONS = {
  space: ['all', [' '], 'In a drill: you know the case, then you are done. On the timer: hold, release to start, press to stop. With Steps on, press after each step'],
  search: ['all', ['/'], 'search the cases'],
  help: ['all', ['?'], 'this list'],
  next: ['timer', ['n'], 'next scramble'],
  before: ['timer', [], 'the scramble before', '#tPrev'],
  lock: ['timer', [], 'keep this scramble, or let it change again', '#tLock'],
  plus: ['timer', ['2'], '+2 for the solve you just did, and again to take it off'],
  dnf: ['timer', ['d'], 'DNF for the solve you just did, and again to take it off'],
  remove: ['timer', ['delete', 'backspace'], 'delete the last solve, with Undo'],
  comment: ['timer', ['c'], 'a comment on the last solve'],
  large: ['timer', ['l'], 'large timer, and back with the same key or Esc'],
  again: ['drill', ['1'], 'Again, or the first answer'],
  hard: ['drill', ['2'], 'Hard, or the second answer'],
  good: ['drill', ['3'], 'Good, or the third answer'],
  easy: ['drill', ['4'], 'Easy, or the fourth answer'],
  peek: ['drill', ['h'], 'look at the alg'],
  missed: ['drill', ['x'], 'in an exam or a speed round: you did not know it'],
};
export const PLACES = { all: 'Everywhere', timer: 'On the timer', drill: 'In drills and quizzes' };
const NAMES = { ' ': 'Space', delete: 'Delete', backspace: 'Backspace', insert: 'Insert' };
export const keyName = k => k ? NAMES[k] || k.toUpperCase() : 'No key';

let kept = null;
const mine = () => { if (!kept) { try { kept = JSON.parse(store.getItem('keys') || '{}') || {}; } catch { kept = {}; } } return kept; };
/** The key of an action now, '' for none. */
export const keyOf = (id, own = mine()) => typeof own[id] === 'string' ? own[id] : ACTIONS[id][1][0] || '';
const changed = (id, own) => keyOf(id, own) !== (ACTIONS[id][1][0] || '');
export const anyOwn = () => Object.keys(ACTIONS).some(id => changed(id, mine()));

/** The key of an event as one word. A letter of another alphabet counts as the letter that lies there on a Latin keyboard. */
export function pressed(e) {
  const k = String(e.key || '').toLowerCase();
  return k.length === 1 && k > '\u007f' && /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : k;
}
/** What a key does here: {to: the usual key}, {click: a button}, {off: true} when it means nothing any more, null to leave it alone. */
export function route(key, place, own) {
  const here = Object.keys(ACTIONS).filter(id => ACTIONS[id][0] === 'all' || ACTIONS[id][0] === place);
  const id = here.find(x => keyOf(x, own) === key);
  if (id) return ACTIONS[id][3] ? { click: ACTIONS[id][3] } : { to: ACTIONS[id][1][0] };
  // Space stays what it is, so that nobody is ever locked out of the clock
  return key !== ' ' && here.some(x => changed(x, own) && ACTIONS[x][1].includes(key)) ? { off: true } : null;
}
/** Why this key cannot be used for the action, or '' when it can. */
export function refused(id, key, own = mine()) {
  if (!(key.length === 1 && key >= ' ' || ['delete', 'backspace', 'insert'].includes(key))) return 'This key is needed for something else. Choose a letter, a digit or a sign.';
  if (key === ' ' && id !== 'space') return 'Space belongs to the clock.';
  if ('asdf'.includes(key) && ACTIONS[id][0] !== 'timer') return 'A, S, D and F answer the questions of a quiz.';
  const place = ACTIONS[id][0], meets = x => x !== id && (place === 'all' || ACTIONS[x][0] === 'all' || ACTIONS[x][0] === place);
  const other = Object.keys(ACTIONS).find(x => meets(x) && keyOf(x, own) === key);
  return other ? `${keyName(key)} is taken: ${ACTIONS[other][2]}.` : '';
}
/** Gives an action another key; null puts the usual one back, '' leaves it without one. */
export function setKey(id, key) {
  const own = { ...mine() }; if (key === null || key === (ACTIONS[id][1][0] || '')) delete own[id]; else own[id] = key;
  kept = own; Object.keys(own).length ? store.setItem('keys', JSON.stringify(own)) : store.removeItem('keys');
}
export function usualKeys() { kept = {}; store.removeItem('keys'); }

const typing = e => e.target?.matches?.('input,select,textarea,[contenteditable],[data-takekey]');
const passed = new WeakSet();
function hear(e) {
  if (passed.has(e) || e.ctrlKey || e.metaKey || e.altKey || typing(e) || blocked() || document.querySelector('#view [data-ownkeys="page"]') || e.target?.closest?.('[data-ownkeys]')) return;
  const view = document.querySelector('#view'), place = view?.querySelector('#tNew') ? 'timer' : 'drill', key = pressed(e), way = route(key, place);
  if (!way || way.to === String(e.key).toLowerCase()) return;
  const runs = view?.querySelector('.clock.run');
  if (runs && way.to !== ' ') return;                                          // any key may stop the clock, and no other key does anything now
  e.stopImmediatePropagation(); if (way.off) return;
  e.preventDefault();
  if (way.click) { if (e.type === 'keydown' && !e.repeat) view.querySelector(way.click)?.click(); return; }
  const again = new KeyboardEvent(e.type, { key: way.to, code: way.to === ' ' ? 'Space' : '', repeat: e.repeat, bubbles: true, cancelable: true });
  passed.add(again); (way.to === ' ' ? document.body : e.target).dispatchEvent(again);
}
/** The keys written on the buttons follow what you chose. */
function rewrite() {
  if (!anyOwn()) return;
  const place = document.querySelector('#view #tNew') ? 'timer' : 'drill';
  for (const k of document.querySelectorAll('#view kbd')) {
    const was = k.dataset.usual ||= k.textContent.trim(), id = Object.keys(ACTIONS).find(x => ['all', place].includes(ACTIONS[x][0]) && ACTIONS[x][1].some(u => keyName(u) === was));
    const now = id && changed(id, mine()) ? keyName(keyOf(id)) : was; if (k.textContent !== now) k.textContent = now;
  }
}
export function startKeys() {
  addEventListener('keydown', hear, true); addEventListener('keyup', hear, true);
  new MutationObserver(rewrite).observe(document.querySelector('#view'), { childList: true, subtree: true });
}
