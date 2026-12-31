// A picture of a result, to save or to copy: the event, the time, the solves of an average, the scramble and what it looks like.
import { toast } from './core.js';
import { ask } from './dialog.js';
import { esc } from './html.js';
import { fmt, single, solveStr } from './clock-text.js';
import { effective, average } from './solve-stats.js';
import { EVENTS, leftOut } from './solve-list.js';
import { nameOf, readKey } from './own-averages.js';
import { STEPS } from './steps.js';
import { relayNames } from './relay.js';
import { TOOLS, pictureOf } from './tools.js';
import { MARK } from './logo.js';
import { store } from './store.js';

export const W = 1200, H = 630, EDGE = 56, LINE = 1.34;
const SANS = "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif", MONO = "'Cascadia Mono',Consolas,ui-monospace,monospace";
const day = ts => { const d = new Date(ts); return !ts || isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Text broken into lines of at most `most` characters. A line break in the text stays one. */
export function lines(text, most) {
  const out = [];
  for (const part of String(text).split('\n')) {
    let now = '';
    for (const word of part.split(/\s+/).filter(Boolean)) {
      if (now && now.length + 1 + word.length > most) { out.push(now); now = word; } else now = now ? `${now} ${word}` : word;
    }
    if (now) out.push(now);
  }
  return out;
}
/** The largest letters with which the text fits: {size, lines}. Letters of the mono font are .6 of their size wide. */
export function fitText(text, width, height, sizes = [30, 27, 24, 21, 18, 16, 14, 12, 10]) {
  for (const size of sizes) { const l = lines(text, Math.floor(width / (size * .6))); if (l.length * size * LINE <= height || size === sizes.at(-1)) return { size, lines: l }; }
}

/** Times in columns: how large, how many beside each other and how far apart. null when there are too many to read. */
export function grid(times, width, height, sizes = [32, 28, 24, 20, 17, 14]) {
  const long = Math.max(0, ...times.map(t => t.length)) + 2;
  for (const size of sizes) { const step = long * size * .6, across = Math.floor((width + 2 * size * .6) / step); if (times.length && across && Math.ceil(times.length / across) * size * 1.5 <= height) return { size, step, across }; }
  return null;
}

/** What stands on the picture. `show`: { scramble, picture, date, session, steps }, `name`: yours, may be empty. */
export function model({ key, event, session, rows }, show, name = '') {
  const last = rows.at(-1), one = rows.length === 1 && !key, info = one ? null : readKey(key), times = rows.map(effective), out = one ? new Set() : leftOut(times, info.trim), value = one ? null : average(times, info.trim);
  const kind = STEPS[last.extra?.steps], relay = last.extra?.relay;
  const parts = kind?.names || (relay && relay.length <= 7 ? relayNames(relay) : null);       // more would not be read
  return {
    title: `${EVENTS[event] || event}${one ? '' : `, ${nameOf(key)}`}`, time: one ? solveStr(last) : value == null ? 'DNF' : fmt(value),
    under: [name, show.session ? session : '', show.date ? day(last.ts) || day(Date.now()) : ''].filter(Boolean).join('  ·  '),
    times: one ? [] : rows.map((x, i) => out.has(i) ? `(${solveStr(x)})` : solveStr(x)),
    steps: one && show.steps && parts && last.splits?.length === parts.length ? parts.map((n, i) => [n, single(last.splits[i])]) : [],
    scramble: one && show.scramble && !relay ? last.scramble || '' : '', pictured: one && show.picture && !!last.scramble && !relay,
  };
}

const text = (x, y, size, s, { fill = 'fg', weight = 400, mono = false, end = false } = {}, c) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${c[fill]}" font-family="${mono ? MONO : SANS}"${end ? ' text-anchor="end"' : ''} xml:space="preserve">${esc(s)}</text>`;

/** The whole picture as SVG. `m`: from model(). `c`: colours {bg, surface, fg, muted, line}. `pics`: [{svg, w, h}] of the scramble, `logo`: svg or ''. */
export function pictureSvg(m, c, pics = [], logo = '') {
  const wide = W - 2 * EDGE, T = (...a) => text(...a, c), out = [];
  const foot = H - EDGE, bottom = m.scramble ? 190 : 0, boxTop = 40, boxH = foot - 60 - bottom - boxTop, half = pics.length ? 660 : wide;
  out.push(`<rect width="${W}" height="${H}" fill="${c.bg}"/>`, T(EDGE, 92, 40, m.title, { weight: 650 }), m.under ? T(EDGE, 132, 24, m.under, { fill: 'muted' }) : '');
  const tight = m.steps.length && m.scramble, size = Math.min(tight ? 116 : 150, half / (m.time.length * .6)), mid = tight ? 252 : m.scramble || m.times.length ? 300 : 360;
  out.push(T(EDGE - size * .05, mid, size, m.time, { weight: 700, mono: true }));
  const g = grid(m.times, wide, 220);
  if (g) m.times.forEach((t, i) => out.push(T(EDGE + (i % g.across) * g.step, mid + 76 + Math.floor(i / g.across) * g.size * 1.5, g.size, t, { mono: true })));
  if (m.steps.length) {
    const each = half / m.steps.length, tiny = Math.min(24, each / 6.2);
    m.steps.forEach(([n, t], i) => out.push(T(EDGE + i * each, mid + 38, Math.min(17, each / Math.max(8, n.length) * 1.7), n, { fill: 'muted' }), T(EDGE + i * each, mid + 38 + tiny * 1.15, tiny, t, { mono: true, weight: 600 })));
  }
  if (pics.length) {
    const room = wide - half - 30, gap = 20, across = pics.reduce((n, p) => n + p.w, 0) + gap * (pics.length - 1), high = Math.max(...pics.map(p => p.h)), k = Math.min(room / across, boxH / high);
    let x = W - EDGE - across * k; const y = boxTop + 8;
    for (const p of pics) { out.push(`<g transform="translate(${x} ${y}) scale(${k})">${p.svg}</g>`); x += (p.w + gap) * k; }
  }
  if (m.scramble) {
    const f = fitText(m.scramble, wide - 40, 170), h = f.lines.length * f.size * LINE, top = foot - 50 - 190 + (190 - h) / 2;
    out.push(`<rect x="${EDGE}" y="${foot - 50 - 190}" width="${wide}" height="190" rx="14" fill="${c.surface}"/>`);
    f.lines.forEach((l, i) => out.push(T(EDGE + 20, top + f.size * 1.02 + i * f.size * LINE, f.size, l, { mono: true })));
  }
  out.push(logo ? `<g transform="translate(${EDGE} ${foot - 26})">${logo}</g>` : '', T(EDGE + (logo ? 42 : 0), foot, 22, 'Cubing Atlas', { fill: 'muted' }));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join('')}</svg>`;
}

// ---- the page part: colours and pictures are read from what the browser draws, because a picture has no style sheet
const LOOKS = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'font-size', 'font-weight', 'font-family', 'text-anchor'];
function plain(svg, w, h) {
  const copy = svg.cloneNode(true), from = [svg, ...svg.querySelectorAll('*')], to = [copy, ...copy.querySelectorAll('*')];
  from.forEach((el, i) => { const s = getComputedStyle(el); if (i) LOOKS.forEach(k => { const v = s.getPropertyValue(k); if (v) to[i].setAttribute(k, v); }); to[i].removeAttribute('class'); to[i].removeAttribute('style'); });
  copy.setAttribute('width', w); copy.setAttribute('height', h);
  return new XMLSerializer().serializeToString(copy);
}
async function pictures(event, scramble) {
  const host = document.createElement('div'); host.className = 'offstage'; document.body.append(host);
  try {
    const [tool, top] = pictureOf(event); if (!tool) return [];
    await TOOLS[tool].render(host, { scramble, top, event });
    return [...host.querySelectorAll('svg')].map(s => { const b = s.getBoundingClientRect(); return { svg: plain(s, b.width, b.height), w: b.width, h: b.height }; }).filter(p => p.w && p.h);
  } catch { return []; }                                                      // a scramble without a picture still has a result
  finally { host.remove(); }
}
function logoSvg() {
  const host = document.createElement('div'); host.className = 'offstage'; host.innerHTML = MARK; document.body.append(host);
  try { return plain(host.firstChild, 32, 32); } finally { host.remove(); }
}
const colours = () => { const s = getComputedStyle(document.documentElement), v = k => s.getPropertyValue(`--${k}`).trim(); return { bg: v('bg'), surface: v('surface'), fg: v('fg'), muted: v('muted') }; };
async function png(svg) {
  const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await img.decode();
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.getContext('2d').drawImage(img, 0, 0, W, H);
  return new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('the picture could not be drawn')), 'image/png'));
}

const WORDS = { scramble: 'Scramble', picture: 'Picture of the scramble', steps: 'Steps', date: 'Date', session: 'Session' };
const kept = () => { try { return { scramble: true, picture: true, steps: true, date: true, session: false, ...JSON.parse(store.getItem('resultPicture') || '{}') }; } catch { return { scramble: true, picture: true, steps: true, date: true, session: false }; } };

/** `info`: {event, session, rows} of one solve, or with `key` (ao5 and so on) of an average, oldest first. */
export async function sharePicture(info) {
  const show = kept(), one = !info.key, last = info.rows.at(-1), can = Object.keys(WORDS).filter(k => one ? k !== 'steps' || last.splits?.length : k === 'date' || k === 'session').filter(k => last.scramble && !last.extra?.relay || !['scramble', 'picture'].includes(k));
  const c = colours(), logo = logoSvg(), pics = one && last.scramble ? await pictures(info.event, last.scramble) : [];
  let svg = '';
  const draw = () => { const m = model(info, show, show.name || ''); svg = pictureSvg(m, c, m.pictured ? pics : [], logo); return svg; };
  const answer = ask({ title: 'Result picture', body: `<div class="rpic" translate="no">${draw()}</div><div class="avgpick rpick">${can.map(k => `<label><input type="checkbox" data-show="${k}" ${show[k] ? 'checked' : ''}> ${WORDS[k]}</label>`).join('')}<label>Your name <input data-name maxlength="40" value="${esc(show.name || '')}" placeholder="may stay empty"></label></div>`,
    actions: [{ label: 'Save picture', value: 'save', kind: 'primary' }, { label: 'Copy picture', value: 'copy' }, { label: 'Close', value: null }] });
  const box = [...document.querySelectorAll('dialog.ask')].at(-1); box.classList.add('wide');
  const again = () => { box.querySelector('.rpic').innerHTML = draw(); store.setItem('resultPicture', JSON.stringify(show)); };
  box.querySelectorAll('[data-show]').forEach(b => { b.onchange = () => { show[b.dataset.show] = b.checked; again(); }; });
  box.querySelector('[data-name]').oninput = e => { show.name = e.target.value.trim(); again(); };
  const pick = await answer; if (!pick) return;
  try {
    const blob = await png(svg);
    if (pick === 'copy') { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return toast('Picture copied'); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `cubing-atlas-${info.event}-${info.key || 'solve'}-${day(last.ts) || day(Date.now())}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Saved to your downloads');
  } catch (e) { toast(pick === 'copy' ? 'Could not copy the picture. Save it instead.' : `Not saved: ${e.message}`); }
}
