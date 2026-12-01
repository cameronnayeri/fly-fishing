// The island (tenth pass): the painted map loads, the boat stays on its water, and the
// ground's shape keeps lakes flat and waterfalls sloped.
import { describe, expect, it } from 'vitest';
import { CORNERS, HEIGHT, islandPushOut, letterAt, MARKS, onWater, placeNear, SIZE, SQUARE, startPoint, surfaceAt, TERRAIN, waterSquare } from '../src/data/island';
import { driveBoat, makeBoat } from '../src/lake/boat';
import { TUNING } from '../src/tuning';

const step = TUNING.island.heightStep;

describe('the painted map', () => {
  it('is a 512 square grid with heights up to 60', () => {
    expect(SIZE).toBe(512);
    expect(TERRAIN.length).toBe(SIZE * SIZE);
    expect(Math.max(...HEIGHT.slice(0, SIZE * 160))).toBe(60);
    expect(CORNERS.length).toBe((SIZE + 1) * (SIZE + 1));
  });
  it('has a start mark, and the start is on water', () => {
    expect(MARKS.some((m) => m.type === 'start')).toBe(true);
    expect(onWater(startPoint().pos)).toBe(true);
  });
  it('the edge of the map is solid, so the boat cannot drive off it', () => {
    expect(waterSquare(-1, 10)).toBe(false);
    expect(waterSquare(SIZE, 10)).toBe(false);
    expect(letterAt(-5, -5)).toBe('o');
  });
});

describe('the shape of the ground', () => {
  it('a lake is flat at its own level', () => {
    // Middle Lake (level 1) is around square 250, 300; Gate Lake (22) around 244, 106
    expect(surfaceAt({ x: 250.5 * SQUARE, y: 300.5 * SQUARE })).toBeCloseTo(1 * step, 5);
    expect(surfaceAt({ x: 244.5 * SQUARE, y: 106.5 * SQUARE })).toBeCloseTo(22 * step, 5);
  });
  it('the Great Falls slope up from Pine Lake to Gate Lake', () => {
    let lo = Infinity, hi = -Infinity;
    for (let gy = 110; gy <= 140; gy++) {
      const h = surfaceAt({ x: 243.5 * SQUARE, y: (gy + 0.5) * SQUARE });
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    expect(lo).toBeCloseTo(8 * step, 5);
    expect(hi).toBeCloseTo(22 * step, 5);
  });
});

describe('keeping the boat on the water', () => {
  it('pushes the boat out of a solid square and says which way', () => {
    // find a shore: a water square with land to its east
    let found: { gx: number; gy: number } | null = null;
    for (let gx = 200; gx < 300 && !found; gx++) if (waterSquare(gx, 300) && !waterSquare(gx + 1, 300)) found = { gx, gy: 300 };
    expect(found).not.toBeNull();
    const edge = (found!.gx + 1) * SQUARE;
    const r = islandPushOut({ x: edge - 5, y: (found!.gy + 0.5) * SQUARE }, 16);
    expect(r.hit).toBe(true);
    expect(r.pos.x).toBeCloseTo(edge - 16, 5);
    expect(r.n.x).toBeLessThan(-0.9);
  });
  it('driving flat out in any direction for a minute never leaves the water', () => {
    for (const heading of [0, 1, 2, 3, 4, 5]) {
      const s = startPoint();
      const b = makeBoat(s.pos, heading);
      for (let i = 0; i < 3600; i++) {
        driveBoat(b, 1, i % 300 < 150 ? 0.3 : -0.2, 1 / 60, 1, 0, 4, TUNING.boat.coast, islandPushOut);
        expect(onWater(b.pos)).toBe(true);
      }
    }
  });
});

describe('getting around', () => {
  // Every square a boat can reach from the start (waterfalls count both ways, as in the game).
  const reach = new Uint8Array(SIZE * SIZE);
  const s = startPoint().pos;
  const q = [Math.floor(s.y / SQUARE) * SIZE + Math.floor(s.x / SQUARE)];
  reach[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const x = q[h] % SIZE, y = Math.floor(q[h] / SIZE);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!waterSquare(nx, ny) || reach[ny * SIZE + nx]) continue;
      reach[ny * SIZE + nx] = 1;
      q.push(ny * SIZE + nx);
    }
  }
  const at = (gx: number, gy: number): boolean => reach[gy * SIZE + gx] === 1;
  it('every lake on the way up can be reached by boat from the start', () => {
    const places: [string, number, number][] = [
      ['Middle Lake', 250, 300], ['Highland Lake', 282, 205], ['Pine Lake', 236, 154], ['Gate Lake', 244, 106],
      ['Summit Lake', 262, 70], ['Crown Basin', 296, 34], ['Stilt Pool', 110, 250], ['Canyon River', 342, 338],
      ['Lily Marsh', 140, 390], ['the Grotto', 170, 166],
    ];
    for (const [name, gx, gy] of places) expect(at(gx, gy), name).toBe(true);
  });
  it('the Trick Lagoon is walled in (it is meant to need a jump)', () => {
    expect(at(405, 165)).toBe(false);
  });
});

describe('place names', () => {
  it('names the region you are in, without its number or notes', () => {
    expect(placeNear({ x: 300 * SQUARE, y: 395 * SQUARE })).toBe('DOCKSIDE HARBOR');
    expect(placeNear({ x: 222 * SQUARE, y: 128 * SQUARE })).toBe('THE GREAT FALLS');
    expect(placeNear({ x: -9999, y: -9999 })).toBeNull();
  });
});
