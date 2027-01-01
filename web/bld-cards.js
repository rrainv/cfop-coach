// Flashcards for letter pairs: the desk with the choices and the numbers, and the cards themselves. The server chooses and plans (app/cards_api.py).
import { $, S, api, cancelTimers, esc, onViewKey, post, put, toast } from './core.js';
import { store } from './store.js';
import { comeBack, counts, draw, right, roundOf, waits, without } from './card-rules.js';

const USUAL = { ask: 'word', new: 10, most: 100, order: 'mixed', first: '', type: false };
const prefs = () => { let p = {}; try { p = JSON.parse(store.getItem('bldCards') || '{}') || {}; } catch { /* the usual ones then */ } return { ...USUAL, ...p }; };
const keep = x => store.setItem('bldCards', JSON.stringify({ ...prefs(), ...x }));
const ASK = [['word', 'Letters, then word'], ['letters', 'Word, then letters'], ['both', 'Both ways round']];
const EXTRA = [['forgotten', 'Missed this week'], ['learning', 'Still being learned'], ['tomorrow', 'Due by tomorrow'], ['all', 'Every card you started']];
const NEW = [0, 5, 10, 15, 20, 30, 50], REVIEWS = [[50, '50'], [100, '100'], [200, '200'], [10000, 'All of them']];
const url = (p, more = {}) => '/api/cards?' + new URLSearchParams({ ask: p.ask, new: p.new, most: p.most, order: p.order, first: p.first, ...more });
const options = (list, now) => list.map(([v, l]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${l}</option>`).join('');
const chip = (x, button = '') => `<span class="pill cardchip"><b>${x.pair}</b> <span translate="no">${esc(x.word)}</span>${button}</span>`;

/** The desk. `go`: the cards the Reviews page wants, which start at once. */
let asked = 0;
export async function mountCards(body, { go = null } = {}) {
  const gen = S.gen, mine = ++asked, late = () => mine !== asked || gen !== S.gen || !body.isConnected;
  if (go) { const r = await api(url({ ...USUAL, ask: 'both' }, { only: go.join(',') })); if (!late()) play(body, r.cards, {}); return; }
  const p = prefs(), [today, o] = await Promise.all([api(url(p)), api('/api/cards/overview?ask=' + p.ask)]);
  if (late()) return;
  const n = counts(roundOf(today.cards)), most = Math.max(1, ...o.days), again = () => mountCards(body);
  const when = i => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(Date.now() + i * 864e5).toLocaleDateString(store.getItem('lang') === 'ru' ? 'ru-RU' : 'en-GB', { weekday: 'short', day: 'numeric' });
  body.innerHTML = `<section class="gstep upnext cdesk"><div><h2>Cards for today</h2>
      <p class="ccounts"><span><b>${n.fresh}</b> new</span><span><b>${n.steps}</b> being learned</span><span><b>${n.old}</b> reviews</span></p>
      <p class="muted">${!today.cards.length ? 'Nothing is waiting. Take more new cards below, or practise some again.' : today.waiting ? `${today.waiting} more wait for another day.` : 'Say the answer in your head, turn the card, and tell the app how it went. It decides when the card comes back.'}</p></div>
      <button class="primary" id="cgo" ${today.cards.length ? '' : 'disabled'}>Start (Space)</button></section>
    <section class="gstep"><h2>What the cards ask</h2><div class="row cset"><div class="seg" id="cask" role="group" aria-label="What the cards ask">${ASK.map(([k, l]) => `<button data-v="${k}" class="${k === p.ask ? 'on' : ''}" aria-pressed="${k === p.ask}">${l}</button>`).join('')}</div>
      <label>New cards a day <select data-p="new">${options(NEW.map(x => [x, x]), p.new)}</select></label><label>Reviews a day <select data-p="most">${options(REVIEWS, p.most)}</select></label>
      <label>New ones come <select data-p="order">${options([['mixed', 'mixed'], ['az', 'from A to Z']], p.order)}</select></label>
      <label>Only pairs that begin with <input data-p="first" class="alg" style="width:8.5em" maxlength="24" value="${esc(p.first)}" placeholder="all letters" autocomplete="off" spellcheck="false"></label>
      <label><input type="checkbox" data-p="type" ${p.type ? 'checked' : ''}> Type the answer</label></div>
      <p class="muted">In a solve you turn letters into words while you memorise, and words back into letters while you turn. Both ways round have a plan of their own, and never come on the same day. A new card without a word asks you to choose one.</p></section>
    <section class="gstep"><h2>Practise again, without changing the plan</h2><div class="row" id="cextra">${EXTRA.map(([k, l]) => `<button data-extra="${k}" ${o.started ? '' : 'disabled'}>${l}</button>`).join('')}</div></section>
    <section class="gstep"><h2>How it stands</h2><p class="ccounts"><span><b>${o.started}</b> of ${o.possible} started</span><span><b>${o.known}</b> known</span><span><b>${o.kept.n >= 20 ? `${Math.round(100 * o.kept.good / o.kept.n)}%` : '…'}</b> ${o.kept.n >= 20 ? 'still known when they came back, last 30 days' : 'still known when they come back: shown after 20 reviews'}</span></p>
      <div class="cdays" role="img" aria-label="Cards due on the next 14 days">${o.days.map((x, i) => `<div title="${x}"><i>${x || ''}</i><u style="height:${Math.round(64 * x / most)}px"></u><span>${when(i)}</span></div>`).join('')}</div></section>
    ${o.hard.length ? `<section class="gstep"><h2>Hard to keep</h2><p class="muted">You have forgotten these six times or more. Another review will not help much, but a stranger or funnier word often does.</p><div class="row">${o.hard.map(x => chip(x, ` <button class="ghost sm" data-word="${x.pair}">Change the word</button>`)).join('')}</div></section>` : ''}
    ${o.aside.length ? `<section class="gstep"><h2>Set aside</h2><div class="row">${o.aside.map(x => chip(x, ` <button class="ghost sm" data-back="${x.deck}:${x.pair}">Take it back</button>`)).join('')}</div></section>` : ''}`;
  const start = () => { if (!today.cards.length) return; off(); play(body, today.cards, { type: p.type }); };
  const off = onViewKey(e => { if (e.code === 'Space' && !e.repeat && !e.target.matches?.('input,select,button,summary')) { e.preventDefault(); start(); } });
  const redo = x => { off(); today.cards = []; keep(x);          // a press on Start in the same moment must not play the old ones
     again().catch(e => toast(e.message)); };
  body.querySelector('#cgo').onclick = start;
  body.querySelector('#cask').onclick = e => { const v = e.target.dataset.v; if (v && v !== p.ask) redo({ ask: v }); };
  body.querySelectorAll('[data-p]').forEach(x => { x.onchange = () => { const k = x.dataset.p;
    redo({ [k]: k === 'type' ? x.checked : k === 'first' ? [...new Set(x.value.toUpperCase().replace(/[^A-Z]/g, ''))].join('') : k === 'order' ? x.value : +x.value }); }; });
  body.querySelector('#cextra').onclick = async e => {
    const extra = e.target.dataset.extra; if (!extra) return;
    const r = await api(url(p, { extra })).catch(err => (toast(err.message), null)); if (!r || late()) return;
    if (!r.cards.length) return toast('There are no such cards now.');
    off(); play(body, r.cards, { type: p.type, extra: true });
  };
  body.querySelectorAll('[data-back]').forEach(b => { b.onclick = async () => { const [deck, pair] = b.dataset.back.split(':'); try { await post('/api/cards/aside', { deck, pair, on: false }); } catch (err) { return toast(err.message); } if (!late()) { off(); again(); } }; });
  body.querySelectorAll('[data-word]').forEach(b => { b.onclick = async () => { const { ask } = await import('./dialog.js'), pair = b.dataset.word, x = o.hard.find(h => h.pair === pair), word = await ask({ title: `A new word for ${pair}`, input: x.word }); if (word === null) return; try { await put('/api/bld/word/' + pair, { word }); } catch (err) { return toast(err.message); } if (!late()) { off(); again(); } }; });
}

const RATE = [['1', 'Again'], ['2', 'Hard'], ['3', 'Good'], ['4', 'Easy']];
/** The cards. `extra`: practice that leaves the plan alone, with only Again and Good. */
function play(body, cards, { type = false, extra = false }) {
  cancelTimers();                                             // the keys of the desk end here
  const gen = S.gen, late = () => gen !== S.gen || !body.isConnected, round = roundOf(cards), past = [], done = { n: 0, again: 0 };
  let card = null, open = false, turned = -1e9, t0 = 0, ms = 0, busy = false;
  body.innerHTML = `<div class="drill cards"><div class="chead"><span class="ccounts" aria-live="off"></span><button class="ghost sm" id="cend">End</button></div>
    <div class="cface panel"><div class="cfront" aria-live="polite"></div><div class="cback" id="cback"><div class="canswer"></div><div class="cword row"></div><div class="cideas row"></div></div></div>
    <form class="ctype" ${type ? '' : 'hidden'}><input id="csaid" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer"><span class="muted" id="cverdict" role="status"></span></form>
    <div class="cbar"><button class="primary" id="cshow">Show the answer (Space)</button><div class="crate">${RATE.filter(([k]) => !extra || k === '1' || k === '3').map(([k, l]) => `<button data-r="${k}"><small></small><span>${k} ${l}</span></button>`).join('')}</div></div>
    <div class="row center cfoot"><button class="ghost sm" id="cundo" disabled>Undo (Z)</button><button class="ghost sm" id="clater">Not today (B)</button>${extra ? '' : '<button class="ghost sm" id="caside">Set aside (S)</button>'}<button class="ghost sm" id="cedit">Change the word (E)</button></div></div>`;
  const q = s => body.querySelector(s), box = q('.cards'), said = q('#csaid');
  const show = () => {
    const c = card && counts({ rest: round.rest, back: round.back }), kind = card.new ? 'fresh' : card.learning ? 'steps' : 'old'; c[kind]++;
    q('.ccounts').innerHTML = extra ? `<span><b>${c.fresh + c.steps + c.old}</b> to go</span>` : [['fresh', 'new'], ['steps', 'being learned'], ['old', 'reviews']].map(([k, l]) => `<span class="${k === kind ? 'on' : ''}"><b>${c[k]}</b> ${l}</span>`).join('');
    const ask = card.deck === 'word';
    q('.cfront').innerHTML = ask ? `<b class="pairc">${card.pair}</b><span class="muted">Which word?</span>` : `<b class="cw" translate="no">${esc(card.word)}</b><span class="muted">Which letters?</span>`;
    q('.canswer').innerHTML = ask ? card.word ? `<b class="cw" translate="no">${esc(card.word)}</b>` : '<span class="muted">This pair has no word yet. Choose one, or type your own.</span>' : `<b class="pairc">${card.pair}</b>`;
    q('.cword').innerHTML = q('.cideas').innerHTML = ''; q('#cverdict').textContent = ''; said.value = ''; said.disabled = false;
    q('.crate').querySelectorAll('button').forEach(b => { b.querySelector('small').textContent = extra ? '' : waits(card.next[b.dataset.r - 1]); });
    open = false; box.classList.remove('open'); q('#cundo').disabled = !past.length; t0 = performance.now();
    if (type) said.focus({ preventScroll: true });
  };
  const next = () => { card = draw(round, Date.now()); if (card) return show(); finish(); };
  const finish = () => {
    off();
    body.innerHTML = `<div class="drill"><h3>That was the last pair</h3><p class="muted">${done.n} ${done.n === 1 ? 'answer' : 'answers'}, ${done.again} of them to see again.</p><p class="row center"><button class="primary" id="again">Back to the cards</button><button class="ghost" id="cback1" ${past.length ? '' : 'disabled'}>Undo the last answer</button></p></div>`;
    q('#again').onclick = () => { cancelTimers(); mountCards(body).catch(e => toast(e.message)); };
    q('#cback1').onclick = async () => { const x = past.at(-1); if (await takeBack(x)) { cancelTimers(); play(body, [x.card], { type, extra }); } };
  };
  const turn = () => {
    if (open || !card) return;
    ms = performance.now() - t0; open = true; box.classList.add('open'); said.disabled = true; said.blur();
    if (type && said.value.trim()) { const ok = right(card, said.value); q('#cverdict').textContent = ok ? 'That is right.' : 'Not the same. Compare it with the card.'; q('#cverdict').className = ok ? 'ok' : 'bad'; }
    if (card.deck === 'word' && !card.word) edit(false);
    else if (card.hard) q('.cword').innerHTML = '<span class="muted">You have forgotten this one six times or more. Another word may stick better.</span>';
  };
  /** The word of this pair, to change it: a field, and the ideas there are. */
  const edit = async (focus = true) => {
    if (!open) turn();
    const c = card; q('.cword').innerHTML = `<input id="cnew" maxlength="120" value="${esc(c.word)}" placeholder="your word or image" autocomplete="off" aria-label="Word for this pair">`;
    const f = q('#cnew'), save = async word => {
      word = word.trim(); if (word === c.word) return;
      try { await put('/api/bld/word/' + c.pair, { word }); } catch (e) { return toast(e.message); }
      [c, ...round.rest, ...round.back.map(x => x.card)].forEach(x => { if (x.pair === c.pair) x.word = word; });
      if (!late() && c === card) { (c.deck === 'word' ? q('.canswer') : q('.cfront')).innerHTML = `<b class="cw" translate="no">${esc(word)}</b>`; f.value = word; }
    };
    f.onchange = () => save(f.value); f.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); if (e.key === 'Escape') f.value = c.word; f.blur(); } };
    if (focus) { f.focus(); f.select(); }
    const o = await api('/api/bld/options?pairs=' + c.pair).catch(() => ({}));
    if (late() || c !== card || !f.isConnected) return;
    q('.cideas').innerHTML = (o[c.pair]?.ideas || []).slice(0, 6).map(w => `<button class="sm" type="button" data-idea="${esc(w)}" translate="no">${esc(w)}</button>`).join('');
    q('.cideas').onclick = e => { const w = e.target.dataset.idea; if (w) { e.target.blur(); save(w); } };
  };
  const rate = async r => {
    if (!open || busy || !card) return; busy = true;
    const c = card, was = { ...c }; document.activeElement?.blur?.();
    try {
      let seconds = r === 1 ? 60 : Infinity, token = null, now = c;
      if (!extra) { const got = await post('/api/cards/answer', { deck: c.deck, pair: c.pair, rating: r, ms }); if (late()) return; token = got.token; now = { ...got.card, word: c.word }; seconds = (new Date(now.due) - Date.now()) / 1000; }
      past.push({ card: was, token, r }); done.n++; if (r === 1) done.again++;
      comeBack(round, now, seconds, Date.now()); next();
    } catch (e) { if (!late()) toast(`That was not saved: ${e.message}`); } finally { busy = false; }
  };
  /** Takes an answer back, on the server too. */
  const takeBack = async x => {
    if (!x || busy) return false; busy = true;
    try { if (x.aside) await post('/api/cards/aside', { deck: x.card.deck, pair: x.card.pair, on: false }); if (x.token) await post('/api/cards/undo', { token: x.token }); } catch (e) { if (e.status === 409) past.pop(); toast(e.message); return false; } finally { busy = false; }
    if (late()) return false;
    past.pop(); if (x.r) { done.n--; if (x.r === 1) done.again--; }
    return true;
  };
  const undo = async () => {
    const x = past.at(-1); if (!await takeBack(x)) return;
    if (card) round.rest.unshift(card);
    without(round, x.card); card = x.card; show();             // the card may be on screen again already, or on its way back
  };
  const away = async aside => {
    if (busy || !card) return; busy = true;
    try { if (aside) await post('/api/cards/aside', { deck: card.deck, pair: card.pair, on: true }); } catch (e) { toast(e.message); return; } finally { busy = false; }
    if (late()) return;
    if (aside) past.push({ card, aside });
    toast(aside ? `${card.pair} is set aside. You find it under Flashcards.` : `${card.pair} comes another time.`); next();
  };
  const off = onViewKey(e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const at = e.target.id, field = e.target.matches?.('input');
    if (at === 'cnew') return;
    if (field && at === 'csaid' && !said.disabled) { if (e.key === 'Escape') said.blur(); return; }
    if (e.key === 'Escape') { e.preventDefault(); return q('#cend').click(); }
    if (e.code === 'Space' || e.key === 'Enter') { if (e.target.matches?.('button')) return; e.preventDefault(); return !open ? turn() : performance.now() - turned > 700 && rate(3); }
    const k = /^Key([A-Z])$/.exec(e.code)?.[1], n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1];
    if (n && q(`[data-r="${n}"]`)) rate(+n); else if (k === 'Z' && past.length) undo(); else if (k === 'B') away(false); else if (k === 'S' && !extra) away(true); else if (k === 'E') { e.preventDefault(); edit(); }
  });
  q('.ctype').onsubmit = e => { e.preventDefault(); if (!open) turn(); };
  said.oninput = () => { if (card?.deck === 'letters' && said.value.replace(/\s/g, '').length === 2) { turn(); turned = performance.now(); } };          // an Enter out of habit is not an answer
  q('#cshow').onclick = turn; q('.crate').onclick = e => { const b = e.target.closest('[data-r]'); if (b) rate(+b.dataset.r); };
  q('#cundo').onclick = e => { e.currentTarget.blur(); undo(); }; q('#clater').onclick = e => { e.currentTarget.blur(); away(false); };
  if (!extra) q('#caside').onclick = e => { e.currentTarget.blur(); away(true); };
  q('#cedit').onclick = () => edit(); q('#cend').onclick = () => { off(); cancelTimers(); mountCards(body).catch(e => toast(e.message)); };
  next();
}
