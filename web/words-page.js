// "Words cubers use": the glossary as cards by topic, with a search field.
import { $, esc, head } from './core.js';
import { WORDS } from './glossary.js';
import { PICTURES } from './word-pictures.js';
import { t } from './lang.js';

export const TOPICS = [
  ['The parts of a solve', ['cfop', 'cross', 'xcross', 'f2l', 'pair', 'slot', 'keyhole', 'oll', 'pll', 'twolook', 'auf', 'preauf', 'inspection', 'lookahead', 'neutral']],
  ['Seeing a case', ['recognition', 'headlights', 'block', 'bar', 'lopsided', 'lookalike', 'eo']],
  ['Moves and algs', ['alg', 'trigger', 'wide', 'slice', 'rotation', 'setup', 'insert', 'regrip', 'lockup', 'stm', 'tps']],
  ['Times and practice', ['average', 'pb', 'plustwo', 'dnf', 'review']],
  ['Blindfolded', ['memo', 'tracing', 'buffer', 'cycle', 'setupmoves', 'commutator', 'parity']],
  ['Big cubes and fewest moves', ['reduction', 'wing', 'centrepiece', 'skeleton', 'domino', 'conjugate', 'niss']],
];
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Whether every word typed is somewhere in the entry, in English or in the language of the app. */
export const fits = (id, text) => { const all = plain([...WORDS[id], ...WORDS[id].map(x => t(x || ''))].join(' ')); return plain(text).split(/\s+/).filter(Boolean).every(x => all.includes(x)); };
const card = id => { const [name, what, use, slip] = WORDS[id]; return `<article class="word" data-word="${id}"><div class="wpic">${PICTURES[id]?.() || ''}</div><div><h3>${esc(name)}</h3><p>${esc(what)}</p><p class="muted">${esc(use)}</p>${slip ? `<p class="wmiss"><b>Usual slip</b> ${esc(slip)}</p>` : ''}</div></article>`; };

export function renderWords(back, done) {
  $('#view').innerHTML = `<div class="page wordspage">${head('Words cubers use', back)}<p class="muted">Dotted words anywhere in the app show the same explanation when you point at them.</p>
    <div class="wfind"><input type="search" id="wq" placeholder="Search a word or what it means" aria-label="Search the words" autocomplete="off"><nav class="wtopics" aria-label="Topics">${TOPICS.map(([t], i) => `<button class="sm" data-topic="${i}">${esc(t)}</button>`).join('')}</nav></div>
    ${TOPICS.map(([t, ids], i) => `<section data-group="${i}"><h2>${esc(t)}</h2><div class="wordgrid">${ids.map(card).join('')}</div></section>`).join('')}
    <p id="wnone" class="muted" role="status" hidden>No word here fits. Try a shorter one.</p></div>`;
  const cards = [...$('#view').querySelectorAll('[data-word]')], groups = [...$('#view').querySelectorAll('[data-group]')];
  $('#wq').oninput = e => {
    cards.forEach(c => { c.hidden = !fits(c.dataset.word, e.target.value); });
    groups.forEach(g => { g.hidden = ![...g.querySelectorAll('[data-word]')].some(c => !c.hidden); });
    $('#wnone').hidden = groups.some(g => !g.hidden);
  };
  $('#view').onclick = e => {
    const i = e.target.closest('[data-topic]')?.dataset.topic; if (i === undefined) return;
    if ($('#wq').value) { $('#wq').value = ''; $('#wq').oninput({ target: $('#wq') }); }
    groups[i].scrollIntoView({ block: 'start' });
  };
  done();
}
