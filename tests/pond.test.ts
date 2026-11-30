import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/tuning';
import { beatTime } from '../src/core/clock';
import { dist, insideWith } from '../src/core/geom';
import { BOAT_CLEAR, FIELD, inLake, LAKE_R, NET, pushOut, ROCKS, SPOTS, START } from '../src/data/lake';
import { PHRASES } from '../src/data/fish';
import { POND, POND_ORDER } from '../src/data/pond';
import { generatePattern, noteEnd, noteEndBeat, noteStart } from '../src/fight/patterns';
import { boostKick, driveBoat, makeBoat, topSpeed, towBoat, tug, tugDir } from '../src/lake/boat';
import { BoostChain } from '../src/lake/boost';
import { ladder, pitchFor } from '../src/lake/voice';
import { makePondFish, orbitRadius, stepPondFish } from '../src/lake/pondfish';
import { loadPond, POND_KEY, tally, writePond } from '../src/lake/pond-save';
import { QuickReel } from '../src/lake/quick';
import { onStrip } from '../src/river/fish';

const B = TUNING.boat;
const dt = 1 / 60;

/** A start and heading with nothing in the way for `len` units (the lake has rocks scattered about). */
function clearLane(len: number): { pos: { x: number; y: number }; heading: number } {
  for (let i = 0; i < 400; i++) {
    const heading = (i * 2.399) % (Math.PI * 2);
    const pos = { x: Math.cos(i * 1.7) * 400, y: Math.sin(i * 1.1) * 400 };
    let ok = true;
    for (let d = 0; d <= len && ok; d += 8) ok = inLake({ x: pos.x + Math.cos(heading) * d, y: pos.y + Math.sin(heading) * d }, B.radius + 30);
    if (ok) return { pos, heading };
  }
  throw new Error('no clear water found');
}

describe('the lake', () => {
  it('everything is where it can be reached', () => {
    expect(inLake(START.pos, B.radius)).toBe(true);
    SPOTS.forEach((s) => {
      expect(inLake(s.home, 50)).toBe(true);
      for (const key of Object.keys(s.pool)) expect(POND[key]).toBeDefined();
    });
    // Every creature lives somewhere.
    for (const key of POND_ORDER) expect(SPOTS.some((s) => key in s.pool)).toBe(true);
  });

  it('fight shapes only use phrases that exist', () => {
    for (const key of POND_ORDER) {
      const f = POND[key].fight;
      if (POND[key].kind === 'common') expect(f).toBeNull();
      else expect(f).not.toBeNull();
      if (f) for (const name of Object.keys(f.phrases)) expect(PHRASES[name]).toBeDefined();
    }
  });

  it('pushOut puts a boat back on the water', () => {
    const out = pushOut({ x: LAKE_R + 50, y: 0 }, B.radius);
    expect(out.hit).toBe(true);
    expect(inLake(out.pos, B.radius - 0.01)).toBe(true);
    const k = ROCKS[0];
    const inRock = pushOut({ x: k.x + 2, y: k.y }, B.radius);
    expect(inRock.hit).toBe(true);
    expect(dist(inRock.pos, k)).toBeGreaterThanOrEqual(k.r + B.radius - 0.01);
  });
});

describe('the boat', () => {
  it('gets up to speed, and coasts to a stop', () => {
    const lane = clearLane(900);
    const b = makeBoat(lane.pos, lane.heading);
    for (let i = 0; i < 60 * 4; i++) driveBoat(b, 1, 0, dt);
    expect(b.speed).toBeGreaterThan(B.maxSpeed * 0.75);
    expect(b.speed).toBeLessThanOrEqual(B.maxSpeed);
    expect(dist(b.pos, lane.pos)).toBeGreaterThan(200);
    for (let i = 0; i < 60 * 5; i++) driveBoat(b, 0, 0, dt);
    expect(Math.abs(b.speed)).toBeLessThan(2);
  });

  it('has weight: it is not at full speed in the first half second', () => {
    const b = makeBoat({ x: 0, y: 0 }, 0);
    for (let i = 0; i < 30; i++) driveBoat(b, 1, 0, dt);
    expect(b.speed).toBeLessThan(B.maxSpeed * 0.7);
  });

  it('steers, and backs up the other way round', () => {
    const b = makeBoat({ x: 0, y: 0 }, 0);
    for (let i = 0; i < 120; i++) driveBoat(b, 1, 1, dt);
    expect(b.heading).toBeGreaterThan(0.5);
    const r = makeBoat({ x: 0, y: 0 }, 0);
    for (let i = 0; i < 120; i++) driveBoat(r, -1, 1, dt);
    expect(r.heading).toBeLessThan(-0.2);
  });

  it('boost gears: each one is faster, and it eases back to cruising when the boost ends', () => {
    const lane = clearLane(2400);
    let last = 0;
    for (let gear = 0; gear <= B.boostLevels; gear++) {
      const b = makeBoat(lane.pos, lane.heading);
      for (let i = 0; i < 60 * 4; i++) driveBoat(b, 1, 0, dt, 1, 0, gear);
      expect(b.speed).toBeGreaterThan(last + 20);
      expect(b.speed).toBeLessThanOrEqual(topSpeed(gear) + 0.001);
      expect(b.boosting).toBe(gear > 0);
      last = b.speed;
    }
    expect(last).toBeGreaterThan(B.maxSpeed * 2);
    const b = makeBoat(lane.pos, lane.heading);
    b.speed = B.boostSpeed;
    for (let i = 0; i < 60 * 4; i++) driveBoat(b, 1, 0, dt);
    expect(b.speed).toBeLessThanOrEqual(B.maxSpeed + 1);
  });

  it('a boost tap is a shove, and the boost does nothing in reverse or with the throttle shut', () => {
    const b = makeBoat({ x: 0, y: 0 }, 0);
    b.speed = 100;
    boostKick(b, 2);
    expect(b.speed).toBe(100 + B.boostKick);
    for (let i = 0; i < 20; i++) boostKick(b, 2);
    expect(b.speed).toBe(topSpeed(2));
    const r = makeBoat({ x: 0, y: 0 }, 0);
    for (let i = 0; i < 120; i++) driveBoat(r, -1, 0, dt, 1, 0, 4);
    expect(r.boosting).toBe(false);
    expect(r.speed).toBeGreaterThanOrEqual(-B.maxSpeed * 0.4);
  });

  it('a tug in a direction moves it that way', () => {
    const b = makeBoat({ x: 0, y: 0 }, 0);
    tugDir(b, { x: -3, y: 0 }, 100);
    expect(b.vel.x).toBeCloseTo(-100, 5);
    expect(b.vel.y).toBeCloseTo(0, 5);
    for (let i = 0; i < 90; i++) towBoat(b, null, dt);
    expect(b.pos.x).toBeLessThan(-15);
    // And it is one lurch, not a drift: it has all but stopped a second and a half later.
    expect(Math.hypot(b.vel.x, b.vel.y)).toBeLessThan(3);
  });

  it('slows quickly when you are fishing', () => {
    const b = makeBoat({ x: 0, y: 0 }, 0);
    b.speed = B.maxSpeed;
    for (let i = 0; i < 60; i++) driveBoat(b, 0, 0, dt, 1, B.castDrag);
    expect(b.speed).toBeLessThan(B.castSpeed);
  });

  it('cannot leave the lake or pass through a rock, however it is driven', () => {
    for (let h = 0; h < 12; h++) {
      const b = makeBoat(START.pos, (h / 12) * Math.PI * 2);
      for (let i = 0; i < 60 * 30; i++) {
        driveBoat(b, 1, Math.sin(i / 90 + h), dt, 1, 0, i % 400 < 200 ? 4 : 0);
        expect(inLake(b.pos, B.radius - 0.5)).toBe(true);
      }
    }
  });

  it('a tug pulls it toward the fish, and it eases off between tugs', () => {
    const b = makeBoat({ x: 0, y: 0 }, 0);
    const fish = { x: 0, y: -100 };
    tug(b, fish, TUNING.tow.tug);
    expect(b.vel.y).toBeCloseTo(-TUNING.tow.tug, 5);
    for (let i = 0; i < 30; i++) towBoat(b, fish, dt);
    expect(b.pos.y).toBeLessThan(-10);
    expect(Math.hypot(b.vel.x, b.vel.y)).toBeLessThan(TUNING.tow.tug * 0.5);
    // The bow has swung round to face the fish.
    expect(Math.cos(b.heading - -Math.PI / 2)).toBeGreaterThan(0.9);
  });

  it('a boat towed into a rock bounces off it and stays on the water', () => {
    const k = ROCKS[5];
    const b = makeBoat({ x: k.x - k.r - B.radius - 30, y: k.y }, 0);
    tug(b, k, 220);
    let bonked = false;
    for (let i = 0; i < 120; i++) {
      if (towBoat(b, null, dt)) bonked = true;
      expect(inLake(b.pos, B.radius - 0.5)).toBe(true);
    }
    expect(bonked).toBe(true);
    expect(b.pos.x).toBeLessThan(k.x - k.r); // it never got through
  });

  it('a boat towed hard at the shore for a minute is still in the lake', () => {
    const b = makeBoat({ x: LAKE_R - 200, y: 0 }, 0);
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 33 === 0) tug(b, { x: 5000, y: 300 * Math.sin(i) }, TUNING.tow.jump);
      towBoat(b, null, dt);
      expect(inLake(b.pos, B.radius - 0.5)).toBe(true);
    }
  });
});

describe('the boost is a rhythm game', () => {
  const timing = { bpm: 110, beat0: 1 };
  const at = (b: number) => beatTime(timing, b);

  it('a tap on each beat climbs the gears to the top and stays there', () => {
    const c = new BoostChain(timing, 0);
    for (let i = 0; i < B.boostLevels + 3; i++) {
      expect(c.press(at(8 + i) + 0.01)).toBe('perfect');
      expect(c.level).toBe(Math.min(B.boostLevels, i + 1));
      for (let t = at(8 + i) + 0.02; t < at(9 + i) - 0.02; t += 1 / 120) expect(c.tick(t)).toBe(false);
    }
  });

  it('a second tap on the same beat does nothing', () => {
    const c = new BoostChain(timing, 0);
    c.press(at(8));
    expect(c.press(at(8) + 0.03)).toBeNull();
    expect(c.level).toBe(1);
  });

  it('a skipped beat drops one gear at a time', () => {
    const c = new BoostChain(timing, 0);
    for (let i = 0; i < 3; i++) c.press(at(8 + i));
    expect(c.level).toBe(3);
    let drops = 0;
    for (let t = at(10); t < at(12.5); t += 1 / 120) if (c.tick(t)) drops++;
    expect(drops).toBe(2);
    expect(c.level).toBe(1);
    for (let t = at(12.5); t < at(16); t += 1 / 120) c.tick(t);
    expect(c.level).toBe(0);
  });

  it('a tap off the beat loses the lot, and the latency offset is respected', () => {
    const c = new BoostChain(timing, 0.05);
    c.press(at(8) + 0.05);
    c.press(at(9) + 0.05);
    expect(c.level).toBe(2);
    expect(c.press(at(9.5) + 0.05)).toBe('miss');
    expect(c.level).toBe(0);
  });
});

describe('every rare creature has a voice', () => {
  it('each one has its own instrument and harmony, and ordinary fish have none', () => {
    const seen = new Set<string>();
    for (const key of POND_ORDER) {
      const sp = POND[key];
      if (!sp.fight) {
        expect(sp.voice).toBeUndefined();
        continue;
      }
      expect(sp.voice).toBeDefined();
      const v = sp.voice!;
      const sig = `${v.wave}/${v.octave}/${v.harmony}`;
      expect(seen.has(sig)).toBe(false);
      seen.add(sig);
    }
  });

  it('the melody is always on the chord of the bar, and rises from left to right', () => {
    const chords = [[9, 0, 4], [5, 9, 0], [0, 4, 7], [7, 11, 2]];
    for (const key of POND_ORDER) {
      const v = POND[key].voice;
      if (!v) continue;
      for (let beat = 0; beat < 32; beat += 0.5) {
        const bar = Math.floor(beat / 4) % 4;
        let last = -1;
        for (let x = 30; x <= 450; x += 60) {
          const n = pitchFor(x, beat, v);
          expect(chords[bar]).toContain(n.midi % 12);
          expect(chords[bar]).toContain(n.harmonyMidi % 12);
          expect(n.midi).toBeGreaterThanOrEqual(last);
          expect(n.freq).toBeGreaterThan(40);
          expect(n.freq).toBeLessThan(2200);
          if (v.harmony !== 0) expect(n.harmonyMidi).not.toBe(n.midi);
          last = n.midi;
        }
        expect(pitchFor(450, beat, v).midi).toBeGreaterThan(pitchFor(30, beat, v).midi);
      }
    }
    expect(ladder(0, 3).length).toBeGreaterThan(9);
  });
});

describe('fish in the lake', () => {
  const spb = 60 / 110;

  it('cruise their own patch, in time with the music', () => {
    const f = makePondFish(3, SPOTS[3].home, 'perch', 'small', 0, 1);
    let moved = 0;
    let far = 0;
    for (let i = 0; i < 60 * 30; i++) {
      const t = i * dt;
      const before = { ...f.pos };
      stepPondFish(f, t, dt, null, t / spb);
      moved += dist(before, f.pos);
      far = Math.max(far, dist(f.pos, f.home));
    }
    expect(moved).toBeGreaterThan(300);
    expect(far).toBeLessThan(orbitRadius(f) + 6);
    expect(f.state).toBe('hold');
  });

  it('move more on the beat than between beats', () => {
    const f = makePondFish(0, SPOTS[0].home, 'bluegill', 'small', 0, 0);
    let on = 0;
    let off = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const t = i * dt;
      const beat = t / spb;
      const before = { ...f.pos };
      stepPondFish(f, t, dt, null, beat);
      const ph = beat - Math.floor(beat);
      if (ph < 0.25) on += dist(before, f.pos);
      else if (ph > 0.5) off += dist(before, f.pos) / 2;
    }
    expect(on).toBeGreaterThan(off * 2);
  });

  it('notice a fly that lands close, follow it, and take it after strips on the beat', () => {
    const f = makePondFish(0, SPOTS[0].home, 'bluegill', 'small', 0, 0);
    const far = { x: f.home.x + 300, y: f.home.y };
    for (let i = 0; i < 60; i++) stepPondFish(f, i * dt, dt, far, (i * dt) / spb);
    expect(f.state).toBe('hold');
    const fly = { x: f.home.x + 30, y: f.home.y };
    for (let i = 0; i < 90; i++) stepPondFish(f, 1 + i * dt, dt, fly, (1 + i * dt) / spb);
    expect(f.state).toBe('follow');
    let res = 'none';
    for (let n = 0; n < 6 && res !== 'strike'; n++) res = onStrip(f, 'perfect', fly, 3 + n);
    expect(res).toBe('strike');
  });

  it('bolt from strips off the beat', () => {
    const f = makePondFish(0, SPOTS[0].home, 'bluegill', 'small', 0, 0);
    const fly = { x: f.home.x + 20, y: f.home.y };
    for (let i = 0; i < 90; i++) stepPondFish(f, i * dt, dt, fly, (i * dt) / spb);
    expect(onStrip(f, 'miss', fly, 2)).toBe('spook');
    expect(f.state).toBe('flee');
  });
});

describe('the quick yank', () => {
  const timing = { bpm: 110, beat0: 1 };
  const at = (b: number) => beatTime(timing, b);
  const N = TUNING.quick.beats;

  it('a click on each beat lands it', () => {
    const q = new QuickReel(timing, 0, 8);
    for (let i = 0; i < N; i++) {
      expect(q.done).toBeNull();
      expect(q.nextBeat()).toBe(8 + i);
      expect(q.press(at(8 + i) + 0.01)).toBe('perfect');
    }
    expect(q.done).toBe('landed');
    expect(q.progress()).toBe(1);
  });

  it('forgives a miss, but not two', () => {
    const one = new QuickReel(timing, 0, 8);
    one.press(at(8) + 0.15);
    for (let i = 1; i < N; i++) one.press(at(8 + i));
    expect(one.done).toBe('landed');
    const two = new QuickReel(timing, 0, 8);
    two.press(at(8) + 0.15);
    two.press(at(9) + 0.15);
    expect(two.done).toBe('lost');
  });

  it('beats that go by with no click count as misses', () => {
    const q = new QuickReel(timing, 0, 8);
    let misses = 0;
    for (let t = at(7); t < at(12) && !q.done; t += 1 / 120) if (q.tick(t)) misses++;
    expect(q.done).toBe('lost');
    expect(misses).toBe(TUNING.quick.missesAllowed + 1);
  });

  it('a click well before the beat is ignored, and the latency offset is respected', () => {
    const q = new QuickReel(timing, 0.05, 8);
    expect(q.press(at(8) - 0.4)).toBeNull();
    expect(q.press(at(8) + 0.05)).toBe('perfect');
  });
});

describe('fights around the boat', () => {
  const Q = TUNING.pond;
  const swing = { axis: NET.x, min: Q.swingMin, maxY: NET.y - 50 };
  const make = (key: string, seed: number) => {
    const sp = POND[key];
    const pickup = seed % 4;
    const a = seed * 2.4;
    const start = { x: NET.x + Math.cos(a) * (60 + (seed % 7) * 22), y: NET.y - 4 - Math.abs(Math.sin(a)) * (50 + (seed % 5) * 22) };
    return { sp, pickup, notes: generatePattern({ species: key, size: sp.tier, bpm: 110, seed, start, water: FIELD, net: NET, pickup, cfg: sp.fight!, avoid: { x: NET.x, y: NET.y, r: BOAT_CLEAR }, maxSpeed: Q.swingSpeed, swing }) };
  };

  it('stay on the screen, clear of the boat, reachable, and end with the net at the boat on a bar line', () => {
    const spb = 60 / 110;
    for (const key of POND_ORDER) {
      if (!POND[key].fight) continue;
      for (let seed = 1; seed <= 250; seed++) {
        const { sp, pickup, notes } = make(key, seed);
        const last = notes[notes.length - 1];
        expect(last.kind === 'tap' && last.net).toBe(true);
        expect(dist(noteStart(last), NET)).toBeLessThan(0.01);
        expect(noteEndBeat(last)).toBe(pickup + sp.fight!.beats);
        expect(notes.filter((n) => n.kind === 'jump').length).toBe(sp.fight!.jumps);
        notes.forEach((n, i) => {
          const pts = n.kind === 'run' ? n.path : [{ x: n.x, y: n.y }];
          if (n !== last) for (const p of pts) {
            expect(insideWith(p, FIELD, TUNING.fight.waterMargin - 0.01, 480, 264)).toBe(true);
            // Nothing but the net comes back toward the boat.
            expect(p.y).toBeLessThanOrEqual(swing.maxY + 0.01);
          }
          if (i === 0) return;
          const gap = n.beat - noteEndBeat(notes[i - 1]);
          const d = dist(noteEnd(notes[i - 1]), noteStart(n));
          if (n.kind === 'jump') expect(gap).toBe(0);
          else expect(d).toBeLessThanOrEqual(Q.swingSpeed * gap * spb + 1e-6);
        });
      }
    }
  });

  it('are big swings: on-the-beat notes jump a long way sideways, mostly right across the boat', () => {
    let darts = 0;
    let crossed = 0;
    let far = 0;
    let total = 0;
    let runs = 0;
    let swept = 0;
    for (const key of POND_ORDER) {
      if (!POND[key].fight) continue;
      for (let seed = 1; seed <= 120; seed++) {
        const { notes } = make(key, seed);
        for (let i = 1; i < notes.length - 1; i++) {
          const a = notes[i - 1];
          const n = notes[i];
          // A note a whole beat or more after a tap is a swing (closer together is a stutter).
          if (n.kind !== 'tap' || a.kind !== 'tap' || n.beat - a.beat < 1) continue;
          darts++;
          const d = dist(noteStart(a), noteStart(n));
          total += d;
          if ((a.x - NET.x) * (n.x - NET.x) < 0) crossed++;
          if (Math.abs(a.x - n.x) >= Q.swingMin - 1) far++;
        }
        // Holds sweep right across.
        for (const n of notes) {
          if (n.kind !== 'run') continue;
          runs++;
          const from = n.path[0];
          const to = n.path[n.path.length - 1];
          // Toward the far side, by a good way.
          if ((to.x - from.x) * (from.x < NET.x ? 1 : -1) >= Q.swingMin - 1) swept++;
        }
      }
    }
    expect(darts).toBeGreaterThan(2000);
    // Most cross right over the boat's line; from out wide one beat only gets it to the middle.
    expect(crossed / darts).toBeGreaterThan(0.7);
    expect(far / darts).toBeGreaterThan(0.95);
    expect(total / darts).toBeGreaterThan(130);
    expect(runs).toBeGreaterThan(500);
    expect(swept / runs).toBeGreaterThan(0.95);
  });
});

describe('the catch log', () => {
  it('survives a round trip, and a broken save is an empty one', () => {
    const store: Record<string, string> = {};
    const kv = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) };
    expect(loadPond(kv).catches).toEqual([]);
    const data = loadPond(kv);
    data.catches.push({ species: 'bluegill', cm: 14, accuracy: 100, combo: 3, at: 1 }, { species: 'bluegill', cm: 19, accuracy: 100, combo: 3, at: 2 }, { species: 'bogwump', cm: 120, accuracy: 88, combo: 20, at: 3 });
    writePond(kv, data);
    expect(loadPond(kv).catches.length).toBe(3);
    expect(tally(loadPond(kv).catches)).toEqual({ bluegill: { n: 2, best: 19 }, bogwump: { n: 1, best: 120 } });
    store[POND_KEY] = '{not json';
    expect(loadPond(kv).catches).toEqual([]);
    expect(loadPond(null).catches).toEqual([]);
  });
});
