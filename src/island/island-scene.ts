// ?scene=island: Crescent Mountain to drive around. No fish yet, no fishing: just the
// boat, the world, a corner map and the name of the place you are in.
//
// The boat floats on any water it can reach: lakes, rivers, the sea, under cave roofs and
// arches (if there is room), and on the lake on top of the floating island. It climbs any
// waterfall it drives into (free for now) and drops off any ledge. Ramps and the frog
// geyser throw it through the air to where they aim.
//
// World size: - and = shrink and grow the world around the boat (TUNING.island.worldScales).
// The boat, its speed and the camera stay the same and the world changes size, which is
// the same as making the boat bigger and faster. To do that the boat lives in "boat
// space", which is the built world times the scale; the map helpers work in world units,
// so positions and heights are divided by the scale on the way in.
//
// Open somewhere else with ?scene=island&at=244,106 (a square on the map, x then y),
// facing a direction with &face=90 (degrees, 0 = east, 90 = south), at another size with
// &scale=0.5. Keys 1 to 8 jump straight to each area.

import { juice } from '../core/juice';
import { omar } from '../core/omar';
import { AREA_STYLES } from '../core/styles';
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
import { AREA_NAMES, areaAt, BOT, deckAt, HGT, landmarkNear, MARKS, pushOut, SIZE, solidAt, SQUARE, startPoint, STEP, STEP_UP, TOP } from '../data/island';
import { driveBoat, forward, makeBoat, shove, topSpeed, type Boat, type Collide } from '../lake/boat';
import { SlingBoost, TripleBoost, type BoostMode } from '../lake/boost';
import { tripleNotes } from '../lake/voice';
import { beatPulse } from '../river/flow';
import { TUNING, type Judgement } from '../tuning';
import { AREAS, IslandWorld, mapPicture } from './island-world';
import { KEEPER } from '../data/keeper';

const T = TUNING.island;
const B = TUNING.boat;
// Remembered in this browser. (New names: x1 on Crescent Mountain is what x0.25 was on the first island.)
const SCALE_KEY = 'pond.island3.scale'; // (new names in December so the new defaults show)
const PACE_KEY = 'pond.island3.pace';
const FX_KEY = 'pond.island2.fx'; // effects on or off
const PIXEL_KEY = 'pond.island2.pixel'; // pixel size with effects on
const C = TUNING.islandCam;
const remember = (key: string, v: string): void => {
  try {
    localStorage.setItem(key, v);
  } catch {
    // no storage here; it is just not remembered
  }
};
const recall = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
// The time of day, when the fishing runs it: what the sky and fog lean toward at dusk and at night.
const DUSK = { sky: new THREE.Color('#e9a77c'), fog: new THREE.Color('#d9a088') };
const NIGHT = { sky: new THREE.Color('#0d1226'), fog: new THREE.Color('#141a2c') };
const JCOLOR: Record<Judgement, string> = { perfect: COLORS.perfect, good: COLORS.good, miss: COLORS.miss };
const shake = (amp: number, dur?: number): void => fx.shake(Math.round(amp * TUNING.juice.amount), dur);
const SAY: Record<BoostMode, string> = {
  triple: 'BOOST: TRIPLE. Hold W, tap SHIFT on three beats in a row, rest one, go again.',
  sling: 'BOOST: SLING. Hold W, hold SHIFT to wind up, let go on a beat.',
};

export class IslandScene implements Scene {
  name = 'island';
  controls = ['W / S  throttle, reverse', 'A / D  steer', 'SHIFT  boost, on the beat', 'B  switch boost (triple / sling)', 'Drive into a waterfall to climb it', '- / =  world smaller / bigger', ', / .  boat slower / faster', '1 to 8  jump to an area', 'V  high view (look around the world)', 'G  effects on / off (shadows, glow, pixels)', 'P  pixel size (with effects on)', 'Camera: drag the mouse, or Q / E', 'Mouse wheel or [ ]  camera closer / further', 'C  camera back to normal', 'R  back to the start'];
  private world: IslandWorld | null = null;
  // When the fishing runs on the island (lake-scene.ts with an island), this scene does the
  // driving, the world and the camera, and the fishing scene does the rest.
  embedded = false;
  dragKeys = ['Mouse0', 'Mouse2']; // the buttons that swing the camera (just the right one while fishing, since left casts)
  onSay: ((s: string, secs: number) => void) | null = null;
  private night = 0; // the time of day, set by the fishing: 0 day, 1 night
  private glow = 0; // and the warm light of dusk and dawn, 0 to 1
  private fov: number = TUNING.camera.fov;
  /** 0..1: while fishing the camera looks down at the water near the boat instead of up at the scenery. */
  lookDown = 0;
  /** True while a fight or a cast is under way: the music's tempo and arrangement stay put. */
  holdMusic = false;
  /** Times the boat's speed from motor upgrades (the keeper's and his shelf's). */
  paceBonus = 1;
  /** Fish near the boat, in squares, shown on the corner map (the keeper's list of places). */
  finder: P[] = [];
  private map: HTMLCanvasElement | null = null;
  private boat: Boat = makeBoat({ x: 0, y: 0 }, 0); // in boat space
  private scale: number = T.worldScale;
  private pace: number = T.boatSpeed; // boat speed: how many times its normal distance it covers
  private paceFlash = 0;
  private y = 0; // the boat's height, in boat space
  private vy = 0; // how fast it is going up (or, below zero, falling)
  // Thrown by a ramp or the geyser: a set arc from where it took off to where it lands.
  private flight: { from: P; to: P; y0: number; y1: number; apex: number; time: number; age: number; kind: string } | null = null;
  private face = -Infinity; // the top of a waterfall the boat is pressing against this frame (world units)
  private climbing = false;
  private area = 1;
  private landmark: string | null = null;
  private flights = 0; // for the tests
  private high = false; // V: a view from high above, to see the whole world
  private fx = true; // G: shadows, sky, moving water, glow
  private fxFlash = 0;
  private fxShown = true; // what the world is actually showing (G and the calm switch together)
  private pixel = TUNING.islandFx.pixelSize as number; // P: screen pixels per world pixel, with effects on
  // Camera controls (drag, Q/E, wheel, [ ], C resets), on top of the usual follow camera.
  private camYaw = 0; // radians round the boat from straight behind
  private camTiltBy = 0; // radians higher (or lower) than usual
  private camZoom = 1; // times the usual distance
  private dragFrom: { x: number; y: number } | null = null;
  private camFlash = 0;
  private pitch = 0; // how far the camera tips up toward something big ahead (radians)
  private look3 = { sky: new THREE.Color(AREAS[1].sky), fog: new THREE.Color(AREAS[1].fog), near: AREAS[1].near, far: AREAS[1].far, light: AREAS[1].light };
  private cam = new THREE.Vector3();
  private look = new THREE.Vector3();
  private camHeading = 0;
  private lastHalf = -1;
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
  /** The boat's height in world units. */
  private yw = (): number => this.y / this.scale;
  /** Can the boat, at its height, be in this square? A higher waterfall it cannot reach yet
   *  is a wall, and it remembers the top of it, so driving into it climbs. */
  private blocked = (gx: number, gy: number): boolean => {
    const d = deckAt(gx, gy, this.yw());
    if (d === null) return true;
    if (d > this.yw() + STEP_UP) {
      this.face = Math.max(this.face, d);
      return true;
    }
    return false;
  };
  /** The island's shores, in boat space. */
  // The boat speed setting works here: driveBoat moves the boat at its normal speed and
  // asks where it ends up, and the step it took is stretched by `pace` first. So the boost,
  // the sounds and the feel of the throttle are all unchanged; it just covers more water.
  private collide: Collide = (p, r) => {
    const from = this.toWorld(this.boat.pos);
    const k = this.paceNow();
    const to = this.toWorld({ x: this.boat.pos.x + (p.x - this.boat.pos.x) * k, y: this.boat.pos.y + (p.y - this.boat.pos.y) * k });
    // In short steps, so a fast boat on a small world cannot skip through a thin dock.
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 50));
    let res = { pos: from, hit: false, n: { x: 0, y: 0 } };
    for (let i = 1; i <= n; i++) {
      const step = pushOut({ x: res.pos.x + (to.x - from.x) / n, y: res.pos.y + (to.y - from.y) / n }, r / this.scale, this.blocked);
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
    this.pace = v > 0 ? Math.min(16, Math.max(0.2, v)) : T.boatSpeed;
    this.world.setScale(this.scale);
    const s = startPoint();
    this.boat = makeBoat(this.fromWorld(s.pos), s.heading);
    const at = (params.at ?? '').split(',').map(Number);
    if (at.length === 2 && at.every((v) => Number.isFinite(v))) this.boat.pos = this.fromWorld({ x: (at[0] + 0.5) * SQUARE, y: (at[1] + 0.5) * SQUARE });
    if (Number.isFinite(Number(params.face)) && params.face !== undefined) this.boat.heading = (Number(params.face) * Math.PI) / 180;
    this.high = params.view === 'high';
    let fx: string | null = params.fx ?? null;
    if (fx === null) {
      try {
        fx = localStorage.getItem(FX_KEY);
      } catch {
        fx = null;
      }
    }
    this.fx = fx !== '0';
    this.fxShown = this.fx && juice.on;
    this.world.setEffects(this.fxShown);
    const px = Number(params.pixel ?? recall(PIXEL_KEY));
    if ((TUNING.islandFx.pixelSizes as readonly number[]).includes(px)) this.pixel = px;
    this.world.setPixel(this.pixel);
    this.flights = 0;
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
    this.night = this.glow = 0;
    this.world.boat.visible = !this.embedded; // the fishing has its own boat, with the angler in it
    if (!this.embedded) this.say(SAY[this.boostMode], 5);
    this.reset(false);
  }

  exit(): void {
    music.stop();
    music.setStyle('lake');
    music.setBaseTempo(TUNING.music.bpm);
    this.world?.leave();
    input.botDriving = false;
  }

  private say(s: string, secs: number): void {
    if (this.onSay) return this.onSay(s, secs);
    this.hint = s;
    this.hintFor = secs;
  }

  /** Back to the start (R), or just settle the boat and camera where it is. */
  private reset(toStart: boolean): void {
    if (toStart) {
      const s = startPoint();
      this.boat = makeBoat(this.fromWorld(s.pos), s.heading);
    }
    this.y = this.settle(this.toWorld(this.boat.pos)) * this.scale;
    this.vy = 0;
    this.flight = null;
    this.climbing = false;
    this.camHeading = this.boat.heading;
    this.placeCamera(1);
  }

  /** The water a boat dropped at this world point would sit on (the top deck if there is one). */
  private settle(p: P): number {
    const gx = Math.floor(p.x / SQUARE), gy = Math.floor(p.y / SQUARE);
    return deckAt(gx, gy, 1e9) ?? deckAt(gx, gy, 0) ?? 0;
  }

  /** Keys 1 to 8: straight to an area, on the nearest water to its middle. */
  private jumpTo(area: number): void {
    const m = MARKS.find((k) => k.type === 'area' && k.area === area);
    if (!m) return;
    for (let r = 0; r < 60; r++) {
      for (let a = 0; a < 24; a++) {
        const gx = Math.round(m.x + Math.cos((a / 24) * Math.PI * 2) * r), gy = Math.round(m.y + Math.sin((a / 24) * Math.PI * 2) * r);
        const d = deckAt(gx, gy, 1e9) ?? deckAt(gx, gy, 0);
        if (d === null) continue;
        // not right beside the summit ramp (the camera would end up inside it)
        if (MARKS.some((k) => k.type === 'ramp' && Math.hypot(k.x - gx, k.y - gy) < 10)) continue;
        this.boat = makeBoat(this.fromWorld({ x: (gx + 0.5) * SQUARE, y: (gy + 0.5) * SQUARE }), this.boat.heading);
        this.reset(false);
        this.say(AREA_NAMES[area], 2);
        return;
      }
    }
  }

  /** Throws the boat through the air so it comes down at `target` (world units, on its water). */
  private launchTo(target: P, from: string): void {
    const tz = this.settle(target) * this.scale;
    const tp = this.fromWorld(target);
    const dx = tp.x - this.boat.pos.x, dy = tp.y - this.boat.pos.y, d = Math.hypot(dx, dy) || 1;
    const g = T.gravity;
    // high enough to clear anything on the way; as long in the air as a real throw would be
    const apex = Math.max(this.y, tz) + 300 * this.scale + d * 0.22;
    const time = Math.sqrt((2 * (apex - this.y)) / g) + Math.sqrt((2 * (apex - tz)) / g);
    this.flight = { from: { ...this.boat.pos }, to: tp, y0: this.y, y1: tz, apex, time, age: 0, kind: from };
    this.vy = 1;
    this.boat.heading = Math.atan2(dy, dx);
    this.boat.speed = 0;
    this.flights++;
    sfx.zip();
    sfx.rush();
    shake(3, 0.3);
    const at = this.headPos();
    fx.word(at.x, at.y - 10, from === 'geyser' ? 'WHOOSH' : 'LAUNCH', COLORS.perfect, { big: true, dur: 0.9 });
  }

  /** Ramps and the geyser: anything that throws the boat. */
  private checkLaunchers(): void {
    if (this.flight) return;
    const p = this.toWorld(this.boat.pos);
    for (const m of MARKS) {
      if (m.type === 'ramp' && m.target) {
        const rx = m.x * SQUARE, ry = m.y * SQUARE, dx = m.dx ?? 1, dy = m.dy ?? 0;
        const along = (p.x - rx) * dx + (p.y - ry) * dy;
        const across = -(p.x - rx) * dy + (p.y - ry) * dx;
        const facing = Math.cos(this.boat.heading - Math.atan2(dy, dx));
        if (along >= 0 && along <= (m.len ?? 5) * SQUARE && Math.abs(across) < 45 && facing > 0.5 && this.boat.speed >= T.rampMin) {
          return this.launchTo({ x: m.target.x * SQUARE, y: m.target.y * SQUARE }, 'ramp');
        }
      }
      if (m.type === 'geyser' && m.target && Math.hypot(p.x - m.x * SQUARE, p.y - m.y * SQUARE) < 2.2 * SQUARE) {
        return this.launchTo({ x: m.target.x * SQUARE, y: m.target.y * SQUARE }, 'geyser');
      }
    }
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
    const h = this.yw();
    this.scale = next;
    this.boat.pos = this.fromWorld(at);
    this.y = h * next;
    this.world!.setScale(next);
    this.flash = 2;
    try {
      localStorage.setItem(SCALE_KEY, String(next));
    } catch {
      // no storage here; the size just is not remembered
    }
    this.camHeading = this.boat.heading;
    this.placeCamera(1);
  }

  /** How far over its top normal speed the boost has the boat, 0 to 1. */
  private boostAmount(): number {
    return Math.max(0, Math.min(1, (this.boat.speed - B.maxSpeed) / (topSpeed(B.boostLevels) - B.maxSpeed)));
  }

  /** The boat speed setting right now: it climbs as the boost builds (x1.5 up to x2.5 at full boost). */
  private paceNow(): number {
    return this.pace * this.paceBonus * (1 + (T.boostPace - 1) * this.boostAmount());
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
    if (this.bot) this.botStep(t);
    const events = input.drain();
    this.viewKeys(events, dt);
    this.driveStep(events, dt, t);
    this.follow(dt, t);
  }

  // ------------------------------------------------------------------ the parts the fishing uses

  /** The boat (the same one the fishing moves while you fish). */
  get boatNow(): Boat {
    return this.boat;
  }
  /** The world size. */
  get size(): number {
    return this.scale;
  }
  /** The 3D world. */
  get world3d(): IslandWorld {
    return this.world!;
  }
  /** The boat's height (boat space), and how far a boost hop has it off the water. */
  get height(): number {
    return this.y;
  }
  get hop(): number {
    return this.hopY;
  }
  /** On the water: not climbing, falling or flying. */
  get floating(): boolean {
    return !this.flight && !this.climbing && this.vy === 0;
  }
  /** The water's colour by day where the boat is (the lantern shows it at night). */
  get waterColour(): string {
    return AREAS[this.area].water;
  }
  get areaNow(): number {
    return this.area;
  }
  get boost(): { triple: TripleBoost; sling: SlingBoost; mode: BoostMode } {
    return { triple: this.triple, sling: this.sling, mode: this.boostMode };
  }
  /** Where the camera is and what it looks at, in boat space. */
  camRig(): { pos: THREE.Vector3; look: THREE.Vector3; fov: number } {
    return { pos: this.cam.clone(), look: this.look.clone(), fov: this.fov };
  }
  /** The time of day, from the fishing: darkens the sky, the light and the water. */
  setDaylight(night: number, glow: number): void {
    this.night = night;
    this.glow = glow;
  }
  /** The island's shores while fishing: only the water at the boat's own height (no
   *  drifting or being towed over a ledge), and no boat-speed stretch. */
  plainCollide: Collide = (p, r) => {
    const lv = this.yw();
    const res = pushOut(this.toWorld(p), r / this.scale, (gx, gy) => {
      const d = deckAt(gx, gy, lv);
      return d === null || Math.abs(d - lv) > 0.5;
    });
    return { pos: this.fromWorld(res.pos), hit: res.hit, n: res.n };
  };
  /** Is this boat-space point open water at this height (boat space), with margin to spare? */
  waterAt(p: P, margin: number, level: number): boolean {
    const lv = level / this.scale;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const w = this.toWorld({ x: p.x + dx * margin, y: p.y + dy * margin });
      const d = deckAt(Math.floor(w.x / SQUARE), Math.floor(w.y / SQUARE), lv);
      if (d === null || Math.abs(d - lv) > 0.5) return false;
    }
    return true;
  }

  /** The browser tests' boost bot (?bot=boost), when the fishing is running the island. */
  runBot(t: number): void {
    if (this.bot) this.botStep(t);
  }

  /** The view from high above (V), on or off. */
  setHigh(on: boolean): void {
    this.high = on;
  }

  /** Which square (as a fraction) a boat-space point is over. */
  squareOf(p: P): P {
    return { x: p.x / this.scale / SQUARE, y: p.y / this.scale / SQUARE };
  }

  /** The island chart for the map screen: the picture, where you are, the lighthouse, the area names. */
  chart(): { picture: HTMLCanvasElement; size: number; boat: P; keeper: P; areas: { name: string; x: number; y: number }[] } {
    this.map ??= mapPicture();
    const name = (s: string): string => s.charAt(0) + s.slice(1).toLowerCase();
    return {
      picture: this.map,
      size: SIZE,
      boat: this.squareOf(this.boat.pos),
      keeper: { x: KEEPER.gx + 0.5, y: KEEPER.gy + 0.5 },
      areas: MARKS.filter((m) => m.type === 'area' && m.area).map((m) => ({ name: name(AREA_NAMES[m.area!]), x: m.x, y: m.y })),
    };
  }

  /** Puts the boat at a boat-space point on the water there, facing `heading` (testing). */
  placeAt(p: P, heading: number): void {
    this.boat = makeBoat(p, heading);
    this.reset(false);
  }

  /** Keys that only change the view: effects, pixels, the camera. Any time. */
  viewKeys(events: Press[], dt: number): void {
    for (const p of events) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyV') this.high = !this.high;
      if (p.key === 'KeyG') {
        this.fx = !this.fx;
        this.fxFlash = 2;
        remember(FX_KEY, this.fx ? '1' : '0');
      }
      if (p.key === 'KeyP') {
        const sizes = TUNING.islandFx.pixelSizes as readonly number[];
        this.pixel = sizes[(sizes.indexOf(this.pixel) + 1) % sizes.length];
        this.world!.setPixel(this.pixel);
        this.fxFlash = 2;
        remember(PIXEL_KEY, String(this.pixel));
      }
      if (p.key === 'BracketLeft') this.zoomBy(-1);
      if (p.key === 'BracketRight') this.zoomBy(1);
      if (p.key === 'KeyC') {
        this.camYaw = this.camTiltBy = 0;
        this.camZoom = 1;
        this.camFlash = 1.5;
      }
    }
    this.fxFlash = Math.max(0, this.fxFlash - dt);
    this.camFlash = Math.max(0, this.camFlash - dt);
    this.steerCamera(dt);
    // the calm switch (O) turns the effects off too, and back to how G left them
    const want = this.fx && juice.on;
    if (want !== this.fxShown) {
      this.fxShown = want;
      this.world!.setEffects(want);
    }
  }

  /** Driving: the dials, the area keys, the boost, the boat on the water, waterfalls, throws. */
  driveStep(events: Press[], dt: number, t: number): void {
    this.triple.timing = music.timing;
    this.sling.timing = music.timing;
    for (const p of events) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyR') this.reset(true);
      if (p.key === 'Minus' || p.key === 'NumpadSubtract') this.resize(-1);
      if (p.key === 'Equal' || p.key === 'NumpadAdd') this.resize(1);
      if (/^Digit[1-8]$/.test(p.key)) this.jumpTo(Number(p.key.slice(5)));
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
    if (!this.flight) this.playBoost(events, throttle, t);
    const beatNow = beatAt(music.timing, t, save.offset);
    if (this.flight) this.fly(dt);
    else this.drive(dt, throttle, steer, beatNow);
    this.boat.boosting = !this.flight && this.boat.speed > B.maxSpeed + 20;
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
    this.checkLaunchers();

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
  }

  /** The world's clock, which area you are in, its colours, and the camera. */
  follow(dt: number, t: number): void {
    this.world!.tick(t);
    const w = this.toWorld(this.boat.pos);
    const gx = Math.floor(w.x / SQUARE), gy = Math.floor(w.y / SQUARE);
    this.area = areaAt(gx, gy, this.yw());
    if (!this.holdMusic) {
      // Each area has its own music and tempo, faded into from the next bar line.
      const m = this.areaMusic();
      music.setStyle(m.style);
      music.setBaseTempo(m.bpm);
    }
    this.landmark = landmarkNear(w);
    this.blendLook(dt, gx, gy);
    this.placeCamera(dt);
  }

  /** On the water: the lake's driving, then up a waterfall if pressing into one, or down off a ledge. */
  private drive(dt: number, throttle: number, steer: number, beatNow: number): void {
    const surge = beatPulse(beatNow, B.surge); // the engine pulses with the beat, as on the lake
    const coast = this.boostMode === 'triple' ? B.tripleCoast : B.slingCoast;
    this.face = -Infinity;
    if (driveBoat(this.boat, throttle, steer, dt, surge, 0, 0, coast, this.collide) && this.face === -Infinity) {
      this.bumped = 0.4;
      if (Math.abs(this.boat.speed) > 60) {
        sfx.stamp();
        shake(2, 0.2);
      }
    }
    const w = this.toWorld(this.boat.pos);
    const deck = deckAt(Math.floor(w.x / SQUARE), Math.floor(w.y / SQUARE), this.yw());
    const s = this.scale;
    this.climbing = this.face > -Infinity && throttle > 0;
    if (this.climbing) {
      // riding up the face of the falls
      this.y = Math.min(this.face * s + 2, this.y + T.climb * s * dt);
      this.vy = 0;
      if (this.y >= this.face * s) {
        // at the lip: over the top and onto the water above
        const f = forward(this.boat);
        const ahead = { x: this.boat.pos.x + f.x * SQUARE * 0.9 * s, y: this.boat.pos.y + f.y * SQUARE * 0.9 * s };
        const w2 = this.toWorld(ahead);
        if (deckAt(Math.floor(w2.x / SQUARE), Math.floor(w2.y / SQUARE), this.face) === this.face) this.boat.pos = ahead;
        this.climbing = false;
        this.y = this.face * s;
        return;
      }
      if (Math.floor(this.y / (60 * s)) !== Math.floor((this.y - T.climb * s * dt) / (60 * s))) sfx.putt();
    } else if (deck !== null && this.y > deck * s + 0.5) {
      // off a ledge or down a waterfall
      this.vy -= T.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= deck * s) this.splashDown(deck * s);
    } else if (deck !== null) {
      this.y = deck * s;
      this.vy = 0;
    }
  }

  /** Thrown through the air on its arc, until it comes down on the water it was aimed at. */
  private fly(dt: number): void {
    const f = this.flight!;
    f.age += dt;
    const u = Math.min(1, f.age / f.time);
    this.boat.pos = { x: f.from.x + (f.to.x - f.from.x) * u, y: f.from.y + (f.to.y - f.from.y) * u };
    const mid = (f.y0 + f.y1) / 2;
    const y = f.y0 + (f.y1 - f.y0) * u + 4 * (f.apex - mid) * u * (1 - u);
    this.vy = (y - this.y) / Math.max(dt, 1e-3);
    this.y = y;
    if (u < 1) return;
    this.flight = null;
    this.vy = -600; // comes down hard: a big splash
    this.boat.speed = B.maxSpeed;
    this.splashDown(this.settle(this.toWorld(this.boat.pos)) * this.scale);
  }

  private splashDown(at: number): void {
    const hard = this.vy < -350;
    this.y = at;
    this.vy = 0;
    if (!hard) return;
    sfx.boom?.();
    shake(4, 0.3);
    const s = this.world!.project(this.boat.pos, this.y + 4);
    fx.burst(s.x, s.y, 30, '#f2fbff', { speed: 160, up: 120, life: 0.8 });
  }

  /** Sky, fog and light ease toward the colours of the area you are in (darker inside caves). */
  private blendLook(dt: number, gx: number, gy: number): void {
    const p = AREAS[this.area];
    const i = gy * SIZE + gx;
    const inside = gx >= 0 && gy >= 0 && gx < SIZE && gy < SIZE && TOP[i] > 0 && this.yw() < BOT[i] * STEP && this.yw() >= HGT[i] * STEP - 1;
    const want = { sky: new THREE.Color(p.sky), fog: new THREE.Color(p.fog), near: p.near, far: p.far, light: p.light };
    if (inside) {
      want.sky.lerp(new THREE.Color('#05070d'), 0.75);
      want.fog.lerp(new THREE.Color('#0a1220'), 0.6);
      want.near = Math.min(want.near, 300);
      want.far = Math.min(want.far, 3600);
      want.light = Math.min(want.light, 0.8);
    }
    const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 1.4);
    const L = this.look3;
    L.sky.lerp(want.sky, k);
    L.fog.lerp(want.fog, k);
    L.near += (want.near - L.near) * k;
    L.far += (want.far - L.far) * k;
    L.light += (want.light - L.light) * k;
    // the time of day, when the fishing is running it: dusk warms it, night darkens it
    const sky = L.sky.clone().lerp(DUSK.sky, this.glow * 0.5).lerp(NIGHT.sky, this.night * 0.92);
    const fog = L.fog.clone().lerp(DUSK.fog, this.glow * 0.4).lerp(NIGHT.fog, this.night * 0.85);
    this.world!.setLook(sky, fog, L.near * this.scale, L.far * this.scale, L.light * (1 - 0.95 * this.night));
    this.world!.setNight(this.night);
  }

  /** The music for where the boat is: the area's, with the mountain's tempo climbing with height and slow at the summit. */
  private areaMusic(): { style: string; bpm: number } {
    const m = this.ownMusic();
    if (!omar.on) return m;
    // Omar mode: the same rises and falls, much faster, all of it nightcore
    return { style: 'omar', bpm: Math.round(Math.max(T.omarMin, Math.min(T.omarMax, m.bpm * T.omarTempo)) / 2) * 2 };
  }

  private ownMusic(): { style: string; bpm: number } {
    const bpm = T.areaBpm as readonly number[];
    if (this.area !== 7) return { style: AREA_STYLES[this.area], bpm: bpm[this.area] };
    const h = this.yw() / STEP;
    if (h >= T.summitHeight) return { style: 'summit', bpm: T.summitBpm };
    const k = Math.max(0, Math.min(1, (h - 40) / (T.summitHeight - 40)));
    return { style: 'mountain', bpm: Math.round((bpm[7] + (T.mountainTopBpm - bpm[7]) * k) / 4) * 4 };
  }

  /** Notches the camera closer (-1) or further (+1). */
  private zoomBy(n: number): void {
    this.camZoom = Math.max(C.zoomMin, Math.min(C.zoomMax, this.camZoom * Math.pow(C.zoomStep, n)));
    this.camFlash = 1.5;
  }

  /** Camera controls: drag the mouse to swing round and tip, Q/E to swing, the wheel to zoom. */
  private steerCamera(dt: number): void {
    const swing = (input.isDown('KeyE') ? 1 : 0) - (input.isDown('KeyQ') ? 1 : 0);
    if (swing) {
      this.camYaw += swing * C.swingSpeed * dt;
      this.camFlash = 1.5;
    }
    const dragging = input.isDown(...this.dragKeys);
    if (dragging && this.dragFrom) {
      this.camYaw -= (input.x - this.dragFrom.x) * C.dragSwing;
      this.camTiltBy += (input.y - this.dragFrom.y) * C.dragTilt;
      if (input.x !== this.dragFrom.x || input.y !== this.dragFrom.y) this.camFlash = 1.5;
    }
    this.dragFrom = dragging ? { x: input.x, y: input.y } : null;
    this.camTiltBy = Math.max(C.tiltMin, Math.min(C.tiltMax, this.camTiltBy));
    while (this.camYaw > Math.PI) this.camYaw -= Math.PI * 2;
    while (this.camYaw < -Math.PI) this.camYaw += Math.PI * 2;
    const wheel = input.drainWheel(); // about 100 a notch on a mouse; small and many on a trackpad
    if (wheel) this.zoomBy(wheel / 100);
  }

  private placeCamera(dt: number): void {
    const w = this.world!;
    const s = this.scale;
    // The camera swings round behind the boat a little behind its turns.
    let d = this.boat.heading - this.camHeading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.camHeading += d * Math.min(1, dt * 4);
    const f = { x: Math.cos(this.camHeading + this.camYaw), y: Math.sin(this.camHeading + this.camYaw) };
    const p = this.boat.pos;
    const air = !!this.flight;
    // the usual spot behind and above, then swung, tipped and zoomed by the camera controls
    const back0 = this.high ? 5200 * s : T.camBack * (air ? 2.2 : 1);
    const up0 = this.high ? 3600 * s : T.camUp * (air ? 1.6 : 1);
    const dist = Math.hypot(back0, up0) * this.camZoom;
    const elev = Math.max(0.05, Math.min(1.45, Math.atan2(up0, back0) + this.camTiltBy));
    const back = dist * Math.cos(elev);
    const up = dist * Math.sin(elev);
    const head = new THREE.Vector3(p.x, this.y + 30, p.y);
    // Pull in where rock is between the boat and where the camera wants to be (cliffs, cave roofs).
    const clearTo = (want: THREE.Vector3): THREE.Vector3 => {
      const v = new THREE.Vector3();
      let last = head.clone();
      for (let k = 1; k <= 14; k++) {
        v.copy(head).lerp(want, k / 14);
        if (solidAt(v.x / s, v.z / s, v.y / s - 6)) return last;
        last = v.clone();
      }
      return last;
    };
    const full = new THREE.Vector3(p.x - f.x * back, this.y + up, p.y - f.y * back);
    let best = this.high ? full : clearTo(full);
    if (best.distanceTo(head) < full.distanceTo(head) * 0.6) {
      // low and close behind instead (in a cave, under an arch)
      const low = clearTo(new THREE.Vector3(p.x - f.x * back, this.y + up * 0.3, p.y - f.y * back));
      if (low.distanceTo(head) > best.distanceTo(head)) best = low;
    }
    const k = Math.min(1, dt * 8);
    this.cam.lerp(best, k);
    if (dt >= 1 || this.high || solidAt(this.cam.x / s, this.cam.z / s, this.cam.y / s - 6)) this.cam.copy(best);
    if (air) this.look.set(p.x + f.x * 60, this.y + 10, p.y + f.y * 60);
    else if (this.high) this.look.set(p.x + f.x * 1800 * s, this.y, p.y + f.y * 1800 * s);
    else {
      // Looking a little up, so the cliffs are in the picture, and further up when something
      // big is ahead (a mountain, the Sky Island) so it can be seen from below.
      const wp = this.toWorld(p);
      let ang = 0;
      for (let k = 1; k <= 14; k++) {
        const d = k * 420;
        const gx = Math.floor((wp.x + f.x * d) / SQUARE), gy = Math.floor((wp.y + f.y * d) / SQUARE);
        if (gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE) break;
        ang = Math.max(ang, Math.atan2(Math.max(TOP[gy * SIZE + gx], HGT[gy * SIZE + gx]) * STEP - this.yw(), d));
      }
      const want = Math.min(T.camTilt, ang * 0.55) * (1 - this.lookDown);
      this.pitch += (want - this.pitch) * Math.min(1, dt * 1.5);
      this.look.set(p.x + f.x * T.camAhead, this.y + T.camLift * (1 - this.lookDown) + (T.camBack + T.camAhead) * Math.tan(this.pitch), p.y + f.y * T.camAhead);
    }
    const fast = Math.max(0, (this.boat.speed - B.maxSpeed) / (topSpeed(B.boostLevels) - B.maxSpeed));
    this.fov = TUNING.camera.fov + (juice.on ? TUNING.camera.boostFov * Math.min(1, air ? 1 : fast) : 0);
    if (!this.high) {
      // However far it tips up toward the scenery, the boat stays in the lower part of the picture.
      const toBoat = new THREE.Vector3(p.x, this.y + this.hopY + 12, p.y).sub(this.cam);
      const toLook = this.look.clone().sub(this.cam);
      const flat = Math.hypot(toLook.x, toLook.z);
      const most = Math.atan2(toBoat.y, Math.hypot(toBoat.x, toBoat.z)) + T.camBoatFrame * ((this.fov * Math.PI) / 180 / 2);
      if (Math.atan2(toLook.y, flat) > most) this.look.y = this.cam.y + flat * Math.tan(most);
    }
    w.aim(this.cam, this.look, this.fov);
    const tilt = air ? Math.max(-0.5, Math.min(0.5, this.vy / 2000)) : this.vy < -50 ? -0.25 : this.climbing ? 0.45 : 0;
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
    // The corner map, with the boat on it. (Bottom right, and smaller, while fishing: the
    // fishing has the boost meter bottom left and the time of day top right.)
    const emb = this.embedded;
    const m = emb ? 72 : T.mapSize;
    const x0 = emb ? W - m - 6 : 6;
    const y0 = emb ? H - m - 30 : H - m - 6;
    const top = emb ? 34 : 0; // the lines down the right side start lower while fishing
    rect(c, x0 - 1, y0 - 1, m + 2, m + 2, COLORS.panelEdge);
    c.imageSmoothingEnabled = false;
    if (this.map) c.drawImage(this.map, x0, y0, m, m);
    const at = this.toWorld(this.boat.pos);
    const bx = x0 + (at.x / (SIZE * SQUARE)) * m;
    const by = y0 + (at.y / (SIZE * SQUARE)) * m;
    const f = forward(this.boat);
    rect(c, Math.round(bx + f.x * 3) - 1, Math.round(by + f.y * 3) - 1, 2, 2, COLORS.text);
    frame(c, Math.round(bx) - 2, Math.round(by) - 2, 5, 5, COLORS.miss);
    for (const f of this.finder) rect(c, Math.round(x0 + (f.x / SIZE) * m), Math.round(y0 + (f.y / SIZE) * m), 1, 1, COLORS.perfect);
    rect(c, Math.round(x0 + ((KEEPER.gx + 0.5) / SIZE) * m) - 1, Math.round(y0 + ((KEEPER.gy + 0.5) / SIZE) * m) - 1, 2, 2, COLORS.accent);

    text(c, AREA_NAMES[this.area], emb ? 6 : 8, emb ? 38 : 8, COLORS.accent);
    if (this.landmark) text(c, this.landmark, emb ? 6 : 8, emb ? 48 : 18, COLORS.text);
    const gx = Math.floor(at.x / SQUARE);
    const gy = Math.floor(at.y / SQUARE);
    textR(c, `square ${gx},${gy}  height ${Math.round(this.yw() / STEP)}`, 474, top + 8, COLORS.dim);
    const size = `world size x${this.scale}`;
    textR(c, this.flash > 0 ? `${size}   - smaller   = bigger` : size, 474, top + 18, this.flash > 0 ? COLORS.accent : COLORS.dim);
    const live = this.paceNow();
    const pace = `boat speed x${this.pace}${live > this.pace + 0.05 ? `  (x${live.toFixed(1)} boosting)` : ''}`;
    textR(c, this.paceFlash > 0 ? `${pace}   , slower   . faster` : pace, 474, top + 28, this.paceFlash > 0 ? COLORS.accent : COLORS.dim);
    const streak = this.boostMode === 'triple' ? this.triple.streak : this.sling.streak;
    if (!emb) textR(c, `boost: ${this.boostMode}${streak > 1 ? '  x' + streak : ''}   B switches`, 474, 38, COLORS.dim);
    textR(c, `effects ${this.fx ? 'on   pixels x' + this.pixel : 'off'}${this.fxFlash > 0 ? '   G, P switch' : ''}`, 474, top + (emb ? 38 : 48), this.fxFlash > 0 ? COLORS.accent : COLORS.dim);
    if (this.camFlash > 0 || this.camYaw || this.camTiltBy || this.camZoom !== 1) {
      textR(c, `camera moved${this.camFlash > 0 ? '   C puts it back' : ''}`, 474, top + (emb ? 48 : 58), this.camFlash > 0 ? COLORS.accent : COLORS.dim);
    }
    if (emb) return; // the fishing draws its own hints and effects
    if (this.hintFor > 0) textC(c, this.hint, (W + T.mapSize + 12) / 2, H - 22, COLORS.text); // centred beside the corner map
    fx.draw(c);
  }

  render(renderer: THREE.WebGLRenderer): boolean {
    if (!this.world) return false;
    this.world.render(renderer);
    return true;
  }

  view(): { scene: THREE.Scene; camera: THREE.Camera } | null {
    return this.world ? { scene: this.world.scene, camera: this.world.camera } : null;
  }

  /** Debugging: what the camera sees at a point on the screen (-1..1 each way). */
  pick(nx: number, ny: number): unknown {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2(nx, ny), this.world!.camera);
    const hit = r.intersectObjects(this.world!.scene.children, true)[0];
    if (!hit) return null;
    const m = hit.object as THREE.Mesh;
    const col = (m.geometry.getAttribute('color') as THREE.BufferAttribute | undefined);
    const k = hit.face ? hit.face.a : 0;
    return { dist: hit.distance, point: hit.point.toArray().map(Math.round), basic: m.material instanceof THREE.MeshBasicMaterial, color: col ? [col.getX(k), col.getY(k), col.getZ(k)].map((v) => Math.round(v * 255)) : null, normal: hit.face?.normal.toArray().map((v) => +v.toFixed(2)) };
  }

  /** For checking speed: the ground's triangle count. */
  triangles(): number {
    return this.world?.triangles ?? 0;
  }

  /** For the browser tests. Positions and heights are in painted-world units. */
  debug(): { x: number; y: number; height: number; speed: number; onWater: boolean; area: string; scale: number; pace: number; boost: BoostMode; triples: number; streak: number; flying: boolean; flights: number; fx: boolean; pixel: number; camYaw: number; camTilt: number; camZoom: number; paceNow: number } {
    const at = this.toWorld(this.boat.pos);
    const deck = deckAt(Math.floor(at.x / SQUARE), Math.floor(at.y / SQUARE), this.yw());
    return { x: at.x, y: at.y, height: this.yw(), speed: this.boat.speed, onWater: !this.flight && deck !== null && Math.abs(deck - this.yw()) < 2, area: AREA_NAMES[this.area], scale: this.scale, pace: this.pace, boost: this.boostMode, triples: this.triple.streak, streak: this.sling.streak, flying: !!this.flight, flights: this.flights, fx: this.fx, pixel: this.pixel, camYaw: this.camYaw, camTilt: this.camTiltBy, camZoom: this.camZoom, paceNow: this.paceNow() };
  }
}
