// Fish in the river (SPEC 4): they hold in their spots facing the current, notice a fly
// that comes close, trail it, and strike once on-beat strips have built enough interest.
// Off-beat strips put them off; a bad landing sends them bolting. No hidden variables:
// what a fish thinks is shown by what it does (turning, how closely it trails, fleeing).

import { TUNING, type Judgement } from '../tuning';
import { dist, type P } from '../core/geom';
import type { Size } from '../data/fish';
import { flowAt, inWater } from './flow';

export interface RiverFish {
  spot: number;
  home: P;
  pos: P;
  heading: number; // radians, the way it faces
  species: string;
  size: Size;
  state: 'hold' | 'follow' | 'return' | 'flee' | 'strike' | 'hooked' | 'gone';
  interest: number; // 0..1, strikes at 1
  waryUntil: number; // ignores flies until this time
  fleeFrom: P | null;
  fleeUntil: number;
  respawnAt: number;
  bornAt: number;
  phase: number;
  level?: number; // the height of its water, where there are heights (the island)
}

const A = TUNING.fishAI;

export function makeFish(spot: number, home: P, species: string, size: Size, t: number, phase: number): RiverFish {
  return { spot, home, pos: { ...home }, heading: upstream(home), species, size, state: 'hold', interest: 0, waryUntil: 0, fleeFrom: null, fleeUntil: 0, respawnAt: 0, bornAt: t, phase };
}

/** Fish face into the current. */
function upstream(p: P): number {
  const v = flowAt(p);
  return Math.atan2(-v.y, -v.x);
}

function turnToward(cur: number, want: number, max: number): number {
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + Math.max(-max, Math.min(max, d));
}

function moveToward(f: RiverFish, to: P, speed: number, dt: number): number {
  const d = dist(f.pos, to);
  if (d < 0.01) return 0;
  const step = Math.min(d, speed * dt);
  const next = { x: f.pos.x + ((to.x - f.pos.x) * step) / d, y: f.pos.y + ((to.y - f.pos.y) * step) / d };
  if (inWater(next)) f.pos = next;
  return d - step;
}

/**
 * Advances one fish. `fly` is the fly's position if one is in the water. `sight` scales
 * how far away the fish notices it (a fly with more movement is seen from farther).
 * `beat` is the music's beat position: fish move in time with it.
 */
export function stepFish(f: RiverFish, t: number, dt: number, fly: P | null, sight = 1, beat?: number): void {
  // On the beat: a fish kicks, then glides. Big fish kick every other beat.
  const period = f.size === 'large' ? 2 : 1;
  const sinceKick = beat === undefined ? 99 : ((((beat + f.spot) / period) % 1) + 1) % 1 * period;
  const kick = Math.exp(-sinceKick / A.kickDecay); // 1 right on its beat, fading
  switch (f.state) {
    case 'hold': {
      const h = upstream(f.home);
      const goal = { x: f.home.x + Math.sin(t * 1.3 + f.phase) * 2 + Math.cos(h) * A.kick * kick, y: f.home.y + Math.cos(t * 0.9 + f.phase) * 1.2 + Math.sin(h) * A.kick * kick };
      moveToward(f, goal, 12 + 70 * kick, dt);
      f.heading = turnToward(f.heading, upstream(f.pos), 3 * dt);
      f.interest = 0;
      if (fly && t >= f.waryUntil && dist(fly, f.pos) <= A.vision[f.size] * sight) {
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
      moveToward(f, want, A.followSpeed * (beat === undefined ? 1 : 0.35 + 1.6 * kick), dt);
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
      const left = moveToward(f, f.home, 38, dt);
      f.heading = turnToward(f.heading, Math.atan2(f.home.y - f.pos.y, f.home.x - f.pos.x), 5 * dt);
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

/** Something scared it (a slapped cast, a landing on its head, a jerky retrieve). */
export function spook(f: RiverFish, from: P, t: number, wary: number = A.spookTime): void {
  if (f.state === 'hooked' || f.state === 'gone' || f.state === 'strike') return;
  f.state = 'flee';
  f.fleeFrom = { ...from };
  f.fleeUntil = t + 0.6;
  f.waryUntil = t + wary;
  f.interest = 0;
}

/**
 * The player stripped the fly. Returns what this fish made of it. `appeal` scales how
 * convincing each good strip is (a fly with more profile convinces bigger fish sooner).
 */
export function onStrip(f: RiverFish, j: Judgement, fly: P, t: number, appeal = 1): 'none' | 'gain' | 'strike' | 'spook' {
  if (f.state !== 'follow') return 'none';
  if (j === 'miss') {
    f.interest -= A.lossMiss;
    if (f.interest < 0) {
      spook(f, fly, t, A.spookTime * 0.6);
      return 'spook';
    }
    return 'none';
  }
  f.interest += (j === 'perfect' ? A.gainPerfect : A.gainGood) * A.sizeGain[f.size] * (f.size === 'small' ? 1 : appeal);
  if (f.interest >= 1) {
    f.interest = 1;
    return 'strike';
  }
  return 'gain';
}
