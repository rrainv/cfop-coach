// The list of keys: in the settings, where each can be changed, and in the help window.
import { esc } from './html.js';
import { toast } from './core.js';
import { ACTIONS, PLACES, anyOwn, keyName, keyOf, pressed, refused, setKey, usualKeys } from './keys.js';

const FIXED = [['Ctrl + K', 'search everything: cases, lessons, pages, settings and words'], ['Ctrl + 1 to 9, 0', 'jump to an open section of the menu'], ['← →', 'previous or next case in an open case'],
  ['Enter', 'open the selected case'], ['A S D F', 'answer a quiz, like the digits 1 to 4'], ['Esc', 'close a panel, or leave practice']];
const first = s => s[0].toUpperCase() + s.slice(1);
const list = rows => rows.map(([k, d]) => `<tr><td><code>${esc(k)}</code></td><td>${d}</td></tr>`).join('');
/** Every key as a table, for the help window. */
export const keyTables = () => `${Object.entries(PLACES).map(([p, name]) => `<h3>${name}</h3><table class="table keylist">${list([...Object.keys(ACTIONS).filter(id => ACTIONS[id][0] === p && keyOf(id)).map(id => [keyName(keyOf(id)), first(ACTIONS[id][2])]), ...p === 'all' ? FIXED.map(([k, d]) => [k, first(d)]) : []])}</table>`).join('')}`;

export const keysHtml = () => `<div id="ownkeys">${Object.entries(PLACES).map(([p, name]) => `<h3>${name}</h3>${Object.keys(ACTIONS).filter(id => ACTIONS[id][0] === p).map(id => `<div class="field keyrow"><span>${first(ACTIONS[id][2])}</span><span class="row">
    <button data-takekey="${id}"></button><button class="ghost" data-nokey="${id}">Reset</button></span></div>`).join('')}`).join('')}
  </div><p class="keynote" role="status"></p><div class="row"><button id="usualkeys">Put all the usual keys back</button></div>
  <h3>These stay as they are</h3><table class="table keylist">${list(FIXED.map(([k, d]) => [k, first(d)]))}</table>`;

export function wireKeys(el) {
  const note = el.querySelector('.keynote'); let waits = null;
  const draw = () => {
    el.querySelectorAll('[data-takekey]').forEach(b => { const on = waits === b.dataset.takekey; b.textContent = on ? 'Press a key' : keyName(keyOf(b.dataset.takekey)); b.classList.toggle('on', on); });
    el.querySelectorAll('[data-nokey]').forEach(b => { const id = b.dataset.nokey; b.style.visibility = keyOf(id) === (ACTIONS[id][1][0] || '') ? 'hidden' : ''; });
    el.querySelector('#usualkeys').disabled = !anyOwn();
  };
  el.querySelectorAll('[data-takekey]').forEach(b => {
    const id = b.dataset.takekey;
    b.onclick = () => { waits = waits === id ? null : id; note.textContent = ''; draw(); };
    b.onblur = () => { if (waits === id) { waits = null; draw(); } };
    b.onkeyup = e => { if (e.key === ' ') e.preventDefault(); };                // Space is an answer here, not a click
    b.onkeydown = e => {
      if (waits !== id) return;
      if (e.key === 'Tab' || ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(e.key) || e.repeat) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { waits = null; return draw(); }
      const key = pressed(e), why = e.ctrlKey || e.metaKey || e.altKey ? 'Choose one key on its own, without Ctrl or Alt.' : refused(id, key);
      if (why) { note.textContent = why; return; }
      setKey(id, key); waits = null; note.textContent = ''; draw();
    };
  });
  el.querySelectorAll('[data-nokey]').forEach(b => { b.onclick = () => {
    const id = b.dataset.nokey, usual = ACTIONS[id][1][0] || '', why = usual && refused(id, usual); if (why) { note.textContent = why; return; }
    setKey(id, null); note.textContent = ''; draw();
  }; });
  el.querySelector('#usualkeys').onclick = () => { usualKeys(); note.textContent = ''; draw(); toast('The usual keys are back'); };
  draw();
}
