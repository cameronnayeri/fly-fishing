import { describe, expect, it } from 'vitest';
import { Spinner, type Zone } from '../src/tying/wrap';
import { emptyRecord, gradeFly, tailScore, trimScore, type TieRecord } from '../src/tying/grade';
import { TUNING } from '../src/tuning';

const TAU = Math.PI * 2;

/** Feeds a spinner `turns` circles sampled `perTurn` times each. */
function spin(sp: Spinner, turns: number, perTurn: number, zone: Zone = 'good', dir = 1, from = 0.3) {
  const n = Math.round(Math.abs(turns) * perTurn);
  for (let i = 0; i <= n; i++) sp.feed(from + ((dir * i) / perTurn) * TAU, zone);
}

describe('wrap gesture', () => {
  // 120 samples per turn is a slow hand; 6 is about as fast as a mouse can circle.
  for (const perTurn of [120, 40, 10, 6]) {
    it(`adds up turns exactly at ${perTurn} mouse samples per turn, either direction`, () => {
      const a = new Spinner(20);
      spin(a, 8, perTurn);
      expect(a.turns).toBeCloseTo(8, 5);
      const b = new Spinner(20);
      spin(b, 5, perTurn, 'good', -1);
      expect(b.turns).toBeCloseTo(5, 5);
      expect(b.dir).toBe(-1);
    });
  }

  it('progress is continuous, so material can be laid as the hand moves', () => {
    const sp = new Spinner(3);
    spin(sp, 0.5, 40);
    expect(sp.turns).toBeCloseTo(0.5, 5);
  });

  it('stops at the number of turns the step needs', () => {
    const sp = new Spinner(3);
    spin(sp, 5, 30);
    expect(sp.turns).toBe(3);
    expect(sp.done).toBe(true);
  });

  it('jitter does not count as wrapping', () => {
    const sp = new Spinner(3);
    for (let i = 0; i < 400; i++) sp.feed(1 + Math.sin(i * 1.7) * 0.2, 'good');
    expect(sp.turns).toBe(0);
  });

  it('movement right at the hook is ignored and does not cause a jump', () => {
    const sp = new Spinner(3);
    spin(sp, 1, 30);
    sp.feed(2.5, 'dead');
    sp.feed(5.5, 'dead');
    spin(sp, 1, 30, 'good', 1, 4);
    expect(sp.turns).toBeCloseTo(2, 5);
  });

  it('letting go and gripping again somewhere else does not add a jump', () => {
    const sp = new Spinner(3);
    spin(sp, 1, 30);
    sp.lift();
    spin(sp, 0.5, 30, 'good', 1, 3);
    expect(sp.turns).toBeCloseTo(1.5, 5);
  });

  it('going back the other way unwinds, and from zero either direction can start', () => {
    const sp = new Spinner(3);
    spin(sp, 2, 30);
    sp.lift();
    spin(sp, 0.5, 30, 'good', -1);
    expect(sp.turns).toBeCloseTo(1.5, 5);
    sp.lift();
    spin(sp, 1.5, 30, 'good', -1);
    expect(sp.turns).toBeCloseTo(0, 5);
    sp.lift();
    spin(sp, 0.2, 30, 'good', -1); // a little more the same way: fully unwound
    expect(sp.dir).toBe(-1); // ...and now wrapping the other way round
    expect(sp.turns).toBeGreaterThan(0);
  });

  it('files each wrap as tight or loose', () => {
    const sp = new Spinner(4);
    spin(sp, 1, 30, 'good');
    spin(sp, 1, 30, 'slack', 1, 0.3);
    expect(sp.tight).toBeCloseTo(1, 5);
    expect(sp.loose).toBeCloseTo(1, 5);
    expect(sp.quality()).toBeCloseTo(0.5, 5);
  });

  it('a snapped thread undoes a turn', () => {
    const sp = new Spinner(3);
    spin(sp, 2.5, 30);
    sp.rewind(1);
    expect(sp.turns).toBeCloseTo(1.5, 5);
    expect(sp.tight).toBeCloseTo(1.5, 5);
  });

  it('a whole fly takes fewer than 20 circles', () => {
    const t = TUNING.tying.turns;
    expect(t.thread + t.tailLock + t.body + t.hackle + t.whip).toBeLessThan(20);
  });
});

describe('fly grader', () => {
  const careful: TieRecord = { thread: 1, tail: 1.02, lock: 1, body: 0.97, hackle: 0.95, whipSpeed: 1, whipTight: 1, trim: 0.1, snaps: 0 };
  const sloppy: TieRecord = { thread: 0.2, tail: 0.35, lock: 0, body: 0.3, hackle: 0.1, whipSpeed: 0.25, whipTight: 0.2, trim: 0.8, snaps: 1 };

  it('a careful tie scores above 85', () => {
    const g = gradeFly(careful);
    expect(g.score).toBeGreaterThan(85);
    expect(g.stamp).toBe('Sharp');
  });

  it('a sloppy tie scores below 50', () => {
    expect(gradeFly(sloppy).score).toBeLessThan(50);
  });

  it('an untied fly scores zero', () => {
    expect(gradeFly(emptyRecord()).score).toBe(0);
  });

  it('tail length: spot on inside the band, worse the farther off', () => {
    expect(tailScore(1)).toBe(1);
    expect(tailScore(1 + TUNING.tying.tailSpot * 0.9)).toBe(1);
    expect(tailScore(1.3)).toBeLessThan(1);
    expect(tailScore(1.3)).toBeGreaterThan(tailScore(1.45));
    expect(tailScore(0.4)).toBe(0);
  });

  it('a long tag and a snapped thread both cost points', () => {
    expect(trimScore(0.05)).toBe(1);
    expect(trimScore(0.6)).toBeLessThan(0.6);
    expect(gradeFly({ ...careful, trim: 0.9 }).score).toBeLessThan(gradeFly(careful).score);
    expect(gradeFly({ ...careful, snaps: 2 }).score).toBe(gradeFly(careful).score - 2 * TUNING.tying.snapPenalty);
  });

  it('each part gets a word', () => {
    const words = gradeFly(careful).parts.map((p) => p.word);
    expect(words).toEqual(['TIGHT', 'SPOT ON', 'TIGHT', 'EVEN', 'CRISP']);
    expect(gradeFly(sloppy).parts[1].word).toBe('SHORT');
  });
});
