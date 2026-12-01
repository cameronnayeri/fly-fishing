// Where the fish live on the island: spots scattered over its water, each with the fish of
// its area. The same every time (seeded). Positions and heights are in painted-world
// units; the scene multiplies them by the world size.

import { AREA, BOT, deckAt, HGT, isWaterCode, SIZE, SQUARE, STEP, TERR, TOP, TOPT } from '../data/island';

export interface IsleSpot {
  x: number;
  y: number;
  level: number; // the height of its water
  area: number;
}

/** What lives in each area by day, and at night (areas as in data/island AREA_NAMES). Weights, not counts. */
export const AREA_POOLS: Record<number, { day: Record<string, number>; night: Record<string, number> }> = {
  // the open sea: a bit of everything, and the big ones
  0: { day: { mackerel: 4, bluefin: 2, sturgeon: 1, snaggletusk: 1 }, night: { mackerel: 2, bluefin: 1, lanternjaw: 1, snaggletusk: 1 } },
  // Turquoise Cove: where you learn
  1: { day: { sergeant: 4, bluegill: 2, bonefish: 2, glassray: 1 }, night: { sergeant: 2, bullhead: 2, bonefish: 1, glassray: 1 } },
  // Red Canyon: echo runs
  2: { day: { chub: 4, rainbow: 3, boulderback: 1, emberfin: 1 }, night: { chub: 3, bullhead: 2, rainbow: 1, emberfin: 2 } },
  // Glow Gorge and the caves: dark water, things that glow
  3: { day: { cavefish: 4, glowEel: 2, lumenmoth: 1 }, night: { cavefish: 3, glowEel: 3, lumenmoth: 2, lanternjaw: 1 } },
  // Frog Swamp: off-beats and holds
  4: { day: { mudminnow: 4, pumpkinseed: 2, gar: 2, lilyback: 1, bogwump: 1 }, night: { mudminnow: 2, bullhead: 3, gar: 1, bogwump: 2 } },
  // Valley Town: the festival
  5: { day: { goldfish: 4, perch: 2, koi: 2, bellringer: 1 }, night: { goldfish: 2, bullhead: 2, koi: 1, bellringer: 1 } },
  // Blue Falls: streams
  6: { day: { dace: 4, steelhead: 3, spraywing: 1 }, night: { dace: 2, bullhead: 2, steelhead: 2, spraywing: 1 } },
  // The Mountain: long runs up the slopes; the Frostjaw in the summit lake
  7: { day: { sculpin: 4, char: 3, pike: 1, frostjaw: 1 }, night: { sculpin: 2, char: 2, frostjaw: 2 } },
  // Sky Island: the long count
  8: { day: { cloudfin: 4, skykoi: 2, halcyon: 1 }, night: { cloudfin: 3, skykoi: 1, halcyon: 2 } },
};

/** The areas' names as the book and the map say them. */
export const AREA_TITLES = ['The open sea', 'Turquoise Cove', 'Red Canyon', 'Glow Gorge and the caves', 'Frog Swamp', 'Valley Town', 'Blue Falls', 'The Mountain', 'Sky Island'];

/** Which island areas a fish lives in. */
export function areasOf(key: string): number[] {
  return Object.entries(AREA_POOLS).filter(([, p]) => key in p.day || key in p.night).map(([a]) => Number(a));
}

const PER_AREA = 34; // spots in each area (fewer where there is not that much water)
const PER_SEA = 24;
const GAP = 7; // squares between spots

/** Open water all round (a fish needs room to swim its circle). */
function open(gx: number, gy: number, level: number): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (deckAt(gx + dx, gy + dy, level) !== level) return false;
  return true;
}

export function islandSpots(): IsleSpot[] {
  let seed = 20261201;
  const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: IsleSpot[] = [];
  const count = new Map<number, number>();
  for (let tries = 0; tries < 400000; tries++) {
    const gx = Math.floor(r() * SIZE), gy = Math.floor(r() * SIZE);
    const i = gy * SIZE + gx;
    // the water on top of the Sky Island, or the ordinary water below
    const sky = TOP[i] > 0 && isWaterCode(TOPT[i]);
    const low = isWaterCode(TERR[i]) && (!TOP[i] || BOT[i] - HGT[i] >= 6);
    if (!sky && !low) continue;
    const top = sky && (!low || r() < 0.5);
    const level = (top ? TOP[i] : HGT[i]) * STEP;
    const area = top ? AREA[i] >> 4 || AREA[i] & 15 : AREA[i] & 15;
    if ((count.get(area) ?? 0) >= (area === 0 ? PER_SEA : PER_AREA)) continue;
    if (!open(gx, gy, level)) continue;
    if (out.some((s) => Math.abs(s.x / SQUARE - gx) < GAP && Math.abs(s.y / SQUARE - gy) < GAP)) continue;
    out.push({ x: (gx + 0.5) * SQUARE, y: (gy + 0.5) * SQUARE, level, area });
    count.set(area, (count.get(area) ?? 0) + 1);
  }
  return out;
}
