// How a button on "What is new" and "What can it do?" opens the thing it is about.
import { $, S, toast } from './core.js';
import { store } from './store.js';
import { switchTab } from './app.js';

export const to = (...a) => () => switchTab(...a), cross = mode => () => { store.setItem('crossPage', mode); return switchTab('cross'); };
/** The timer, with the keyboard on one of its parts. The cube on the screen and a relay have fewer parts, so it leaves them. */
export const timer = (sel, event) => async () => { if (sel !== '#tscreen') S.screen = false; await switchTab('timer', event || (S.timerEvent === 'relay' ? '3x3' : undefined)); setTimeout(() => { const el = $(sel); el?.scrollIntoView({ block: 'center' }); el?.focus(); }, 300); };
/** A page, scrolled to one of its parts. */
export const part = (tab, sel, arg) => async () => {
  await switchTab(tab, arg); const gen = S.gen; let tries = 0;
  const look = () => {                                     // a long history takes a moment, and some parts need more solves than there are
    const el = $(sel); if (S.gen !== gen) return;
    if (el?.offsetHeight) el.scrollIntoView({ block: 'start' });
    else if (++tries < 16) setTimeout(look, 250); else if (tab === 'stats') toast('There are not enough solves for this yet.');
  };
  setTimeout(look, 500);
};
