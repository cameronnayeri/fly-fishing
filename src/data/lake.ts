// The lake: where the water is, what is in it, and where fish live. Plain data plus the
// two geometry questions everything asks (is this water, and push me out of that rock).
// World units; x is east, y is south (three.js z).

import type { P } from '../core/geom';

export interface Rock {
  x: number;
  y: number;
  r: number;
  kind: 'rock' | 'island' | 'log';
}

/** How tall something is. A boat in the air higher than this goes over it. Islands are never cleared. */
export function rockHeight(k: Rock): number {
  return k.kind === 'island' ? Infinity : k.kind === 'log' ? LOG_HEIGHT : k.r * 1.05;
}
export const LOG_HEIGHT = 12;

/** A ramp: you drive up it from (x, y) in the direction `heading`. */
export interface Ramp {
  x: number;
  y: number;
  heading: number;
}

/** The lagoon: a pond inside the lake, walled in by logs. The only way in or out is a jump. */
export const LAGOON = { x: -1500, y: 900, r: 240 };
export const inLagoon = (p: P): boolean => Math.hypot(p.x - LAGOON.x, p.y - LAGOON.y) < LAGOON.r - 6;

export const LAKE_R = 2600;

export const DOCK: P = { x: 0, y: LAKE_R - 38 };
export const START = { pos: { x: 0, y: LAKE_R - 170 }, heading: -Math.PI / 2 };

/** A fixed stream of numbers, so the lake is the same every time. */
function stream(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const ROCKS: Rock[] = [
  // the rock garden, north east
  { x: 1092, y: -858, r: 34, kind: 'rock' },
  { x: 1313, y: -650, r: 24, kind: 'rock' },
  { x: 936, y: -1118, r: 28, kind: 'rock' },
  { x: 1222, y: -1092, r: 18, kind: 'rock' },
  { x: 1456, y: -936, r: 30, kind: 'rock' },
  { x: 1010, y: -700, r: 20, kind: 'rock' },
  { x: 1180, y: -980, r: 22, kind: 'rock' },
  // the island, west of the middle
  { x: -780, y: -312, r: 110, kind: 'island' },
];

// The lagoon wall: logs packed close enough that a boat cannot squeeze between them.
{
  const n = Math.ceil((Math.PI * 2 * LAGOON.r) / 17);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ROCKS.push({ x: LAGOON.x + Math.cos(a) * LAGOON.r, y: LAGOON.y + Math.sin(a) * LAGOON.r, r: 11, kind: 'log' });
  }
}

export const RAMPS: Ramp[] = [
  // the first one you meet: off to the left of the dock
  { x: -420, y: 1990, heading: -Math.PI / 2 },
  // into the rock garden, over its first rocks
  { x: 870, y: -520, heading: -0.85 },
  // across the middle
  { x: 300, y: 600, heading: Math.PI * 0.75 },
  { x: -300, y: -900, heading: 0.2 },
  // the lagoon: one ramp in from the east, one out
  { x: LAGOON.x + LAGOON.r + 110, y: LAGOON.y - 34, heading: Math.PI },
  { x: LAGOON.x + LAGOON.r - 110, y: LAGOON.y + 34, heading: 0 },
];

/** Lily pads: decoration only, in the cove to the north west. */
export const PADS: P[] = [];
{
  const r = stream(7);
  for (let i = 0; i < 190; i++) {
    const a = Math.PI * (1.05 + r() * 0.42);
    const d = 1150 + r() * 780;
    PADS.push({ x: Math.cos(a) * d, y: Math.sin(a) * d });
  }
}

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
export function pushOut(p: P, radius: number, height = 0): { pos: P; hit: boolean; n: P } {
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
      if (height > rockHeight(k)) continue; // flying over it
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
  walled?: boolean; // in the lagoon: it only goes for a fly cast from inside the wall
  night?: Record<string, number>; // what turns up here at night, if that is different ({} = nothing)
  level?: number; // the height of its water (the island has heights; the lake is all at 0)
}

/** What can turn up at a spot right now. An empty pool means nothing lives there at this time of day. */
export function poolFor(s: Spot, night: boolean): Record<string, number> {
  return night && s.night ? s.night : s.pool;
}

const common = { bluegill: 3, perch: 3, pumpkinseed: 2 };
// After dark the bullheads come out and the sunfish go to bed.
const commonNight = { bullhead: 3, perch: 2, bluegill: 1 };
const near = (dx: number, dy: number): P => ({ x: START.pos.x + dx, y: START.pos.y + dy });

export const SPOTS: Spot[] = [
  // around the dock: ordinary fish, and one bass to learn the fight on
  { home: near(-110, -110), pool: common, night: commonNight },
  { home: near(130, -140), pool: common, night: commonNight },
  { home: near(20, -230), pool: { bass: 1 } },
  { home: near(-260, -190), pool: common, night: commonNight },
  { home: near(300, -230), pool: common, night: commonNight },
  // a little farther out
  { home: near(60, -430), pool: { ...common, bass: 3 } },
  { home: near(-160, -490), pool: { ...common, bass: 2 } },
  { home: near(330, -570), pool: { perch: 2, bass: 3, pike: 2 } },
  { home: near(60, -670), pool: { perch: 2, bass: 2 } },
  // lily cove, north west: the Bogwump
  { home: { x: -1222, y: -858 }, pool: { bogwump: 1 } },
  { home: { x: -1456, y: -468 }, pool: { pumpkinseed: 3, bass: 2 } },
  // the rock garden, north east: pike and Snaggletusk
  { home: { x: 1170, y: -468 }, pool: { pike: 1 } },
  { home: { x: 780, y: -780 }, pool: { snaggletusk: 1 } },
  // the deep end, far north: sturgeon and Lanternjaw
  { home: { x: -156, y: -1222 }, pool: { sturgeon: 1 } },
  { home: { x: 104, y: -1690 }, pool: {}, night: { lanternjaw: 1 } }, // only after dark
  // the lagoon: the Kickflipper, and only for those who jump in
  { home: { x: LAGOON.x - 40, y: LAGOON.y }, pool: { kickflipper: 1 }, walled: true },
];

// The rest of the lake is filled in by a fixed scatter: loose rocks, and fish that get
// rarer and stranger the farther you are from the dock.
{
  const r = stream(4242);
  for (let tries = 0, made = 0; made < 46 && tries < 4000; tries++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * (LAKE_R - 160);
    const k: Rock = { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 15 + r() * 22, kind: 'rock' };
    if (Math.hypot(k.x - START.pos.x, k.y - START.pos.y) < 260) continue;
    if (SPOTS.some((s) => Math.hypot(k.x - s.home.x, k.y - s.home.y) < 150)) continue;
    if (Math.hypot(k.x - LAGOON.x, k.y - LAGOON.y) < LAGOON.r + 150) continue;
    if (RAMPS.some((m) => Math.hypot(k.x - m.x, k.y - m.y) < 200)) continue;
    if (ROCKS.some((o) => Math.hypot(k.x - o.x, k.y - o.y) < k.r + o.r + 70)) continue;
    ROCKS.push(k);
    made++;
  }
  const monsters = ['bogwump', 'snaggletusk'];
  for (let tries = 0, made = 0; made < 60 && tries < 6000; tries++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * (LAKE_R - 220);
    const home = { x: Math.cos(a) * d, y: Math.sin(a) * d };
    if (!inLake(home, 80)) continue;
    if (SPOTS.some((s) => Math.hypot(home.x - s.home.x, home.y - s.home.y) < 300)) continue;
    const far = Math.hypot(home.x - START.pos.x, home.y - START.pos.y);
    if (far < 420) continue;
    const pool: Record<string, number> =
      far < 1100 ? { ...common, bass: 2 } : far < 2300 ? { bluegill: 2, perch: 2, bass: 3, pike: 2, sturgeon: 1 } : { bass: 2, pike: 3, sturgeon: 2, [monsters[made % 2]]: 2 };
    // Far out, at night, Lanternjaw is about too.
    const night = far < 1100 ? { ...commonNight, bass: 2 } : far >= 2300 ? { ...pool, lanternjaw: 2 } : undefined;
    SPOTS.push(night ? { home, pool, night } : { home, pool });
    made++;
  }
}

// ---------------------------------------------------------------- the fight screen
// The fight is played in screen space (480 x 270). The boat sits at the bottom middle and
// the fish has the rest of the screen.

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
export const NET: P = { x: 240, y: 216 };
/** px: notes keep this far from the boat (the net is the exception). */
export const BOAT_CLEAR = 30;

/** The same, for an ordinary fish's little fight, which is played from behind the angler: a band of water in front of the boat. */
export const MINI_FIELD: P[] = [
  { x: 66, y: 86 },
  { x: 414, y: 86 },
  { x: 422, y: 94 },
  { x: 422, y: 180 },
  { x: 414, y: 188 },
  { x: 66, y: 188 },
  { x: 58, y: 180 },
  { x: 58, y: 94 },
];
