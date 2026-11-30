// The lake: where the water is, what is in it, and where fish live. Plain data plus the
// two geometry questions everything asks (is this water, and push me out of that rock).
// World units; x is east, y is south (three.js z).

import type { P } from '../core/geom';

export interface Rock {
  x: number;
  y: number;
  r: number;
  kind: 'rock' | 'island';
}

export const LAKE_R = 780;

export const ROCKS: Rock[] = [
  // the rock garden, north east
  { x: 420, y: -330, r: 34, kind: 'rock' },
  { x: 505, y: -250, r: 24, kind: 'rock' },
  { x: 360, y: -430, r: 28, kind: 'rock' },
  { x: 470, y: -420, r: 18, kind: 'rock' },
  { x: 560, y: -360, r: 30, kind: 'rock' },
  // loose ones
  { x: -150, y: 300, r: 20, kind: 'rock' },
  { x: 210, y: 120, r: 16, kind: 'rock' },
  { x: -40, y: -190, r: 22, kind: 'rock' },
  { x: 120, y: -560, r: 26, kind: 'rock' },
  { x: -520, y: 60, r: 20, kind: 'rock' },
  // the island, west of the middle
  { x: -300, y: -120, r: 70, kind: 'island' },
];

/** Lily pads: decoration only, in the cove to the north west. */
export const PADS: P[] = [];
{
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const a = Math.PI * (1.05 + r() * 0.42);
    const d = 470 + r() * 280;
    PADS.push({ x: Math.cos(a) * d, y: Math.sin(a) * d });
  }
}

export const DOCK: P = { x: 0, y: 742 };
export const START = { pos: { x: 0, y: 610 }, heading: -Math.PI / 2 };

/** True if a thing of radius `margin` at p is on open water. */
export function inLake(p: P, margin = 0): boolean {
  if (Math.hypot(p.x, p.y) > LAKE_R - margin) return false;
  for (const k of ROCKS) if (Math.hypot(p.x - k.x, p.y - k.y) < k.r + margin) return false;
  return true;
}

/**
 * Pushes a circle out of the shore and the rocks. Returns where it ends up, whether it
 * touched anything, and the direction it was pushed (for bouncing).
 */
export function pushOut(p: P, radius: number): { pos: P; hit: boolean; n: P } {
  let pos = { ...p };
  let hit = false;
  let n = { x: 0, y: 0 };
  for (let pass = 0; pass < 3; pass++) {
    const d = Math.hypot(pos.x, pos.y);
    if (d > LAKE_R - radius) {
      n = { x: -pos.x / d, y: -pos.y / d };
      pos = { x: -n.x * (LAKE_R - radius), y: -n.y * (LAKE_R - radius) };
      hit = true;
    }
    for (const k of ROCKS) {
      const dx = pos.x - k.x;
      const dy = pos.y - k.y;
      const dd = Math.hypot(dx, dy) || 0.001;
      if (dd < k.r + radius) {
        n = { x: dx / dd, y: dy / dd };
        pos = { x: k.x + n.x * (k.r + radius), y: k.y + n.y * (k.r + radius) };
        hit = true;
      }
    }
  }
  return { pos, hit, n };
}

/** A place fish live, and what turns up there (weights). */
export interface Spot {
  home: P;
  pool: Record<string, number>;
}

const common = { bluegill: 3, perch: 3, pumpkinseed: 2 };

export const SPOTS: Spot[] = [
  // around the dock: ordinary fish, and one bass to learn the fight on
  { home: { x: -110, y: 500 }, pool: common },
  { home: { x: 130, y: 470 }, pool: common },
  { home: { x: 20, y: 380 }, pool: { bass: 1 } },
  { home: { x: -260, y: 420 }, pool: common },
  { home: { x: 300, y: 380 }, pool: common },
  // the middle
  { home: { x: 60, y: 180 }, pool: { ...common, bass: 3 } },
  { home: { x: -160, y: 120 }, pool: { ...common, bass: 2 } },
  { home: { x: 330, y: 40 }, pool: { perch: 2, bass: 3, pike: 2 } },
  { home: { x: 60, y: -60 }, pool: { perch: 2, bass: 2 } },
  // lily cove, north west: the Bogwump
  { home: { x: -470, y: -330 }, pool: { bogwump: 1 } },
  { home: { x: -560, y: -180 }, pool: { pumpkinseed: 3, bass: 2 } },
  // the rock garden, north east: pike and Snaggletusk
  { home: { x: 450, y: -180 }, pool: { pike: 1 } },
  { home: { x: 300, y: -300 }, pool: { snaggletusk: 1 } },
  // the deep end, far north: sturgeon and Lanternjaw
  { home: { x: -60, y: -470 }, pool: { sturgeon: 1 } },
  { home: { x: 40, y: -650 }, pool: { lanternjaw: 1 } },
];

// ---------------------------------------------------------------- the fight screen
// The fight is played in screen space (480 x 270) around the boat, which sits dead centre.

/** The part of the screen notes may appear on. */
export const FIELD: P[] = [
  { x: 30, y: 26 },
  { x: 450, y: 26 },
  { x: 458, y: 34 },
  { x: 458, y: 228 },
  { x: 450, y: 236 },
  { x: 30, y: 236 },
  { x: 22, y: 228 },
  { x: 22, y: 34 },
];
/** Where the boat is on screen, and so where the net is. */
export const NET: P = { x: 240, y: 135 };
/** px: notes keep this far from the boat (the net is the exception). */
export const BOAT_CLEAR = 30;
