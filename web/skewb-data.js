// The Skewb cases, what you know of them, and how the app draws them.
import { dataOf } from './event-data.js';
import { likeOf } from './own-goals.js';
import { esc } from './html.js';
import { mountSkewb, only, skewbPic } from './skewb3d.js';

export const SK = dataOf('skewb');
export const SETS = [
  ['corners', 'Corners', 'The layer is done. Two cases, and the centres wait.'], ['centres', 'Centres', 'Layer and corners are done. One alg does the rest.'],
  ['all', 'All at once', 'The layer is done. One alg does the corners and the centres.'],
  ['twist-corners', 'Twisted: corners', 'One corner of the layer is twisted. Bring all corners right, then do the centres.'], ['twist', 'Twisted: one alg', 'One corner of the layer is twisted. One alg does everything. The short cases only.']];
SK.sets = SETS;
export const CORNERS = [['pi', 'Pi'], ['peanut', 'Peanut'], ['done', 'Right already']];
export const cornersOf = c => c.like || c.set.startsWith('twist') ? '' : c.set === 'centres' ? 'done' : /^Pi/.test(c.set === 'corners' ? c.name : c.clue) ? 'pi' : 'peanut';
/** The corner cases say nothing about the centres, so those are grey. */
const paint = c => net => likeOf(c) === 'corners' || c.set === 'twist-corners' ? only(net, p => p.length > 1) : net;
export const picOf = (c, size, view = 'flat') => skewbPic(paint(c)(c.net), size, view);
export const algHtml = a => `${a.turn ? `<span class="pre" title="Turn the puzzle like this first">${esc(a.turn)}</span> ` : ''}<span class="alg">${esc(a.alg)}</span>`;
export const player = (host, o) => mountSkewb(host, { ...o, paint: o.case ? paint(o.case) : x => x });
export const odds = c => !c.odds ? '' : c.set === 'twist-corners' ? 'One in 18 when a corner of the layer is twisted.'
  : c.set === 'twist' ? 'One position of 1,080 with a twisted layer corner.' : c.set === 'corners' ? 'Four of nine layers end like this. In one of nine the corners are right already.'
  : c.set === 'centres' ? `Once in ${Math.round(60 / c.odds)} times when the corners are right.` : `Once in ${Math.round(540 / c.odds)} times after a layer.`;
