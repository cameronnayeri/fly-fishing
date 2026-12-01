import { AREA_POOLS } from '../src/island/island-fish';
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/tuning';
import { beatTime } from '../src/core/clock';
import { dist, insideWith } from '../src/core/geom';
import { BOAT_CLEAR, FIELD, inLagoon, inLake, LAGOON, LAKE_R, LOG_HEIGHT, MINI_FIELD, NET, poolFor, pushOut, RAMPS, rockHeight, ROCKS, SPOTS, START } from '../src/data/lake';
import { airBeats, Jump, rampUnder, type Trick } from '../src/lake/jump';
import { Fight } from '../src/fight/fight';
import { LURES, lureByKey } from '../src/data/lures';
import { retime } from '../src/core/music';
import { PHRASES } from '../src/data/fish';
import { miniCfg, POND, POND_ORDER } from '../src/data/pond';
import { clockText, dayPhase, glow, isNight, nextPart, nightness, partOf } from '../src/lake/daylight';
import { generatePattern, noteEnd, noteEndBeat, noteStart, type Note } from '../src/fight/patterns';
import { boostKick, driveBoat, flyBoat, makeBoat, shove, topSpeed, towBoat, tug, tugDir } from '../src/lake/boat';
import { SlingBoost, TripleBoost } from '../src/lake/boost';
import { ladder, pitchFor, tripleNotes } from '../src/lake/voice';
import { makePondFish, orbitRadius, stepPondFish } from '../src/lake/pondfish';
import { loadPond, POND_KEY, tally, writePond } from '../src/lake/pond-save';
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
    // Every creature lives somewhere: in the lake, or on the island.
    const island = Object.values(AREA_POOLS).flatMap((p) => [...Object.keys(p.day), ...Object.keys(p.night)]);
    for (const key of POND_ORDER) expect(SPOTS.some((s) => key in s.pool || (s.night !== undefined && key in s.night)) || island.includes(key), key).toBe(true);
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

describe('day and night', () => {
  const D = TUNING.day;

  it('the day goes round with the music, and comes back to where it started', () => {
    expect(dayPhase(0.3, 0)).toBeCloseTo(0.3, 9);
    expect(dayPhase(0.3, D.bars * 4)).toBeCloseTo(0.3, 9);
    expect(dayPhase(0.3, D.bars * 2)).toBeCloseTo(0.8, 9);
    expect(dayPhase(0.9, D.bars * 0.4)).toBeCloseTo(0, 9);
    // About four minutes at the game's tempo.
    expect((D.bars * 4 * 60) / 110).toBeGreaterThan(200);
    expect((D.bars * 4 * 60) / 110).toBeLessThan(300);
  });

  it('noon is day, midnight is night, and dusk and dawn fade between them', () => {
    expect(nightness(0.5)).toBe(0);
    expect(nightness(0)).toBe(1);
    expect(partOf(0.5)).toBe('day');
    expect(partOf(0.95)).toBe('night');
    let last = 0;
    for (let p = D.nightFrom - D.fade; p <= D.nightFrom; p += 0.005) {
      expect(nightness(p)).toBeGreaterThanOrEqual(last - 1e-9);
      last = nightness(p);
    }
    expect(partOf(D.nightFrom - D.fade / 2)).toBe('dusk');
    expect(partOf(D.nightTo + D.fade / 2)).toBe('dawn');
    expect(glow(D.nightFrom - D.fade / 2)).toBeGreaterThan(0.5);
    expect(glow(0.5)).toBe(0);
    // Night is about a third of the day.
    let dark = 0;
    for (let p = 0; p < 1; p += 0.001) if (isNight(p)) dark++;
    expect(dark / 1000).toBeGreaterThan(0.3);
    expect(dark / 1000).toBeLessThan(0.5);
  });

  it('T goes from each part of the day to the next', () => {
    let p = 0.5;
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      p = (nextPart(p) + 0.002) % 1;
      seen.push(partOf(p));
    }
    expect(seen).toEqual(['dusk', 'night', 'dawn', 'day']);
    expect(clockText(0.5)).toBe('12:00');
    expect(clockText(0.3)).toBe('7:12');
  });

  it('night fish only turn up at night, and each one has somewhere to be', () => {
    const nightOnly = POND_ORDER.filter((k) => POND[k].nightOnly);
    expect(nightOnly).toEqual(expect.arrayContaining(['bullhead', 'lanternjaw']));
    for (const key of nightOnly) {
      expect(SPOTS.some((s) => key in poolFor(s, true))).toBe(true);
      for (const s of SPOTS) expect(key in poolFor(s, false)).toBe(false);
    }
    // And the day fish near the dock make way for bullheads after dark.
    const dock = SPOTS.slice(0, 5).filter((s) => 'bluegill' in s.pool);
    expect(dock.length).toBeGreaterThan(2);
    for (const s of dock) expect('bullhead' in poolFor(s, true)).toBe(true);
  });
});

describe('lures', () => {
  const timing = { bpm: 110, beat0: 1 };

  it('there are four, all to hand, each helping a different way', () => {
    expect(LURES.map((l) => l.key)).toEqual(['fly', 'popper', 'spinner', 'jig']);
    const helps = (l: (typeof LURES)[number]) => [l.hookLoss < 1, l.noteScale > 1, l.swing < 1, l.tempo < 1];
    for (const l of LURES) expect(helps(l).filter(Boolean).length).toBe(1);
    for (let k = 0; k < 4; k++) expect(LURES.filter((l) => helps(l)[k]).length).toBe(1);
    expect(lureByKey('nonsense').key).toBe('fly');
    expect(lureByKey('jig').tempo).toBeLessThan(1);
  });

  it('FLY: a miss costs less of the HOOK', () => {
    const notes: Note[] = [{ kind: 'tap', beat: 0, x: 100, y: 100, n: 1 }, { kind: 'tap', beat: 2, x: 200, y: 100, net: true, n: 2 }];
    const loss = (scale: number) => {
      const f = new Fight(notes, timing, 0, 0, 0, { x: 100, y: 100 });
      f.lossScale = scale;
      f.press(beatTime(timing, 0), { x: 400, y: 260 }); // far off the note: a miss
      return TUNING.fight.hold.start - f.hold;
    };
    expect(loss(lureByKey('fly').hookLoss)).toBeCloseTo(loss(1) * TUNING.lure.toughHook, 6);
  });

  it('POPPER: a press a little off the circle still counts', () => {
    const notes: Note[] = [{ kind: 'tap', beat: 0, x: 100, y: 100, n: 1 }, { kind: 'tap', beat: 2, x: 200, y: 100, net: true, n: 2 }];
    const off = { x: 100 + TUNING.fight.hitRadius * TUNING.pond.noteScale * 1.2, y: 100 };
    const plain = new Fight(notes, timing, 0, 0, 0, off);
    plain.hitScale = TUNING.pond.noteScale;
    plain.press(beatTime(timing, 0), off);
    expect(plain.drainEvents()[0].kind).toBe('miss');
    const pop = new Fight(notes, timing, 0, 0, 0, off);
    pop.hitScale = TUNING.pond.noteScale * lureByKey('popper').noteScale;
    pop.press(beatTime(timing, 0), off);
    expect(pop.drainEvents()[0].kind).toBe('hit');
  });

  it('SPINNER: the same fights with the notes much closer together', () => {
    const sp = lureByKey('spinner');
    const swing = (k: number) => ({ axis: NET.x, min: TUNING.pond.swingMin * k, maxY: NET.y - 50 });
    const gap = (k: number) => {
      let total = 0;
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const notes = generatePattern({ species: 'pike', size: 'medium', bpm: 110, seed, start: { x: 120, y: 120 }, water: FIELD, net: NET, cfg: POND.pike.fight!, avoid: { x: NET.x, y: NET.y, r: BOAT_CLEAR }, maxSpeed: TUNING.pond.swingSpeed * k, swing: swing(k) });
        for (let i = 1; i < notes.length - 1; i++) {
          total += dist(noteEnd(notes[i - 1]), noteStart(notes[i]));
          n++;
        }
      }
      return total / n;
    };
    expect(gap(sp.swing)).toBeLessThan(gap(1) * 0.75);
  });

  it('JIG: a change of tempo keeps the beat count going, so nothing jumps', () => {
    const slow = retime(timing, 24, 110 * lureByKey('jig').tempo);
    expect(slow.bpm).toBeCloseTo(82.5, 6);
    expect(beatTime(slow, 24)).toBeCloseTo(beatTime(timing, 24), 9);
    expect(beatTime(slow, 25) - beatTime(slow, 24)).toBeCloseTo(60 / 82.5, 9);
    const back = retime(slow, 40, 110);
    expect(beatTime(back, 40)).toBeCloseTo(beatTime(slow, 40), 9);
    // The music's eighth notes, played across both changes, never step backwards or bunch up.
    let last = -1;
    let gapMin = 9;
    for (let step = 0; step < 100; step++) {
      const tm = step < 48 ? timing : step < 80 ? slow : back;
      const time = tm.beat0 + (step * 30) / tm.bpm;
      if (last >= 0) gapMin = Math.min(gapMin, time - last);
      expect(time).toBeGreaterThan(last);
      last = time;
    }
    expect(gapMin).toBeCloseTo(30 / 110, 6);
  });
});

describe('jumps and tricks', () => {
  const timing = { bpm: 110, beat0: 1 };
  const spb = 60 / timing.bpm;
  const at = (b: number) => beatTime(timing, b);
  const JT = TUNING.jump;

  it('more speed is more beats in the air, and too slow does not leave the ramp', () => {
    expect(airBeats(JT.minSpeed - 1)).toBe(0);
    expect(airBeats(JT.minSpeed)).toBe(1);
    expect(airBeats(B.maxSpeed)).toBe(1);
    let last = 0;
    for (let v = JT.minSpeed; v <= B.boostSpeed; v += 10) {
      expect(airBeats(v)).toBeGreaterThanOrEqual(last);
      last = airBeats(v);
    }
    expect(last).toBe(JT.maxBeats);
  });

  it('every jump comes down exactly on a beat, after at least most of its beats', () => {
    for (const speed of [100, 150, 220, 320, 470]) {
      for (let ph = 0; ph < 24; ph++) {
        const t0 = at(10) + (ph / 24) * spb;
        const j = new Jump(timing, 0.03, t0, speed);
        expect(j.landBeat).toBe(Math.round(j.landBeat));
        expect(j.landTime).toBeCloseTo(at(j.landBeat) + 0.03, 9);
        expect(j.landTime - t0).toBeGreaterThanOrEqual(j.beats * spb * JT.fill - 1e-9);
        expect(j.landTime - t0).toBeLessThan((j.beats * JT.fill + 1) * spb + 1e-9);
        // It leaves from the top of the ramp, goes up, and comes down to the water.
        expect(j.height(t0)).toBeCloseTo(JT.rampHeight, 6);
        expect(j.height((t0 + j.landTime) / 2)).toBeGreaterThan(JT.rampHeight);
        expect(j.height(j.landTime)).toBe(0);
        // The beats you can trick on are the ones in the air, not the landing.
        for (const b of j.trickBeats) {
          expect(at(b) + 0.03).toBeGreaterThan(t0);
          expect(b).toBeLessThan(j.landBeat);
        }
        expect(j.trickBeats.length).toBeLessThanOrEqual(JT.maxBeats);
      }
    }
    // A fast jump leaves room for a trick on every beat it is up.
    const big = new Jump(timing, 0, at(10) + 0.01, 400);
    expect(big.trickBeats.length).toBeGreaterThanOrEqual(3);
  });

  it('a trick on each beat in the air is a clean landing; the landing beat or an off beat is a wipeout', () => {
    const j = new Jump(timing, 0, at(10) + 0.01, 330);
    for (const [i, b] of j.trickBeats.entries()) {
      const r = j.press(['KeyW', 'KeyS', 'KeyA', 'KeyD'][i % 4], at(b) + 0.01);
      expect(r).not.toBe('sloppy');
      expect((r as Trick).j).toBe('perfect');
      expect(j.trickAt(b + 0.5)?.kind).toBe(['front', 'back', 'spinL', 'spinR'][i % 4]);
    }
    expect(j.press('KeyQ', at(j.landBeat))).toBeNull(); // not a trick key: nothing happens
    expect(j.result()).toEqual({ clean: true, tricks: j.trickBeats.length });

    const onLanding = new Jump(timing, 0, at(10) + 0.01, 330);
    expect(onLanding.press('KeyS', at(onLanding.landBeat))).toBe('sloppy');
    expect(onLanding.result()).toEqual({ clean: false, tricks: 0 });

    const twice = new Jump(timing, 0, at(10) + 0.01, 330);
    twice.press('KeyS', at(twice.trickBeats[0]));
    expect(twice.press('KeyD', at(twice.trickBeats[0]) + 0.02)).toBe('sloppy');

    const offBeat = new Jump(timing, 0, at(10) + 0.01, 330);
    expect(offBeat.press('KeyS', at(offBeat.trickBeats[0] + 0.5))).toBe('sloppy');
    expect(offBeat.result().clean).toBe(false);

    const none = new Jump(timing, 0, at(10) + 0.01, 330);
    expect(none.result()).toEqual({ clean: true, tricks: 0 });
  });

  it('a ramp is only a ramp when you drive up it', () => {
    const m = RAMPS[0];
    const fx = Math.cos(m.heading);
    const fy = Math.sin(m.heading);
    const mid = { x: m.x + fx * JT.rampLen * 0.5, y: m.y + fy * JT.rampLen * 0.5 };
    expect(rampUnder(mid, m.heading, RAMPS)?.ramp).toBe(m);
    expect(rampUnder(mid, m.heading, RAMPS)!.along).toBeCloseTo(JT.rampLen * 0.5, 6);
    expect(rampUnder(mid, m.heading + Math.PI, RAMPS)).toBeNull(); // down it, the wrong way
    expect(rampUnder(mid, m.heading + Math.PI / 2, RAMPS)).toBeNull(); // across it
    expect(rampUnder({ x: mid.x - fy * 40, y: mid.y + fx * 40 }, m.heading, RAMPS)).toBeNull(); // beside it
    expect(rampUnder({ x: m.x - fx * 10, y: m.y - fy * 10 }, m.heading, RAMPS)).toBeNull(); // not on it yet
  });

  it('every ramp is on open water with room to drive at it', () => {
    for (const m of RAMPS) {
      for (let d = -150; d <= JT.rampLen + 40; d += 10) {
        const p = { x: m.x + Math.cos(m.heading) * d, y: m.y + Math.sin(m.heading) * d };
        expect(inLake(p, B.radius)).toBe(true);
      }
    }
  });

  it('in the air the boat goes over low rocks and logs, but never islands or the shore', () => {
    const rock = ROCKS.find((k) => k.kind === 'rock')!;
    const log = ROCKS.find((k) => k.kind === 'log')!;
    const island = ROCKS.find((k) => k.kind === 'island')!;
    expect(pushOut(rock, B.radius, rockHeight(rock) + 1).hit).toBe(false);
    expect(pushOut(rock, B.radius, rockHeight(rock) - 1).hit).toBe(true);
    expect(pushOut(log, B.radius, LOG_HEIGHT + 1).hit).toBe(false);
    expect(pushOut(log, B.radius, 0).hit).toBe(true);
    expect(pushOut(island, B.radius, 9999).hit).toBe(true);
    expect(pushOut({ x: LAKE_R + 30, y: 0 }, B.radius, 9999).hit).toBe(true);
    const b = makeBoat({ x: rock.x - rock.r - 40, y: rock.y }, 0);
    b.speed = 200;
    let hit = false;
    for (let i = 0; i < 60; i++) hit ||= flyBoat(b, 1 / 60, 200);
    expect(hit).toBe(false);
    expect(b.pos.x).toBeGreaterThan(rock.x + rock.r);
  });
});

describe('the lagoon', () => {
  const timing = { bpm: 110, beat0: 1 };
  const spb = 60 / timing.bpm;
  const JT = TUNING.jump;
  /** Takes off from the end of a ramp at a speed and a moment in the beat; where does it come down? */
  const jumpFrom = (m: (typeof RAMPS)[number], speed: number, phase: number) => {
    const b = makeBoat({ x: m.x + Math.cos(m.heading) * JT.rampLen, y: m.y + Math.sin(m.heading) * JT.rampLen }, m.heading);
    b.speed = speed;
    const t0 = 5 + phase * spb;
    const j = new Jump(timing, 0, t0, speed);
    for (let t = t0; !j.landed(t); t += 1 / 120) flyBoat(b, 1 / 120, j.height(t + 1 / 120));
    return b.pos;
  };
  const rampIn = RAMPS.find((m) => Math.cos(m.heading) < -0.9 && Math.hypot(m.x - LAGOON.x, m.y - LAGOON.y) < LAGOON.r + 200)!;
  const rampOut = RAMPS.find((m) => inLagoon(m))!;

  it('has no gap in its wall: driving at it from inside, any way, you stay in', () => {
    for (let h = 0; h < 16; h++) {
      const b = makeBoat({ x: LAGOON.x, y: LAGOON.y }, (h / 16) * Math.PI * 2);
      for (let i = 0; i < 60 * 8; i++) driveBoat(b, 1, Math.sin(i / 50), 1 / 60, 1, 0, 4);
      expect(Math.hypot(b.pos.x - LAGOON.x, b.pos.y - LAGOON.y)).toBeLessThan(LAGOON.r);
    }
    for (let h = 0; h < 16; h++) {
      const a = (h / 16) * Math.PI * 2;
      const b = makeBoat({ x: LAGOON.x + Math.cos(a) * (LAGOON.r + 60), y: LAGOON.y + Math.sin(a) * (LAGOON.r + 60) }, a + Math.PI);
      for (let i = 0; i < 60 * 5; i++) driveBoat(b, 1, 0, 1 / 60, 1, 0, 4);
      expect(Math.hypot(b.pos.x - LAGOON.x, b.pos.y - LAGOON.y)).toBeGreaterThan(LAGOON.r);
    }
  });

  it('a jump off the outer ramp with a bit of boost lands inside; one off the inner ramp lands outside', () => {
    expect(rampIn).toBeDefined();
    expect(rampOut).toBeDefined();
    for (const speed of [200, 240, 280]) {
      for (let ph = 0; ph < 12; ph++) {
        expect(inLagoon(jumpFrom(rampIn, speed, ph / 12))).toBe(true);
        const out = jumpFrom(rampOut, speed, ph / 12);
        expect(Math.hypot(out.x - LAGOON.x, out.y - LAGOON.y)).toBeGreaterThan(LAGOON.r);
      }
    }
  });

  it('holds the Kickflipper, which only goes for a fly cast from inside', () => {
    const spot = SPOTS.find((s) => s.walled)!;
    expect(spot.pool).toEqual({ kickflipper: 1 });
    expect(inLagoon(spot.home)).toBe(true);
    expect(SPOTS.filter((s) => inLagoon(s.home))).toEqual([spot]);
    expect(POND.kickflipper.fight!.jumps).toBeGreaterThanOrEqual(4);
  });
});

describe('small fish', () => {
  const timing = { bpm: 110, beat0: 1 };

  it('every ordinary fish teaches one move of the big fights', () => {
    const taught = new Set<string>();
    for (const key of POND_ORDER) {
      const sp = POND[key];
      if (sp.fight) {
        expect(sp.mini).toBeUndefined();
        continue;
      }
      expect(sp.teaches).toBeDefined();
      expect(taught.has(sp.teaches!)).toBe(false);
      taught.add(sp.teaches!);
      for (const name of Object.keys(sp.mini!)) expect(PHRASES[name]).toBeDefined();
    }
    // The lake's four, and one for each of the island's small fish (one per area's move).
    expect(taught).toEqual(new Set(['taps', 'triplets', 'holds', 'let go', 'eighth notes', 'echo runs', 'playing by ear', 'off-beats', 'a skip in the beat', 'streams', 'long runs', 'keeping time', 'a bit of everything']));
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
          cfg: miniCfg(sp, big),
          avoid: { x: net.x, y: net.y, r: 22 }, maxSpeed: TUNING.quick.miniSpeed, swing: { axis: net.x, min: 60, maxY }, noOpen: true,
        });
        const last = notes[notes.length - 1];
        expect(last.kind === 'tap' && last.net).toBe(true);
        const long = big || !!sp.alwaysJumps;
        expect(noteEndBeat(last)).toBe(pickup + TUNING.quick.miniBeats + (long ? 4 : 0));
        expect(notes.filter((n) => n.kind === 'jump').length).toBe(long ? 1 : 0);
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
  }, 60000); // (every species, 250 fights each)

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
        // Holds sweep right across. (Not the island's echo runs, which come back the way
        // they went, or its sticky holds, which stay put: those are moves of their own.)
        for (const n of notes) {
          if (n.kind !== 'run' || n.back || n.still) continue;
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
