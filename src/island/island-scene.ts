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
import { beatAt, beatTime } from '../core/clock';
import { COLORS } from '../core/colors';
import { frame, rect, text, textC, textR, type Ctx } from '../core/draw';
import { fx } from '../core/fx';
import type { P } from '../core/geom';
import { input, type Press } from '../core/input';
import { music } from '../core/music';
import { save } from '../core/save';
import type { Params, Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { islandPushOut, onWater, placeNear, SIZE, SQUARE, startPoint, surfaceAt } from '../data/island';
import { driveBoat, forward, makeBoat, shove, topSpeed, type Boat, type Collide } from '../lake/boat';
import { SlingBoost, TripleBoost, type BoostMode } from '../lake/boost';
import { tripleNotes } from '../lake/voice';
import { beatPulse } from '../river/flow';
import { TUNING, type Judgement } from '../tuning';
import { IslandWorld, mapPicture } from './island-world';

const T = TUNING.island;
const B = TUNING.boat;
const SCALE_KEY = 'pond.island.scale'; // remembers the world size in this browser
const PACE_KEY = 'pond.island.pace'; // and the boat speed
const JCOLOR: Record<Judgement, string> = { perfect: COLORS.perfect, good: COLORS.good, miss: COLORS.miss };
const shake = (amp: number, dur?: number): void => fx.shake(Math.round(amp * TUNING.juice.amount), dur);
const SAY: Record<BoostMode, string> = {
  triple: 'BOOST: TRIPLE. Hold W, tap SHIFT on three beats in a row, rest one, go again.',
  sling: 'BOOST: SLING. Hold W, hold SHIFT to wind up, let go on a beat.',
};

export class IslandScene implements Scene {
  name = 'island';
  controls = ['W / S  throttle, reverse', 'A / D  steer', 'SHIFT  boost, on the beat', 'B  switch boost (triple / sling)', '- / =  world smaller / bigger', ', / .  boat slower / faster', 'R  back to the start'];
  private world: IslandWorld | null = null;
  private map: HTMLCanvasElement | null = null;
  private boat: Boat = makeBoat({ x: 0, y: 0 }, 0); // in boat space
  private scale: number = T.worldScale;
  private pace: number = T.boatSpeed; // boat speed: how many times its normal distance it covers
  private paceFlash = 0;
  private y = 0; // the boat's height, in boat space
  private fall = 0; // how fast it is dropping down a waterfall
  private cam = new THREE.Vector3();
  private look = new THREE.Vector3();
  private camHeading = 0;
  private lastHalf = -1;
  private place: string | null = null;
  private bumped = 0;
  private flash = 0; // seconds left showing the world size big
  // The boost, the same two kinds as on the lake (lake/boost.ts), played to the music.
  private triple = new TripleBoost(music.timing, 0);
  private sling = new SlingBoost(music.timing, 0);
  private boostMode: BoostMode = B.boostMode;
  private windTick = -1;
  private lastQuarter = -1;
  private hopY = 0; // the boat off the water (the boost's hops)
  private hopV = 0;
  private hint = '';
  private hintFor = 0;
  private bot = false; // ?bot=boost: holds W and plays the boost (browser tests)
  private botDone = new Set<string>();
  private botUp: { key: string; at: number }[] = [];

  /** Painted-world position of a boat-space point, and back. */
  private toWorld = (p: P): P => ({ x: p.x / this.scale, y: p.y / this.scale });
  private fromWorld = (p: P): P => ({ x: p.x * this.scale, y: p.y * this.scale });
  /** Height of the water or ground under a boat-space point, in boat space. */
  private surface = (p: P): number => surfaceAt(this.toWorld(p)) * this.scale;
  /** The island's shoreline, in boat space. */
  // The boat speed setting works here: driveBoat moves the boat at its normal speed and
  // asks where it ends up, and the step it took is stretched by `pace` first. So the boost,
  // the sounds and the feel of the throttle are all unchanged; it just covers more water.
  private collide: Collide = (p, r) => {
    const from = this.toWorld(this.boat.pos);
    const to = this.toWorld({ x: this.boat.pos.x + (p.x - this.boat.pos.x) * this.pace, y: this.boat.pos.y + (p.y - this.boat.pos.y) * this.pace });
    // In short steps, so a fast boat on a small world cannot skip through a thin dock.
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 50));
    let res = { pos: from, hit: false, n: { x: 0, y: 0 } };
    for (let i = 1; i <= n; i++) {
      const step = islandPushOut({ x: res.pos.x + (to.x - from.x) / n, y: res.pos.y + (to.y - from.y) / n }, r / this.scale);
      res = step.hit ? step : { ...step, hit: res.hit, n: res.n };
    }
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
    let v = Number(params.boatspeed);
    if (!(v > 0)) {
      try {
        v = Number(localStorage.getItem(PACE_KEY));
      } catch {
        v = 0;
      }
    }
    this.pace = v > 0 ? Math.min(5, Math.max(0.2, v)) : T.boatSpeed;
    this.world.setScale(this.scale);
    const s = startPoint();
    this.boat = makeBoat(this.fromWorld(s.pos), s.heading);
    const at = (params.at ?? '').split(',').map(Number);
    if (at.length === 2 && at.every((v) => Number.isFinite(v))) this.boat.pos = this.fromWorld({ x: (at[0] + 0.5) * SQUARE, y: (at[1] + 0.5) * SQUARE });
    this.triple = new TripleBoost(music.timing, save.offset);
    this.sling = new SlingBoost(music.timing, save.offset);
    try {
      const m = localStorage.getItem('pond.boost'); // shared with the lake
      if (m === 'triple' || m === 'sling') this.boostMode = m;
    } catch {
      // no storage: the default from tuning stands
    }
    if (params.boost === 'triple' || params.boost === 'sling') this.boostMode = params.boost;
    this.bot = params.bot === 'boost';
    input.botDriving = this.bot;
    this.botDone.clear();
    this.botUp = [];
    this.hopY = this.hopV = 0;
    this.say(SAY[this.boostMode], 5);
    this.reset(false);
  }

  exit(): void {
    music.stop();
    input.botDriving = false;
  }

  private say(s: string, secs: number): void {
    this.hint = s;
    this.hintFor = secs;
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

  /** Steps the boat speed down or up a notch (TUNING.island.boatSpeeds). */
  private repace(dir: number): void {
    const steps = T.boatSpeeds as readonly number[];
    let i = 0;
    steps.forEach((v, j) => {
      if (Math.abs(v - this.pace) < Math.abs(steps[i] - this.pace)) i = j;
    });
    this.pace = steps[Math.max(0, Math.min(steps.length - 1, i + dir))];
    this.paceFlash = 2;
    try {
      localStorage.setItem(PACE_KEY, String(this.pace));
    } catch {
      // no storage here; the speed just is not remembered
    }
  }

  update(dt: number): void {
    const t = now();
    if (!music.playing) music.start();
    this.triple.timing = music.timing;
    this.sling.timing = music.timing;
    if (this.bot) this.botStep(t);
    const events = input.drain();
    for (const p of events) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyR') this.reset(true);
      if (p.key === 'Minus' || p.key === 'NumpadSubtract' || p.key === 'BracketLeft') this.resize(-1);
      if (p.key === 'Equal' || p.key === 'NumpadAdd' || p.key === 'BracketRight') this.resize(1);
      if (p.key === 'Comma') this.repace(-1);
      if (p.key === 'Period') this.repace(1);
      if (p.key === 'KeyB') {
        this.boostMode = this.boostMode === 'triple' ? 'sling' : 'triple';
        this.triple.reset();
        this.sling.reset();
        try {
          localStorage.setItem('pond.boost', this.boostMode);
        } catch {
          // no storage: it lasts until you leave
        }
        sfx.click();
        this.say(SAY[this.boostMode], 4);
      }
    }
    this.flash = Math.max(0, this.flash - dt);
    this.paceFlash = Math.max(0, this.paceFlash - dt);
    this.hintFor = Math.max(0, this.hintFor - dt);
    const throttle = (input.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (input.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    const steer = (input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    this.playBoost(events, throttle, t);
    const beatNow = beatAt(music.timing, t, save.offset);
    const surge = beatPulse(beatNow, B.surge); // the engine pulses with the beat, as on the lake
    const coast = this.boostMode === 'triple' ? B.tripleCoast : B.slingCoast;
    if (driveBoat(this.boat, throttle, steer, dt, surge, 0, 0, coast, this.collide)) {
      this.bumped = 0.4;
      if (Math.abs(this.boat.speed) > 60) {
        sfx.stamp();
        shake(2, 0.2);
      }
    }
    this.boat.boosting = this.boat.speed > B.maxSpeed + 20;
    this.bumped = Math.max(0, this.bumped - dt);
    // The boost's hops.
    if (this.hopY > 0 || this.hopV > 0) {
      this.hopV -= 620 * dt;
      this.hopY += this.hopV * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopV = 0;
        shake(2, 0.15);
      }
    }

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

    // The motor putts on the half beat while the throttle is on, like on the lake;
    // boosting, it doubles up to sixteenths.
    const half = Math.floor(beatNow * 2);
    if (half !== this.lastHalf) {
      this.lastHalf = half;
      if (throttle !== 0) sfx.putt();
    }
    const q = Math.floor(beatNow * 4);
    if (this.boat.boosting && q % 2 === 1 && q !== this.lastQuarter) sfx.putt();
    this.lastQuarter = q;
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
    w.placeBoat(p, this.y + this.hopY, this.boat.heading, tilt);
  }

  // ------------------------------------------------------------------ the boost (as on the lake)

  /** Where the boat's head is on screen, for the words a boost puts up. */
  private headPos(): { x: number; y: number } {
    const s = this.world!.project(this.boat.pos, this.y + 34);
    return { x: Math.max(40, Math.min(W - 40, s.x - 58)), y: Math.max(30, Math.min(H - 60, s.y)) };
  }

  private playBoost(events: Press[], throttle: number, t: number): void {
    if (throttle <= 0) {
      this.triple.reset();
      this.sling.reset();
    }
    const at = this.headPos();
    const fizzle = (word: string): void => {
      sfx.tangle();
      shake(1, 0.15);
      fx.word(at.x, at.y, word, COLORS.miss, { dur: 0.5 });
    };
    for (const p of events) {
      if (p.key !== 'ShiftLeft' && p.key !== 'ShiftRight') continue;
      if (throttle <= 0) {
        if (p.type === 'down') this.say('Hold W first, then SHIFT to boost.', 2);
        continue;
      }
      if (this.boostMode === 'triple') {
        if (p.type !== 'down') continue;
        const r = this.triple.press(p.time);
        if (!r) continue;
        if (r.j === 'miss') {
          fizzle('sputter');
          continue;
        }
        shove(this.boat, this.triple.kick(r));
        // The triple spells out the chord the music is on, one note at a time, and every
        // triple in a streak starts a step higher. The boost rings the whole chord.
        const notes = tripleNotes(r.beat, r.streak);
        const when = beatTime(music.timing, r.beat);
        sfx.pluck([notes[r.step - 1]], 0.13, when);
        if (r.step === 3) {
          sfx.pluck([notes[0], notes[1], notes[2] * 2], 0.07, when);
          sfx.rush();
          const top = r.streak >= B.tripleCap;
          this.boostFx(8 + r.streak * 2, true, top ? 'MAX BOOST' : r.streak > 1 ? `BOOST x${r.streak}` : 'BOOST', top ? COLORS.perfect : JCOLOR[r.j]);
        } else {
          this.hopV = B.hop * (r.step === 1 ? 0.3 : 0.5);
          this.hopY = 0.01;
          this.boostFx(r.step * 2, false, r.step === 1 ? 'one' : 'two', JCOLOR[r.j]);
        }
      } else if (p.type === 'down') {
        this.sling.down(p.time);
        this.windTick = -1;
      } else {
        const r = this.sling.up(p.time);
        if (!r) continue;
        if (r.j === 'miss') {
          fizzle('fizzle');
          continue;
        }
        shove(this.boat, this.sling.speed(r.power, r.streak));
        this.boostFx(r.power * 3 + r.streak, r.power >= 3, r.streak > 1 ? `LAUNCH x${r.streak}` : 'LAUNCH', JCOLOR[r.j]);
      }
    }
    if (this.boostMode === 'triple' && this.triple.tick(t)) fx.word(at.x, at.y, 'lost the beat', COLORS.dim, { dur: 0.5 });
    // Winding up: a click on every beat held.
    if (this.sling.charging) {
      const held = this.sling.held(t);
      if (Math.floor(held) !== this.windTick) {
        this.windTick = Math.floor(held);
        sfx.ratchet(held / B.slingMax);
        shake(1, 0.08);
      }
    }
  }

  /** Everything a boost surge sets off. `n` is how big it is. */
  private boostFx(n: number, big: boolean, label: string, color: string): void {
    const size = Math.min(12, n);
    if (this.boostMode === 'sling') sfx.pump(n % 8);
    shake(1 + size * 0.2 + (big ? 2 : 0), 0.15);
    const at = this.headPos();
    // spray off the stern, drawn on the screen (the island has no 3D splashes yet)
    const stern = this.world!.project(this.boat.pos, this.y + 4);
    fx.burst(stern.x, stern.y + 6, 8 + size * 2, '#e4f1f5', { speed: 60 + size * 8, up: 50, life: 0.5 });
    if (big) {
      this.hopV = B.hop;
      this.hopY = 0.01;
    }
    fx.word(at.x, at.y - 6, label, color, { big, dur: big ? 0.7 : 0.4 });
  }

  /** A scripted player for the browser tests: holds W and plays the boost on the beat. */
  private botStep(t: number): void {
    const off = save.offset;
    for (const r of this.botUp.filter((r) => t >= r.at)) input.release(r.key, t);
    this.botUp = this.botUp.filter((r) => t < r.at);
    if (!input.isDown('KeyW')) input.press('KeyW', t);
    // The latest beat that has arrived. Presses carry that beat's exact time, so a slow
    // frame (this world is a lot to draw) still plays it on the beat, as a key press would.
    const beat = Math.floor(beatAt(music.timing, t + 0.004, off));
    const due = beatTime(music.timing, beat) + off;
    if (t - due > 0.4 || this.botDone.has('b' + beat)) return;
    this.botDone.add('b' + beat);
    if (this.boostMode === 'triple') {
      // three beats on, one off, round and round
      if (beat % 4 !== 0) {
        input.press('ShiftLeft', due);
        this.botUp.push({ key: 'ShiftLeft', at: t + 0.05 });
      }
    } else if (beat % 2 === 0) {
      // wind up for two beats and let go on the beat
      if (input.isDown('ShiftLeft')) input.release('ShiftLeft', due);
      input.press('ShiftLeft', due + 0.02);
    }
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
    const pace = `boat speed x${this.pace}`;
    textR(c, this.paceFlash > 0 ? `${pace}   , slower   . faster` : pace, 474, 28, this.paceFlash > 0 ? COLORS.accent : COLORS.dim);
    const streak = this.boostMode === 'triple' ? this.triple.streak : this.sling.streak;
    textR(c, `boost: ${this.boostMode}${streak > 1 ? '  x' + streak : ''}   B switches`, 474, 38, COLORS.dim);
    if (this.hintFor > 0) textC(c, this.hint, (W + T.mapSize + 12) / 2, H - 22, COLORS.text); // centred beside the corner map
    fx.draw(c);
  }

  view(): { scene: THREE.Scene; camera: THREE.Camera } | null {
    return this.world ? { scene: this.world.scene, camera: this.world.camera } : null;
  }

  /** For the browser tests. Positions and heights are in painted-world units. */
  debug(): { x: number; y: number; height: number; speed: number; onWater: boolean; place: string | null; scale: number; pace: number; boost: BoostMode; triples: number; streak: number } {
    const at = this.toWorld(this.boat.pos);
    return { x: at.x, y: at.y, height: this.y / this.scale, speed: this.boat.speed, onWater: onWater(at), place: this.place, scale: this.scale, pace: this.pace, boost: this.boostMode, triples: this.triple.streak, streak: this.sling.streak };
  }
}
