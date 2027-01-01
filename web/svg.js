// Memoised SVG renderers (cache hit = string lookup, well under 16 ms).
const U_CW_FROM = [6,3,0,7,4,1,8,5,2,20,19,18,9,10,11,14,13,12,15,16,17];
export function rotateMask(mask, steps) {
  let a = mask.split('');
  for (let s = 0; s < ((steps % 4) + 4) % 4; s++) a = U_CW_FROM.map(i => a[i]);
  return a.join('');
}
const CACHE = new Map();
const memo = (key, fn) => { let v = CACHE.get(key); if (v === undefined) { v = fn(); CACHE.set(key, v); } return v; };

// ---- OLL (mask based): '2d' top-down or '2sided' U+F+R isometric ----
export function ollSvg(mask, size = 84, mode = '2d') {
  return memo(`o|${mask}|${size}|${mode}`, () => mode === '2sided' ? oll2sided(mask, size) : oll2d(mask, size));
}
function oll2d(m, size) {
  const pad = 12, cell = 24, gap = 2, sh = 7, total = pad * 2 + cell * 3 + gap * 2, els = [];
  const f = b => b === '1' ? 'var(--yellow)' : 'var(--tile-off)';
  const R = (x, y, w, h, b, r = 2.5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f(b)}" stroke="var(--tile-stroke)"/>`;
  for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) els.push(R(pad + x * (cell + gap), pad + z * (cell + gap), cell, cell, m[z * 3 + x]));
  for (let i = 0; i < 3; i++) {
    const o = pad + i * (cell + gap) + 1;
    els.push(R(o, pad - sh - 2, cell - 2, sh, m[9 + i], 1.5));                        // B
    els.push(R(o, pad + 3 * cell + 2 * gap + 2, cell - 2, sh, m[15 + i], 1.5));        // F
    els.push(R(pad - sh - 2, o, sh, cell - 2, m[18 + i], 1.5));                        // L
    els.push(R(pad + 3 * cell + 2 * gap + 2, o, sh, cell - 2, m[12 + i], 1.5));        // R
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${total} ${total}">${els.join('')}</svg>`;
}
const ISO = { cx: 60, cy: 10, ux: 16.5, uy: 9.5, zx: -16.5, zy: 9.5 };
const H = Math.hypot(ISO.ux, ISO.uy);          // height of one sticker on the side faces, so the cube reads as a cube
const pt = (x, z, drop = 0) => `${(ISO.cx + x * ISO.ux + z * ISO.zx).toFixed(1)},${(ISO.cy + x * ISO.uy + z * ISO.zy + drop).toFixed(1)}`;
function poly(p, fill, extra = '') { return `<polygon points="${p}" fill="${fill}" stroke="var(--tile-stroke)" stroke-width="1.2" stroke-linejoin="round" ${extra}/>`; }
function oll2sided(m, size) {
  const f = b => b === '1' ? 'var(--yellow)' : 'var(--tile-off)', P = [];
  for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++)
    P.push(poly(`${pt(x, z)} ${pt(x + 1, z)} ${pt(x + 1, z + 1)} ${pt(x, z + 1)}`, f(m[z * 3 + x])));
  for (let x = 0; x < 3; x++) P.push(poly(`${pt(x, 3)} ${pt(x + 1, 3)} ${pt(x + 1, 3, H)} ${pt(x, 3, H)}`, f(m[15 + x])));
  for (let z = 0; z < 3; z++) P.push(poly(`${pt(3, z)} ${pt(3, z + 1)} ${pt(3, z + 1, H)} ${pt(3, z, H)}`, f(m[12 + z])));
  P.push(`<text x="20" y="101" font-size="9" font-family="var(--mono)" fill="var(--muted)" font-weight="700">F</text><text x="95" y="101" font-size="9" font-family="var(--mono)" fill="var(--muted)" font-weight="700">R</text>`);
  return `<svg width="${size}" height="${Math.round(size * 100 / 108)}" viewBox="6 6 108 100">${P.join('')}</svg>`;
}

// ---- PLL / F2L (27-sticker view: U, F, R; each 9 colour letters) ----
const COL = c => `var(--c-${c})`;
export function viewSvg(view, size = 96, topOnly = false) {
  return memo(`v|${view}|${size}|${topOnly}`, () => {
    const P = [], U = view.slice(0, 9), F = view.slice(9, 18), R = view.slice(18, 27);
    for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++)
      P.push(poly(`${pt(x, z)} ${pt(x + 1, z)} ${pt(x + 1, z + 1)} ${pt(x, z + 1)}`, COL(U[z * 3 + x])));
    // F face: 3 cols (x) x 3 rows, each row 14px tall below the U layer
    const h = H;
    for (let r = 0; r < 3; r++) for (let x = 0; x < 3; x++)
      P.push(poly(`${pt(x, 3, r * h)} ${pt(x + 1, 3, r * h)} ${pt(x + 1, 3, (r + 1) * h)} ${pt(x, 3, (r + 1) * h)}`, COL(F[r * 3 + x])));
    // R face: cols run front->back (z = 2..0)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const z = 2 - c;
      P.push(poly(`${pt(3, z, r * h)} ${pt(3, z + 1, r * h)} ${pt(3, z + 1, (r + 1) * h)} ${pt(3, z, (r + 1) * h)}`, COL(R[r * 3 + c])));
    }
    return `<svg width="${size}" height="${Math.round(size * 118 / 104)}" viewBox="8 8 104 118">${P.join('')}</svg>`;
  });
}

/** The same picture with F and R under the two sides. */
const LETTER = (x, l) => `<text x="${x}" y="119" font-size="9" font-family="var(--mono)" fill="var(--muted)" font-weight="700">${l}</text>`;
export const viewNamed = (view, size) => viewSvg(view, size).replace('</svg>', `${LETTER(25, 'F')}${LETTER(90, 'R')}</svg>`);

// ---- PLL / F2L top-down: U face with its side strips. `view` = U,F,R (27), `bl` = Back(3) + Left(3) of the U layer.
// `layers` = how many rows of the Front / Right faces to unfold (1 for PLL, 3 for F2L so slot pieces stay visible).
export function topSvg(view, bl, size = 84, layers = 1, sides = '') {
  return memo(`t|${view}|${bl}|${size}|${layers}|${sides}`, () => {
    const pad = 12, cell = 24, gap = 2, sh = 7, grid = 3 * cell + 2 * gap, els = [];
    const extra = (layers - 1) * (sh + 1.5), lead = sides ? extra : 0, total = pad * 2 + grid + extra + lead;
    // `sides` = Back(9) + Left(9), rows top->bottom: unfold them upwards and leftwards too, so back slots are visible
    const R = (x, y, w, h, c, r = 2.5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${COL(c)}" stroke="var(--tile-stroke)"/>`;
    const U = view.slice(0, 9), F = view.slice(9, 18), Rt = view.slice(18, 27), edge = pad + grid + 2;
    for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) els.push(R(pad + x * (cell + gap), pad + z * (cell + gap), cell, cell, U[z * 3 + x]));
    for (let i = 0; i < 3; i++) {
      const o = pad + i * (cell + gap) + 1;
      if (!sides) { els.push(R(o, pad - sh - 2, cell - 2, sh, bl[i], 1.5)); els.push(R(pad - sh - 2, o, sh, cell - 2, bl[3 + i], 1.5)); }
      else for (let row = 0; row < layers; row++) {
        els.push(R(o, pad - sh - 2 - row * (sh + 1.5), cell - 2, sh, sides[row * 3 + i], 1.5));
        els.push(R(pad - sh - 2 - row * (sh + 1.5), o, sh, cell - 2, sides[9 + row * 3 + i], 1.5));
      }
      for (let row = 0; row < layers; row++) {
        els.push(R(o, edge + row * (sh + 1.5), cell - 2, sh, F[row * 3 + i], 1.5));
        els.push(R(edge + row * (sh + 1.5), o, sh, cell - 2, Rt[row * 3 + (2 - i)], 1.5));   // view's R columns run front -> back
      }
    }
    return `<svg width="${size}" height="${size}" viewBox="${-lead} ${-lead} ${total} ${total}">${els.join('')}</svg>`;
  });
}

// ---- last layer seen from whichever corner shows the two most telling sides (see best_corner in recognition.py) ----
// Sides are in the order front, right, back, left, each as it reads when you face it. The case is not turned for you:
// only the viewpoint moves. `flap` draws the one side the corner cannot show, folded out behind the cube.
const FACE = 'FRBL';
const U_TURN = [6, 3, 0, 7, 4, 1, 8, 5, 2];          // the top face after one clockwise U turn
function cornerSvg(top, sides, under, best, size) {
  const { turn, flap } = best, at = k => (turn + k) % 4, P = [];
  const ring = [];                                    // `best.mark`: sides whose yellow gets an outline, drawn last so nothing covers it
  const side = (points, fill, face) => { P.push(poly(points, fill)); if (best.mark?.includes(FACE[face]) && fill === 'var(--yellow)') ring.push(`<polygon points="${points}" fill="none" stroke="var(--fg)" stroke-width="2.4" stroke-linejoin="round"/>`); };
  let U = top;
  for (let t = 0; t < turn; t++) U = U_TURN.map(i => U[i]);
  for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++)
    P.push(poly(`${pt(x, z)} ${pt(x + 1, z)} ${pt(x + 1, z + 1)} ${pt(x, z + 1)}`, U[z * 3 + x]));
  const rows = under ? 3 : 1, fill = (face, row, col) => under === true ? sides[face][row * 3 + col] : row ? under[face] : sides[face][col];
  for (let r = 0; r < rows; r++) for (let x = 0; x < 3; x++)
    side(`${pt(x, 3, r * H)} ${pt(x + 1, 3, r * H)} ${pt(x + 1, 3, (r + 1) * H)} ${pt(x, 3, (r + 1) * H)}`, fill(at(0), r, x), at(0));
  for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) {
    const z = 2 - c;
    side(`${pt(3, z, r * H)} ${pt(3, z + 1, r * H)} ${pt(3, z + 1, (r + 1) * H)} ${pt(3, z, (r + 1) * H)}`, fill(at(1), r, c), at(1));
  }
  const label = (x, y, t) => `<text x="${x}" y="${y}" font-size="9" font-family="var(--mono)" fill="var(--muted)" font-weight="700">${t}</text>`;
  const y = under ? 124 : 101;
  P.push(label(20, y, FACE[at(0)]), label(95, y, FACE[at(1)]));
  const fold = (face, col) => {                       // one sticker of a hidden side, laid out behind the cube
    const near = .3, far = 1, back = face === at(2);
    const a = (back ? 2 - col : col) + .05, b = a + .9;    // back reads right-to-left from the front, left back-to-front
    P.push(poly(back ? `${pt(a, -near)} ${pt(b, -near)} ${pt(b, -far)} ${pt(a, -far)}`
      : `${pt(-near, a)} ${pt(-near, b)} ${pt(-far, b)} ${pt(-far, a)}`, sides[face][col]));
  };
  const folds = flap ? [0, 1, 2].map(col => [at(flap === 'back' ? 2 : 3), col]) : (best.flaps || []);
  folds.forEach(([face, col]) => fold(face, col));
  for (const face of new Set(folds.map(f => f[0]))) P.push(label(face === at(2) ? 108 : 6, 13, FACE[face]));
  const [vb, w, h] = under ? ['8 8 104 118', 104, 118] : ['6 6 108 100', 108, 100];
  return `<svg width="${size}" height="${Math.round(size * h / w)}" viewBox="${vb}" overflow="visible">${P.join('')}${ring.join('')}</svg>`;
}
const PLAIN = { turn: 0, flap: null };
// F2L: all three layers of all four sides, from `view` (U, F, R) and `full` (Back 9 then Left 9, as topSvg takes them)
export function f2lCorner(view, full, best = PLAIN, size = 96) {
  return memo(`fc|${view}|${full}|${best.turn}|${JSON.stringify(best.flaps)}|${size}`, () => {
    const f = s => [...s].map(COL);
    const back = [0, 3, 6].map(i => [...full.slice(i, i + 3)].reverse().join('')).join('');
    const sides = [view.slice(9, 18), view.slice(18, 27), back, full.slice(9, 18)].map(f);
    return cornerSvg(f(view.slice(0, 9)), sides, true, best, size);
  });
}
export function ollCorner(mask, best = PLAIN, size = 84) {
  return memo(`oc|${mask}|${best.turn}|${best.flap}|${best.mark || ''}|${size}`, () => {
    const f = s => [...s].map(b => b === '1' ? 'var(--yellow)' : 'var(--tile-off)');
    const rev = s => [...s].reverse().join('');
    return cornerSvg(f(mask.slice(0, 9)), [f(mask.slice(15, 18)), f(rev(mask.slice(12, 15))), f(rev(mask.slice(9, 12))), f(mask.slice(18, 21))], null, best, size);
  });
}
const OPPOSITE = { G: 'B', B: 'G', R: 'O', O: 'R', W: 'Y', Y: 'W' };
export function pllCorner(view, bl, best = PLAIN, size = 96) {
  return memo(`pc|${view}|${bl}|${best.turn}|${best.flap}|${size}`, () => {
    const f = s => [...s].map(COL), front = view[13], right = view[22];
    const sides = [view.slice(9, 12), view.slice(18, 21), [...bl.slice(0, 3)].reverse().join(''), bl.slice(3, 6)].map(f);
    return cornerSvg(f(view.slice(0, 9)), sides, f([front, right, OPPOSITE[front], OPPOSITE[right]].join('')), best, size);
  });
}
