// ?scene=island: the painted island to drive around. No fish yet, no fishing: just the
// boat, the world, a corner map and the name of the place you are in.
//
// Water you can drive on is any water square of the map; everything else is solid. For
// now the boat can ride UP waterfalls as well as down them, so the whole map can be
// explored. (Later a waterfall climb can be its own little challenge.)
//
// World size: - and = shrink and grow the world around the boat (TUNING.island.worldScales).
// The boat, its speed and the camera stay the same and the world changes size, which is
// the same as making the boat bigger and faster. To do that the boat lives in "boat
// space", which is the painted world times the scale; the map helpers work in painted
// world units, so positions are divided by the scale on the way in.
//
// Open somewhere else with ?scene=island&at=244,106 (a square on the map, x then y), and
// at another size with &scale=0.5.

import * as THREE from 'three';
import { now, sfx } from '../core/audio';
import { beatAt } from '../core/clock';
import { COLORS } from '../core/colors';
import { frame, rect, text, textR, type Ctx } from '../core/draw';
import type { P } from '../core/geom';
import { input } from '../core/input';
import { music } from '../core/music';
import type { Params, Scene } from '../core/scenes';
import { H } from '../core/screen';
import { islandPushOut, onWater, placeNear, SIZE, SQUARE, startPoint, surfaceAt } from '../data/island';
import { driveBoat, forward, makeBoat, topSpeed, type Boat, type Collide } from '../lake/boat';
import { TUNING } from '../tuning';
import { IslandWorld, mapPicture } from './island-world';

const T = TUNING.island;
const B = TUNING.boat;
const SCALE_KEY = 'pond.island.scale'; // remembers the world size in this browser

export class IslandScene implements Scene {
  name = 'island';
  controls = ['W / S  throttle, reverse', 'A / D  steer', 'SHIFT  hold to go faster', '- / =  world smaller / bigger', 'R  back to the start'];
  private world: IslandWorld | null = null;
  private map: HTMLCanvasElement | null = null;
  private boat: Boat = makeBoat({ x: 0, y: 0 }, 0); // in boat space
  private scale: number = T.worldScale;
  private y = 0; // the boat's height, in boat space
  private fall = 0; // how fast it is dropping down a waterfall
  private cam = new THREE.Vector3();
  private look = new THREE.Vector3();
  private camHeading = 0;
  private lastHalf = -1;
  private place: string | null = null;
  private bumped = 0;
  private flash = 0; // seconds left showing the world size big

  /** Painted-world position of a boat-space point, and back. */
  private toWorld = (p: P): P => ({ x: p.x / this.scale, y: p.y / this.scale });
  private fromWorld = (p: P): P => ({ x: p.x * this.scale, y: p.y * this.scale });
  /** Height of the water or ground under a boat-space point, in boat space. */
  private surface = (p: P): number => surfaceAt(this.toWorld(p)) * this.scale;
  /** The island's shoreline, in boat space. */
  private collide: Collide = (p, r) => {
    const res = islandPushOut(this.toWorld(p), r / this.scale);
    return { pos: this.fromWorld(res.pos), hit: res.hit, n: res.n };
  };

  enter(params: Params): void {
    this.world ??= new IslandWorld();
    this.map ??= mapPicture();
    let k = Number(params.scale);
    if (!(k > 0)) {
      try {
        k = Number(localStorage.getItem(SCALE_KEY));
      } catch {
        k = 0;
      }
    }
    this.scale = k > 0 ? Math.min(4, Math.max(0.1, k)) : T.worldScale;
    this.world.setScale(this.scale);
    const s = startPoint();
    this.boat = makeBoat(this.fromWorld(s.pos), s.heading);
    const at = (params.at ?? '').split(',').map(Number);
    if (at.length === 2 && at.every((v) => Number.isFinite(v))) this.boat.pos = this.fromWorld({ x: (at[0] + 0.5) * SQUARE, y: (at[1] + 0.5) * SQUARE });
    this.reset(false);
  }

  /** Back to the start (R), or just settle the boat and camera where it is. */
  private reset(toStart: boolean): void {
    if (toStart) {
      const s = startPoint();
      this.boat = makeBoat(this.fromWorld(s.pos), s.heading);
    }
    this.y = this.surface(this.boat.pos);
    this.fall = 0;
    this.camHeading = this.boat.heading;
    this.placeCamera(1);
  }

  /** Steps the world size up or down a notch, keeping the boat where it is on the map. */
  private resize(dir: number): void {
    const steps = T.worldScales as readonly number[];
    let i = 0; // the step nearest the current size
    steps.forEach((v, j) => {
      if (Math.abs(v - this.scale) < Math.abs(steps[i] - this.scale)) i = j;
    });
    const next = steps[Math.max(0, Math.min(steps.length - 1, i + dir))];
    if (next === this.scale) return;
    const at = this.toWorld(this.boat.pos);
    this.scale = next;
    this.boat.pos = this.fromWorld(at);
    this.world!.setScale(next);
    this.flash = 2;
    try {
      localStorage.setItem(SCALE_KEY, String(next));
    } catch {
      // no storage here; the size just is not remembered
    }
    this.reset(false);
  }

  update(dt: number): void {
    for (const p of input.drain()) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyR') this.reset(true);
      if (p.key === 'Minus' || p.key === 'NumpadSubtract' || p.key === 'BracketLeft') this.resize(-1);
      if (p.key === 'Equal' || p.key === 'NumpadAdd' || p.key === 'BracketRight') this.resize(1);
    }
    this.flash = Math.max(0, this.flash - dt);
    const throttle = (input.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (input.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    const steer = (input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    // SHIFT: a boost gear that makes the top speed `turbo` times cruising.
    const turbo = input.isDown('ShiftLeft', 'ShiftRight') && throttle > 0;
    const gear = turbo ? Math.min(B.boostLevels, (B.boostLevels * B.maxSpeed * (T.turbo - 1)) / (B.boostSpeed - B.maxSpeed)) : 0;
    if (driveBoat(this.boat, throttle, steer, dt, 1, 0, gear, B.coast, this.collide)) this.bumped = 0.4;
    this.bumped = Math.max(0, this.bumped - dt);

    // Riding the water: up a waterfall at a climb, down one under gravity.
    const target = this.surface(this.boat.pos);
    if (target >= this.y) {
      this.y = Math.min(target, this.y + T.climb * dt);
      this.fall = 0;
    } else {
      this.fall += T.gravity * dt;
      this.y = Math.max(target, this.y - this.fall * dt);
      if (this.y === target) this.fall = 0;
    }

    // The motor putts on the half beat while the throttle is on, like on the lake.
    const half = Math.floor(beatAt(music.timing, now()) * 2);
    if (half !== this.lastHalf) {
      this.lastHalf = half;
      if (throttle !== 0) sfx.putt();
    }
    this.place = placeNear(this.toWorld(this.boat.pos));
    this.placeCamera(dt);
  }

  private placeCamera(dt: number): void {
    const w = this.world!;
    // The camera swings round behind the boat a little behind its turns.
    let d = this.boat.heading - this.camHeading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.camHeading += d * Math.min(1, dt * 4);
    const f = { x: Math.cos(this.camHeading), y: Math.sin(this.camHeading) };
    const p = this.boat.pos;
    const want = new THREE.Vector3(p.x - f.x * T.camBack, this.y + T.camUp, p.y - f.y * T.camBack);
    // never under the ground behind the boat
    want.y = Math.max(want.y, this.surface({ x: want.x, y: want.z }) + 40);
    const k = Math.min(1, dt * 8);
    this.cam.lerp(want, k);
    if (dt >= 1) this.cam.copy(want);
    this.look.set(p.x + f.x * T.camAhead, this.y + 20, p.y + f.y * T.camAhead);
    const fast = Math.max(0, (this.boat.speed - B.maxSpeed) / (topSpeed(B.boostLevels) - B.maxSpeed));
    w.aim(this.cam, this.look, TUNING.camera.fov + TUNING.camera.boostFov * Math.min(1, fast));
    const tilt = this.fall > 0 ? -0.25 : 0; // nose down going over a falls
    w.placeBoat(p, this.y, this.boat.heading, tilt);
  }

  draw(c: Ctx): void {
    // The corner map, with the boat on it.
    const m = T.mapSize;
    const x0 = 6;
    const y0 = H - m - 6;
    rect(c, x0 - 1, y0 - 1, m + 2, m + 2, COLORS.panelEdge);
    c.imageSmoothingEnabled = false;
    if (this.map) c.drawImage(this.map, x0, y0, m, m);
    const at = this.toWorld(this.boat.pos);
    const bx = x0 + (at.x / (SIZE * SQUARE)) * m;
    const by = y0 + (at.y / (SIZE * SQUARE)) * m;
    const f = forward(this.boat);
    rect(c, Math.round(bx + f.x * 3) - 1, Math.round(by + f.y * 3) - 1, 2, 2, COLORS.text);
    frame(c, Math.round(bx) - 2, Math.round(by) - 2, 5, 5, COLORS.miss);

    if (this.place) text(c, this.place, 8, 8, COLORS.accent);
    const gx = Math.floor(at.x / SQUARE);
    const gy = Math.floor(at.y / SQUARE);
    textR(c, `square ${gx},${gy}  height ${Math.round(this.y / this.scale / T.heightStep)}`, 474, 8, COLORS.dim);
    const size = `world size x${this.scale}`;
    textR(c, this.flash > 0 ? `${size}   - smaller   = bigger` : size, 474, 18, this.flash > 0 ? COLORS.accent : COLORS.dim);
    if (this.bumped > 0) text(c, 'bump', 8, 20, COLORS.dim);
  }

  view(): { scene: THREE.Scene; camera: THREE.Camera } | null {
    return this.world ? { scene: this.world.scene, camera: this.world.camera } : null;
  }

  /** For the browser tests. Positions and heights are in painted-world units. */
  debug(): { x: number; y: number; height: number; speed: number; onWater: boolean; place: string | null; scale: number } {
    const at = this.toWorld(this.boat.pos);
    return { x: at.x, y: at.y, height: this.y / this.scale, speed: this.boat.speed, onWater: onWater(at), place: this.place, scale: this.scale };
  }
}
