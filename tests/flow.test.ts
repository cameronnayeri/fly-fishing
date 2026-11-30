import { describe, expect, it } from 'vitest';
import { beatPulse } from '../src/river/flow';
import { stepFish, makeFish } from '../src/river/fish';
import { SPOTS } from '../src/data/river';
import { TUNING } from '../src/tuning';

describe('the current moves to the beat', () => {
  it('surges on the beat and eases between beats', () => {
    expect(beatPulse(0)).toBeGreaterThan(1.5);
    expect(beatPulse(0.75)).toBeLessThan(0.6);
    expect(beatPulse(0)).toBeGreaterThan(beatPulse(0.25));
    expect(beatPulse(3.1)).toBeCloseTo(beatPulse(0.1), 6);
    expect(beatPulse(-0.9)).toBeCloseTo(beatPulse(0.1), 6);
  });

  it('averages to 1 over a beat, so things drift just as far as before', () => {
    for (const strength of [TUNING.water.pulse, 0.3, 1]) {
      let sum = 0;
      const n = 2000;
      for (let i = 0; i < n; i++) sum += beatPulse((i + 0.5) / n, strength);
      expect(sum / n).toBeCloseTo(1, 2);
    }
  });

  it('never stops or runs backwards', () => {
    for (let i = 0; i < 100; i++) expect(beatPulse(i / 100, 1)).toBeGreaterThan(0);
  });

  it('with the pulse turned off the current is steady', () => {
    for (let i = 0; i < 10; i++) expect(beatPulse(i / 10, 0)).toBeCloseTo(1, 6);
  });
});

describe('fish hold their place to the beat', () => {
  it('a holding fish kicks on the beat and stays near home', () => {
    const f = makeFish(0, SPOTS[0], 'brook', 'medium', 0, 0);
    const dt = 1 / 60;
    const spb = 60 / 110;
    let far = 0;
    let moved = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const t = i * dt;
      const before = { ...f.pos };
      stepFish(f, t, dt, null, 1, t / spb);
      moved += Math.hypot(f.pos.x - before.x, f.pos.y - before.y);
      far = Math.max(far, Math.hypot(f.pos.x - SPOTS[0].x, f.pos.y - SPOTS[0].y));
    }
    expect(moved).toBeGreaterThan(5); // it is alive
    expect(far).toBeLessThan(12); // and it has not wandered off
    expect(f.state).toBe('hold');
  });
});
