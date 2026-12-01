// The island, Crescent Mountain (eleventh pass): the map loads, every area can be reached
// by boat from the start, caves have room to float under, the floating island has a lake
// to land in, and the boat never leaves the water while driving.
import { describe, expect, it } from 'vitest';
import { AREA, BOT, deckAt, HGT, isWaterCode, MARKS, pushOut, SIZE, solidAt, SQUARE, startPoint, STEP, STEP_UP, TERR, TOP, TOPT } from '../src/data/island';
import { driveBoat, makeBoat } from '../src/lake/boat';
import { TUNING } from '../src/tuning';

const at = (gx: number, gy: number): number => gy * SIZE + gx;

describe('the map', () => {
  it('is 512 squares each way, and much taller than the first island', () => {
    expect(SIZE).toBe(512);
    let top = 0;
    for (let i = 0; i < SIZE * SIZE; i++) top = Math.max(top, HGT[i], TOP[i]);
    expect(top * STEP).toBeGreaterThan(4800); // the first island topped out at 3600
  });
  it('has all eight areas', () => {
    const seen = new Set<number>();
    for (let i = 0; i < SIZE * SIZE; i++) {
      seen.add(AREA[i] & 15);
      if (AREA[i] >= 16) seen.add(AREA[i] >> 4);
    }
    for (let a = 1; a <= 8; a++) expect(seen.has(a), `area ${a}`).toBe(true);
  });
  it('starts on open water', () => {
    const s = startPoint().pos;
    expect(deckAt(Math.floor(s.x / SQUARE), Math.floor(s.y / SQUARE), 0)).toBe(0);
  });
  it('the edge of the map is solid', () => {
    expect(deckAt(-1, 10, 0)).toBeNull();
    expect(deckAt(SIZE, 10, 0)).toBeNull();
  });
});

describe('caves, arches and the floating island', () => {
  it('every roof over water leaves room for the boat', () => {
    let roofs = 0;
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (!TOP[i] || !isWaterCode(TERR[i]) || AREA[i] >= 16) continue;
      roofs++;
      expect((BOT[i] - HGT[i]) * STEP).toBeGreaterThanOrEqual(240);
    }
    expect(roofs).toBeGreaterThan(500);
  });
  it('a boat in a cave floats on the water under the roof; above the roof it is rock', () => {
    let i = -1;
    for (let k = 0; k < SIZE * SIZE && i < 0; k++) if (TOP[k] && TERR[k] === 'C'.charCodeAt(0) && TOP[k] > BOT[k] + 5) i = k;
    const gx = i % SIZE, gy = Math.floor(i / SIZE);
    expect(deckAt(gx, gy, HGT[i] * STEP)).toBe(HGT[i] * STEP);
    expect(solidAt((gx + 0.5) * SQUARE, (gy + 0.5) * SQUARE, (BOT[i] + 1) * STEP)).toBe(true);
    expect(solidAt((gx + 0.5) * SQUARE, (gy + 0.5) * SQUARE, (HGT[i] + 1) * STEP)).toBe(false);
  });
  it('the Sky Island floats high over the bay with a lake on top, and the summit ramp aims at it', () => {
    const ramp = MARKS.find((m) => m.type === 'ramp')!;
    expect(ramp.target).toBeDefined();
    const gx = Math.floor(ramp.target!.x), gy = Math.floor(ramp.target!.y);
    const i = at(gx, gy);
    expect(TOPT[i]).toBe('~'.charCodeAt(0));
    expect(TOP[i] * STEP).toBeGreaterThan(5000);
    expect(deckAt(gx, gy, 1e9)).toBe(TOP[i] * STEP);
    expect(deckAt(gx, gy, 0)).toBe(0); // the bay underneath, with the island overhead
  });
  it('the frog geyser aims at water on the mountain', () => {
    const g = MARKS.find((m) => m.type === 'geyser')!;
    expect(deckAt(Math.floor(g.x), Math.floor(g.y), 1e9)).not.toBeNull();
    expect(deckAt(Math.floor(g.target!.x), Math.floor(g.target!.y), 1e9)).toBeGreaterThan(2000);
  });
});

describe('getting around', () => {
  // Every square a boat can reach from the start, climbing any waterfall (free for now)
  // and going under any roof with room. Not the Sky Island: that needs the ramp.
  const reach = new Uint8Array(SIZE * SIZE);
  const s = startPoint().pos;
  const q = [at(Math.floor(s.x / SQUARE), Math.floor(s.y / SQUARE))];
  reach[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const x = q[h] % SIZE, y = Math.floor(q[h] / SIZE);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || reach[at(nx, ny)]) continue;
      if (deckAt(nx, ny, 0) === null && deckAt(nx, ny, HGT[at(nx, ny)] * STEP) === null) continue;
      reach[at(nx, ny)] = 1;
      q.push(at(nx, ny));
    }
  }
  const named = (text: string): [number, number] => {
    const m = MARKS.find((k) => k.text === text)!;
    expect(m, text).toBeDefined();
    return [Math.floor(m.x), Math.floor(m.y)];
  };
  it('every lake and river on the island can be reached by boat from the start', () => {
    for (const name of ['The Inlet', 'Stone Bridge', 'Skylight Chamber', 'Back Cave', 'Frog Pool', 'Swamp Steps', 'Valley Lake', 'The Terraces', 'Summit Lake', 'Shoulder Tarn', 'The Great Falls', 'Hidden Grotto']) {
      const [gx, gy] = named(name);
      let near = false;
      for (let dy = -4; dy <= 4 && !near; dy++) for (let dx = -4; dx <= 4 && !near; dx++) near = reach[at(gx + dx, gy + dy)] === 1;
      expect(near, name).toBe(true);
    }
  });
  it('each area has water you can reach', () => {
    const areas = new Set<number>();
    for (let i = 0; i < SIZE * SIZE; i++) if (reach[i]) areas.add(AREA[i] & 15);
    for (let a = 1; a <= 7; a++) expect(areas.has(a), `area ${a}`).toBe(true);
  });
  it('the climb marks really are the foot of a waterfall', () => {
    for (const m of MARKS.filter((k) => k.type === 'climb')) {
      const gx = Math.floor(m.x), gy = Math.floor(m.y);
      expect(deckAt(gx, gy, 0) ?? deckAt(gx, gy, 1e9), m.text).toBe(m.from! * STEP);
      let top = 0;
      for (let k = 1; k < 40; k++) {
        const d = deckAt(Math.floor(m.x + m.dx! * k), Math.floor(m.y + m.dy! * k), 1e9);
        if (d !== null) top = Math.max(top, d);
      }
      expect(top, m.text).toBeGreaterThanOrEqual(m.to! * STEP);
    }
  });
});

describe('keeping the boat on the water', () => {
  it('pushes the boat out of a solid square', () => {
    const blocked = (gx: number, gy: number): boolean => gx === 10 && gy === 10;
    const r = pushOut({ x: 10 * SQUARE - 5, y: 10.5 * SQUARE }, 16, blocked);
    expect(r.hit).toBe(true);
    expect(r.pos.x).toBeCloseTo(10 * SQUARE - 16, 5);
  });
  it('driving round the bay flat out for a minute never leaves the water', () => {
    const blocked = (gx: number, gy: number): boolean => {
      const d = deckAt(gx, gy, 0);
      return d === null || d > STEP_UP;
    };
    const collide = (p: { x: number; y: number }, r: number) => pushOut(p, r, blocked);
    for (const heading of [0, 1, 2, 3, 4, 5]) {
      const b = makeBoat(startPoint().pos, heading);
      for (let i = 0; i < 3600; i++) {
        driveBoat(b, 1, i % 300 < 150 ? 0.3 : -0.2, 1 / 60, 1, 0, 4, TUNING.boat.coast, collide);
        const d = deckAt(Math.floor(b.pos.x / SQUARE), Math.floor(b.pos.y / SQUARE), 0);
        expect(d).toBe(0);
      }
    }
  });
});

describe('fishing on the island', () => {
  it('has spots in every area, each on open water, with fish that exist', async () => {
    const { islandSpots, AREA_POOLS } = await import('../src/island/island-fish');
    const { POND } = await import('../src/data/pond');
    const spots = islandSpots();
    const areas = new Set(spots.map((s) => s.area));
    for (let a = 0; a <= 8; a++) expect(areas.has(a), `area ${a}`).toBe(true);
    for (const s of spots) expect(deckAt(Math.floor(s.x / SQUARE), Math.floor(s.y / SQUARE), s.level)).toBe(s.level);
    for (const pool of Object.values(AREA_POOLS)) for (const k of [...Object.keys(pool.day), ...Object.keys(pool.night)]) expect(POND[k], k).toBeDefined();
  });
  it('the night-only fish only come out at night', async () => {
    const { AREA_POOLS } = await import('../src/island/island-fish');
    const { POND } = await import('../src/data/pond');
    for (const pool of Object.values(AREA_POOLS)) for (const k of Object.keys(pool.day)) expect((POND[k] as { nightOnly?: boolean }).nightOnly, k).toBeFalsy();
  });
});
