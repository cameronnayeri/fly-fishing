// Small geometry helpers. Pure.

export interface P {
  x: number;
  y: number;
}

export const dist = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpP = (a: P, b: P, t: number): P => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function pointInPoly(p: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Closest point on segment ab to p, and t along it. */
export function closestOnSeg(p: P, a: P, b: P): { pt: P; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1);
  return { pt: { x: a.x + dx * t, y: a.y + dy * t }, t };
}

/** Distance from p to the nearest edge of a polygon. */
export function distToEdge(p: P, poly: P[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) best = Math.min(best, dist(p, closestOnSeg(p, poly[j], poly[i]).pt));
  return best;
}

/** Inside the polygon and at least `margin` from its edge. Screen edges count as edges too. */
export function insideWith(p: P, poly: P[], margin: number, w = 480, h = 270): boolean {
  if (p.x < margin || p.y < margin || p.x > w - margin || p.y > h - margin) return false;
  return pointInPoly(p, poly) && distToEdge(p, poly) >= margin;
}

export function pathLength(pts: P[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]);
  return l;
}

/** Point at fraction t (0..1) along a polyline, by length. */
export function along(pts: P[], t: number): P {
  if (pts.length === 1) return pts[0];
  const total = pathLength(pts);
  let want = clamp(t, 0, 1) * total;
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (want <= seg || i === pts.length - 1) return lerpP(pts[i - 1], pts[i], seg ? Math.min(1, want / seg) : 0);
    want -= seg;
  }
  return pts[pts.length - 1];
}

/** Seeded random numbers (mulberry32) so patterns repeat for the same seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted<T extends string>(r: () => number, weights: Record<T, number>): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [k, w] of entries) {
    x -= w;
    if (x <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
