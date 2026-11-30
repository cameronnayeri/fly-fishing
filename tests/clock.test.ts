import { describe, expect, it } from 'vitest';
import { beatAt, beatTime, beatsInWindow, calibrationOffset, judge, nearestBeat, nextBeatOnGrid, timeToNextBeat, windowScale } from '../src/core/clock';
import { dueSteps } from '../src/core/music';
import { TUNING } from '../src/tuning';

describe('beat clock', () => {
  const t = { bpm: 120, beat0: 2 };

  it('places beats by bpm from beat 0', () => {
    expect(beatTime(t, 0)).toBe(2);
    expect(beatTime(t, 4)).toBeCloseTo(4);
    expect(beatAt(t, 3)).toBeCloseTo(2);
  });

  it('handles a different tempo for a different track', () => {
    const slow = { bpm: 80, beat0: 0.5 };
    expect(beatTime(slow, 2)).toBeCloseTo(0.5 + 1.5);
    expect(nearestBeat(slow, 2.02).beat).toBe(2);
    expect(nearestBeat(slow, 2.02).error).toBeCloseTo(0.02);
  });

  it('respects the first-beat offset of a track', () => {
    const late = { bpm: 120, beat0: 10.25 };
    expect(nearestBeat(late, 10.25).beat).toBe(0);
    expect(nearestBeat(late, 10.76).error).toBeCloseTo(0.01);
  });

  it('subtracts the stored latency offset from presses', () => {
    // Player hears audio 60 ms late, so presses land 60 ms late. With the offset they are on time.
    const r1 = nearestBeat(t, 3.06, 0);
    const r2 = nearestBeat(t, 3.06, 0.06);
    expect(r1.error).toBeCloseTo(0.06);
    expect(r2.error).toBeCloseTo(0);
    expect(judge(r1.error)).toBe('good');
    expect(judge(r2.error)).toBe('perfect');
  });

  it('time to next beat and grid snapping', () => {
    expect(timeToNextBeat(t, 2.1)).toBeCloseTo(0.4);
    expect(nextBeatOnGrid(t, 2.1, 1, 4)).toBe(4);
    expect(nextBeatOnGrid(t, 2, 0, 4)).toBe(0);
  });

  it('judges windows, widened by fly grade up to the cap', () => {
    expect(judge(TUNING.timing.perfect * 0.9)).toBe('perfect');
    expect(judge(-TUNING.timing.good * 0.95)).toBe('good');
    expect(judge(TUNING.timing.good * 1.5)).toBe('miss');
    expect(windowScale(0)).toBe(1);
    expect(windowScale(100)).toBeCloseTo(1 + TUNING.timing.gradeBonusCap);
    expect(windowScale(500)).toBeCloseTo(1 + TUNING.timing.gradeBonusCap);
    const edge = TUNING.timing.good * 1.2;
    expect(judge(edge, 0)).toBe('miss');
    expect(judge(edge, 100)).toBe('good');
  });

  it('calibration averages tap errors and ignores outliers', () => {
    const taps = Array.from({ length: 16 }, (_, i) => beatTime(t, i + 4) + 0.03);
    taps[3] += 0.2; // one fumble
    expect(calibrationOffset(t, taps)).toBeCloseTo(0.03, 3);
  });

  it('the stored offset shifts every judgment', () => {
    const press = beatTime(t, 8) + 0.07;
    expect(judge(nearestBeat(t, press, 0).error)).toBe('good');
    expect(judge(nearestBeat(t, press, 0.07).error)).toBe('perfect');
    expect(judge(nearestBeat(t, press + 0.1, 0).error)).toBe('miss');
  });

  it('beatsInWindow lists beats in a time range', () => {
    expect(beatsInWindow(t, 2, 3.01)).toEqual([0, 1, 2]);
  });
});

describe('drum loop scheduling', () => {
  it('does not drift over five minutes', () => {
    const t = { bpm: 100, beat0: 0.15 };
    let next = 0;
    let worst = 0;
    // Simulate the scheduler pumping every 25 ms with a 0.2 s lookahead, for 5 minutes.
    for (let now = 0; now < 300; now += 0.025) {
      for (const s of dueSteps(t, next, now + 0.2)) {
        worst = Math.max(worst, Math.abs(s.time - beatTime(t, s.index / 2)));
        expect(s.index).toBe(next);
        next = s.index + 1;
      }
    }
    expect(next).toBeGreaterThan(990); // 100 bpm * 5 min * 2 eighths
    expect(worst).toBeLessThan(1e-9);
  });
});
