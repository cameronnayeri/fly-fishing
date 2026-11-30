// The boat. Pure: no DOM, no clock of its own.
//
// It moves two ways. Under power (driveBoat) it has a speed along its heading. Under tow
// in a fight (towBoat) it has a velocity that tugs add to, and its bow swings round to
// whatever is pulling it. Either way it cannot leave the water or pass through a rock.

import { TUNING } from '../tuning';
import type { P } from '../core/geom';
import { pushOut } from '../data/lake';

export interface Boat {
  pos: P;
  heading: number; // radians; forward is (cos, sin)
  speed: number; // along the heading, under power
  vel: P; // under tow
  fuel: number; // 0..1: the boost tank
  boosting: boolean;
  spent: boolean; // ran dry: no boost until the tank has some back in it
}

const B = TUNING.boat;
const T = TUNING.tow;

export const makeBoat = (pos: P, heading: number): Boat => ({ pos: { ...pos }, heading, speed: 0, vel: { x: 0, y: 0 }, fuel: 1, boosting: false, spent: false });
export const forward = (b: Boat): P => ({ x: Math.cos(b.heading), y: Math.sin(b.heading) });

/**
 * One step under power. `throttle` and `steer` are -1..1. `surge` scales the engine for
 * this instant (it pulses with the beat). `extraDrag` settles the boat while fishing.
 * `wantBoost` is the boost button: it only does anything going forward with boost in
 * the tank. Returns true if it bumped into something.
 */
export function driveBoat(b: Boat, throttle: number, steer: number, dt: number, surge = 1, extraDrag = 0, wantBoost = false): boolean {
  if (b.spent && b.fuel >= B.boostRestart) b.spent = false;
  b.boosting = wantBoost && throttle > 0 && b.fuel > 0 && !b.spent;
  if (b.boosting) {
    b.fuel = Math.max(0, b.fuel - dt / B.boostSeconds);
    if (b.fuel === 0) b.spent = true;
  } else b.fuel = Math.min(1, b.fuel + dt / B.boostRefill);
  const before = b.speed;
  const push = throttle >= 0 ? B.accel * throttle * (b.boosting ? B.boostAccel : 1) : B.reverse * throttle;
  b.speed += push * (b.boosting ? 1 : surge) * dt;
  b.speed *= Math.exp(-(B.drag + extraDrag) * dt);
  const top = b.boosting ? B.boostSpeed : B.maxSpeed;
  // Coming off the boost it eases back to cruising speed instead of stopping dead.
  // The engine cannot push it past the top speed; anything above that is only left over.
  if (b.speed > top) b.speed = Math.max(top, Math.min(b.speed, before - (before - top) * Math.min(1, 2.5 * dt)));
  b.speed = Math.max(-B.maxSpeed * 0.4, Math.min(B.boostSpeed, b.speed));
  // A boat steers with water moving past it: it turns best at speed, and backwards in reverse.
  const k = Math.min(1, Math.abs(b.speed) / (B.maxSpeed * 0.5));
  const rate = B.turnAtRest + (B.turn - B.turnAtRest) * k;
  b.heading += steer * rate * dt * (b.speed < -1 ? -1 : 1) * (Math.abs(b.speed) < 2 && throttle === 0 ? 0.5 : 1);
  const f = forward(b);
  const next = { x: b.pos.x + f.x * b.speed * dt, y: b.pos.y + f.y * b.speed * dt };
  const res = pushOut(next, B.radius);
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
  const res = pushOut(next, B.radius);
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
