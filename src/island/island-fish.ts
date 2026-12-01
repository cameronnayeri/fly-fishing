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

const common = { bluegill: 3, perch: 3, pumpkinseed: 2 };
const commonNight = { bullhead: 3, perch: 2, bluegill: 1 };

/** What lives in each area by day, and at night (areas as in data/island AREA_NAMES). */
export const AREA_POOLS: Record<number, { day: Record<string, number>; night: Record<string, number> }> = {
  0: { day: { bass: 2, pike: 2, sturgeon: 2, snaggletusk: 1 }, night: { pike: 2, sturgeon: 2, lanternjaw: 1 } }, // the open sea
  1: { day: { ...common, bass: 2 }, night: { ...commonNight, bass: 1 } }, // Turquoise Cove
  2: { day: { perch: 3, bass: 3, pike: 2, kickflipper: 1 }, night: { ...commonNight, pike: 2 } }, // Red Canyon
  3: { day: { perch: 2, pike: 2, bass: 1, snaggletusk: 1 }, night: { bullhead: 3, pike: 2, lanternjaw: 2 } }, // Glow Gorge and the caves
  4: { day: { pumpkinseed: 2, bass: 2, bogwump: 2 }, night: { bullhead: 3, bogwump: 3 } }, // Frog Swamp
  5: { day: { ...common, bass: 2, pike: 1 }, night: { ...commonNight, bass: 1 } }, // Valley Town
  6: { day: { bluegill: 2, perch: 2, bass: 2, sturgeon: 1, kickflipper: 1 }, night: { ...commonNight, sturgeon: 1 } }, // Blue Falls
  7: { day: { pike: 3, sturgeon: 2, snaggletusk: 1 }, night: { pike: 2, sturgeon: 2, lanternjaw: 1 } }, // The Mountain
  8: { day: { kickflipper: 2, bogwump: 1, snaggletusk: 1 }, night: { lanternjaw: 2, bogwump: 1 } }, // Sky Island
};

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
