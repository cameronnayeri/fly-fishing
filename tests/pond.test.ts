import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/tuning';
import { beatTime } from '../src/core/clock';
import { dist, insideWith } from '../src/core/geom';
import { BOAT_CLEAR, FIELD, inLake, LAKE_R, MINI_FIELD, NET, pushOut, ROCKS, SPOTS, START } from '../src/data/lake';
import { Fight } from '../src/fight/fight';
import { PHRASES } from '../src/data/fish';
import { POND, POND_ORDER } from '../src/data/pond';
import { generatePattern, noteEnd, noteEndBeat, noteStart } from '../src/fight/patterns';
import { boostKick, driveBoat, makeBoat, shove, topSpeed, towBoat, tug, tugDir } from '../src/lake/boat';
import { SlingBoost, TripleBoost } from '../src/lake/boost';
import { ladder, pitchFor, tripleNotes } from '../src/lake/voice';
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

describe('the boost is a rhythm game, two ways', () => {
  const timing = { bpm: 110, beat0: 1 };
  const at = (b: number) => beatTime(timing, b);

  it('TRIPLE: tap, tap, BOOST on three beats in a row; the third is the big one', () => {
    const c = new TripleBoost(timing, 0);
    const a = c.press(at(9) + 0.01)!;
    const b2 = c.press(at(10) - 0.01)!;
    const b3 = c.press(at(11))!;
    expect([a.step, b2.step, b3.step]).toEqual([1, 2, 3]);
    expect([a.streak, b2.streak, b3.streak]).toEqual([1, 1, 1]);
    expect(c.kick(a)).toBeLessThan(c.kick(b2));
    expect(c.kick(b2) * 2).toBeLessThan(c.kick(b3));
  });

  it('TRIPLE: the boost takes the next beat, and you come straight back in on the one after', () => {
    const c = new TripleBoost(timing, 0);
    for (const b of [9, 10, 11]) c.press(at(b));
    expect(c.locked(at(12))).toBe(true);
    expect(c.press(at(12))).toBeNull(); // the rest: a tap here does nothing, and costs nothing
    expect(c.streak).toBe(1);
    expect(c.locked(at(13))).toBe(false);
    const again = c.press(at(13))!;
    expect(again.step).toBe(1);
    expect(again.streak).toBe(2);
  });

  it('TRIPLE: triples back to back build a streak, each boost bigger, up to the cap', () => {
    const c = new TripleBoost(timing, 0);
    let last = 0;
    for (let n = 1; n <= B.tripleCap + 2; n++) {
      const base = 5 + n * 4;
      c.press(at(base));
      c.press(at(base + 1));
      const r = c.press(at(base + 2))!;
      expect(r.step).toBe(3);
      expect(r.streak).toBe(Math.min(B.tripleCap, n));
      const k = c.kick(r);
      if (n <= B.tripleCap) expect(k).toBeGreaterThan(last * 1.05);
      else expect(k).toBe(last);
      last = k;
      for (let t = at(base + 2) + 0.02; t < at(base + 4) - 0.02; t += 1 / 120) expect(c.tick(t)).toBe(false);
    }
  });

  it('TRIPLE: a skipped beat, a late return or a tap off the beat loses it', () => {
    const c = new TripleBoost(timing, 0);
    c.press(at(9));
    let dropped = false;
    for (let t = at(9); t < at(11); t += 1 / 120) dropped ||= c.tick(t);
    expect(dropped).toBe(true);
    expect(c.step).toBe(0);
    // A finished triple, then coming back a beat late: the streak starts over.
    for (const b of [13, 14, 15]) c.press(at(b));
    expect(c.streak).toBe(1);
    for (let t = at(15); t < at(18); t += 1 / 120) c.tick(t);
    expect(c.streak).toBe(0);
    expect(c.press(at(18))!.streak).toBe(1);
    // Off the beat.
    expect(c.press(at(19.5))!.j).toBe('miss');
    expect(c.step).toBe(0);
    expect(c.streak).toBe(0);
  });

  it('TRIPLE: chained, the boat stays well above cruising and gets faster with the streak', () => {
    const lane = clearLane(2500);
    const b = makeBoat(lane.pos, lane.heading);
    b.speed = B.maxSpeed;
    const c = new TripleBoost(timing, 0);
    const spb = 60 / timing.bpm;
    const peaks: number[] = [];
    let low = 999;
    for (let beat = 0; beat < 16; beat++) {
      if (beat % 4 !== 3) {
        const r = c.press(at(9 + beat))!;
        shove(b, c.kick(r));
        if (r.step === 3) peaks.push(b.speed);
      }
      for (let i = 0; i < Math.round(spb * 60); i++) driveBoat(b, 1, 0, dt, 1, 0, 0, B.tripleCoast);
      if (beat >= 4) low = Math.min(low, b.speed);
    }
    expect(peaks.length).toBe(4);
    expect(peaks[1]).toBeGreaterThan(peaks[0]);
    expect(peaks[0]).toBeGreaterThan(B.maxSpeed * 2);
    expect(low).toBeGreaterThan(B.maxSpeed * 1.4);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(B.boostSpeed);
  });

  it('TRIPLE: the three taps spell the chord of the bar going up, a step higher each triple', () => {
    const chords = [[9, 0, 4], [5, 9, 0], [0, 4, 7], [7, 11, 2]];
    const midi = (f: number) => Math.round(69 + 12 * Math.log2(f / 440));
    for (let bar = 0; bar < 4; bar++) {
      let first = 0;
      for (let streak = 1; streak <= B.tripleCap; streak++) {
        const n = tripleNotes(bar * 4 + 1, streak).map(midi);
        expect(n.length).toBe(3);
        for (const m of n) expect(chords[bar]).toContain(m % 12);
        expect(n[1]).toBeGreaterThan(n[0]);
        expect(n[2]).toBeGreaterThan(n[1]);
        expect(n[0]).toBeGreaterThan(first);
        first = n[0];
      }
    }
  });

  it('SLING: wind up for whole beats, let go on the beat; longer is stronger, off the beat fizzles', () => {
    const s = new SlingBoost(timing, 0);
    const speeds: number[] = [];
    for (let power = 1; power <= B.slingMax; power++) {
      s.reset();
      s.down(at(20));
      expect(s.held(at(20 + power))).toBeCloseTo(power, 5);
      const r = s.up(at(20 + power) + 0.01)!;
      expect(r.j).toBe('perfect');
      expect(r.power).toBe(power);
      speeds.push(s.speed(r.power, r.streak));
    }
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]).toBeGreaterThan(speeds[i - 1] + 30);
    s.reset();
    s.down(at(30));
    const f = s.up(at(31.5))!;
    expect(f.j).toBe('miss');
    expect(f.power).toBe(0);
    expect(s.up(at(32))).toBeNull(); // nothing wound up
    // It cannot be wound past the top.
    s.down(at(40));
    expect(s.up(at(49))!.power).toBe(B.slingMax);
  });

  it('SLING: launches back to back build a streak, and a pause ends it', () => {
    const s = new SlingBoost(timing, 0);
    let beat = 8;
    for (let n = 1; n <= 4; n++) {
      s.down(at(beat) + 0.03);
      beat += 2;
      const r = s.up(at(beat))!;
      expect(r.streak).toBe(n);
    }
    expect(s.speed(2, 4)).toBeGreaterThan(s.speed(2, 1));
    s.down(at(beat + 6));
    expect(s.up(at(beat + 8))!.streak).toBe(1);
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

  it('every ordinary fish teaches one move of the big fights, in both small games', () => {
    const taught = new Set<string>();
    for (const key of POND_ORDER) {
      const sp = POND[key];
      if (sp.fight) {
        expect(sp.yank).toBeUndefined();
        expect(sp.mini).toBeUndefined();
        continue;
      }
      expect(sp.teaches).toBeDefined();
      expect(taught.has(sp.teaches!)).toBe(false);
      taught.add(sp.teaches!);
      // The lane rhythm: in order, on whole and half beats, inside one bar.
      let end = -1;
      for (const y of sp.yank!) {
        const at0 = typeof y === 'number' ? y : y[0];
        const len = typeof y === 'number' ? 0 : y[1];
        expect(at0 * 2).toBe(Math.round(at0 * 2));
        expect(at0).toBeGreaterThan(end);
        end = at0 + len;
        expect(end).toBeLessThan(4);
      }
      for (const name of Object.keys(sp.mini!)) expect(PHRASES[name]).toBeDefined();
    }
    expect(taught).toEqual(new Set(['taps', 'triplets', 'holds']));
    // And the rhythm really is the move: holds for one, three quick ones for another.
    expect(POND.pumpkinseed.yank!.some((y) => typeof y !== 'number')).toBe(true);
    expect(POND.perch.yank!.slice(0, 3)).toEqual([0, 0.5, 1]);
    expect(POND.bluegill.yank!.every((y) => typeof y === 'number' && y === Math.round(y))).toBe(true);
  });

  it('LANE: a fish with a rhythm is landed by clicking it, and a click belongs to the nearer note', () => {
    const pat = [0, 1, 1.5, 2, 3];
    const q = new QuickReel(timing, 0, 8, 0, pat);
    expect(q.upcoming().map((u) => u.beat)).toEqual(pat.map((b) => 8 + b));
    for (const b of pat) {
      expect(q.nextBeat()).toBe(8 + b);
      expect(q.press(at(8 + b) - 0.01)).toBe('perfect');
    }
    expect(q.done).toBe('landed');
    expect(q.clean()).toBe(true);
    const r = new QuickReel(timing, 0, 8, 0, pat);
    r.press(at(8));
    r.press(at(9));
    expect(r.press(at(9) + 0.05)).toBeNull();
    expect(r.misses).toBe(0);
  });

  it('LANE: a bar is pressed at its start, held, and let go at its end', () => {
    const pat: [number, number][] = [[0, 1.5], [2, 1.5]];
    const q = new QuickReel(timing, 0, 8, 0, pat);
    expect(q.total()).toBe(4);
    expect(q.nextHold()).toBe(1.5);
    expect(q.press(at(8))).toBe('perfect');
    expect(q.holding).toBe(true);
    expect(q.nextBeat()).toBe(9.5); // the let-go
    expect(q.press(at(8.5))).toBeNull(); // already holding
    for (let t = at(8); t < at(9.5); t += 1 / 120) expect(q.tick(t)).toBeNull();
    expect(q.release(at(9.5) + 0.02)).toBe('perfect');
    expect(q.holding).toBe(false);
    q.press(at(10));
    q.release(at(11.5));
    expect(q.done).toBe('landed');
    expect(q.clean()).toBe(true);
    expect(q.progress()).toBe(1);
    // Letting go far too early, or never, is a miss each time.
    const early = new QuickReel(timing, 0, 8, 0, pat);
    early.press(at(8));
    expect(early.release(at(8.6))).toBe('miss');
    const never = new QuickReel(timing, 0, 8, 0, pat);
    never.press(at(8));
    let missed = 0;
    for (let t = at(8); t < at(10) && !never.done; t += 1 / 120) if (never.tick(t)) missed++;
    expect(missed).toBe(1);
    expect(never.holding).toBe(false);
  });

  it('MINI: each fish is a short real fight built from its one move, on the water in front of the boat', () => {
    const net = { x: 240, y: 196 };
    const maxY = net.y - 34;
    for (const key of POND_ORDER) {
      const sp = POND[key];
      if (sp.fight) continue;
      for (let seed = 1; seed <= 150; seed++) {
        const big = seed % 3 === 0;
        const pickup = seed % 4;
        const notes = generatePattern({
          species: key, size: 'small', bpm: 110, seed, start: { x: 120 + (seed * 37) % 240, y: 110 + (seed % 5) * 10 }, water: MINI_FIELD, net, pickup,
          cfg: { beats: TUNING.quick.miniBeats + (big ? 4 : 0), jumps: big ? 1 : 0, phrases: sp.mini! },
          avoid: { x: net.x, y: net.y, r: 22 }, maxSpeed: TUNING.quick.miniSpeed, swing: { axis: net.x, min: 60, maxY }, noOpen: true,
        });
        const last = notes[notes.length - 1];
        expect(last.kind === 'tap' && last.net).toBe(true);
        expect(noteEndBeat(last)).toBe(pickup + TUNING.quick.miniBeats + (big ? 4 : 0));
        expect(notes.filter((n) => n.kind === 'jump').length).toBe(big ? 1 : 0);
        for (const n of notes) {
          if (n === last) continue;
          for (const pt of n.kind === 'run' ? n.path : [{ x: n.x, y: n.y }]) {
            expect(insideWith(pt, MINI_FIELD, TUNING.fight.waterMargin - 0.01, 480, 264)).toBe(true);
            expect(pt.y).toBeLessThanOrEqual(maxY + 0.01);
          }
        }
        // The move it teaches is in there.
        const body = notes.filter((n) => n.beat >= pickup && n.beat < pickup + 4);
        if (sp.teaches === 'holds') expect(body.some((n) => n.kind === 'run')).toBe(true);
        if (sp.teaches === 'triplets') expect(body.filter((n) => n.kind === 'tap').length).toBeGreaterThanOrEqual(3);
        if (sp.teaches === 'taps') expect(body.every((n) => n.kind === 'tap' && n.beat === Math.round(n.beat))).toBe(true);
        // And a clock-perfect player lands it.
        const f = new Fight(notes, timing, 0, 0, 0, noteStart(notes[0]));
        for (let t = 0.5; t < beatTime(timing, noteEndBeat(last) + 2) && f.state === 'running'; t += 1 / 240) {
          const b = f.beat(t);
          notes.forEach((n, i) => {
            if (n.kind !== 'jump' && Math.abs(t - f.timeOf(n.beat)) < 1 / 480) f.press(f.timeOf(n.beat), noteStart(n));
            void i;
          });
          const held = notes.some((n, i) => n.kind === 'run' && b >= n.beat && b <= n.end + (f.endsInJump(i) ? -0.25 : 0.1));
          f.tick(t, f.fishAt(t), held);
        }
        expect(f.state).toBe('landed');
      }
    }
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
