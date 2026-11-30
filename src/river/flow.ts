// The current (SPEC 4: "the fly drifts with the current along flow paths"). Pure.
// Velocity at a point blends the direction of the nearest stretch of each flow path,
// weighted by closeness, so the drift curves smoothly between paths.

import { TUNING } from '../tuning';
import { FLOWS, WATER, type FlowPath } from '../data/river';
import { closestOnSeg, dist, pointInPoly, type P } from '../core/geom';

export function flowAt(p: P, flows: FlowPath[] = FLOWS): P {
  let vx = 0;
  let vy = 0;
  let wsum = 0;
  for (const f of flows) {
    let best = Infinity;
    let dir = { x: 0, y: 0 };
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1];
      const b = f.pts[i];
      const d = dist(p, closestOnSeg(p, a, b).pt);
      if (d < best) {
        best = d;
        const l = dist(a, b) || 1;
        dir = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
      }
    }
    const w = 1 / (best * best + 60);
    vx += dir.x * f.speed * w;
    vy += dir.y * f.speed * w;
    wsum += w;
  }
  const k = 1 / (wsum || 1);
  return { x: vx * k, y: vy * k };
}

/**
 * The current moves in spurts on the beat. Given how far through the beat we are (0..1),
 * returns how fast the water is moving right now as a multiple of its usual speed. It
 * averages out to 1 over a whole beat, so things still drift the same distance.
 */
export function beatPulse(phase: number, strength: number = TUNING.water.pulse): number {
  const tau = TUNING.water.pulseDecay;
  const floor = TUNING.water.pulseFloor;
  const mean = tau * (1 - Math.exp(-1 / tau)); // average of the decaying part over one beat
  const p = ((phase % 1) + 1) % 1;
  return 1 - strength + strength * (floor + ((1 - floor) / mean) * Math.exp(-p / tau));
}

/** Moves a drifting fly forward by dt seconds. */
export function driftStep(p: P, dt: number): P {
  const v = flowAt(p);
  return { x: p.x + v.x * dt, y: p.y + v.y * dt };
}

export const inWater = (p: P): boolean => pointInPoly(p, WATER);

/** Where to cast so the current carries the fly over `spot` after about `seconds`. */
export function upstreamOf(spot: P, seconds: number): P {
  let p = { ...spot };
  const dt = 0.05;
  for (let t = 0; t < seconds; t += dt) {
    const v = flowAt(p);
    p = { x: p.x - v.x * dt, y: p.y - v.y * dt };
  }
  return p;
}
