// The island: Crescent Mountain, as plain data plus a few pure helpers. No DOM, no
// three.js, so it can be unit tested. The map is made by scripts/make-island.mjs (see the
// top of that file for what each grid means); this module reads world.json.
//
// World x is east, world y is south, heights are up. Square (gx, gy) covers world x from
// gx*SQUARE to (gx+1)*SQUARE and world y the same way. Heights in the grids are in steps;
// multiply by STEP for game units.

import worldText from './island/world.json?raw';
import type { P } from '../core/geom';
import { TUNING } from '../tuning';

const T_ = TUNING.island;

export interface Mark {
  type: 'start' | 'note' | 'area' | 'ramp' | 'geyser' | 'climb' | 'house' | 'sail' | 'frog' | 'turbine' | 'tower';
  x: number; // in squares
  y: number;
  dx?: number;
  dy?: number;
  len?: number;
  target?: { x: number; y: number };
  area?: number;
  size?: number;
  face?: number;
  rot?: number;
  from?: number;
  to?: number;
  text?: string;
}

interface WorldFile {
  size: number;
  grids: Record<'T' | 'H' | 'B' | 'U' | 'UT' | 'A', string>;
  marks: Mark[];
}

/** Undoes the generator's run-length encoding: (value, length in 7-bit groups) pairs, base64. */
function unrle(b64: string, n: number): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < bin.length;) {
    const v = bin.charCodeAt(i++);
    let len = 0;
    let shift = 0;
    for (;;) {
      const c = bin.charCodeAt(i++);
      len |= (c & 127) << shift;
      shift += 7;
      if (c < 128) break;
    }
    out.fill(v, o, o + len);
    o += len;
  }
  return out;
}

const file = JSON.parse(worldText) as WorldFile;
export const SIZE = file.size; // squares each way
export const SQUARE: number = T_.square; // game units per square
export const STEP: number = T_.heightStep; // game units per height step
export const WORLD = SIZE * SQUARE;
const NN = SIZE * SIZE;
/** Terrain letter of the ground or water in each square. */
export const TERR = unrle(file.grids.T, NN);
/** Ground height or water level, in steps. */
export const HGT = unrle(file.grids.H, NN);
/** A block overhead (a cave roof, an arch, the floating island): bottom and top, in steps. Top 0 = none. */
export const BOT = unrle(file.grids.B, NN);
export const TOP = unrle(file.grids.U, NN);
/** Terrain letter of the top of that block. */
export const TOPT = unrle(file.grids.UT, NN);
/** Area of each square (low 4 bits), and of its block if different (high 4 bits). */
export const AREA = unrle(file.grids.A, NN);
export const MARKS: Mark[] = file.marks;

export const AREA_NAMES = ['THE OPEN SEA', 'TURQUOISE COVE', 'RED CANYON', 'GLOW GORGE', 'FROG SWAMP', 'VALLEY TOWN', 'BLUE FALLS', 'THE MOUNTAIN', 'SKY ISLAND'];

const WATER = new Set(['o', '~', '-', '*', 'p', 'W', 'C'].map((c) => c.charCodeAt(0)));
export const isWaterCode = (code: number): boolean => WATER.has(code);
const inMap = (gx: number, gy: number): boolean => gx >= 0 && gy >= 0 && gx < SIZE && gy < SIZE;
export const squareOf = (p: P): { gx: number; gy: number } => ({ gx: Math.floor(p.x / SQUARE), gy: Math.floor(p.y / SQUARE) });

/** Room the boat needs under a roof, and how far up it can step without climbing (units). */
export const HEADROOM = 70;
export const STEP_UP = 24;

/**
 * The water a boat at height `y` (units) can float on in this square, as a height in
 * units, or null if the square is solid for it. Above a block it is the block's lake, if
 * it has one; below, the water underneath, if there is room under the roof.
 */
export function deckAt(gx: number, gy: number, y: number): number | null {
  if (!inMap(gx, gy)) return null;
  const i = gy * SIZE + gx;
  const low = WATER.has(TERR[i]) ? HGT[i] * STEP : null;
  if (TOP[i]) {
    const b = BOT[i] * STEP;
    const u = TOP[i] * STEP;
    if (y >= u - STEP_UP) return WATER.has(TOPT[i]) ? u : null;
    if (low !== null && b - low >= HEADROOM && y <= b - HEADROOM * 0.5) return low;
    return null;
  }
  return low;
}

/** True if a point at height `h` (units) is inside rock, ground or water. */
export function solidAt(x: number, y: number, h: number): boolean {
  const gx = Math.floor(x / SQUARE);
  const gy = Math.floor(y / SQUARE);
  if (!inMap(gx, gy)) return h < 0;
  const i = gy * SIZE + gx;
  if (h < HGT[i] * STEP) return true;
  return TOP[i] > 0 && h >= BOT[i] * STEP && h <= TOP[i] * STEP;
}

/** The highest surface of a square in units (the top of its block if it has one). */
export function topOf(gx: number, gy: number): number {
  if (!inMap(gx, gy)) return 0;
  const i = gy * SIZE + gx;
  return (TOP[i] || HGT[i]) * STEP;
}

/** The area a boat at height `y` is in at this square (the floating island's own area up top). */
export function areaAt(gx: number, gy: number, y = 0): number {
  if (!inMap(gx, gy)) return 0;
  const i = gy * SIZE + gx;
  const a = AREA[i];
  if (a >= 16 && TOP[i] && y >= BOT[i] * STEP) return a >> 4;
  return a & 15;
}

/**
 * Moves a circle out of every square `blocked(gx, gy)` says it may not be in, so it slides
 * along walls instead of sticking. The same shape of answer as the lake's pushOut.
 */
export function pushOut(p: P, radius: number, blocked: (gx: number, gy: number) => boolean): { pos: P; hit: boolean; n: P } {
  const pos = { x: p.x, y: p.y };
  let hit = false;
  const n = { x: 0, y: 0 };
  for (let pass = 0; pass < 2; pass++) {
    const gx0 = Math.floor(pos.x / SQUARE);
    const gy0 = Math.floor(pos.y / SQUARE);
    const reach = Math.ceil(radius / SQUARE);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const sx = gx0 + dx;
        const sy = gy0 + dy;
        if (!blocked(sx, sy)) continue;
        const nx = Math.max(sx * SQUARE, Math.min((sx + 1) * SQUARE, pos.x));
        const ny = Math.max(sy * SQUARE, Math.min((sy + 1) * SQUARE, pos.y));
        let ox = pos.x - nx;
        let oy = pos.y - ny;
        const d = Math.hypot(ox, oy);
        if (d >= radius) continue;
        if (d < 1e-6) {
          // the centre is inside the square: out through the nearest side
          const left = pos.x - sx * SQUARE, right = (sx + 1) * SQUARE - pos.x;
          const up = pos.y - sy * SQUARE, down = (sy + 1) * SQUARE - pos.y;
          const m = Math.min(left, right, up, down);
          ox = m === left ? -1 : m === right ? 1 : 0;
          oy = m === up ? -1 : m === down ? 1 : 0;
          pos.x += ox * (m + radius);
          pos.y += oy * (m + radius);
        } else {
          pos.x = nx + (ox / d) * radius;
          pos.y = ny + (oy / d) * radius;
          ox /= d;
          oy /= d;
        }
        n.x += ox;
        n.y += oy;
        hit = true;
      }
    }
  }
  const len = Math.hypot(n.x, n.y) || 1;
  return { pos, hit, n: { x: n.x / len, y: n.y / len } };
}

/** Where the boat starts, in world units, facing north. */
export function startPoint(): { pos: P; heading: number } {
  const s = MARKS.find((m) => m.type === 'start') ?? { x: SIZE / 2, y: SIZE - 60 };
  return { pos: { x: s.x * SQUARE, y: s.y * SQUARE }, heading: -Math.PI / 2 };
}

/** The nearest named landmark (a note mark) within `range` squares. */
export function landmarkNear(p: P, range = 18): string | null {
  let best: Mark | null = null;
  let bd = range;
  for (const m of MARKS) {
    if (m.type !== 'note') continue;
    const d = Math.hypot(m.x - p.x / SQUARE, m.y - p.y / SQUARE);
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best?.text ?? null;
}
