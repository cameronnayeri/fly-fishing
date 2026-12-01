// Fish in the lake. Same idea as the river fish (and the same record, so strips and
// spooking are shared with river/fish.ts): what a fish thinks is shown by what it does.
// The difference is how they idle. There is no current to hold in, so each one cruises
// a small circle around its spot, kicking along on the beat.

import { TUNING } from '../tuning';
import { dist, type P } from '../core/geom';
import type { Size } from '../data/fish';
import { place } from './place';
import type { RiverFish } from '../river/fish';

export type PondFish = RiverFish;

const A = TUNING.fishAI;
const Q = TUNING.pond;

export function makePondFish(spot: number, home: P, species: string, tier: Size, t: number, phase: number): PondFish {
  const f: PondFish = { spot, home, pos: { ...home }, heading: phase, species, size: tier, state: 'hold', interest: 0, waryUntil: 0, fleeFrom: null, fleeUntil: 0, respawnAt: 0, bornAt: t, phase };
  f.pos = orbitPoint(f);
  return f;
}

/** How wide a circle this fish cruises. */
export const orbitRadius = (f: PondFish): number => 16 + ((f.spot * 7) % 5) * 5 + (f.size === 'large' ? 14 : 0);
const orbitDir = (f: PondFish): number => (f.spot % 2 ? 1 : -1);
const orbitPoint = (f: PondFish): P => ({ x: f.home.x + Math.cos(f.phase) * orbitRadius(f), y: f.home.y + Math.sin(f.phase) * orbitRadius(f) });

function turnToward(cur: number, want: number, max: number): number {
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + Math.max(-max, Math.min(max, d));
}

function moveToward(f: PondFish, to: P, speed: number, dt: number): number {
  const d = dist(f.pos, to);
  if (d < 0.01) return 0;
  const step = Math.min(d, speed * dt);
  const next = { x: f.pos.x + ((to.x - f.pos.x) * step) / d, y: f.pos.y + ((to.y - f.pos.y) * step) / d };
  if (place.inWater(next, 4, f.level)) f.pos = next;
  return d - step;
}

/**
 * Advances one fish. `fly` is where the fly is, if it is in the water. `beat` is the
 * music's beat position: fish kick on the beat and glide between (big ones every other beat).
 */
export function stepPondFish(f: PondFish, t: number, dt: number, fly: P | null, beat: number, sight = 1): void {
  const period = f.size === 'large' ? 2 : 1;
  const sinceKick = ((((beat + f.spot * 0.5) / period) % 1) + 1) % 1 * period;
  const kick = Math.exp(-sinceKick / A.kickDecay);
  switch (f.state) {
    case 'hold': {
      const v = Q.cruise + Q.cruiseKick * kick;
      f.phase += (orbitDir(f) * v * dt) / orbitRadius(f);
      const goal = orbitPoint(f);
      moveToward(f, goal, 140, dt);
      f.heading = turnToward(f.heading, f.phase + (orbitDir(f) * Math.PI) / 2, 6 * dt);
      f.interest = 0;
      if (fly && t >= f.waryUntil && dist(fly, f.pos) <= Q.vision[f.size] * sight) {
        f.state = 'follow';
        f.interest = 0.05;
      }
      break;
    }
    case 'follow': {
      if (!fly) {
        f.state = 'return';
        break;
      }
      const d = dist(f.pos, fly) || 1;
      const gap = A.followFar + (A.followNear - A.followFar) * Math.min(1, f.interest);
      const want = { x: fly.x + ((f.pos.x - fly.x) * gap) / d, y: fly.y + ((f.pos.y - fly.y) * gap) / d };
      moveToward(f, want, A.followSpeed * (0.35 + 1.6 * kick), dt);
      f.heading = turnToward(f.heading, Math.atan2(fly.y - f.pos.y, fly.x - f.pos.x), 8 * dt);
      f.interest = Math.max(0, f.interest - A.decay * dt);
      if (dist(fly, f.home) > A.leash) {
        f.state = 'return';
        f.waryUntil = t + 2;
      }
      break;
    }
    case 'return': {
      f.interest = 0;
      const goal = orbitPoint(f);
      const left = moveToward(f, goal, 45, dt);
      f.heading = turnToward(f.heading, Math.atan2(goal.y - f.pos.y, goal.x - f.pos.x), 5 * dt);
      if (left < 3) f.state = 'hold';
      break;
    }
    case 'flee': {
      f.interest = 0;
      const from = f.fleeFrom ?? f.home;
      const d = dist(f.pos, from) || 1;
      const k = Math.max(0, (f.fleeUntil - t) / 0.6);
      const away = { x: f.pos.x + ((f.pos.x - from.x) / d) * 60, y: f.pos.y + ((f.pos.y - from.y) / d) * 60 };
      moveToward(f, away, 60 + 150 * k, dt);
      f.heading = turnToward(f.heading, Math.atan2(away.y - f.pos.y, away.x - f.pos.x), 14 * dt);
      if (t >= f.fleeUntil) f.state = 'return';
      break;
    }
    default:
      break; // strike, hooked, gone: the scene moves these
  }
}
