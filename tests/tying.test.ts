import { describe, expect, it } from 'vitest';
import { WrapCounter } from '../src/tying/wrap';
import { gradeFly, type TieRecord } from '../src/tying/grade';

/** Records a circular mouse path around (cx, cy). */
function circlePath(opts: { turns: number; perTurn: number; r: number; cx: number; cy: number; drift?: number; ry?: number; reverse?: boolean }) {
  const pts: { x: number; y: number }[] = [];
  const n = Math.round(opts.turns * opts.perTurn);
  for (let i = 0; i <= n; i++) {
    const a = (i / opts.perTurn) * Math.PI * 2 * (opts.reverse ? -1 : 1) - Math.PI / 2;
    pts.push({ x: opts.cx + (opts.drift ?? 0) * (i / n) + Math.cos(a) * opts.r, y: opts.cy + Math.sin(a) * (opts.ry ?? opts.r) });
  }
  return pts;
}

function count(pts: { x: number; y: number }[], shankY = 100) {
  const w = new WrapCounter(shankY, 10);
  const turns: number[] = [];
  for (const p of pts) {
    const t = w.feed(p.x, p.y);
    if (t) turns.push(t.x);
  }
  return turns;
}

describe('wrap gesture', () => {
  // 60 Hz mouse at 0.5 turns/s = 120 samples per turn; 60 Hz at 6 turns/s = 10 per turn.
  for (const perTurn of [120, 40, 10, 6]) {
    it(`counts exactly, ${perTurn} mouse samples per turn`, () => {
      expect(count(circlePath({ turns: 8, perTurn, r: 30, cx: 200, cy: 100 })).length).toBe(8);
      expect(count(circlePath({ turns: 5, perTurn, r: 30, cx: 200, cy: 100, reverse: true })).length).toBe(5);
    });
  }

  it('counts lopsided circles and ellipses that still go around the hook', () => {
    expect(count(circlePath({ turns: 6, perTurn: 30, r: 40, ry: 18, cx: 200, cy: 104 })).length).toBe(6);
  });

  it('circling away from the hook, or jitter near it, does not count', () => {
    expect(count(circlePath({ turns: 6, perTurn: 30, r: 20, cx: 200, cy: 60 })).length).toBe(0);
    expect(count(circlePath({ turns: 20, perTurn: 30, r: 8, cx: 200, cy: 100 })).length).toBe(0);
  });

  it('reaching to the drawer and back is not a wrap', () => {
    const w = new WrapCounter(100, 10, { x0: 100, x1: 300, maxDy: 90 });
    const path = [
      { x: 200, y: 230 }, { x: 200, y: 220 }, // at the drawer, far below
      { x: 200, y: 70 }, // back above the hook
      { x: 200, y: 130 }, { x: 200, y: 70 }, // one real turn
    ];
    const turns = path.map((p) => w.feed(p.x, p.y)).filter(Boolean);
    expect(turns.length).toBe(1);
  });

  it('moving sideways while circling walks the wraps along', () => {
    const xs = count(circlePath({ turns: 10, perTurn: 30, r: 30, cx: 300, cy: 100, drift: -200 }));
    expect(xs.length).toBe(10);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeLessThan(xs[i - 1]);
  });
});

describe('fly grader', () => {
  const careful: TieRecord = {
    tailRatio: 1.02,
    thread: Array.from({ length: 12 }, (_, i) => 0.85 - i * 0.07),
    tailTie: [0.04, 0.06, 0.08],
    body: Array.from({ length: 13 }, (_, i) => 0.02 + i * 0.07),
    hackle: [0.1, 0.25, 0.4, 0.55, 0.7, 0.85],
    finish: [0.86, 0.88, 0.9],
    trimPx: 2,
  };
  const sloppy: TieRecord = {
    tailRatio: 1.7,
    thread: [0.8, 0.5, 0.1],
    tailTie: [0.35, 0.5, 0.05],
    body: [0.1, 0.12, 0.13, 0.4, 0.42, 0.98],
    hackle: [0.2, 0.25, 0.9],
    finish: [0.97, 0.99, 0.6],
    trimPx: 28,
  };

  it('a careful tie scores above 85', () => {
    const g = gradeFly(careful);
    expect(g.score).toBeGreaterThan(85);
    expect(['Sharp', 'Clean']).toContain(g.stamp);
  });

  it('a sloppy tie scores below 50', () => {
    const g = gradeFly(sloppy);
    expect(g.score).toBeLessThan(50);
  });

  it('a long tag costs points', () => {
    expect(gradeFly({ ...careful, trimPx: 30 }).score).toBeLessThan(gradeFly(careful).score);
  });
});
