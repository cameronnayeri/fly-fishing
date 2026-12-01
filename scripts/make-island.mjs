// Builds the island: Crescent Mountain (docs/island-v2/BRIEF.md).
//
//   node scripts/make-island.mjs        writes src/data/island/world.json
//
// The map is a 512 x 512 grid of squares (50 game units each). Every square has:
//   T   terrain letter of the ground or water (see LETTERS below)
//   H   height of the ground, or the water level, in height steps (40 units each)
//   B,U an optional block hanging above it, from B up to U (a cave roof, an arch, the
//       floating island). U = 0 means none. The boat can float under it if there is room.
//   UT  terrain letter of the top of that block (rock, grass, forest, or water: a lake on top)
//   A   which area the square belongs to (1-8, 0 = open sea). The block's area is A >> 4
//       when it differs (the floating island over the bay).
// Plus marks: the start, ramps, the geyser, place names and props (houses, frog statues...).
//
// Everything is built from a few shapes (blobs, paths) and seeded noise, so it comes out
// the same every run. Change a number here and run it again; the game reads the file.

import { writeFileSync } from 'node:fs';

const N = 512;
const C = (ch) => ch.charCodeAt(0);
const T = new Uint8Array(N * N).fill(C('o'));
const H = new Uint8Array(N * N);
const B = new Uint8Array(N * N);
const U = new Uint8Array(N * N);
const UT = new Uint8Array(N * N);
const A = new Uint8Array(N * N);
const idx = (x, y) => y * N + x;
const ok = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WATER = new Set(['o', '~', '-', '*', 'p', 'W', 'C'].map(C));
const isWater = (i) => WATER.has(T[i]);

// Areas.
const SEA = 0, COVE = 1, CANYON = 2, GORGE = 3, SWAMP = 4, TOWN = 5, FALLS = 6, MOUNT = 7, SKY = 8;

// ------------------------------------------------------------------ noise
let seed = 20261201;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const P = new Float32Array(256 * 256).map(() => rnd());
const g = (x, y) => P[(x & 255) * 256 + (y & 255)];
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y, o = 4) => {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let k = 0; k < o; k++) {
    s += vnoise(x * f, y * f) * a;
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
};

// ------------------------------------------------------------------ shapes
/** Every square inside a wobbly, rotated ellipse; `fn(x, y, d)` with d from 0 (middle) to 1 (edge). */
function blob(cx, cy, rx, ry, rot, fn, wob = 0.5, freq = 9) {
  const R = Math.ceil(Math.max(rx, ry) * 1.5);
  const c = Math.cos((rot * Math.PI) / 180), s = Math.sin((rot * Math.PI) / 180);
  for (let y = Math.floor(cy - R); y <= cy + R; y++) {
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      if (!ok(x, y)) continue;
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
      const d = Math.hypot(u, v) + (fbm(x / freq + cx * 0.13, y / freq + cy * 0.17, 3) - 0.5) * wob;
      if (d < 1) fn(x, y, Math.max(0, d));
    }
  }
}
/** Every square within w/2 of a line of points; `fn(x, y, seg, t, d)`: which segment, how far along the whole line (0-1), distance from the line. */
function path(pts, w, fn, wob = 0.35) {
  const lens = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    lens.push(l);
    total += l;
  }
  const best = new Map();
  let start = 0;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[s + 1];
    const pad = Math.ceil(w) + 4;
    for (let y = Math.floor(Math.min(ay, by) - pad); y <= Math.max(ay, by) + pad; y++) {
      for (let x = Math.floor(Math.min(ax, bx) - pad); x <= Math.max(ax, bx) + pad; x++) {
        if (!ok(x, y)) continue;
        const vx = bx - ax, vy = by - ay;
        const t = clamp(((x + 0.5 - ax) * vx + (y + 0.5 - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1);
        const d = Math.hypot(x + 0.5 - (ax + vx * t), y + 0.5 - (ay + vy * t));
        const ww = (w / 2) * (1 - wob / 2 + fbm(x / 11 + s * 7, y / 11, 2) * wob);
        if (d >= ww) continue;
        const k = idx(x, y);
        const prev = best.get(k);
        if (!prev || d < prev.d) best.set(k, { x, y, s, t: (start + t * lens[s]) / total, d });
      }
    }
    start += lens[s];
  }
  for (const b of best.values()) fn(b.x, b.y, b.s, b.t, b.d);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ------------------------------------------------------------------ painting helpers
function water(x, y, level, ch = '~') {
  const i = idx(x, y);
  T[i] = C(ch);
  H[i] = level;
  if (U[i] && B[i] < level + 6 && (A[i] >> 4) !== SKY) { B[i] = 0; U[i] = 0; UT[i] = 0; } // no room under an old roof: it goes
}
function land(x, y, h, ch = ',') {
  const i = idx(x, y);
  T[i] = C(ch);
  H[i] = clamp(Math.round(h), 1, 250);
}
/** A block over a square, from b to u, its top made of `top`. */
function block(x, y, b, u, top = '^') {
  const i = idx(x, y);
  if (isWater(i) && b < H[i] + 6) { // always room for the boat under a roof
    u += H[i] + 7 - b;
    b = H[i] + 7;
  }
  B[i] = b;
  U[i] = u;
  UT[i] = C(top);
}

// ------------------------------------------------------------------ 1. the island and its mountain
const PEAK = [284, 191];
const land0 = new Uint8Array(N * N);
const mshape = new Float32Array(N * N); // 0 at the foot of the mountain, 1 at the top
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const d = Math.hypot((x - 258) / 214, (y - 248) / 206) + (fbm(x / 60, y / 60, 5) - 0.5) * 0.32 + (fbm(x / 18 + 7, y / 18, 3) - 0.5) * 0.07;
    if (d < 1 && y > 10 && y < 500 && x > 10 && x < 500) land0[idx(x, y)] = 1;
    // the peak leans north east: its slopes are long to the south west and short to the north east
    const dx = x - PEAK[0], dy = y - PEAK[1];
    const dm = Math.hypot(dx * (dx > 0 ? 1.3 : 0.82), dy * (dy < 0 ? 1.3 : 0.86)) / 190 + (fbm(x / 40 + 30, y / 40, 4) - 0.5) * 0.22;
    mshape[idx(x, y)] = Math.pow(clamp(1 - dm, 0, 1), 1.3);
  }
}
// distance from the sea (for sea cliffs)
const coast = new Int16Array(N * N).fill(-1);
{
  const q = [];
  for (let i = 0; i < N * N; i++) if (!land0[i]) {
    coast[i] = 0;
    q.push(i);
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny)) continue;
      const j = idx(nx, ny);
      if (coast[j] >= 0) continue;
      coast[j] = coast[i] + 1;
      q.push(j);
    }
  }
}
/** The natural height of the land, before anything is carved: flat-topped sea cliffs, then
 *  the mountain, broken into vertical cliff bands along wobbly lines. */
function natural(x, y) {
  const i = idx(x, y);
  const rim = 15 + fbm(x / 50 + 3, y / 50, 3) * 9;
  const raw = rim + 104 * mshape[i] + (fbm(x / 22 + 11, y / 22, 3) - 0.5) * 5;
  const band = fbm(x / 34 + 500, y / 34, 3);
  return 0.72 * raw + 7 * Math.floor((raw + band * 18) / 22);
}
const NAT = new Float32Array(N * N);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    NAT[i] = natural(x, y);
    if (land0[i]) land(x, y, NAT[i], ',');
  }
}

// ------------------------------------------------------------------ 2. areas
const SEEDS = [[COVE, 250, 405, 1], [CANYON, 112, 320, 1], [GORGE, 145, 212, 0.9], [SWAMP, 222, 90, 1], [TOWN, 382, 156, 1], [FALLS, 405, 300, 1]];
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (!land0[i]) continue;
    const wx = x + (fbm(x / 45 + 900, y / 45, 3) - 0.5) * 50, wy = y + (fbm(x / 45, y / 45 + 900, 3) - 0.5) * 50;
    if (mshape[i] > 0.4 + (fbm(x / 30 + 40, y / 30, 2) - 0.5) * 0.16) {
      A[i] = MOUNT;
      continue;
    }
    let best = SEA, bd = Infinity;
    for (const [a, sx, sy, w] of SEEDS) {
      const d = Math.hypot(wx - sx, wy - sy) * w;
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    A[i] = best;
  }
}
/** Sets the area of every square a shape touches (water included). */
const tag = (x, y, a) => (A[idx(x, y)] = a);

// Region heights before carving: each area gets the shape of its land.
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (!land0[i]) continue;
    const band = fbm(x / 26 + 70, y / 26, 3);
    const roll = (fbm(x / 16 + 5, y / 16 + 9, 3) - 0.5) * 4;
    let h = NAT[i];
    switch (A[i]) {
      case COVE: // white chalk: flat grassy tops, sheer to the sea
        h = 19 + Math.floor(band * 3) * 4 + roll;
        break;
      case CANYON: // red mesas, higher the farther from the cove
        h = Math.max(h, 30 + (1 - clamp((y - 250) / 170, 0, 1)) * 26 + Math.floor(band * 3) * 6 + roll * 0.5);
        break;
      case GORGE: // tall dark walls
        h = Math.max(h, 66 + Math.floor(band * 3) * 7 + roll);
        break;
      case SWAMP: // low and soggy, a ridge to the north
        h = 30 + band * 8 + roll;
        break;
      case TOWN: // a gentle high shelf
        h = 69 + (fbm(x / 30, y / 30, 3) - 0.5) * 6;
        break;
      case FALLS: // blocky blue rock, stepping up to the north
        h = 14 + (1 - clamp((y - 220) / 190, 0, 1)) * 50 + Math.floor(band * 4) * 5;
        break;
      default:
        break;
    }
    // sea cliffs everywhere: the first squares in from the sea are full height
    land(x, y, h, A[i] === MOUNT && h > 50 ? '^' : ',');
  }
}

// ------------------------------------------------------------------ 3. carving
const marks = [];
const note = (x, y, text) => marks.push({ type: 'note', x, y, text });

// ---- 1 TURQUOISE COVE: the bay, its mouth, beaches, the arch islet, rocks in the shallows
const BAY = [250, 404];
blob(BAY[0], BAY[1], 88, 62, -4, (x, y, d) => {
  water(x, y, 0, d > 0.8 ? '-' : 'o');
  tag(x, y, COVE);
}, 0.4, 14);
path([[246, 448], [241, 488], [238, 511]], 58, (x, y) => {
  water(x, y, 0, 'o');
  tag(x, y, COVE);
});
// sand along the north west and east shores of the bay, with the cliffs behind
blob(BAY[0], BAY[1], 100, 74, -4, (x, y, d) => {
  const i = idx(x, y);
  if (isWater(i)) return;
  const sandy = fbm(x / 14 + 300, y / 14, 2) > 0.48;
  if (d < 0.97 && sandy) land(x, y, 1, '.');
  tag(x, y, COVE);
}, 0.4, 14);
// the arch islet: sand ring, grassy middle, and an arch out to a rock pillar
blob(196, 414, 13, 10, 20, (x, y, d) => land(x, y, d < 0.6 ? 6 + (0.6 - d) * 8 : 1, d < 0.6 ? ',' : '.'), 0.3, 6);
blob(221, 392, 3.5, 3.5, 0, (x, y) => land(x, y, 15, '^'), 0.2, 4);
path([[206, 404], [214, 393], [219, 392]], 5, (x, y) => {
  const i = idx(x, y);
  if (isWater(i)) block(x, y, 9, 15, ',');
}, 0.1);
note(196, 414, 'The Arch Islet');
// round rocks showing in the shallows
for (let k = 0; k < 46; k++) {
  const a = rnd() * Math.PI * 2, r = 0.55 + rnd() * 0.4;
  const x = Math.round(BAY[0] + Math.cos(a) * 88 * r), y = Math.round(BAY[1] + Math.sin(a) * 62 * r);
  if (!ok(x, y) || !isWater(idx(x, y)) || dist([x, y], [246, 440]) < 16) continue;
  blob(x, y, 1 + rnd() * 1.5, 1 + rnd() * 1.5, 0, (bx, by) => { if (isWater(idx(bx, by))) land(bx, by, 1, '^'); }, 0.3, 3);
}
// a hidden grotto in the east cliff
path([[332, 418], [346, 426], [356, 428]], 5, (x, y, s) => {
  const top = Math.max(H[idx(x, y)], 18);
  water(x, y, 0, 'C');
  block(x, y, 6, top, ',');
  tag(x, y, COVE);
}, 0.2);
blob(360, 429, 6, 5, 0, (x, y) => {
  const top = Math.max(H[idx(x, y)], 18);
  water(x, y, 0, 'C');
  block(x, y, 8, top, ',');
  tag(x, y, COVE);
}, 0.3, 4);
note(358, 428, 'Hidden Grotto');
// the start pier
for (let y = 446; y <= 448; y++) for (let x = 256; x <= 268; x++) land(x, y, 1, '#');
marks.push({ type: 'start', x: 250, y: 452, text: 'Start: Turquoise Cove' });

// ---- 2 RED CANYON: from the cove's west shore, north to the gorge, climbing by waterfalls
const CAN = [[150, 393], [137, 377], [124, 350], [113, 318], [110, 290], [118, 264], [130, 244]];
const CANL = [0, 0, 8, 17, 26, 35];
// first a cave mouth through the chalk cliff (like the cave in the cove picture)
const canyonCut = (x, y, s, t) => {
  water(x, y, CANL[s]);
  tag(x, y, CANYON);
};
path([[166, 399], [156, 396], [150, 393]], 9, (x, y) => {
  const top = Math.max(H[idx(x, y)], 20);
  water(x, y, 0);
  block(x, y, 8, top, ',');
  tag(x, y, COVE);
}, 0.15);
// the canyon walls stand well above the river all the way
path(CAN, 44, (x, y, s, t, d) => {
  const i = idx(x, y);
  if (isWater(i) || !land0[i]) return;
  H[i] = Math.max(H[i], CANL[s] + 16 + Math.floor(fbm(x / 9 + 40, y / 9, 2) * 3) * 4);
  T[i] = C(fbm(x / 8, y / 8 + 70, 2) > 0.55 ? ',' : '^');
  tag(x, y, CANYON);
}, 0.3);
path(CAN, 11, canyonCut, 0.4);
// wider pools where the falls come in
// (each pool is at the level below its falls; the river above pours into it)
CAN.slice(1, -1).forEach(([x, y], k) => blob(x, y, 8, 6, k * 40, (bx, by) => {
  water(bx, by, CANL[k]);
  tag(bx, by, CANYON);
}, 0.4, 5));
marks.push({ type: 'climb', x: 131, y: 366, dx: -0.42, dy: -0.91, from: 0, to: 8, text: 'first canyon falls' });
// streams across the mesa tops that pour into the canyon (the big side waterfalls)
for (let k = 0; k < 6; k++) {
  const i0 = 1 + (k % 5), a = CAN[i0], b = CAN[i0 + 1], f = 0.35 + 0.3 * ((k * 7) % 3) / 2;
  const ex = a[0] + (b[0] - a[0]) * f, ey = a[1] + (b[1] - a[1]) * f;
  const nx = -(b[1] - a[1]), ny = b[0] - a[0], nl = Math.hypot(nx, ny), side = k % 2 ? 1 : -1;
  const sx = Math.round(ex + (nx / nl) * 19 * side), sy = Math.round(ey + (ny / nl) * 19 * side);
  if (!ok(sx, sy) || !land0[idx(sx, sy)]) continue;
  const top = H[idx(sx, sy)] || 50;
  blob(sx, sy, 3.5, 3.5, 0, (x, y) => { water(x, y, top - 1); tag(x, y, CANYON); }, 0.3, 4);
  path([[sx, sy], [ex, ey]], 3, (x, y) => { if (!isWater(idx(x, y))) { water(x, y, top - 1); tag(x, y, CANYON); } }, 0.2);
}
// a natural stone bridge over the canyon
path([[100, 318], [113, 318], [128, 317]], 4, (x, y) => {
  const i = idx(x, y);
  if (isWater(i)) block(x, y, H[i] + 14, H[i] + 20, ',');
}, 0.1);
note(113, 318, 'Stone Bridge');
// the sea inlet: a narrow turquoise channel from the west coast into the lower canyon
path([[12, 352], [52, 350], [92, 346], [121, 346]], 7, (x, y) => {
  if (isWater(idx(x, y)) && H[idx(x, y)] > 0) return;
  water(x, y, 0, '~');
  tag(x, y, CANYON);
}, 0.3);
path([[30, 352], [60, 350], [98, 345]], 24, (x, y) => {
  const i = idx(x, y);
  if (isWater(i) || !land0[i]) return;
  H[i] = Math.max(H[i], 30 + Math.floor(fbm(x / 7, y / 7 + 30, 2) * 3) * 5);
  T[i] = C('^');
  tag(x, y, CANYON);
}, 0.3);
for (let k = 0; k < 14; k++) { // boulders in the inlet
  const x = 34 + Math.round(rnd() * 70), y = 346 + Math.round(rnd() * 8 - 4);
  if (isWater(idx(x, y))) land(x, y, 1, '^');
}
note(60, 350, 'The Inlet');

// ---- 3 GLOW GORGE: a deep dark basin, overhanging lips, glowing water
const GOR = [145, 213];
blob(GOR[0], GOR[1], 44, 28, 25, (x, y) => {
  water(x, y, 45, '~');
  tag(x, y, GORGE);
}, 0.5, 8);
path([[130, 244], [136, 230]], 10, (x, y) => { water(x, y, 45); tag(x, y, GORGE); }, 0.3);
// overhangs: the walls lean out over the edge of the water
blob(GOR[0], GOR[1], 44, 28, 25, (x, y, d) => {
  const i = idx(x, y);
  if (d > 0.72 && isWater(i) && fbm(x / 6, y / 6 + 13, 2) > 0.45) block(x, y, 60, 70 + Math.floor(fbm(x / 5, y / 5, 2) * 8), 'T');
}, 0.5, 8);
// a bridge of rock across the middle
path([[128, 196], [146, 212], [162, 228]], 4, (x, y) => {
  const i = idx(x, y);
  if (isWater(i)) block(x, y, 58, 64, 'T');
}, 0.1);
// streams pouring in over the walls
for (const [sx, sy, ex, ey] of [[112, 196, 124, 203], [176, 236, 164, 226], [150, 176, 150, 190]]) {
  const top = H[idx(sx, sy)] || 70;
  blob(sx, sy, 3, 3, 0, (x, y) => { water(x, y, top - 1); tag(x, y, GORGE); }, 0.3, 4);
  path([[sx, sy], [ex, ey]], 3, (x, y) => { if (!isWater(idx(x, y))) { water(x, y, top - 1); tag(x, y, GORGE); } }, 0.2);
}
marks.push({ type: 'climb', x: 128, y: 252, dx: 0.3, dy: -0.95, from: 35, to: 45, text: 'into the gorge' });

// ---- caves: tunnels through the mountain with a roof of rock over the water
/** A cave along `pts`: water at the given levels per segment, rock overhead (up to the land above). */
function cave(pts, w, levels, area, clear = 7) {
  path(pts, w, (x, y, s) => {
    const i = idx(x, y);
    const lv = levels[Math.min(s, levels.length - 1)];
    const above = Math.max(H[i], NAT[i]);
    water(x, y, lv, 'C');
    if (above >= lv + clear + 3) block(x, y, lv + clear, above, A[i] === MOUNT ? '^' : T[i] === C('T') ? 'T' : ',');
    else { B[i] = 0; U[i] = 0; }
    tag(x, y, area);
  }, 0.3);
}
// before cutting the caves, raise the ridge they run under (between the gorge, the swamp and the town)
blob(196, 160, 46, 40, 30, (x, y) => {
  const i = idx(x, y);
  if (land0[i] && !isWater(i)) H[i] = Math.max(H[i], 62 + Math.floor(fbm(x / 12, y / 12, 2) * 3) * 6);
}, 0.4, 10);
// The Glow Cave: east from the gorge right under the peak, climbing to Valley Town
const SHAFT = [[168, 214], [186, 206], [214, 198], [240, 192], [268, 182], [296, 172], [320, 164], [344, 158]];
cave(SHAFT, 8, [45, 46, 50, 54, 58, 62, 65], GORGE);
// a big chamber halfway along, with a hole in the roof letting the light in
blob(244, 190, 15, 11, 10, (x, y, d) => {
  const i = idx(x, y);
  water(x, y, 54, 'C');
  if (d > 0.22) block(x, y, 70, Math.max(H[i], NAT[i], 80), '^');
  else { B[i] = 0; U[i] = 0; }
  tag(x, y, GORGE);
}, 0.3, 6);
note(244, 190, 'Skylight Chamber');
// The Back Cave: north from the gorge, down to the swamp
const BACK = [[146, 202], [148, 192], [158, 168], [176, 144], [196, 122], [212, 106]];
cave(BACK, 7, [45, 43, 38, 33, 28], SWAMP);
note(170, 150, 'Back Cave');

// ---- 4 FROG SWAMP: sunken, murky, trees standing in the water, frog statues
const SW = [222, 88];
blob(SW[0], SW[1], 76, 38, -6, (x, y, d) => {
  const i = idx(x, y);
  const n = fbm(x / 7 + 200, y / 7, 3);
  if (n > 0.64) land(x, y, 26, 'T');
  else water(x, y, 25, n < 0.38 ? 'p' : n < 0.45 ? '-' : '~');
  tag(x, y, SWAMP);
}, 0.5, 10);
// land around the swamp stays low near it, rising to a ridge behind
blob(SW[0], SW[1], 92, 54, -6, (x, y) => {
  const i = idx(x, y);
  if (!isWater(i) && land0[i] && A[i] === SWAMP) H[i] = Math.max(27, Math.min(H[i], 40));
}, 0.4, 10);
// the frog pool and its three statues
blob(222, 68, 24, 9, 0, (x, y) => { water(x, y, 25, '~'); tag(x, y, SWAMP); }, 0.3, 6);
for (const [x, s] of [[204, 0.8], [222, 1.15], [240, 0.85]]) {
  blob(x, 58, 6 * s, 4 * s, 0, (bx, by) => land(bx, by, 30, '^'), 0.2, 4);
  marks.push({ type: 'frog', x: x + 0.5, y: 58.5, size: s, face: Math.PI / 2 });
}
note(222, 66, 'Frog Pool');
// the swamp river: east and up round the north shore to Valley Town
const SWR = [[290, 88], [314, 96], [334, 112], [350, 128], [364, 142]];
path(SWR, 34, (x, y, s) => { // a ravine for it
  const i = idx(x, y);
  if (!isWater(i) && land0[i]) H[i] = Math.max(H[i], [30, 38, 46, 56][s] + 10);
}, 0.3);
path(SWR, 8, (x, y, s) => { water(x, y, [30, 38, 46, 56][s]); tag(x, y, s < 2 ? SWAMP : TOWN); }, 0.4);
note(330, 108, 'Swamp Steps');

// ---- 5 VALLEY TOWN: a long blue lake on a high green shelf, snowy peaks behind
const LAKE = [382, 152];
blob(LAKE[0], LAKE[1], 36, 13, -22, (x, y) => { water(x, y, 65, '~'); tag(x, y, TOWN); }, 0.4, 8);
blob(LAKE[0], LAKE[1], 64, 44, -18, (x, y) => {
  const i = idx(x, y);
  if (!isWater(i) && land0[i] && A[i] === TOWN) H[i] = 68 + Math.round((fbm(x / 26, y / 26, 3) - 0.5) * 6);
}, 0.4, 12);
path([[344, 158], [356, 156]], 8, (x, y) => { water(x, y, 65); tag(x, y, TOWN); }, 0.2);
// the peaks behind the town
blob(372, 104, 22, 14, 10, (x, y, d) => { if (land0[idx(x, y)]) land(x, y, 100 - d * 28, '^'); }, 0.4, 6);
blob(412, 116, 18, 12, -20, (x, y, d) => { if (land0[idx(x, y)]) land(x, y, 94 - d * 24, '^'); }, 0.4, 6);
note(382, 152, 'Valley Lake');

// ---- 6 BLUE FALLS: blocky blue terraces from the bay up to the town, waterfalls everywhere
const TER = [[346, 392, 0], [378, 368, 8], [400, 334, 18], [410, 298, 29], [408, 262, 41], [400, 230, 53], [394, 200, 61]];
// each terrace: land around its pool stands a little above it
for (let k = 1; k < TER.length; k++) {
  const [x, y, lv] = TER[k];
  blob(x, y, 24, 20, k * 30, (bx, by) => {
    const i = idx(bx, by);
    if (!land0[i] || isWater(i)) return;
    H[i] = lv + 7 + Math.floor(fbm(bx / 6 + k, by / 6, 2) * 3) * 4;
    T[i] = C(fbm(bx / 5, by / 5 + 9, 2) > 0.58 ? 'T' : '^');
    tag(bx, by, FALLS);
  }, 0.4, 7);
}
for (let k = 1; k < TER.length; k++) {
  const [x, y, lv] = TER[k];
  blob(x, y, 12, 9, k * 25, (bx, by) => { water(bx, by, lv); tag(bx, by, FALLS); }, 0.4, 5);
}
// two or three channels down from each terrace to the next: a waterfall at the end of each
for (let k = 1; k < TER.length; k++) {
  const [x0, y0, lv] = TER[k], [x1, y1] = TER[k - 1];
  for (const off of [-7, 0, 7]) {
    const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
    const ax = x0 + (nx / nl) * off, ay = y0 + (ny / nl) * off;
    path([[ax, ay], [x1 + (nx / nl) * off * 0.6, y1 + (ny / nl) * off * 0.6]], off ? 3 : 6, (bx, by) => {
      const i = idx(bx, by);
      if (isWater(i) && H[i] <= lv) return;
      water(bx, by, lv);
      tag(bx, by, FALLS);
    }, 0.2);
  }
}
// the top terrace drains from the town lake
path([[394, 200], [392, 182], [388, 166]], 7, (x, y) => { if (!isWater(idx(x, y)) || H[idx(x, y)] < 61) { water(x, y, 61); tag(x, y, FALLS); } }, 0.3);
// the bottom terrace opens into the bay
path([[300, 404], [346, 392]], 12, (x, y) => { if (!isWater(idx(x, y))) { water(x, y, 0); tag(x, y, COVE); } }, 0.3);
marks.push({ type: 'climb', x: 340, y: 394, dx: 0.8, dy: -0.6, from: 0, to: 8, text: 'first blue falls' });
note(404, 300, 'The Terraces');

// ---- 7 THE MOUNTAIN: a river winding up round the peak to a summit lake, with an arch
const spiral = [];
for (let i = 0; i <= 64; i++) {
  const t = i / 64, a = ((-18 - t * 430) * Math.PI) / 180, r = 72 - t * 62;
  spiral.push([PEAK[0] + Math.cos(a) * r, PEAK[1] + Math.sin(a) * r * 0.94]);
}
// the peak itself: make sure the top is the top
blob(PEAK[0], PEAK[1], 36, 34, 0, (x, y, d) => {
  const i = idx(x, y);
  H[i] = Math.max(H[i], Math.round(120 - d * 26));
  T[i] = C('^');
  A[i] = MOUNT;
}, 0.35, 8);
// levels follow the ground up, never going down, then the summit lake
const SPL = [];
{
  let lv = 65;
  for (let i = 0; i < spiral.length; i++) {
    const [x, y] = spiral[i].map(Math.round);
    const ground = H[idx(x, y)];
    lv = Math.max(lv, Math.min(112, ground - 4));
    if (i === spiral.length - 1) lv = Math.max(lv, 110);
    SPL.push(lv);
  }
}
// quantise into steps so there are clear waterfalls, not a ramp
for (let i = 0; i < SPL.length; i++) SPL[i] = i < 2 ? 65 : Math.max(65, Math.floor(SPL[i] / 4) * 4);
path([[356, 156], spiral[0]], 7, (x, y) => { water(x, y, 65); tag(x, y, MOUNT); }, 0.2);
path(spiral, 7, (x, y, s) => {
  water(x, y, SPL[s + 1]);
  tag(x, y, MOUNT);
}, 0.35);
// the land each side of the river is cut down to just above it, so it sits in a notch
path(spiral, 15, (x, y, s) => {
  const i = idx(x, y);
  if (isWater(i)) return;
  H[i] = Math.max(H[i], SPL[s + 1] + 3);
}, 0.3);
const SUMMIT = spiral[spiral.length - 1];
// a crater round the summit lake: the rim stands just above it, so the ramp clears it
blob(SUMMIT[0], SUMMIT[1], 16, 15, 0, (x, y, d) => {
  const i = idx(x, y);
  if (!isWater(i)) { H[i] = Math.min(H[i], 114 + Math.round(d * 3)); T[i] = C(d < 0.8 ? ',' : '^'); }
}, 0.3, 4);
blob(SUMMIT[0], SUMMIT[1], 9, 8, 0, (x, y) => { water(x, y, 112); tag(x, y, MOUNT); }, 0.3, 4);
note(SUMMIT[0], SUMMIT[1], 'Summit Lake');
// the arch over the river near the top
{
  const k = 52;
  const [ax, ay] = spiral[k], lv = SPL[k + 1];
  path([spiral[k - 2], spiral[k], spiral[k + 2]], 9, (x, y) => {
    const i = idx(x, y);
    if (isWater(i)) block(x, y, lv + 7, lv + 13, '^');
    else H[i] = Math.max(H[i], lv + 13);
  }, 0.1);
  note(ax, ay, 'The Arch');
}
// the shoulder tarn: a wide pool on the west side of the climb, where the geyser lands you
const TARNK = 27;
const TARN = spiral[TARNK];
blob(TARN[0], TARN[1], 8, 6, 0, (x, y) => { water(x, y, SPL[TARNK + 1]); tag(x, y, MOUNT); }, 0.3, 4);
note(TARN[0], TARN[1], 'Shoulder Tarn');
// the great waterfall: from the climb on the south side, cascading down the face into the bay
{
  let k = 0, sy = -1;
  for (let i = 8; i < 40; i++) if (spiral[i][1] > sy) { sy = spiral[i][1]; k = i; }
  const from = spiral[k];
  const to = [244, 344];
  const steps = 40;
  let lv = SPL[k + 1];
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push([from[0] + (to[0] - from[0]) * (i / steps) + Math.sin(i * 0.7) * 3, from[1] + (to[1] - from[1]) * (i / steps)]);
  const lvs = [];
  for (let i = 0; i < steps; i++) {
    const [x, y] = pts[i + 1].map(Math.round);
    const ground = Math.max(1, H[idx(x, y)]);
    lv = Math.min(lv, Math.max(1, ground - 3));
    lvs.push(lv > 20 ? Math.floor(lv / 6) * 6 : lv);
  }
  path(pts, 16, (x, y, s) => { const i = idx(x, y); if (!isWater(i) && land0[i]) H[i] = Math.max(H[i], lvs[s] + 3); }, 0.3);
  path(pts, 6, (x, y, s) => {
    const i = idx(x, y);
    if (isWater(i) && H[i] === 0) return; // the bay
    water(x, y, lvs[s]);
    tag(x, y, MOUNT);
  }, 0.3);
  note(from[0] + (to[0] - from[0]) * 0.8, from[1] + (to[1] - from[1]) * 0.8, 'The Great Falls');
}
// wind turbines on the west shoulder, as in the mountain picture
for (const [x, y] of [[214, 236], [222, 228], [230, 222]]) marks.push({ type: 'turbine', x, y });

// ---- 8 SKY ISLAND: floating over the bay, a lake on top, reached by the ramp at the summit
const SKYC = [262, 362];
blob(SKYC[0], SKYC[1], 30, 19, -10, (x, y, d) => {
  const i = idx(x, y);
  const bottom = 116 - Math.round((1 - d) * 10 + fbm(x / 4, y / 4, 2) * 5);
  const top = 139 + Math.round(fbm(x / 6 + 4, y / 6, 2) * 3);
  block(x, y, bottom, top, fbm(x / 5 + 9, y / 5, 2) > 0.6 ? 'T' : ',');
  A[i] = (SKY << 4) | (A[i] & 15);
}, 0.35, 6);
blob(SKYC[0] + 2, SKYC[1], 13, 8, -10, (x, y) => {
  const i = idx(x, y);
  if (U[i]) {
    U[i] = 138;
    UT[i] = C('~');
  }
}, 0.3, 5);
note(SKYC[0], SKYC[1], 'Sky Island');
{
  const dx = SKYC[0] - SUMMIT[0], dy = SKYC[1] - SUMMIT[1], l = Math.hypot(dx, dy);
  const rx = SUMMIT[0] + (dx / l) * 6, ry = SUMMIT[1] + (dy / l) * 6;
  marks.push({ type: 'ramp', x: rx, y: ry, dx: dx / l, dy: dy / l, len: 5, target: { x: SKYC[0] + 2, y: SKYC[1] }, text: 'to the Sky Island' });
}
marks.push({ type: 'geyser', x: 236, y: 112, target: { x: TARN[0], y: TARN[1] }, text: 'Frog Geyser' });
note(236, 112, 'Frog Geyser');

// ---- the open sea: tall stacks, a tower, little islands
for (const [x, y, r, h] of [[150, 482, 5, 38], [172, 498, 3.5, 28], [62, 420, 6, 44], [38, 300, 4, 30], [472, 352, 5, 40], [484, 420, 3.5, 26], [432, 474, 6, 34], [330, 496, 4, 30], [100, 120, 5, 36], [440, 70, 4.5, 34]]) {
  blob(x, y, r, r * 0.9, 0, (bx, by, d) => { if (!isWater(idx(bx, by)) || H[idx(bx, by)] > 0) return; land(bx, by, h - d * 4, d < 0.55 ? ',' : '^'); }, 0.3, 3);
}
marks.push({ type: 'tower', x: 62, y: 420 });
for (const [x, y, r] of [[28, 180, 8], [484, 140, 9], [470, 56, 7], [70, 60, 8], [130, 502, 6]]) {
  blob(x, y, r, r * 0.8, 0, (bx, by, d) => { const i = idx(bx, by); if (!isWater(i) || H[i] > 0 || A[i]) return; land(bx, by, d < 0.5 ? 4 : 1, d < 0.5 ? 'T' : '.'); }, 0.3, 5);
}

// ---- everywhere: little pools up on the high ground, each spilling down a stream of small
// waterfalls into the nearest river or lake below (most are dead ends to find)
function nearestLower(x0, y0, lv, r) {
  let best = null, bd = Infinity;
  for (let y = y0 - r; y <= y0 + r; y += 2) for (let x = x0 - r; x <= x0 + r; x += 2) {
    if (!ok(x, y)) continue;
    const i = idx(x, y);
    if (!isWater(i) || H[i] > lv - 6 || U[i]) continue;
    const d = Math.hypot(x - x0, y - y0);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  return best;
}
{
  const want = { [CANYON]: 6, [GORGE]: 6, [FALLS]: 6, [TOWN]: 4, [SWAMP]: 3, [MOUNT]: 8, [COVE]: 4 };
  const placed = {};
  let tries = 0;
  while (tries++ < 6000) {
    const x = 20 + Math.floor(rnd() * 472), y = 20 + Math.floor(rnd() * 472);
    const i = idx(x, y);
    const a = A[i] & 15;
    if (!land0[i] || isWater(i) || U[i] || !(a in want) || (placed[a] ?? 0) >= want[a]) continue;
    if (marks.some((m) => m.type === 'note' && dist([m.x, m.y], [x, y]) < 14)) continue;
    const lv = H[i] - 1;
    const to = nearestLower(x, y, lv, 34);
    if (!to || dist(to, [x, y]) < 10) continue;
    // the pool
    const r = 3 + rnd() * 3;
    blob(x, y, r, r * 0.8, rnd() * 180, (bx, by) => {
      const j = idx(bx, by);
      if (isWater(j) || U[j]) return;
      water(bx, by, lv);
    }, 0.3, 4);
    // the stream: down the slope in steps, until it meets water
    const n = Math.ceil(dist(to, [x, y]));
    let level = lv;
    for (let k = 0; k <= n; k++) {
      const sx = Math.round(x + ((to[0] - x) * k) / n + Math.sin(k * 0.5) * 1.5), sy = Math.round(y + ((to[1] - y) * k) / n);
      if (!ok(sx, sy)) break;
      const j = idx(sx, sy);
      if (isWater(j) && H[j] < level) break;
      if (U[j]) break;
      const ground = H[j];
      level = Math.min(level, Math.max(1, ground - 1));
      level = Math.floor(level / 3) * 3 || 1;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        const tx = sx + dx, ty = sy + dy;
        if (ok(tx, ty) && !isWater(idx(tx, ty)) && !U[idx(tx, ty)]) water(tx, ty, level);
      }
    }
    placed[a] = (placed[a] ?? 0) + 1;
  }
}
// more sea stacks off the coasts, as in the pictures
for (let k = 0; k < 26; k++) {
  const a = rnd() * Math.PI * 2, r = 232 + rnd() * 26;
  const x = Math.round(258 + Math.cos(a) * r), y = Math.round(248 + Math.sin(a) * r * 0.97);
  if (!ok(x, y) || !isWater(idx(x, y)) || H[idx(x, y)] > 0 || (A[idx(x, y)] & 15) === COVE) continue;
  const h = 18 + Math.floor(rnd() * 28), rr = 1.5 + rnd() * 3;
  blob(x, y, rr, rr, 0, (bx, by, d) => { const i = idx(bx, by); if (isWater(i) && H[i] === 0 && !A[i]) land(bx, by, h - d * 3, d < 0.5 ? 'T' : '^'); }, 0.3, 3);
}

// ------------------------------------------------------------------ 4. tidy up
// Banks: land beside water always stands above it (except sand, which meets it).
{
  const need = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (!isWater(i)) continue;
    const lv = H[i];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny)) continue;
      const j = idx(nx, ny);
      if (!isWater(j)) need[j] = Math.max(need[j], lv + 1);
    }
  }
  for (let i = 0; i < N * N; i++) if (!isWater(i) && need[i] > H[i]) H[i] = need[i];
}
// Waterfalls: water next to lower water shows foam on top.
{
  const falls = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (!isWater(i) || T[i] === C('C')) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny)) continue;
      const j = idx(nx, ny);
      if (isWater(j) && H[j] < H[i]) { falls.push(i); break; }
    }
  }
  for (const i of falls) T[i] = C('W');
}
// Forests: trees on grass here and there, more in some areas.
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = idx(x, y);
  if (T[i] !== C(',')) continue;
  const a = A[i] & 15;
  const want = { [COVE]: 0.66, [CANYON]: 0.68, [GORGE]: 0.42, [SWAMP]: 0.45, [TOWN]: 0.7, [FALLS]: 0.62, [MOUNT]: 0.6 }[a] ?? 0.7;
  if (fbm(x / 9 + 600, y / 9, 3) > want && H[i] < 96) T[i] = C('T');
}
// Houses round the town lake, and sailboats on it.
{
  let n = 0;
  for (let k = 0; k < 900 && n < 54; k++) {
    const a = rnd() * Math.PI * 2, r = 0.6 + rnd() * 1.8;
    const x = Math.round(LAKE[0] + Math.cos(a) * 36 * r), y = Math.round(LAKE[1] + Math.sin(a) * 18 * r);
    if (!ok(x, y)) continue;
    const i = idx(x, y);
    if (isWater(i) || (A[i] & 15) !== TOWN || U[i]) continue;
    if (marks.some((m) => m.type === 'house' && dist([m.x, m.y], [x, y]) < 4)) continue;
    marks.push({ type: 'house', x: x + 0.5, y: y + 0.5, rot: rnd() * Math.PI });
    T[i] = C(',');
    n++;
  }
  for (let k = 0; k < 7; k++) marks.push({ type: 'sail', x: LAKE[0] - 24 + k * 8, y: LAKE[1] + 8 - k * 3.5, rot: rnd() * 6 });
}
// Climb marks (for the tests): moved to just below their waterfall.
for (const m of marks.filter((k) => k.type === 'climb')) {
  for (let k = 0; k < 80; k++) {
    const x = Math.floor(m.x + m.dx * k), y = Math.floor(m.y + m.dy * k);
    if (!ok(x, y) || !isWater(idx(x, y))) continue;
    if (H[idx(x, y)] > m.from) {
      m.x = Math.round((m.x + m.dx * (k - 6)) * 10) / 10;
      m.y = Math.round((m.y + m.dy * (k - 6)) * 10) / 10;
      break;
    }
  }
}
// Place names for the corner label, one per area.
for (const [a, name, x, y] of [[COVE, 'TURQUOISE COVE', 250, 405], [CANYON, 'RED CANYON', 120, 330], [GORGE, 'GLOW GORGE', 145, 212], [SWAMP, 'FROG SWAMP', 222, 90], [TOWN, 'VALLEY TOWN', 382, 152], [FALLS, 'BLUE FALLS', 404, 300], [MOUNT, 'THE MOUNTAIN', 284, 191], [SKY, 'SKY ISLAND', 262, 362]]) marks.push({ type: 'area', area: a, x, y, text: name });

// ------------------------------------------------------------------ 5. write it out
/** Run-length encoding: pairs of (value, run length as 7-bit groups), then base64. */
function rle(arr) {
  const out = [];
  for (let i = 0; i < arr.length;) {
    const v = arr[i];
    let n = 1;
    while (i + n < arr.length && arr[i + n] === v) n++;
    out.push(v);
    let m = n;
    while (m >= 128) {
      out.push((m & 127) | 128);
      m >>= 7;
    }
    out.push(m);
    i += n;
  }
  return Buffer.from(out).toString('base64');
}
const world = {
  note: 'Made by scripts/make-island.mjs. Run it again after changing it; do not edit this file by hand.',
  size: N,
  grids: { T: rle(T), H: rle(H), B: rle(B), U: rle(U), UT: rle(UT), A: rle(A) },
  marks,
};
writeFileSync(new URL('../src/data/island/world.json', import.meta.url), JSON.stringify(world));
let landN = 0, hi = 0, maxH = 0, blocks = 0;
for (let i = 0; i < N * N; i++) {
  if (!isWater(i)) landN++;
  maxH = Math.max(maxH, H[i], U[i]);
  if (H[i] >= 60) hi++;
  if (U[i]) blocks++;
}
console.log(`island written: ${landN} land squares, ${hi} at height 60+, highest ${maxH}, ${blocks} squares with something overhead, ${marks.length} marks`);
