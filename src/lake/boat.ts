// The boat. Pure: no DOM, no clock of its own.
//
// It moves two ways. Under power (driveBoat) it has a speed along its heading. Under tow
// in a fight (towBoat) it has a velocity that tugs add to, and its bow swings round to
// whatever is pulling it. Either way it cannot leave the water or pass through a rock.

import { TUNING } from '../tuning';
import type { P } from '../core/geom';
import { place } from './place';

export interface Boat {
  pos: P;
  heading: number; // radians; forward is (cos, sin)
  speed: number; // along the heading, under power
  vel: P; // under tow
  boosting: boolean;
}

const B = TUNING.boat;
const T = TUNING.tow;

/** What keeps the boat on the water: moves a point of the given radius out of anything solid. */
export type Collide = (p: P, radius: number) => { pos: P; hit: boolean; n: P };

export const makeBoat = (pos: P, heading: number): Boat => ({ pos: { ...pos }, heading, speed: 0, vel: { x: 0, y: 0 }, boosting: false });
export const forward = (b: Boat): P => ({ x: Math.cos(b.heading), y: Math.sin(b.heading) });

/** The fastest the boat goes in a boost gear. */
export function topSpeed(gear: number, throttle = 1): number {
  const g = throttle > 0 ? Math.max(0, Math.min(1, gear / B.boostLevels)) : 0;
  return B.maxSpeed + (B.boostSpeed - B.maxSpeed) * g;
}

/** The shove of a boost tap landing on the beat. */
export function boostKick(b: Boat, gear: number): void {
  b.speed = Math.min(topSpeed(gear), Math.max(b.speed, 0) + B.boostKick);
}

/** A shove forward, to at most `cap`. How a boost tap or launch is delivered. */
export function shove(b: Boat, amount: number, cap: number = B.boostSpeed): void {
  b.speed = Math.min(cap, Math.max(b.speed, 0) + amount);
}

/**
 * One step under power. `throttle` and `steer` are -1..1. `surge` scales the engine for
 * this instant (it pulses with the beat). `extraDrag` settles the boat while fishing.
 * `gear` is the boost gear (0 = none, up to boat.boostLevels; see lake/boost.ts): it only
 * does anything going forward. `collide` is the lake's shore and rocks unless another
 * world passes its own. Returns true if it bumped into something.
 */
export function driveBoat(b: Boat, throttle: number, steer: number, dt: number, surge = 1, extraDrag = 0, gear = 0, coast: number = B.coast, collide: Collide = (p, r) => place.collide(p, r)): boolean {
  const g = throttle > 0 ? Math.max(0, Math.min(1, gear / B.boostLevels)) : 0;
  b.boosting = g > 0;
  const before = b.speed;
  const push = throttle >= 0 ? B.accel * throttle * (1 + (B.boostAccel - 1) * g) : B.reverse * throttle;
  b.speed += push * (b.boosting ? 1 : surge) * dt;
  b.speed *= Math.exp(-(B.drag + extraDrag) * dt);
  const top = topSpeed(gear, throttle);
  // Coming off the boost it eases back to cruising speed instead of stopping dead.
  // The engine cannot push it past the top speed; anything above that is only left over.
  if (b.speed > top) b.speed = Math.max(top, Math.min(b.speed, before - (before - top) * Math.min(1, coast * dt)));
  b.speed = Math.max(-B.maxSpeed * 0.4, Math.min(B.boostSpeed, b.speed));
  // A boat steers with water moving past it: it turns best at speed, and backwards in reverse.
  const k = Math.min(1, Math.abs(b.speed) / (B.maxSpeed * 0.5));
  const rate = B.turnAtRest + (B.turn - B.turnAtRest) * k;
  b.heading += steer * rate * dt * (b.speed < -1 ? -1 : 1) * (Math.abs(b.speed) < 2 && throttle === 0 ? 0.5 : 1);
  const f = forward(b);
  const next = { x: b.pos.x + f.x * b.speed * dt, y: b.pos.y + f.y * b.speed * dt };
  const res = collide(next, B.radius);
  b.pos = res.pos;
  b.vel = { x: f.x * b.speed, y: f.y * b.speed };
  if (res.hit) {
    // Only the part of the speed going into the obstacle is lost.
    const into = -(f.x * res.n.x + f.y * res.n.y);
    const hard = into > 0.3 && Math.abs(b.speed) > 25;
    if (into > 0) b.speed *= 1 - 0.8 * Math.min(1, into);
    return hard;
  }
  return false;
}

/** A tug toward a point: adds `amount` of speed in that direction. */
export function tug(b: Boat, toward: P, amount: number): void {
  const dx = toward.x - b.pos.x;
  const dy = toward.y - b.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.001) return;
  b.vel.x += (dx / d) * amount;
  b.vel.y += (dy / d) * amount;
}

/** A tug in a direction (it need not be a unit vector; only its direction is used). */
export function tugDir(b: Boat, dir: P, amount: number): void {
  const d = Math.hypot(dir.x, dir.y);
  if (d < 0.001) return;
  b.vel.x += (dir.x / d) * amount;
  b.vel.y += (dir.y / d) * amount;
}

/**
 * One step under tow. The boat keeps whatever velocity the tugs gave it, slowing between
 * them, and the bow swings toward `face` (the fish). Returns true if it bounced off
 * something hard enough to notice.
 */
export function towBoat(b: Boat, face: P | null, dt: number): boolean {
  const k = Math.exp(-T.damp * dt);
  b.vel.x *= k;
  b.vel.y *= k;
  const next = { x: b.pos.x + b.vel.x * dt, y: b.pos.y + b.vel.y * dt };
  const res = place.collide(next, B.radius);
  b.pos = res.pos;
  let bonk = false;
  if (res.hit) {
    const into = b.vel.x * res.n.x + b.vel.y * res.n.y;
    if (into < 0) {
      bonk = -into > 30;
      b.vel.x -= (1 + T.bounce) * into * res.n.x;
      b.vel.y -= (1 + T.bounce) * into * res.n.y;
    }
  }
  if (face) {
    let d = Math.atan2(face.y - b.pos.y, face.x - b.pos.x) - b.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    b.heading += d * Math.min(1, T.turn * dt);
  }
  const f = forward(b);
  b.speed = b.vel.x * f.x + b.vel.y * f.y;
  return bonk;
}

/**
 * One step in the air: straight on at the speed it took off with, no steering, no
 * engine. Anything lower than `height` goes by underneath. Returns true if it hit
 * something tall enough to stop it (the shore, an island, a tall rock).
 */
export function flyBoat(b: Boat, dt: number, height: number): boolean {
  const f = forward(b);
  const next = { x: b.pos.x + f.x * b.speed * dt, y: b.pos.y + f.y * b.speed * dt };
  const res = place.collide(next, B.radius, height);
  b.pos = res.pos;
  b.vel = { x: f.x * b.speed, y: f.y * b.speed };
  if (res.hit) {
    b.speed *= 0.4;
    return true;
  }
  return false;
}
