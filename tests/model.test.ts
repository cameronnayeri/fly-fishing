import { describe, expect, it } from 'vitest';
import { BIND_TURNS, FlyModel, HOOK, sToX, STRANDS, xToS, type Strand } from '../src/tying/model';

const TAU = Math.PI * 2;

/** Moves a strand's free end around the shank: `turns` circles at distance d, while the hand slides from x0 to x1. */
function orbit(m: FlyModel, s: Strand, turns: number, x0: number, x1 = x0, d = 0.8, startAngle = Math.PI, perTurn = 40) {
  const n = Math.round(Math.abs(turns) * perTurn);
  const dir = Math.sign(turns);
  for (let i = 0; i <= n; i++) {
    const a = startAngle + (dir * i * TAU) / perTurn;
    const x = x0 + ((x1 - x0) * i) / Math.max(1, n);
    m.wind(s, { x, y: Math.cos(a) * d, z: Math.sin(a) * d });
  }
  return startAngle + dir * (n / perTurn) * TAU;
}

describe('winding', () => {
  it('winds one turn of wrap per circle of the hand, at any hand speed', () => {
    for (const perTurn of [120, 40, 12, 7]) {
      const m = new FlyModel();
      const s = m.addStrand('thread', 'k', 0, Math.PI);
      orbit(m, s, 6, 0, 0, 0.8, Math.PI, perTurn);
      // The last bit of the way round is free span (the strand leaves along a tangent).
      expect(m.turns(s)).toBeGreaterThan(5.5);
      expect(m.turns(s)).toBeLessThan(6.01);
    }
  });

  it('winds either way round', () => {
    const m = new FlyModel();
    const s = m.addStrand('thread', 'k', 0, Math.PI);
    orbit(m, s, -4, 0);
    expect(m.turns(s)).toBeGreaterThan(3.5);
    expect(s.path[s.path.length - 1].th).toBeLessThan(s.anchorTh);
  });

  it('coming back unwinds, all the way to nothing, and then it can wind the other way', () => {
    const m = new FlyModel();
    const s = m.addStrand('thread', 'k', 0, Math.PI);
    const a = orbit(m, s, 3, 0);
    const wound = m.turns(s);
    const b = orbit(m, s, -1, 0, 0, 0.8, a);
    expect(m.turns(s)).toBeCloseTo(wound - 1, 0);
    const c = orbit(m, s, -2.2, 0, 0, 0.8, b);
    expect(s.path.length).toBe(0);
    for (const h of m.height) expect(h).toBeCloseTo(0, 5);
    orbit(m, s, -3, 0, 0, 0.8, c);
    expect(m.turns(s)).toBeGreaterThan(2);
  });

  it('jitter near one spot does not wind anything', () => {
    const m = new FlyModel();
    const s = m.addStrand('thread', 'k', 0, Math.PI);
    for (let i = 0; i < 500; i++) {
      const a = Math.PI + Math.sin(i * 1.3) * 0.25;
      m.wind(s, { x: 0, y: Math.cos(a) * 0.8, z: Math.sin(a) * 0.8 });
    }
    expect(s.path.length).toBe(0);
  });

  it('wraps land where the hand is along the shank', () => {
    const m = new FlyModel();
    const s = m.addStrand('thread', 'k', sToX(0.9), Math.PI);
    orbit(m, s, 5, sToX(0.9), sToX(0.1));
    expect(xToS(m.end(s).x)).toBeCloseTo(0.1, 1);
    // ...and they stay on the hook.
    orbit(m, s, 3, sToX(0.1), sToX(-0.8), 0.8, Math.PI);
    expect(m.end(s).x).toBeGreaterThanOrEqual(HOOK.x0 - 0.05);
  });

  it('wraps on the same spot pile up; a spiral lies flat', () => {
    const pile = new FlyModel();
    const a = pile.addStrand('thread', 'k', 0, Math.PI);
    orbit(pile, a, 8, 0);
    const flat = new FlyModel();
    const b = flat.addStrand('thread', 'k', sToX(0.1), Math.PI);
    orbit(flat, b, 8, sToX(0.1), sToX(0.9));
    expect(pile.surfaceR(0)).toBeGreaterThan(HOOK.r + STRANDS.thread.radius * 3);
    expect(Math.max(...flat.height)).toBeLessThan(pile.surfaceR(0) - HOOK.r);
    expect(pile.end(a).r).toBeGreaterThan(flat.end(b).r);
  });

  it('a later strand rides on top of an earlier one', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.2), Math.PI);
    orbit(m, t, 6, sToX(0.2), sToX(0.8));
    const c = m.addStrand('chenille', 'o', sToX(0.2), 0);
    orbit(m, c, 3, sToX(0.2), sToX(0.5));
    expect(c.path[c.path.length - 1].r).toBeGreaterThan(HOOK.r + STRANDS.chenille.radius);
  });

  it('you cannot unwind thread that has something wound over it', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', 0, Math.PI);
    const a = orbit(m, t, 3, 0);
    const before = t.path.length;
    const c = m.addStrand('chenille', 'o', 0, 0);
    orbit(m, c, 2, 0);
    orbit(m, t, -3, 0, 0, 0.8, a);
    expect(t.path.length).toBeGreaterThan(before - 12);
  });

  it('material runs out', () => {
    const m = new FlyModel();
    const c = m.addStrand('chenille', 'o', sToX(0.1), Math.PI);
    let a = Math.PI;
    for (let i = 0; i < 12; i++) a = orbit(m, c, 4, sToX(i % 2 ? 0.9 : 0.1), sToX(i % 2 ? 0.1 : 0.9), 3, a);
    expect(c.lengthLeft).toBeLessThanOrEqual(0.3);
    expect(m.turns(c)).toBeLessThan(40);
  });

  it('a snapped thread loses its last turn and is done', () => {
    const m = new FlyModel();
    const s = m.addStrand('thread', 'k', 0, Math.PI);
    orbit(m, s, 4, 0);
    const before = m.turns(s);
    m.snap(s);
    expect(m.turns(s)).toBeCloseTo(before - 1, 0);
    expect(s.cut).toBe(true);
    expect(m.snaps).toBe(1);
  });
});

describe('thread holds things on', () => {
  it('a bundle is loose until thread goes over it', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.5), Math.PI);
    const b = m.addBundle('olive', sToX(0.25), sToX(0.25) - 4, 0);
    expect(m.bundleBound(b)).toBe(false);
    orbit(m, t, 1, sToX(0.5)); // thread somewhere else: still loose
    expect(m.bundleBound(b)).toBe(false);
    orbit(m, t, 3.5, sToX(0.1), sToX(0.1), 0.8, Math.PI);
    expect(m.bundleTurns(b)).toBeGreaterThanOrEqual(BIND_TURNS);
    expect(m.bundleBound(b)).toBe(true);
  });

  it('thread wound BEFORE the material was laid does not hold it', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.1), Math.PI);
    orbit(m, t, 5, sToX(0.1));
    const b = m.addBundle('olive', sToX(0.25), sToX(0.25) - 4, 0);
    expect(m.bundleBound(b)).toBe(false);
  });

  it('finishing drops what was never tied on', () => {
    const m = new FlyModel();
    m.addStrand('thread', 'k', 0, Math.PI);
    m.addBundle('olive', sToX(0.25), sToX(0.25) - 4, 0);
    m.addStrand('chenille', 'o', sToX(0.1), 0);
    const r = m.finish();
    expect(r.dropped).toBe(2);
    expect(m.bundles.length).toBe(0);
    expect(m.strands.length).toBe(1);
    expect(m.summary(r.dropped).name).toBe('Bare Hook');
  });

  it('a wound material that is cut without being tied off unravels to the last thread wrap', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.1), Math.PI);
    const c = m.addStrand('chenille', 'o', sToX(0.1), 0);
    let a = orbit(m, t, 3, sToX(0.1)); // tie the chenille in
    expect(m.anchorBound(c)).toBe(true);
    a = orbit(m, t, 4, sToX(0.1), sToX(0.9), 0.8, a); // thread forward, out of the way
    orbit(m, c, 6, sToX(0.1), sToX(0.85));
    expect(m.tiedOff(c)).toBe(false);
    const wound = m.turns(c);
    // Not tied off: cutting it loses the lot.
    const res = m.cutStrand(c);
    expect(res.unraveled).toBeGreaterThan(wound - 1);
    expect(c.path.length).toBeLessThan(8);
  });

  it('tie it off with thread and it stays', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.1), Math.PI);
    const c = m.addStrand('chenille', 'o', sToX(0.1), 0);
    let a = orbit(m, t, 3, sToX(0.1));
    a = orbit(m, t, 4, sToX(0.1), sToX(0.88), 0.8, a);
    orbit(m, c, 7, sToX(0.1), sToX(0.86));
    const wound = m.turns(c);
    orbit(m, t, 3, sToX(0.88), sToX(0.86), 0.8, a); // over the end of the chenille
    expect(m.tiedOff(c)).toBe(true);
    const res = m.cutStrand(c);
    expect(res.unraveled).toBeLessThan(1);
    expect(m.turns(c)).toBeGreaterThan(wound - 1);
    expect(c.cut).toBe(true);
  });

  it('scissors: a tied-in bundle keeps the side the thread holds', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.08), Math.PI);
    const b = m.addBundle('olive', sToX(0.5), sToX(0.5) - 4, 0); // butt well up the shank
    orbit(m, t, 3, sToX(0.08));
    // Trim the butt, forward of the wraps: the tail stays.
    expect(m.cutBundle(b, sToX(0.2)).cut).toBe(true);
    expect(Math.max(b.xHand, b.xTip)).toBeCloseTo(sToX(0.2), 5);
    expect(Math.min(b.xHand, b.xTip)).toBeCloseTo(sToX(0.5) - 4, 5);
    // Shorten the tail: the tied-in part stays.
    expect(m.cutBundle(b, HOOK.x0 - 2).cut).toBe(true);
    expect(Math.min(b.xHand, b.xTip)).toBeCloseTo(HOOK.x0 - 2, 5);
    expect(m.bundleBound(b)).toBe(true);
    // Cutting right in the wraps does nothing.
    expect(m.cutBundle(b, sToX(0.08)).cut).toBe(false);
  });
});

/** Ties a full Woolly Bugger on the model directly. */
function bugger(neat = true) {
  const m = new FlyModel();
  const t = m.addStrand('thread', 'black', sToX(0.9), Math.PI);
  let a = orbit(m, t, 5, sToX(0.9), sToX(0.05));
  const tail = m.addBundle('olive', sToX(0.3), sToX(0.3) - 4, 0);
  a = orbit(m, t, 3, sToX(0.06), sToX(0.1), 0.8, a);
  const chen = m.addStrand('chenille', 'olive', sToX(0.1), 0);
  const hack = m.addStrand('hackle', 'brown', sToX(0.12), 0.5);
  a = orbit(m, t, 3, sToX(0.1), sToX(0.12), 0.8, a);
  a = orbit(m, t, 4, sToX(0.12), sToX(0.88), 0.8, a);
  orbit(m, chen, 7, sToX(0.1), sToX(0.84));
  if (neat) a = orbit(m, t, 3, sToX(0.86), sToX(0.86), 0.8, a);
  if (neat) m.cutStrand(chen);
  orbit(m, hack, 5, sToX(0.12), sToX(0.84));
  if (neat) {
    a = orbit(m, t, 3, sToX(0.87), sToX(0.87), 0.8, a);
    m.cutStrand(hack);
    m.cutBundle(tail, sToX(0.16));
    orbit(m, t, 4, sToX(0.9), sToX(0.93), 0.8, a);
  }
  return m;
}

describe('reading the finished fly', () => {
  it('a neatly tied bugger is recognised and scores well', () => {
    const m = bugger(true);
    const f = m.finish();
    const s = m.summary(f.dropped, f.unraveled);
    expect(f.dropped).toBe(0);
    expect(s.name).toBe('Woolly Bugger');
    expect(s.movement).toBeGreaterThan(80);
    expect(s.profile).toBeGreaterThan(70);
    expect(s.build).toBeGreaterThan(85);
    expect(s.look.tail).toBeGreaterThan(0.9);
    expect(s.look.body![1] - s.look.body![0]).toBeGreaterThan(0.6);
    expect(s.look.hackle).toBeGreaterThan(3);
    expect(s.notes).toEqual([]);
  });

  it('the same materials left untied come apart and score badly', () => {
    const m = bugger(false);
    const f = m.finish();
    const s = m.summary(f.dropped, f.unraveled);
    expect(f.unraveled).toBeGreaterThan(0);
    expect(s.name).not.toBe('Woolly Bugger');
    expect(s.build).toBeLessThan(60);
    expect(s.notes.length).toBeGreaterThan(0);
  });

  it('other shapes get other names', () => {
    const m = new FlyModel();
    const t = m.addStrand('thread', 'k', sToX(0.1), Math.PI);
    m.addBundle('black', sToX(0.3), sToX(0.3) - 4, 0);
    orbit(m, t, 3, sToX(0.08));
    expect(m.summary().name).toBe('Marabou Streamer');
    expect(new FlyModel().summary().name).toBe('Bare Hook');
  });

  it('a bare hook is worth almost nothing', () => {
    const s = new FlyModel().summary();
    expect(s.movement).toBe(0);
    expect(s.profile).toBe(0);
    expect(s.build).toBeLessThan(15);
  });
});
