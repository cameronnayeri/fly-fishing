// The island: the world Cameron painted in the Map Painter, as plain data plus a few pure
// helpers. No DOM, no three.js, so it can be unit tested.
//
// The map is a grid of squares. Row 0 is north. Each square has a terrain letter (see
// LEGEND in marks.json) and a height (one character: 0-9, A-Z = 10-35, a-z = 36-61).
// Square (gx, gy) covers world x from gx*S to (gx+1)*S and world y the same way, so the
// whole island is SIZE*S units across. World x is east, world y is south (as in the lake).
//
// To bring in a newer map: paste the painter's rows into terrain.txt and heights.txt and
// its marks into marks.json (Claude does this by reading the painter's saved map).

import terrainText from './island/terrain.txt?raw';
import heightText from './island/heights.txt?raw';
import marksText from './island/marks.json?raw';
import type { P } from '../core/geom';
import { TUNING } from '../tuning';

const T = TUNING.island;
const HCH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export interface Mark {
  type: 'start' | 'fish' | 'ramp' | 'note' | 'pond';
  x: number; // in squares
  y: number;
  dx?: number;
  dy?: number;
  text: string;
}

const rows = terrainText.split('\n').filter((r) => r.length > 0);
const hrows = heightText.split('\n').filter((r) => r.length > 0);
export const SIZE = rows.length; // squares each way (the map is square)
export const SQUARE = T.square; // game units per square
export const WORLD = SIZE * SQUARE; // game units across

/** Terrain letter of every square, row by row. */
export const TERRAIN = new Uint8Array(SIZE * SIZE);
/** Height of every square in map steps (0-60). */
export const HEIGHT = new Uint8Array(SIZE * SIZE);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    TERRAIN[y * SIZE + x] = (rows[y][x] ?? 'o').charCodeAt(0);
    HEIGHT[y * SIZE + x] = Math.max(0, HCH.indexOf(hrows[y]?.[x] ?? '0'));
  }
}
export const MARKS: Mark[] = (JSON.parse(marksText) as { pins: Mark[] }).pins;

/** The letters a boat can float on. Everything else is solid. */
const WATER = new Set(['o', '~', '-', '*', 'p', 'W', 'C'].map((c) => c.charCodeAt(0)));
export const isWaterCode = (code: number): boolean => WATER.has(code);

/** Terrain letter at a square, or sea off the edge of the map. */
export function letterAt(gx: number, gy: number): string {
  if (gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE) return 'o';
  return String.fromCharCode(TERRAIN[gy * SIZE + gx]);
}

/** True if the square is water. Off the map counts as solid, so the boat stays on it. */
export function waterSquare(gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE) return false;
  return WATER.has(TERRAIN[gy * SIZE + gx]);
}

/** Which square a world point is in. */
export const squareOf = (p: P): { gx: number; gy: number } => ({ gx: Math.floor(p.x / SQUARE), gy: Math.floor(p.y / SQUARE) });

/** True if a world point is over water. */
export const onWater = (p: P): boolean => {
  const s = squareOf(p);
  return waterSquare(s.gx, s.gy);
};

// ------------------------------------------------------------------ the ground's shape
// The drawn ground is a height field with one corner point per square corner. A corner
// next to any water sits at the lowest water level touching it, so every lake is flat,
// shores slope up from the water's edge, and a waterfall square becomes a slope from the
// water below up to the water above (the face of the falls). Other corners take the
// average of the land around them.

/** Heights of the (SIZE+1) x (SIZE+1) corners, in map steps. */
export const CORNERS = new Float32Array((SIZE + 1) * (SIZE + 1));
for (let cy = 0; cy <= SIZE; cy++) {
  for (let cx = 0; cx <= SIZE; cx++) {
    let wet = Infinity;
    let sum = 0;
    let n = 0;
    for (const [gx, gy] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
      if (gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE) continue;
      const i = gy * SIZE + gx;
      if (WATER.has(TERRAIN[i])) wet = Math.min(wet, HEIGHT[i]);
      else {
        sum += HEIGHT[i];
        n++;
      }
    }
    CORNERS[cy * (SIZE + 1) + cx] = wet < Infinity ? wet : n ? sum / n : 0;
  }
}

/** Height of the drawn ground (or water) under a world point, in game units. */
export function surfaceAt(p: P): number {
  const fx = Math.max(0, Math.min(SIZE - 1e-6, p.x / SQUARE));
  const fy = Math.max(0, Math.min(SIZE - 1e-6, p.y / SQUARE));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const u = fx - x0;
  const v = fy - y0;
  const c = (x: number, y: number): number => CORNERS[y * (SIZE + 1) + x];
  const top = c(x0, y0) + (c(x0 + 1, y0) - c(x0, y0)) * u;
  const bot = c(x0, y0 + 1) + (c(x0 + 1, y0 + 1) - c(x0, y0 + 1)) * u;
  return (top + (bot - top) * v) * T.heightStep;
}

// ------------------------------------------------------------------ keeping the boat afloat

/**
 * Moves a circle (the boat) out of every solid square it overlaps, so it slides along
 * shores instead of sticking. Same shape of answer as the lake's pushOut, so the boat's
 * driving code can use either.
 */
export function islandPushOut(p: P, radius: number): { pos: P; hit: boolean; n: P } {
  const pos = { x: p.x, y: p.y };
  let hit = false;
  const n = { x: 0, y: 0 };
  for (let pass = 0; pass < 2; pass++) {
    const { gx, gy } = squareOf(pos);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const sx = gx + dx;
        const sy = gy + dy;
        if (waterSquare(sx, sy)) continue;
        // nearest point of this solid square to the circle's centre
        const nx = Math.max(sx * SQUARE, Math.min((sx + 1) * SQUARE, pos.x));
        const ny = Math.max(sy * SQUARE, Math.min((sy + 1) * SQUARE, pos.y));
        let ox = pos.x - nx;
        let oy = pos.y - ny;
        let d = Math.hypot(ox, oy);
        if (d >= radius) continue;
        if (d < 1e-6) {
          // the centre is inside the square: push straight out the nearest side
          const left = pos.x - sx * SQUARE, right = (sx + 1) * SQUARE - pos.x;
          const up = pos.y - sy * SQUARE, down = (sy + 1) * SQUARE - pos.y;
          const m = Math.min(left, right, up, down);
          ox = m === left ? -1 : m === right ? 1 : 0;
          oy = m === up ? -1 : m === down ? 1 : 0;
          d = 0;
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

/** Where the boat starts: the painter's start mark, in world units, facing north. */
export function startPoint(): { pos: P; heading: number } {
  const s = MARKS.find((m) => m.type === 'start') ?? { x: SIZE / 2, y: SIZE - 40 };
  return { pos: { x: s.x * SQUARE, y: s.y * SQUARE }, heading: -Math.PI / 2 };
}

/** The nearest named place (a note mark) within `range` squares, for the corner label. */
export function placeNear(p: P, range = 60): string | null {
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
  if (!best) return null;
  // "5 THE GREAT FALLS: the only way up" -> "THE GREAT FALLS"
  return best.text.replace(/^\d+\s+/, '').split(':')[0].replace(/\s*\(.*\)$/, '').trim();
}
