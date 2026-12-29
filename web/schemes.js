// The other colour schemes some puzzles are sold in: one side has another colour. The pictures and the words follow together.
// No page code and no imports here, so the simulators, the texts and the tests can use it. colours.js keeps the choice.

/** For each event: the side that differs, what the settings call it, and its colours. The first one is what the app is written in. */
export const SCHEMES = {
  sq: { side: 'U', label: 'Square-1, across from white', of: { yellow: '#f2c31a', black: '#3a3a41' } },
  mega: { side: 'U', label: 'Megaminx, across from white', of: { grey: '#969ca6', black: '#3a3a41' } },
  fto: { side: 'BR', label: 'FTO, at the back on the right', of: { grey: '#969ca6', brown: '#80502f' } },
};
const chosen = {}, tints = [], texts = [];
const usual = event => Object.keys(SCHEMES[event].of)[0];
export const schemeOf = event => chosen[event] || usual(event);
const upper = w => w[0].toUpperCase() + w.slice(1);
/** A text of this event in the colours you chose. In these texts the usual word always means that side. */
export function say(event, text) {
  if (!SCHEMES[event] || schemeOf(event) === usual(event)) return text;
  const from = usual(event), to = schemeOf(event);
  return text.replace(new RegExp(`\\b(${from}|${upper(from)})\\b`, 'g'), w => w === from ? to : upper(to));
}
/** A title that was written down earlier, maybe with another choice, in the colours of now. */
export function sayNow(event, title) {
  if (!SCHEMES[event]) return title;
  return title.replace(new RegExp(`\\b(${Object.keys(SCHEMES[event].of).join('|')})\\b`, 'gi'), w => w === w.toLowerCase() ? schemeOf(event) : upper(schemeOf(event)));
}
/** Texts kept in an object: they change in place now and whenever the choice changes. `keys` limits it to these. Gives the object back. */
export function dressed(event, obj, keys = Object.keys(obj)) {
  if (!SCHEMES[event]) return obj;
  const word = new RegExp(`\\b${usual(event)}\\b`, 'i');
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string') { if (word.test(v)) { texts.push([event, obj, k, v]); obj[k] = say(event, v); } }
    else if (v && typeof v === 'object') dressed(event, v);
  }
  return obj;
}
/** The colours of a simulator, by side. */
export function tinted(event, colours) { tints.push([event, colours]); paint(event, colours); return colours; }
const paint = (event, colours) => { const s = SCHEMES[event]; colours[s.side] = s.of[schemeOf(event)]; };
/** `choice`: { event: colour }. What is missing or unknown is as usual. */
export function setSchemes(choice) {
  for (const event of Object.keys(SCHEMES)) chosen[event] = Object.hasOwn(SCHEMES[event].of, choice?.[event]) ? choice[event] : usual(event);
  tints.forEach(([event, colours]) => paint(event, colours));
  texts.forEach(([event, obj, k, v]) => { obj[k] = say(event, v); });
}
