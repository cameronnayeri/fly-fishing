import { describe, expect, it } from 'vitest';
import { Caster } from '../src/river/cast';
import { beatTime } from '../src/core/clock';
import { dist, rng } from '../src/core/geom';
import { TUNING } from '../src/tuning';
import { driftStep, flowAt, inWater, upstreamOf } from '../src/river/flow';
import { SPOTS } from '../src/data/river';

const timing = { bpm: 100, beat0: 1 };
const from = { x: 112, y: 200 };

describe('rhythm cast', () => {
  it('on-beat strokes build line and a perfect delivery lands tight', () => {
    const c = new Caster(timing, 0);
    let b = 0;
    while (c.line < 200) c.stroke(beatTime(timing, b++));
    expect(c.next).toBe('back');
    c.stroke(beatTime(timing, b++)); // back
    const target = { x: 290, y: 190 };
    const land = c.deliver(beatTime(timing, b) + 0.01, from, target, rng(1))!;
    expect(land.judgement).toBe('perfect');
    expect(land.soft).toBe(true);
    expect(dist(land.point, target)).toBeLessThanOrEqual(TUNING.cast.scatterPerfect + 0.01);
  });

  it('off-beat strokes never build line', () => {
    const c = new Caster(timing, 0);
    for (let b = 0; b < 20; b++) c.stroke(beatTime(timing, b) + 0.3 * (60 / timing.bpm));
    expect(c.line).toBe(TUNING.cast.startLine);
    expect(c.canDeliver()).toBe(false);
  });

  it('an off-beat delivery slaps and lands wide', () => {
    const c = new Caster(timing, 0);
    let b = 0;
    while (c.line < 200) c.stroke(beatTime(timing, b++));
    c.stroke(beatTime(timing, b++));
    const target = { x: 290, y: 190 };
    const land = c.deliver(beatTime(timing, b + 0.5), from, target, rng(2))!;
    expect(land.judgement).toBe('miss');
    expect(land.soft).toBe(false);
    expect(dist(land.point, target)).toBeGreaterThan(TUNING.cast.scatterGood);
  });

  it('delivering on a back beat is a mistake', () => {
    const c = new Caster(timing, 0);
    let b = 0;
    while (c.line < 120) c.stroke(beatTime(timing, b++));
    // next stroke would be "back": delivering now is out of rhythm
    const land = c.deliver(beatTime(timing, b), from, { x: 200, y: 180 }, rng(3))!;
    expect(land.judgement).toBe('miss');
  });

  it('a skipped beat drops line', () => {
    const c = new Caster(timing, 0);
    for (let b = 0; b < 6; b++) c.stroke(beatTime(timing, b));
    const before = c.line;
    expect(c.tick(beatTime(timing, 7.6))).toBe(true);
    expect(c.line).toBeLessThan(before);
  });

  it('a short line lands short of the target', () => {
    const c = new Caster(timing, 0);
    for (let b = 0; b < 3; b++) c.stroke(beatTime(timing, b));
    const land = c.deliver(beatTime(timing, 3), from, { x: 460, y: 240 }, rng(4))!;
    expect(land.short).toBe(true);
    expect(dist(land.point, from)).toBeLessThan(c.line + TUNING.cast.scatterPerfect + 1);
  });
});

describe('flow', () => {
  it('carries a fly downstream to the lower right and keeps it in the water a while', () => {
    let p = { x: 240, y: 180 };
    expect(flowAt(p).x).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) p = driftStep(p, 0.05);
    expect(p.x).toBeGreaterThan(240);
    expect(inWater(p)).toBe(true);
  });

  it('casting upstream of a spot drifts the fly over it', () => {
    for (const s of SPOTS) {
      let p = upstreamOf(s, 2);
      let closest = Infinity;
      for (let t = 0; t < 4; t += 0.02) {
        p = driftStep(p, 0.02);
        closest = Math.min(closest, dist(p, s));
      }
      expect(closest).toBeLessThan(TUNING.take.radius);
    }
  });
});
