// A lighter copy of a small picture, for lists that show a hundred of them: shapes that look the same become one shape,
// unless something drawn between them would then lie on the wrong side. The picture stays the same to the pixel; the browser has a fraction of the parts to lay out.
const KEPT = new Map(), num = Number;
const ATTR = /([\w-]+)="([^"]*)"/g;

/** The outline of a rectangle or polygon as path data, or null for anything else. */
function outline(tag, a) {
  if (tag === 'polygon') { const p = a.points?.trim().split(/[\s,]+/); return p?.length >= 6 && p.length % 2 === 0 ? `M${p.slice(0, 2)}L${p.slice(2).join(' ')}Z` : null; }
  if (tag !== 'rect') return null;
  const x = num(a.x || 0), y = num(a.y || 0), w = num(a.width), h = num(a.height), r = Math.min(num(a.rx || 0), w / 2, h / 2);
  if ([x, y, w, h, r].some(Number.isNaN) || a.ry) return null;
  const c = r ? (dx, dy) => `a${r} ${r} 0 0 1 ${dx} ${dy}` : () => '';
  return `M${x + r} ${y}h${w - 2 * r}${c(r, r)}v${h - 2 * r}${c(-r, r)}h${2 * r - w}${c(-r, -r)}v${2 * r - h}${c(r, -r)}Z`;
}
/** The corners of a shape as [x, y] pairs. */
function corners(tag, a) {
  if (tag === 'polygon') { const n = a.points.trim().split(/[\s,]+/).map(num); return n.flatMap((v, i) => i % 2 ? [] : [[v, n[i + 1]]]); }
  const x = num(a.x || 0), y = num(a.y || 0), w = num(a.width), h = num(a.height); return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}
/** The corners with the box around them. */
function boxed(p) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const [x, y] of p) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  return { p, l, t, r, b };
}
const apart = (a, b) => a.r <= b.l + .05 || b.r <= a.l + .05 || a.b <= b.t + .05 || b.b <= a.t + .05;
/** Whether two shapes cover some of the same place; touching at an edge does not count. A line between them settles it. */
function overlap(one, two) {
  if (apart(one, two)) return false;
  const p = one.p, q = two.p;
  for (const s of [p, q]) for (let i = 0; i < s.length; i++) {
    const [x1, y1] = s[i], [x2, y2] = s[(i + 1) % s.length], nx = y2 - y1, ny = x1 - x2, long = Math.hypot(nx, ny); if (!long) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of p) { const v = (x * nx + y * ny) / long; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const [x, y] of q) { const v = (x * nx + y * ny) / long; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (a1 <= b0 + .05 || b1 <= a0 + .05) return false;
  }
  return true;
}
// The pictures of a set have their shapes in the same places and differ in the colours, so this is worked out once for all.
const LAYOUTS = new Map();
/** For each shape, the earlier ones that lie under it. */
function underneath(shapes) {
  const key = shapes.map(s => s.d).join('');
  let under = LAYOUTS.get(key);
  if (!under) {
    const all = shapes.map(s => boxed(corners(s.tag, s.a)));
    if (LAYOUTS.size > 1000) LAYOUTS.clear();
    LAYOUTS.set(key, under = all.map((one, i) => all.slice(0, i).flatMap((other, j) => overlap(other, one) ? [j] : [])));
  }
  return under;
}
function make(svg) {
  // only shapes that directly follow each other, so nothing moves past a label or in or out of a group
  return svg.replace(/(?:<(?:rect|polygon)\s[^>]*\/>\s*){2,}/g, run => {
    const shapes = [];
    for (const [, tag, text] of run.matchAll(/<(rect|polygon)\s([^>]*)\/>/g)) {
      const a = Object.fromEntries([...text.matchAll(ATTR)].map(m => [m[1], m[2]])), d = outline(tag, a);
      if (!d) return run;
      shapes.push({ tag, a, d, look: Object.entries(a).filter(([k]) => !['x', 'y', 'width', 'height', 'rx', 'points'].includes(k)).map(([k, v]) => `${k}="${v}"`).join(' ') });
    }
    // a shape joins the last group of its look, unless a later group holds something that lies under it
    const under = underneath(shapes), groups = [], last = new Map(), at = [];
    shapes.forEach(({ look, d }, i) => {
      let g = last.get(look) ?? -1;
      if (g < 0 || under[i].some(j => at[j] > g)) { g = groups.push({ look, d: '' }) - 1; last.set(look, g); }
      groups[g].d += d; at.push(g);
    });
    return groups.map(({ look, d }) => `<path d="${d}" ${look}/>`).join('');
  });
}
export function lean(svg) {
  let out = KEPT.get(svg);
  if (out === undefined) { if (KEPT.size > 4000) KEPT.clear(); KEPT.set(svg, out = make(svg)); }
  return out;
}
