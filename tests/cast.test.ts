import { describe, expect, it } from 'vitest';
import { CastPhrase } from '../src/river/cast';
import { beatTime } from '../src/core/clock';
import { dist } from '../src/core/geom';
import { TUNING } from '../src/tuning';
import { driftStep, flowAt, inWater } from '../src/river/flow';
import { makeFish, onStrip, spook, stepFish } from '../src/river/fish';
import { SPOTS } from '../src/data/river';

const timing = { bpm: 110, beat0: 1 };
const C = TUNING.cast;
const at = (b: number) => beatTime(timing, b);

describe('rhythm cast', () => {
  it('on-beat strokes build line and the cast lays down on a forward stroke', () => {
    const c = new CastPhrase(timing, 0);
    const target = 220;
    const kinds: string[] = [];
    let b = 4;
    let r = c.press(at(b), target);
    expect(r.kind).toBe('start');
    expect(r.dir).toBe('back');
    for (b = 5; b < 30; b++) {
      r = c.press(at(b), target);
      kinds.push(r.kind);
      if (r.kind !== 'stroke') break;
    }
    expect(r.kind).toBe('deliver');
    expect(r.dir).toBe('forward');
    expect(c.line).toBeGreaterThanOrEqual(target - C.slack);
    expect(c.active).toBe(false);
    expect(kinds.length).toBeLessThanOrEqual(4);
  });

  it('strokesLeft predicts the taps needed and always ends on a forward stroke', () => {
    for (const target of [40, 90, 150, 230, 340]) {
      const c = new CastPhrase(timing, 0);
      const predicted = c.strokesLeft(target);
      expect(predicted % 2).toBe(0);
      let taps = 0;
      for (let b = 0; b < 40; b++) {
        // "good" timing: just outside the perfect window
        const r = c.press(at(b) + TUNING.timing.perfect + 0.01, target);
        taps++;
        if (r.kind === 'deliver') break;
      }
      expect(taps).toBe(predicted);
    }
  });

  it('a first tap off the beat still starts the cast, as a sloppy stroke', () => {
    const c = new CastPhrase(timing, 0);
    const r = c.press(at(3.4), 200);
    expect(r.kind).toBe('start');
    expect(r.judgement).toBe('miss');
    expect(c.active).toBe(true);
    expect(c.line).toBe(C.startLine);
    // One more bad stroke and it collapses.
    expect(c.press(at(4.4), 200).kind).toBe('collapse');
  });

  it('a haul halfway between strokes adds line, once per stroke', () => {
    const c = new CastPhrase(timing, 0);
    c.press(at(0), 340);
    const before = c.line;
    expect(c.haul(at(0.5))).toBe('perfect');
    expect(c.line).toBe(before + C.haulPerfect);
    expect(c.haul(at(0.5) + 0.01)).toBeNull(); // already hauled this stroke
    c.press(at(1), 340);
    expect(c.haul(at(1.5) + 0.06)).toBe('good');
    expect(c.haul(at(1.2))).toBeNull();
  });

  it('a mistimed haul adds nothing and costs nothing', () => {
    const c = new CastPhrase(timing, 0);
    c.press(at(0), 340);
    const before = c.line;
    expect(c.haul(at(0.5) + 0.14)).toBe('miss');
    expect(c.haul(at(0.05))).toBeNull(); // nowhere near: not even counted
    expect(c.line).toBe(before);
    expect(c.missesInRow).toBe(0);
  });

  it('hauling gets a long cast out in fewer strokes', () => {
    const strokes = (haul: boolean) => {
      const c = new CastPhrase(timing, 0);
      for (let b = 0; b < 40; b++) {
        const r = c.press(at(b), 330);
        if (r.kind === 'deliver') return b + 1;
        if (haul) c.haul(at(b + 0.5));
      }
      return 99;
    };
    expect(strokes(true)).toBeLessThan(strokes(false));
    expect(strokes(false)).toBeLessThanOrEqual(6);
  });

  it('clean strokes in a row build a streak; a miss resets it', () => {
    const c = new CastPhrase(timing, 0);
    for (let b = 0; b < 3; b++) c.press(at(b), 340);
    expect(c.streak).toBe(3);
    c.press(at(3) + 0.15, 340);
    expect(c.streak).toBe(0);
  });

  it('a mistimed stroke loses line; two in a row collapse the cast', () => {
    const c = new CastPhrase(timing, 0);
    c.press(at(0), 300);
    c.press(at(1), 300);
    const before = c.line;
    const miss = c.press(at(2) + 0.15, 300);
    expect(miss.judgement).toBe('miss');
    expect(miss.kind).toBe('stroke');
    expect(c.line).toBeLessThan(before);
    const ok = c.press(at(3), 300);
    expect(ok.judgement).toBe('perfect');
    expect(c.missesInRow).toBe(0);
    c.press(at(4) + 0.15, 300);
    expect(c.press(at(5) - 0.15, 300).kind).toBe('collapse');
    expect(c.active).toBe(false);
  });

  it('a beat with no tap counts as a bad stroke', () => {
    const c = new CastPhrase(timing, 0);
    c.press(at(0), 300);
    expect(c.tick(at(1) + 0.02, 300)).toBeNull();
    const skipped = c.tick(at(1) + 0.2, 300);
    expect(skipped?.judgement).toBe('miss');
    expect(skipped?.skipped).toBe(true);
    expect(c.tick(at(2) + 0.2, 300)?.kind).toBe('collapse');
  });

  it('mashing does not work: every tap uses up a beat', () => {
    const c = new CastPhrase(timing, 0);
    c.press(at(0), 300);
    expect(c.press(at(0) + 0.12, 300).judgement).toBe('miss');
    expect(c.press(at(0) + 0.24, 300).kind).toBe('collapse');
  });

  it('a miss on the would-be final stroke does not lay the cast down', () => {
    const c = new CastPhrase(timing, 0);
    c.press(at(0), 100);
    const r = c.press(at(1) + 0.15, 100);
    expect(r.kind).toBe('stroke');
    expect(c.active).toBe(true);
  });

  it('the latency offset shifts what counts as on the beat', () => {
    const c = new CastPhrase(timing, 0.07);
    expect(c.press(at(0) + 0.07, 300).judgement).toBe('perfect');
  });
});

describe('current', () => {
  it('carries a fly downstream toward the lower right and keeps it in the water a while', () => {
    let p = { x: 250, y: 150 };
    expect(flowAt(p).x).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) p = driftStep(p, 0.05);
    expect(p.x).toBeGreaterThan(250);
    expect(inWater(p)).toBe(true);
  });

  it('every holding spot is in the water', () => {
    for (const s of SPOTS) expect(inWater(s)).toBe(true);
  });
});

describe('fish behavior', () => {
  const A = TUNING.fishAI;
  const mk = (size: 'small' | 'medium' | 'large') => makeFish(1, SPOTS[1], 'brook', size, 0, 0);

  it('holds until a fly comes inside its vision, then follows it', () => {
    const f = mk('medium');
    const far = { x: f.home.x + A.vision.medium + 30, y: f.home.y };
    for (let t = 0; t < 1; t += 0.02) stepFish(f, t, 0.02, far);
    expect(f.state).toBe('hold');
    const near = { x: f.home.x + A.vision.medium - 12, y: f.home.y };
    for (let t = 1; t < 3; t += 0.02) stepFish(f, t, 0.02, near);
    expect(f.state).toBe('follow');
    expect(dist(f.pos, near)).toBeLessThan(A.followFar + 3);
  });

  it('on-beat strips make it strike; bigger fish take more convincing', () => {
    const stripsFor = (size: 'small' | 'medium' | 'large') => {
      const f = mk(size);
      const fly = { x: f.home.x + 20, y: f.home.y };
      stepFish(f, 0, 0.02, fly);
      for (let n = 1; n <= 10; n++) if (onStrip(f, 'perfect', fly, n) === 'strike') return n;
      return 99;
    };
    expect(stripsFor('small')).toBeLessThanOrEqual(3);
    expect(stripsFor('large')).toBeGreaterThan(stripsFor('small'));
    expect(stripsFor('large')).toBeLessThanOrEqual(5);
  });

  it('follows closer as its interest grows', () => {
    const f = mk('large');
    const fly = { x: f.home.x + 20, y: f.home.y };
    for (let t = 0; t < 2; t += 0.02) stepFish(f, t, 0.02, fly);
    const before = dist(f.pos, fly);
    onStrip(f, 'perfect', fly, 2);
    onStrip(f, 'perfect', fly, 2.5);
    for (let t = 2.5; t < 4; t += 0.02) stepFish(f, t, 0.02, fly);
    expect(dist(f.pos, fly)).toBeLessThan(before - 4);
  });

  it('an off-beat strip puts it off and it bolts', () => {
    const f = mk('medium');
    const fly = { x: f.home.x + 20, y: f.home.y };
    stepFish(f, 0, 0.02, fly);
    expect(onStrip(f, 'miss', fly, 1)).toBe('spook');
    expect(f.state).toBe('flee');
    for (let t = 1; t < 1.5; t += 0.02) stepFish(f, t, 0.02, fly);
    expect(dist(f.pos, fly)).toBeGreaterThan(40);
  });

  it('a spooked fish ignores flies until it calms down', () => {
    const f = mk('small');
    spook(f, { x: f.home.x + 10, y: f.home.y }, 0);
    const fly = { x: f.home.x + 10, y: f.home.y };
    for (let t = 0; t < A.spookTime - 1; t += 0.02) stepFish(f, t, 0.02, fly);
    expect(f.state).not.toBe('follow');
    for (let t = A.spookTime; t < A.spookTime + 3; t += 0.02) stepFish(f, t, 0.02, fly);
    expect(f.state).toBe('follow');
  });
});
