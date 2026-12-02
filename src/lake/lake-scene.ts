// Pond Monsters, the whole loop in one scene (SPEC 2 to 6): drive the boat, cast, hook,
// play an ordinary fish's little fight, or fight a rare one from overhead while it drags
// the boat about.
//
// The world is 3D (lake/world.ts). Everything judged runs on the audio clock. The fight
// itself is played in screen space, exactly like the old river fight: notes are at
// fixed places on the screen around the boat, and the 3D creature is placed in the
// world wherever the screen says the fish is. The boat moves through the world, the
// camera follows the boat, so the lake slides past underneath while the notes hold still.

import { juice } from '../core/juice';
import { omar } from '../core/omar';
import * as THREE from 'three';
import { TUNING, type Judgement } from '../tuning';
import { now, sfx } from '../core/audio';
import { beatAt, beatTime, judge, nearestBeat, nextBeatOnGrid, windowScale, type Timing } from '../core/clock';
import { COLORS } from '../core/colors';
import { circle, cursor, line, panel, rect, text, textBigC, textC, textR, type Ctx } from '../core/draw';
import { fx } from '../core/fx';
import { clamp, dist, lerpP, pickWeighted, rng, type P } from '../core/geom';
import { HIT_KEYS, input, type Press } from '../core/input';
import { music } from '../core/music';
import { save } from '../core/save';
import { scenes, type Params, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { BOAT_CLEAR, FIELD, inLagoon, MINI_FIELD, NET, poolFor, RAMPS, ROCKS, SPOTS, START } from '../data/lake';
import { clockText, dayPhase, glow, isNight, nextPart, nightness, partOf } from './daylight';
import { noteStart } from '../fight/patterns';
import { miniCfg, POND, POND_ORDER, TRICKS, type PondSpecies } from '../data/pond';
import { LURES, lureByKey, type Lure } from '../data/lures';
import { Fight } from '../fight/fight';
import { drawFight } from '../fight/fight-view';
import { generatePattern } from '../fight/patterns';
import { CastPhrase, type StrokeResult } from '../river/cast';
import { onStrip, spook } from '../river/fish';
import { beatPulse } from '../river/flow';
import { driveBoat, flyBoat, forward, makeBoat, shove, towBoat, tug, tugDir, type Boat } from './boat';
import { Jump, rampUnder, TRICK_NAMES } from './jump';
import { SlingBoost, TripleBoost, type BoostMode } from './boost';
import { pitchFor, tripleNotes } from './voice';
import { buildCreature, buildShadow, type Creature } from './creature';
import { makePondFish, stepPondFish, type PondFish } from './pondfish';
import { persistPond, pond, tally } from './pond-save';
import { LakeWorld, type Rig } from './world';
import { place, usePlace } from './place';
import type { IslandScene } from '../island/island-scene';
import { AREA_POOLS, islandSpots, type IsleSpot } from '../island/island-fish';
import { type Spot } from '../data/lake';
import { PackUI } from '../scenes/pack-ui';
import { lampScale, owns, pack, persistPack, speedBonus, stow } from './pack';
import { KEEPER } from '../data/keeper';

type Mode = 'drive' | 'cast' | 'shoot' | 'fish' | 'strike' | 'mini' | 'fight' | 'fling' | 'card';

const C = TUNING.cast;
const SW = TUNING.swing;
const A = TUNING.fishAI;
const K = TUNING.camera;
const B = TUNING.boat;
const TOW = TUNING.tow;
const JT = TUNING.jump;
const F = TUNING.fight;

const JCOLOR: Record<Judgement, string> = { perfect: COLORS.perfect, good: COLORS.good, miss: COLORS.miss };
const J = TUNING.juice.amount; // how exaggerated everything is
/** Screen shake, scaled by the exaggeration dial. */
const shake = (amp: number, dur?: number): void => fx.shake(Math.round(amp * J), dur);
const ROUND_WATER = ['#3f6f8a', '#3b5c8c', '#4b4585'].map((c) => new THREE.Color(c));
const SHADOW_DAY = new THREE.Color('#27495c');
const SHADOW_NIGHT = new THREE.Color('#0a1220');
const GRADE = 50; // the fly is always the same for now (tying is shelved)

const unit = (a: P, b: P): P => {
  const d = dist(a, b) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};
const smooth = (k: number): number => k * k * (3 - 2 * k);
const overheadNow = (over: number): boolean => over > 0.5;
const angDiff = (a: number, b: number): number => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

interface Hooked {
  fish: PondFish;
  sp: PondSpecies;
  model: Creature;
  pos: P; // where it is in the world
  from: P; // where it was hooked
  cm: number;
  heading: number;
  height: number;
}

export class LakeScene implements Scene {
  name = 'pond';
  // On the island (the island's driving, world and camera, with all of this fishing on it),
  // or on the lake when there is no island.
  private isle: IslandScene | null = null;
  private spots: Spot[] = SPOTS;
  private isleSpots: IsleSpot[] = [];
  private spotScale = 0; // the world size the island's spots were laid out at
  private rootY = 0; // on the island: the height of the water the boat is on (boat space)
  private liftY = 0; // and how far above it the boat is (climbing, falling, flying, hopping)
  controls = [
    'W / S  throttle and reverse',
    'Ramps: hit one fast to jump. More speed, more beats in the air',
    'In the air: W S A D on a beat for a trick. Land clean for speed',
    '1 2 3 4  pick a lure (each helps in the fight)',
    'T  skip to the next part of the day',
    'SHIFT  boost, two kinds (B switches):',
    '  TRIPLE: tap, tap, BOOST on three beats, rest one, repeat',
    '  SLING: hold to wind up, let go on a beat to launch',
    'A / D  steer',
    'Mouse  aim at the water',
    'CLICK on the beat  cast (back, forward, ...)',
    'SPACE between clicks  haul for more line',
    'SPACE on the beat  strip the fly',
    'CLICK as the ring closes  set the hook',
    'Ordinary fish: a little fight, same rules as the big ones',
    'Fight: mouse on each circle, Z / X / click as it closes',
    'Purple track: press, keep holding, follow the fish',
    'Orange end: LET GO as the fish jumps',
  ];

  private world: LakeWorld;

  // The fish book, map and tackle box (TAB), and the lighthouse keeper (F, on the island).
  private ui: PackUI;

  constructor(isle: IslandScene | null = null) {
    this.isle = isle;
    this.world = new LakeWorld(!!isle);
    this.ui = new PackUI({
      island: !!isle,
      night: () => this.night,
      lure: () => this.lure.key,
      setLure: (key) => this.pickLure(lureByKey(key), now()),
      chart: isle ? () => isle.chart() : undefined,
      climb: isle
        ? () => {
            isle.setHigh(true);
            this.say('From the gallery the whole island turns slowly under the lamp. V to come back down.', now(), 6);
          }
        : undefined,
    });
    if (isle) {
      this.name = 'island';
      this.controls = [
        ...isle.controls.filter((k) => !k.startsWith('Camera: drag')),
        'Camera: drag with the RIGHT mouse button, or Q / E',
        ...this.controls.filter((k) => !k.startsWith('1 2 3 4') && !k.startsWith('Ramps') && !k.startsWith('In the air') && !k.startsWith('SHIFT') && !k.startsWith('  TRIPLE') && !k.startsWith('  SLING') && !k.startsWith('W / S') && !k.startsWith('A / D')),
        'L  next lure (each helps in the fight)',
        'TAB  fish book, map, tackle box',
        'F  tie up at the lighthouse (east of the start)',
      ];
    }
  }
  private boat: Boat = makeBoat(START.pos, START.heading);
  private fishes: PondFish[] = [];
  private shadows: (THREE.Group | null)[] = [];
  private shadowKey: string[] = [];
  private rand = rng(1);
  private mode: Mode = 'drive';
  private beatNow = 0;
  private lastHalf = -1;
  private lastQuarter = -1;

  // camera
  private camYaw = START.heading;
  private over = 0; // 0 = behind the angler, 1 = overhead
  private overTarget = 0;
  private fightYaw = 0;
  private focus: P = { ...START.pos };

  // cast and fishing
  private cast = new CastPhrase(music.timing, 0);
  private triple = new TripleBoost(music.timing, 0);
  private sling = new SlingBoost(music.timing, 0);
  private boostMode: BoostMode = B.boostMode;
  private windTick = -1;
  private lure: Lure = LURES[0];
  // the time of day
  private dayStart: number = TUNING.day.start;
  private phase: number = TUNING.day.start;
  private night = false;
  private tintAmt = 0;
  private empty = new Set<number>(); // spots that may fill even with the boat close by (nothing was there, or the shift changed)
  // jumps
  private jump: Jump | null = null;
  private airY = 0; // how high the boat is off the water in a jump
  private climb = 0; // how far up a ramp it is
  private onRamp: { along: number } | null = null;
  private chain = 0; // clean trick jumps in a row
  private lastClean = false;
  private lastLandBeat = -99;
  private wipeAt = -9;
  private maxAir = 0;
  private jumps = 0;
  private lastJump: { tricks: number; clean: boolean; inLagoon: boolean } | null = null;
  private smallOnly = false; // the menu's small-fish test: one after another, no driving needed
  private smallGap = 0;
  private smallPick: string | null = null;
  private cleanCatch = false;
  private reachCap: number = TUNING.pond.maxLine; // how far the cast under way may go
  private events: Press[] = [];
  private airClock = 0; // the audio time the in-air flight has been moved up to
  private hopY = 0; // the boat off the water (a nitro, a launch, a monster landing on it)
  private hopV = 0;
  private toast: { title: string; sub: string; until: number; color: string } | null = null;
  private quickStreak = 0;
  private autoToss = 0;
  private last: { species: string; quick: boolean; landed: boolean } | null = null;
  private act = 0; // 0, 1, 2: the fight's three rounds
  private flashAt = -9;
  private target: P = { x: 0, y: 0 };
  private targetOk = false;
  private stroke: { dir: 'back' | 'forward'; at: number; j: Judgement } | null = null;
  private shoot: { at: number; landAt: number; landing: P; j: Judgement } | null = null;
  private flyPos: P | null = null;
  private lineLen = 0;
  private stripLeft = 0;
  private stripCount = 0;
  private fishT = 0;
  private aimYaw = 0;
  private rodTilt = -0.5;
  private rodKick = 0;

  // strike, small fight, big fight
  private striker: PondFish | null = null;
  private strikeBeat = 0;
  private strippedAtStrike = false;
  private hooked: Hooked | null = null;
  private fight: Fight | null = null;
  private fightsStarted = 0;
  private hitAt = -9;
  private missAt = -9;
  private bigAt = -9;
  private bigText = '';
  private comboTier = 0;
  private jumped = new Set<number>();
  private towed = 0; // how far the boat has been dragged in this fight
  private fling: { from: THREE.Vector3; at: number; dur: number } | null = null;
  private trophy: Creature | null = null;
  private tossed: { model: Creature; at: number; from: THREE.Vector3; to: P; size: number } | null = null;
  private net: P = { ...NET }; // where the boat is on the fight screen
  private tugged = new Set<number>();
  private splashed = new Set<number>();
  private wakeT = 0;
  private castView = 0; // 0..1: the camera easing back while you cast
  private boostView = 0; // 0..1: the view widening with the boost gear
  private boostPunch = 0; // a kick of extra view on each boost tap
  private camKick: P = { x: 0, y: 0 }; // the overhead camera, shoved by each tug
  private fightYaw0 = 0; // which way the fight camera faced when the fight began
  private trail: P[] = []; // where the fish has just been on the fight screen
  private swingAt = -9;
  private swingDir = 0;
  private card: { at: number; landed: boolean; sp: PondSpecies; cm: number; accuracy: number; combo: number; fresh: boolean; quick: boolean } | null = null;

  private hint = '';
  private hintUntil = 0;
  private fightOnly: string | null = null;
  // Omar boss rush (?scene=omarrush): one fight after another, the hardest fish of each zone.
  private rush: { at: number; next: number; cardAt?: number; results: { key: string; landed: boolean; accuracy: number }[] } | null = null;
  private pendingFight: string | null = null;

  // test bot
  private botMode = 'none';
  private botSpot = -1;
  private botDone = new Set<string>();
  private botReleases: { key: string; at: number }[] = [];

  /** Another name for this scene that drops straight into a fight (for testing one part). */
  alias(name: string): Scene {
    const self = this;
    return {
      name,
      controls: this.controls,
      enter: (p: Params) => self.enter({ ...p, fightOnly: p.species ?? 'bogwump' }),
      exit: () => self.exit(),
      update: (dt: number) => self.update(dt),
      draw: (c: Ctx) => self.draw(c),
      view: () => self.view3d(),
    };
  }

  /** Omar boss rush: the hardest fish of each zone in turn, fast and nightcore. */
  aliasRush(name: string): Scene {
    const self = this;
    return {
      name,
      controls: [...this.controls, 'ENTER  on to the next boss (it comes on by itself too)', 'R  start the rush again (at the end)'],
      enter: (p: Params) => self.enter({ ...p, rush: '1' }),
      exit: () => self.exit(),
      update: (dt: number) => self.update(dt),
      draw: (c: Ctx) => self.draw(c),
      view: () => self.view3d(),
    };
  }

  /** The tempo a rush fight plays at: its zone's Omar tempo. */
  private rushBpm(zone: number): number {
    const T = TUNING.island;
    const base = zone === 9 ? T.mountainTopBpm : (T.areaBpm as readonly number[])[zone];
    return Math.round(Math.max(T.omarMin, Math.min(T.omarMax, base * T.omarTempo)) / 2) * 2;
  }

  /** Sets up the next boss: its tempo now, the fight two bars later (once the tempo has changed). */
  private rushNext(t: number): void {
    const r = this.rush!;
    const [key, zone] = TUNING.island.rush[r.at];
    music.setStyle('omar');
    music.setBaseTempo(this.rushBpm(zone));
    r.next = t + (8 * 60) / this.rushBpm(zone) + 0.5;
    const name = POND[key].name.toUpperCase();
    this.say(`BOSS ${r.at + 1} of ${TUNING.island.rush.length}: ${name}`, t, 3);
  }

  /** Another name for this scene that hooks one ordinary fish after another (for trying the small-fish game). */
  aliasSmall(name: string): Scene {
    const self = this;
    return {
      name,
      controls: this.controls,
      enter: (p: Params) => self.enter({ ...p, smallOnly: '1' }),
      exit: () => self.exit(),
      update: (dt: number) => self.update(dt),
      draw: (c: Ctx) => self.draw(c),
      view: () => self.view3d(),
    };
  }

  view(): { scene: THREE.Scene; camera: THREE.Camera } {
    return this.view3d();
  }

  wantsEscape(): boolean {
    return this.ui.isOpen;
  }

  /** On the island, the island draws the frame (with this scene's boat and fish inside it). */
  render(renderer: THREE.WebGLRenderer): boolean {
    return this.isle ? this.isle.render(renderer) : false;
  }

  private view3d(): { scene: THREE.Scene; camera: THREE.Camera } {
    if (this.isle) return { scene: this.isle.world3d.scene, camera: this.isle.world3d.camera };
    return { scene: this.world.scene, camera: this.world.camera };
  }

  /** On the island: lays the fishing spots out at the current world size. */
  private layOutSpots(t: number): void {
    const isle = this.isle!;
    const k = isle.size;
    if (!this.isleSpots.length) this.isleSpots = islandSpots();
    this.spots = this.isleSpots.map((s) => ({ home: { x: s.x * k, y: s.y * k }, pool: AREA_POOLS[s.area].day, night: AREA_POOLS[s.area].night, level: s.level * k }));
    this.spotScale = k;
    for (const sh of this.shadows) if (sh) this.world.scene.remove(sh);
    this.shadows = [];
    this.shadowKey = [];
    this.empty.clear();
    this.fishes = this.spots.map((s, i) => this.spawn(i, t, poolFor(s, this.night)));
  }

  /** On the island: the water at the boat's height, and the rest of the island from the island scene. */
  private enterIsland(params: Params): void {
    const isle = this.isle!;
    isle.embedded = true;
    isle.dragKeys = ['Mouse2'];
    isle.onSay = (s, secs) => this.say(s, now(), secs);
    isle.enter(params);
    const w = isle.world3d;
    if (this.world.scene.parent !== w.scene) w.scene.add(this.world.scene);
    usePlace({
      inWater: (p, margin, level) => isle.waterAt(p, margin, level ?? this.rootY),
      collide: (p, r) => isle.plainCollide(p, r),
    });
    this.boat = isle.boatNow;
    this.camYaw = this.boat.heading;
    this.rootY = isle.height;
    this.liftY = 0;
    isle.paceBonus = speedBonus(pack);
    // only the lures you have found (the lake has all four)
    if (!owns(pack, this.lure.key)) this.lure = LURES[0];
  }

  enter(params: Params): void {
    input.clear();
    fx.clear();
    const t = now();
    this.rand = rng(params.seed ? Number(params.seed) : (Date.now() % 100000) + 1);
    this.boat = makeBoat(START.pos, START.heading);
    this.camYaw = START.heading;
    this.over = 0;
    this.overTarget = 0;
    this.focus = { ...this.boat.pos };
    this.cast = new CastPhrase(music.timing, save.offset);
    this.triple = new TripleBoost(music.timing, save.offset);
    this.sling = new SlingBoost(music.timing, save.offset);
    try {
      const m = window.localStorage.getItem('pond.boost');
      if (m === 'triple' || m === 'sling') this.boostMode = m;
    } catch {
      // no storage: the default from tuning stands
    }
    if (params.boost === 'triple' || params.boost === 'sling') this.boostMode = params.boost;
    try {
      this.lure = lureByKey(window.localStorage.getItem('pond.lure'));
    } catch {
      this.lure = LURES[0];
    }
    if (params.lure) this.lure = lureByKey(params.lure);
    this.toast = null;
    this.quickStreak = 0;
    this.hopY = 0;
    this.hopV = 0;
    this.clearCatch();
    // The day carries on from where you left it (or from tuning the first time).
    this.dayStart = TUNING.day.start;
    try {
      const saved = Number(window.localStorage.getItem('pond.time'));
      if (window.localStorage.getItem('pond.time') !== null && Number.isFinite(saved)) this.dayStart = saved;
    } catch {
      // no storage: start from tuning
    }
    const named: Record<string, number> = { dawn: TUNING.day.nightTo + 0.01, day: 0.4, noon: 0.5, dusk: TUNING.day.nightFrom - TUNING.day.fade * 0.5, night: 0.95, midnight: 0 };
    if (params.time !== undefined) this.dayStart = named[params.time] ?? (Number(params.time) || 0);
    this.phase = this.dayStart;
    this.night = isNight(this.phase);
    this.tintAmt = 0;
    this.empty.clear();
    if (!this.isle) {
      music.setStyle('lake');
      music.setBaseTempo(TUNING.music.bpm);
    }
    if (this.isle) {
      omar.on = params.omar === '1';
      this.enterIsland(params);
      this.layOutSpots(t);
    } else this.fishes = this.spots.map((s, i) => this.spawn(i, t, poolFor(s, this.night)));
    this.fightOnly = params.fightOnly ?? null;
    this.rush = params.rush === '1' ? { at: 0, next: 0, results: [] } : null;
    if (this.rush) {
      this.boat = makeBoat({ x: 0, y: 900 }, START.heading);
      omar.on = true;
    }
    // The fight test starts out in open water, well away from the shore.
    if (this.fightOnly && !this.isle) this.boat = makeBoat({ x: 0, y: 900 }, START.heading);
    this.pendingFight = this.fightOnly;
    this.smallOnly = params.smallOnly === '1';
    this.smallPick = params.species && POND[params.species] && !POND[params.species].fight ? params.species : null;
    this.smallGap = 0;
    if (this.smallOnly && !this.isle) this.boat = makeBoat({ x: 0, y: 900 }, START.heading);
    this.jump = null;
    this.airY = 0;
    this.climb = 0;
    this.onRamp = null;
    this.chain = 0;
    this.maxAir = 0;
    this.jumps = 0;
    this.lastJump = null;
    if (params.ramp !== undefined && RAMPS[Number(params.ramp)] && !this.isle) {
      // Testing: line up in front of a ramp.
      const m = RAMPS[Number(params.ramp)];
      const back = Number(params.back ?? 140);
      this.boat = makeBoat({ x: m.x - Math.cos(m.heading) * back, y: m.y - Math.sin(m.heading) * back }, m.heading);
      this.boat.speed = Number(params.speed ?? 0);
      this.camYaw = m.heading;
    }
    this.botMode = params.bot ?? 'none';
    this.botDone.clear();
    this.botReleases = [];
    this.botSpot = -1;
    input.botDriving = this.botMode !== 'none';
    if (params.near !== undefined && this.isle) this.nearIsland(params, t);
    else if (params.near !== undefined) {
      // Testing: start beside one spot, with a chosen creature living there.
      const i = clamp(Number(params.near) || 0, 0, SPOTS.length - 1);
      const home = SPOTS[i].home;
      this.boat = makeBoat({ x: home.x, y: home.y + 140 }, -Math.PI / 2);
      this.camYaw = this.boat.heading;
      if (params.species && POND[params.species]) this.fishes[i] = makePondFish(i, home, params.species, POND[params.species].tier, t, 0);
      this.botSpot = i;
    }
    this.mode = 'drive';
    this.toDrive();
    this.say(this.isle ? 'Drive anywhere. Fish are in every area, different ones in each. Slow down, aim, CLICK on the beat to cast.' : 'W A S D drives, SHIFT on the beat boosts. Slow down, aim, CLICK on the beat to cast.', t, 9);
    this.syncWorld(t, 0);
  }

  exit(): void {
    try {
      window.localStorage.setItem('pond.time', String(this.phase));
    } catch {
      // no storage: the day starts over next time
    }
    music.stop();
    input.botDriving = false;
    this.botMode = 'none';
    if (this.rush) {
      this.rush = null;
      omar.on = false;
      music.setStyle('lake');
      music.setBaseTempo(TUNING.music.bpm);
    }
    if (this.isle) {
      omar.on = false;
      usePlace(null);
      this.isle.exit();
      // hand the island back as it was, for driving on its own
      this.isle.world3d.scene.remove(this.world.scene);
      this.isle.embedded = false;
      this.isle.dragKeys = ['Mouse0', 'Mouse2'];
      this.isle.onSay = null;
      this.isle.lookDown = 0;
      this.isle.setDaylight(0, 0);
    }
  }

  /** Testing on the island: start beside spot `near` (or the spot nearest the start, for near=-1), with a chosen creature there. */
  private nearIsland(params: Params, t: number): void {
    let i = Number(params.near);
    if (!(i >= 0)) {
      let best = Infinity;
      this.spots.forEach((s, k) => {
        const d = dist(s.home, this.boat.pos) + Math.abs((s.level ?? 0) - this.rootY) * 50;
        if (d < best) {
          best = d;
          i = k;
        }
      });
    }
    i = clamp(i, 0, this.spots.length - 1);
    const s = this.spots[i];
    const home = s.home;
    // somewhere on its water, a cast away, facing it
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const p = { x: home.x + Math.cos(ang) * 130, y: home.y + Math.sin(ang) * 130 };
      if (!this.isle!.waterAt(p, B.radius + 4, s.level ?? 0)) continue;
      this.isle!.placeAt(p, Math.atan2(home.y - p.y, home.x - p.x));
      break;
    }
    this.boat = this.isle!.boatNow;
    this.rootY = this.isle!.height;
    this.camYaw = this.boat.heading;
    if (params.species && POND[params.species]) {
      this.fishes[i] = makePondFish(i, home, params.species, POND[params.species].tier, t, 0);
      this.fishes[i].level = s.level;
    }
    this.botSpot = i;
  }

  private spawn(i: number, t: number, pool: Record<string, number>): PondFish {
    if (Object.keys(pool).length === 0) {
      // Nothing lives here at this time of day. Look again in a few seconds.
      const none = makePondFish(i, this.spots[i].home, 'bluegill', 'small', t, 0);
      none.level = this.spots[i].level;
      none.state = 'gone';
      none.respawnAt = t + 3;
      this.empty.add(i);
      return none;
    }
    this.empty.delete(i);
    const key = pickWeighted(this.rand, pool);
    const f = makePondFish(i, this.spots[i].home, key, POND[key].tier, t, this.rand() * Math.PI * 2);
    f.level = this.spots[i].level;
    return f;
  }

  /** The time of day: moves on with the music, T skips ahead, and the fish change shift. */
  private updateClock(t: number, presses: Press[]): void {
    if (this.mode === 'drive' && presses.some((p) => p.key === 'KeyT')) {
      const to = nextPart(this.phase) + 0.002;
      this.dayStart += to - this.phase;
      sfx.click();
    }
    this.phase = dayPhase(this.dayStart, this.beatNow);
    const night = isNight(this.phase);
    if (night !== this.night) {
      this.night = night;
      this.big(night ? 'NIGHTFALL' : 'SUNRISE', t);
      this.say(night ? 'Night. Keep to your lantern: fish are hard to see past its light. Some only come out now.' : 'Morning. The night fish have gone down.', t, 4);
      // Shift change: wherever the night has different fish from the day, the ones there
      // now swim off (unless they are on the line) and the other shift turns up.
      this.fishes.forEach((f, i) => {
        if (!this.spots[i]?.night) return;
        if (f.state === 'hooked' || f.state === 'strike' || f.state === 'follow') return;
        if (f.state !== 'gone') this.world.splash(f.pos, 0.8);
        f.state = 'gone';
        f.respawnAt = t + 1.5 + this.rand() * 2;
        this.empty.add(i); // it may turn up even with the boat close by
      });
    }
  }

  private say(s: string, t: number, secs = 2.8): void {
    this.hint = s;
    this.hintUntil = t + secs;
  }

  // ------------------------------------------------------------------ update

  update(dt: number): void {
    const t = now();
    if (!music.playing) music.start();
    if (this.isle) {
      // The island's boat and boost are this scene's boat and boost.
      if (this.isle.size !== this.spotScale && this.mode === 'drive') this.layOutSpots(t);
      this.boat = this.isle.boatNow;
      const bo = this.isle.boost;
      this.triple = bo.triple;
      this.sling = bo.sling;
      this.boostMode = bo.mode;
      this.isle.holdMusic = this.mode !== 'drive';
    }
    this.cast.timing = music.timing;
    this.triple.timing = music.timing;
    this.sling.timing = music.timing;
    if (this.mode !== 'drive') {
      this.triple.reset();
      this.sling.reset();
    }
    // An ordinary catch is shown off for a moment, then goes back over the side by itself.
    if (this.trophy && this.autoToss > 0 && t > this.autoToss) {
      this.autoToss = 0;
      this.tossTrophy(t);
    }
    // The boat's own hops.
    if (this.hopY > 0 || this.hopV > 0) {
      this.hopV -= 620 * dt;
      this.hopY += this.hopV * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopV = 0;
        this.world.splash(this.boat.pos, 1.6);
        shake(2, 0.15);
      }
    }
    const spb = 60 / music.timing.bpm;
    this.beatNow = beatAt(music.timing, t, save.offset);
    // The small-fish test hooks one after another.
    if (this.smallOnly && this.mode === 'drive' && !this.hooked && !this.fling && t > music.timing.beat0 + 0.05) {
      if (this.smallGap === 0) this.smallGap = t + 1.5;
      else if (t > this.smallGap) {
        this.smallGap = 0;
        this.startSmallOnly(t);
      }
    }
    if (this.rush && this.mode === 'drive' && !this.card && music.playing) {
      const r = this.rush;
      if (r.next === 0 && r.at < TUNING.island.rush.length) this.rushNext(t);
      else if (r.next > 0 && t > r.next) {
        r.next = -1; // under way
        this.pendingFight = TUNING.island.rush[r.at][0];
      }
    }
    if (this.pendingFight && t > music.timing.beat0 + 0.05) {
      const key = this.pendingFight;
      this.pendingFight = null;
      this.startFightOnly(key, t);
    }
    this.botStep(t);
    if (this.isle && this.mode === 'drive') this.isle.runBot(t);
    const events = input.drain();
    this.events = events;
    const presses = events.filter((p) => p.type === 'down');
    // the end of a boss rush: R goes again
    if (this.rush && this.rush.at >= TUNING.island.rush.length && presses.some((p) => p.key === 'KeyR')) this.rush = { at: 0, next: 0, results: [] };
    // The book, the map, the tackle box and the keeper pause everything else.
    if (this.ui.isOpen) {
      this.ui.update(events);
      if (this.isle) this.isle.paceBonus = speedBonus(pack);
      this.updateCamera(dt);
      this.syncWorld(t, dt);
      return;
    }
    if (this.mode === 'drive' || this.mode === 'fish') {
      if (presses.some((p) => p.key === 'Tab')) {
        this.ui.openTab();
        return;
      }
      if (this.isle && this.mode === 'drive' && this.nearKeeper() && presses.some((p) => p.key === 'KeyF')) {
        this.boat.speed = 0;
        this.ui.openKeeper();
        return;
      }
    }
    // 1 to 4 picks a lure, any time you are not in a fight.
    if (this.isle) this.isle.viewKeys(events, dt); // effects, pixels and the camera, any time
    if (this.mode === 'drive' || this.mode === 'fish' || this.mode === 'cast') {
      for (const p of presses) {
        // (on the island 1 to 8 jump to an area, so L steps through the lures instead)
        const mine = LURES.filter((l) => !this.isle || owns(pack, l.key));
        const i = this.isle ? (p.key === 'KeyL' ? LURES.indexOf(mine[(mine.indexOf(this.lure) + 1) % mine.length]) : -1) : ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(p.key);
        if (i < 0 || LURES[i] === this.lure) continue;
        this.pickLure(LURES[i], t);
      }
    }

    this.updateClock(t, presses);
    this.updateAim();
    this.updateFishes(t, dt);

    switch (this.mode) {
      case 'drive':
        if (this.isle) this.updateIsleDrive(presses, t, dt);
        else this.updateDrive(presses, t, dt);
        break;
      case 'cast': {
        driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
        for (const p of presses) {
          if (p.key === 'Mouse0') this.onStroke(this.cast.press(p.time, this.castDist()), t);
          else if (p.key === 'Space') this.onHaul(p, t);
          if (this.mode !== 'cast') break;
        }
        if (this.mode === 'cast') {
          const skipped = this.cast.tick(t, this.castDist());
          if (skipped) this.onStroke(skipped, t);
        }
        break;
      }
      case 'shoot':
        driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
        if (t >= this.shoot!.landAt) this.land(t);
        break;
      case 'fish':
        this.updateFishing(presses, t, dt);
        break;
      case 'strike':
        driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
        this.updateStrike(presses, t);
        break;
      case 'mini':
        driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
        this.updateMini(presses, t);
        break;
      case 'fight':
        this.updateFight(presses, t, dt);
        break;
      case 'fling':
        this.updateFling(t, dt);
        break;
      case 'card':
        if (this.over > 0.5) towBoat(this.boat, null, dt);
        else driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
        if (t - this.card!.at > 0.6) for (const p of presses) if (['Enter', 'Space', 'Mouse0', 'KeyZ', 'KeyX'].includes(p.key)) this.closeCard(t);
        // in a boss rush the next boss comes on by itself after a few seconds
        if (this.rush && this.card) {
          this.rush.cardAt ||= t;
          if (t - this.rush.cardAt > TUNING.island.rushCard) this.closeCard(t);
        }
        break;
    }

    // The motor putts on the eighth notes while the throttle is open.
    const half = Math.floor(this.beatNow * 2);
    if (half !== this.lastHalf) {
      this.lastHalf = half;
      if (this.mode === 'drive' && this.throttle() !== 0 && !this.isle) sfx.putt(); // (the island does its own)
    }
    // Boosting, it doubles up to sixteenths.
    if (this.mode === 'drive' && !this.isle && this.boat.boosting && Math.floor(this.beatNow * 4) % 2 === 1 && Math.floor(this.beatNow * 4) !== this.lastQuarter) sfx.putt();
    this.lastQuarter = Math.floor(this.beatNow * 4);
    void spb;
    this.updateCamera(dt);
    this.syncWorld(t, dt);
  }

  private throttle(): number {
    return (input.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (input.isDown('KeyS', 'ArrowDown') ? 1 : 0);
  }

  /** How far a cast made right now, from the water, could reach. */
  private farReach(): number {
    return Math.min(TUNING.pond.maxLineFar, Math.max(TUNING.pond.maxLine, this.lineLen + TUNING.pond.recastExtra));
  }

  private castDist(): number {
    return dist(this.boat.pos, this.target);
  }

  /** Where the mouse points on the water, kept within reach of the line. */
  private updateAim(): void {
    if (this.over > 0.02) return;
    const hit = this.world.unproject(input.x, input.y);
    let aim = hit;
    if (!aim) {
      // Pointing at the sky: as far as the line goes, in the direction of the mouse.
      const far = this.world.unproject(input.x, H * 0.62) ?? this.target;
      aim = far;
    }
    const d = dist(this.boat.pos, aim) || 1;
    const u = unit(this.boat.pos, aim);
    // With the line already out, the next cast can go farther than the line that is out.
    const cap = this.mode === 'fish' ? this.farReach() : this.reachCap;
    // Pointing above the horizon means "as far as it goes", in that direction.
    const reach = hit ? clamp(d, TUNING.pond.minLine, cap) : cap;
    this.target = { x: this.boat.pos.x + u.x * reach, y: this.boat.pos.y + u.y * reach };
    this.targetOk = place.inWater(this.target, 3);
  }

  /** Puts a lure on the line (remembered), with its name on screen. */
  private pickLure(l: Lure, t: number): void {
    if (l === this.lure) return;
    this.lure = l;
    try {
      window.localStorage.setItem('pond.lure', this.lure.key);
    } catch {
      // no storage: it lasts until you leave
    }
    sfx.click();
    const at = this.headPos();
    fx.word(at.x, at.y - 14, this.lure.name.toUpperCase(), this.lure.color, { big: true, dur: 0.6 });
    this.say(`${this.lure.name}: ${this.lure.help}.`, t, 2.5);
  }

  /** Close enough to the lighthouse to tie up, on the sea, going slowly. */
  private nearKeeper(): boolean {
    const isle = this.isle;
    if (!isle || this.rootY > 1) return false;
    const sq = isle.squareOf(this.boat.pos);
    return Math.hypot(sq.x - (KEEPER.gx + 0.5), sq.y - (KEEPER.gy + 0.5)) <= KEEPER.talk && Math.abs(this.boat.speed) < 90;
  }

  /** Driving on the island: the island drives (waterfalls, throws, the dials); this casts. */
  private updateIsleDrive(presses: Press[], t: number, dt: number): void {
    const isle = this.isle!;
    const was = this.boat.boosting;
    isle.driveStep(this.events, dt, t);
    this.boat = isle.boatNow;
    if (isle.floating) this.wake(dt, was);
    for (const p of presses) {
      if (p.key !== 'Mouse0') continue;
      if (!isle.floating) break;
      if (Math.abs(this.boat.speed) > B.castSpeed) {
        sfx.nope();
        this.say('Ease off the throttle to cast.', t, 1.6);
      } else if (!this.targetOk) {
        sfx.nope();
        this.say('Aim at open water.', t, 1.6);
      } else {
        this.dropTrophy();
        this.onStroke(this.cast.press(p.time, this.castDist()), t);
      }
      break;
    }
  }

  private updateDrive(presses: Press[], t: number, dt: number): void {
    if (this.jump) return this.updateAir(t, dt);
    const steer = (input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const surge = beatPulse(this.beatNow, B.surge);
    const was = this.boat.boosting;
    // The boost is played. There are two versions; B switches between them.
    for (const p of this.events) {
      if (p.type !== 'down' || p.key !== 'KeyB') continue;
      this.boostMode = this.boostMode === 'triple' ? 'sling' : 'triple';
      this.triple.reset();
      this.sling.reset();
      try {
        window.localStorage.setItem('pond.boost', this.boostMode);
      } catch {
        // no storage: it lasts until you leave
      }
      sfx.click();
      this.say(this.boostMode === 'triple' ? 'BOOST: TRIPLE. Hold W, tap SHIFT on three beats in a row, rest one, go again.' : 'BOOST: SLING. Hold W, hold SHIFT to wind up, let go on a beat.', t, 4);
    }
    if (this.throttle() <= 0) {
      this.triple.reset();
      this.sling.reset();
    }
    {
      const f = forward(this.boat);
      const stern = { x: this.boat.pos.x - f.x * 24, y: this.boat.pos.y - f.y * 24 };
      const at = this.headPos();
      const fizzle = (word: string): void => {
        sfx.tangle();
        shake(1, 0.15);
        fx.word(at.x, at.y, word, COLORS.miss, { dur: 0.5 });
        this.world.spray(stern, 6, 30, 40);
      };
      for (const p of this.events) {
        if (p.key !== 'ShiftLeft' && p.key !== 'ShiftRight') continue;
        if (this.throttle() <= 0) {
          if (p.type === 'down') this.say('Hold W first, then SHIFT to boost.', t, 2);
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
          // The triple spells out the chord the music is on, one note at a time, and
          // every triple in a streak starts a step higher. The boost rings the whole chord.
          const notes = tripleNotes(r.beat, r.streak);
          const when = beatTime(music.timing, r.beat);
          sfx.pluck([notes[r.step - 1]], 0.13, when);
          if (r.step === 3) {
            sfx.pluck([notes[0], notes[1], notes[2] * 2], 0.07, when);
            sfx.rush();
            const top = r.streak >= B.tripleCap;
            this.boostFx(8 + r.streak * 2, true, top ? 'MAX BOOST' : r.streak > 1 ? `BOOST x${r.streak}` : 'BOOST', top ? COLORS.perfect : JCOLOR[r.j]);
          } else {
            // The two hops before it: a small one, then a bigger one.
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
      // Winding up: the stern digs in and the spray builds, with a click on every beat held.
      if (this.sling.charging) {
        const held = this.sling.held(t);
        this.world.spray(stern, 1 + Math.floor(held), 22, 40 + held * 22);
        if (Math.floor(held) !== this.windTick) {
          this.windTick = Math.floor(held);
          sfx.ratchet(held / B.slingMax);
          shake(1, 0.08);
        }
      }
    }
    if (driveBoat(this.boat, this.throttle(), steer, dt, surge, 0, 0, this.boostMode === 'triple' ? B.tripleCoast : B.slingCoast)) {      sfx.stamp();
      shake(2, 0.2);
      const s = this.world.project(this.boat.pos, 30);
      fx.word(s.x, s.y, 'BONK', COLORS.accent, { dur: 0.5 });
      this.world.splash(this.boat.pos, 1.6);
    }
    this.boat.boosting = this.boat.speed > B.maxSpeed + 20;
    // Ramps: up the slope, and off the end into the air if there is speed for it.
    const on = rampUnder(this.boat.pos, this.boat.heading, RAMPS);
    this.climb = on && this.boat.speed > 0 ? (on.along / JT.rampLen) * JT.rampHeight : 0;
    if (!on && this.onRamp && this.onRamp.along > JT.rampLen * 0.6 && this.boat.speed >= JT.minSpeed) {
      this.onRamp = null;
      return this.launch(t);
    }
    this.onRamp = on;
    this.wake(dt, was);
    for (const p of presses) {
      if (p.key !== 'Mouse0') continue;
      if (Math.abs(this.boat.speed) > B.castSpeed) {
        sfx.nope();
        this.say('Ease off the throttle to cast.', t, 1.6);
      } else if (!this.targetOk) {
        sfx.nope();
        this.say('Aim at open water.', t, 1.6);
      } else {
        this.dropTrophy();
        this.onStroke(this.cast.press(p.time, this.castDist()), t);
      }
      break;
    }
  }

  // ------------------------------------------------------------------ jumps

  private launch(t: number): void {
    this.jump = new Jump(music.timing, save.offset, t, this.boat.speed);
    this.airClock = t;
    this.jumps++;
    this.triple.reset();
    this.sling.reset();
    // Straight back up after a clean landing keeps the chain going.
    if (!(this.lastClean && this.beatNow - this.lastLandBeat <= JT.chainBeats)) this.chain = 0;
    const f = forward(this.boat);
    const stern = { x: this.boat.pos.x - f.x * 20, y: this.boat.pos.y - f.y * 20 };
    sfx.zip();
    shake(2, 0.2);
    this.world.splash(stern, 1.4);
    this.world.spray(stern, 16, 40, 120, { x: -f.x * 60, y: -f.y * 60 }, 4);
    const at = this.headPos();
    const n = this.jump.trickBeats.length;
    fx.word(at.x, at.y - 10, n === 0 ? 'AIR' : `AIR  ${n} BEAT${n > 1 ? 'S' : ''}`, COLORS.accent, { big: n >= 2, dur: 0.6 });
    if (this.jumps <= 3) this.say('In the air: W, S, A or D on each beat for a trick. Nothing on the beat you land.', t, 4);
  }

  private updateAir(t: number, dt: number): void {
    const j = this.jump!;
    const at = this.headPos();
    for (const p of this.events) {
      if (p.type !== 'down') continue;
      const r = j.press(p.key, p.time);
      if (!r) continue;
      if (r === 'sloppy') {
        sfx.nope();
        fx.word(at.x, at.y, 'sloppy', COLORS.miss, { dur: 0.5 });
        continue;
      }
      // Each trick is a note of the chord the music is on, going up.
      const notes = tripleNotes(r.beat, 1);
      sfx.pluck([notes[Math.min(2, j.tricks.length - 1)]], 0.13, beatTime(music.timing, r.beat));
      shake(1, 0.1);
      fx.word(at.x, at.y - 4, TRICK_NAMES[r.kind], JCOLOR[r.j], { big: true, dur: 0.55 });
    }
    this.airY = j.height(t);
    this.maxAir = Math.max(this.maxAir, this.airY);
    // The flight is moved on by the audio clock, the same clock that times the landing,
    // so a slow frame cannot cut a jump short (frame time is capped; the music is not).
    const airDt = Math.max(0, Math.min(0.25, Math.min(t, j.landTime) - this.airClock));
    this.airClock = Math.max(this.airClock, Math.min(t, j.landTime));
    void dt;
    if (flyBoat(this.boat, airDt, this.airY)) {
      sfx.stamp();
      shake(3, 0.2);
      this.world.splash(this.boat.pos, 1.6);
      fx.word(at.x, at.y, 'BONK', COLORS.accent, { big: true, dur: 0.5 });
    }
    if (j.landed(t)) this.touchDown(t);
  }

  /** The boat comes back down from a jump. */
  private touchDown(t: number): void {
    const j = this.jump!;
    this.jump = null;
    this.airY = 0;
    this.climb = 0;
    const r = j.result();
    this.lastLandBeat = j.landBeat;
    const at = this.headPos();
    const wasIn = this.lastJump?.inLagoon ?? false;
    const nowIn = inLagoon(this.boat.pos);
    this.world.splash(this.boat.pos, 2 + r.tricks * 0.5);
    this.world.ripple(this.boat.pos, 8, 90 + r.tricks * 30, 0.8);
    if (!r.clean) {
      // A trick off the beat, or one on the landing: it comes down sideways.
      this.boat.speed *= JT.wipeout;
      this.wipeAt = t;
      this.chain = 0;
      this.lastClean = false;
      sfx.slap();
      sfx.tangle();
      shake(5, 0.35);
      fx.word(at.x, at.y - 6, 'WIPEOUT', COLORS.miss, { big: true, dur: 0.9 });
    } else if (r.tricks > 0) {
      this.chain++;
      this.lastClean = true;
      shove(this.boat, JT.landKick * r.tricks * (1 + JT.chainBonus * (this.chain - 1)));
      const notes = tripleNotes(j.landBeat, Math.min(B.tripleCap, this.chain));
      sfx.pluck([notes[0], notes[1], notes[2] * 2], 0.08, t);
      sfx.rush();
      shake(3 + r.tricks, 0.25);
      this.boostPunch = 2;
      const word = this.chain > 1 ? `CHAIN x${this.chain}` : r.tricks > 1 ? `CLEAN x${r.tricks}` : 'CLEAN';
      fx.word(at.x, at.y - 6, word, COLORS.perfect, { big: true, dur: 0.8 });
    } else {
      this.lastClean = false;
      this.chain = 0;
      sfx.plop(false);
      shake(2, 0.15);
    }
    this.lastJump = { tricks: r.tricks, clean: r.clean, inLagoon: nowIn };
    if (nowIn && !wasIn) {
      this.big('THE LAGOON', t);
      this.say('You jumped the wall. Whatever lives in here only bites for those inside. Out the way you came: the ramp by the wall.', t, 6);
    }
  }

  /** Everything a boost surge sets off. `n` is how big it is (it grows with the chain or the wind-up). */
  private boostFx(n: number, big: boolean, label: string, color: string): void {
    const f = forward(this.boat);
    const stern = { x: this.boat.pos.x - f.x * 24, y: this.boat.pos.y - f.y * 24 };
    const at = this.headPos();
    const size = Math.min(12, n);
    if (this.boostMode === 'sling') sfx.pump(n % 8);
    shake(1 + size * 0.2 + (big ? 2 : 0), 0.15);
    this.world.splash(stern, 0.8 + size * 0.14 + (big ? 1 : 0));
    this.world.spray(stern, 10 + size * 3, 40, 150 + size * 12, { x: -f.x * (90 + size * 10), y: -f.y * (90 + size * 10) }, 3);
    this.boostPunch = big ? 2.2 : 1;
    if (big) {
      // The whole boat leaves the water.
      this.hopV = B.hop;
      this.hopY = 0.01;
      this.world.ripple(this.boat.pos, 8, 120, 0.7);
      this.world.ripple(this.boat.pos, 8, 190, 1);
    }
    fx.word(at.x, at.y, label, big ? COLORS.perfect : color, { big, dur: 0.45 });
  }

  /** The catch on the deck goes back over the side. */
  private tossTrophy(t: number): void {
    if (!this.trophy) return;
    const f = forward(this.boat);
    const g = this.trophy.group;
    this.tossed = { model: this.trophy, at: t, from: g.position.clone(), to: { x: this.boat.pos.x - f.y * 85, y: this.boat.pos.y + f.x * 85 }, size: clamp((g.scale.x * 30) / 45, 0.9, 3) };
    this.trophy = null;
  }

  /** Water thrown about by the boat under power: a wake, bow spray, and a rooster tail on the boost. */
  private wake(dt: number, wasBoosting: boolean): void {
    const b = this.boat;
    const f = forward(b);
    const side = { x: -f.y, y: f.x };
    const stern = { x: b.pos.x - f.x * 24, y: b.pos.y - f.y * 24 };
    const bow = { x: b.pos.x + f.x * 24, y: b.pos.y + f.y * 24 };
    const sp = Math.abs(b.speed);
    if (b.boosting) {
      void wasBoosting;
      const g = Math.min(4, Math.floor((b.speed - B.maxSpeed) / 70));
      this.world.spray(stern, 2 + g, 30, 120 + g * 25, { x: -f.x * 110, y: -f.y * 110 }, 3);
      for (const k of [-1, 1]) this.world.spray({ x: bow.x + side.x * k * 7, y: bow.y + side.y * k * 7 }, 1, 12, 80, { x: side.x * k * 80 - f.x * 30, y: side.y * k * 80 - f.y * 30 }, 2);
    }
    this.wakeT -= dt;
    if (sp > 22 && this.wakeT <= 0) {
      this.wakeT = b.boosting ? 0.05 : 0.1;
      this.world.ripple(stern, 5, 12 + sp * 0.13, 0.7);
      if (sp > 70) for (const k of [-1, 1]) this.world.spray({ x: bow.x + side.x * k * 6, y: bow.y + side.y * k * 6 }, 1, 8, 34 + sp * 0.15, { x: side.x * k * 40, y: side.y * k * 40 }, 1.5);
    }
  }

  private toDrive(line: number = C.startLine): void {
    this.mode = 'drive';
    this.reachCap = TUNING.pond.maxLine;
    this.cast.reset(line);
    this.flyPos = null;
    this.stroke = null;
    this.shoot = null;
    this.striker = null;
  }

  // ------------------------------------------------------------------ cast

  /** Where words about the cast appear: beside the angler, clear of the aiming mark. */
  private headPos(): { x: number; y: number } {
    const s = this.world.project(this.boat.pos, 34);
    return { x: clamp(s.x - 58, 40, W - 40), y: clamp(s.y, 30, H - 60) };
  }

  private onStroke(r: StrokeResult, t: number): void {
    const at = this.headPos();
    this.stroke = { dir: r.dir, at: t, j: r.judgement };
    this.aimYaw = Math.atan2(this.target.y - this.boat.pos.y, this.target.x - this.boat.pos.x);
    if (r.kind === 'start') this.mode = 'cast';
    if (r.kind === 'collapse') {
      const u = unit(this.boat.pos, this.target);
      const d = Math.min(this.cast.line, this.castDist()) * 0.5;
      const heap = { x: this.boat.pos.x + u.x * d, y: this.boat.pos.y + u.y * d };
      const hs = this.world.project(heap);
      sfx.tangle();
      sfx.slap();
      this.world.splash(heap, 1.4);
      shake(2, 0.3);
      fx.ring(hs.x, hs.y, 4, 26, 0.5, COLORS.miss);
      fx.burst(hs.x, hs.y, 14, COLORS.text, { speed: 45, up: 20, g: 120 });
      fx.word(at.x, at.y - 14, 'TANGLED', COLORS.miss, { big: true, dur: 1 });
      this.spookNear(heap, C.collapseSpook, t);
      this.say('Two bad strokes and the cast collapsed. Click on the beat to start again.', t);
      this.toDrive();
      return;
    }
    if (r.judgement === 'miss') {
      sfx.tangle();
      fx.word(at.x, at.y, r.skipped ? 'missed a beat' : 'off beat', COLORS.miss);
      return;
    }
    const perfect = r.judgement === 'perfect';
    sfx.whip(r.dir === 'forward', perfect ? 1 : 0.5, this.cast.line / C.maxLine);
    this.rodKick = 1;
    fx.word(at.x, at.y, r.judgement, JCOLOR[r.judgement], { dur: 0.4 });
    if (perfect) shake(1, 0.08);
    if (this.cast.streak === 4 && r.kind !== 'deliver') fx.word(at.x, at.y - 16, 'TIGHT LOOPS', COLORS.perfect, { dur: 0.8 });
    if (r.kind === 'deliver') {
      const spread = perfect ? C.scatterPerfect : C.scatterGood;
      let landing = { ...this.target };
      for (let i = 0; i < 12; i++) {
        const a = this.rand() * Math.PI * 2;
        const rr = spread * Math.sqrt(this.rand());
        const p = { x: this.target.x + Math.cos(a) * rr, y: this.target.y + Math.sin(a) * rr };
        if (place.inWater(p, 3)) {
          landing = p;
          break;
        }
      }
      // The fly touches down a set slice of a beat after the stroke, so it lands in time too.
      const landAt = Math.max(t + 0.12, beatTime(music.timing, r.beat + C.shootBeats) + save.offset);
      this.shoot = { at: t, landAt, landing, j: r.judgement };
      this.mode = 'shoot';
      sfx.zip();
    }
  }

  private onHaul(p: Press, t: number): void {
    const j = this.cast.haul(p.time);
    if (!j) return;
    const at = this.headPos();
    if (j === 'miss') {
      fx.word(at.x + 20, at.y + 20, 'early', COLORS.dim, { dur: 0.3 });
      return;
    }
    sfx.haul(j === 'perfect');
    fx.word(at.x + 20, at.y + 20, 'haul', JCOLOR[j], { dur: 0.35 });
    void t;
  }

  private land(t: number): void {
    const sh = this.shoot!;
    const p = sh.landing;
    this.flyPos = { ...p };
    this.lineLen = dist(this.boat.pos, p);
    this.stripLeft = 0;
    this.stripCount = 0;
    this.fishT = 0;
    this.shoot = null;
    this.stroke = null;
    this.mode = 'fish';
    const soft = sh.j === 'perfect';
    const s = this.world.project(p);
    sfx.plop(soft);
    this.world.splash(p, soft ? 0.5 : 0.9);
    fx.ring(s.x, s.y, 1, soft ? 7 : 11, 0.4, COLORS.ring);
    fx.burst(s.x, s.y, soft ? 4 : 9, COLORS.text, { speed: 26, up: 22, g: 110, life: 0.35 });
    this.spookNear(p, soft ? C.landSpookPerfect : C.landSpookGood, t);
    if (!this.fishes.some((f) => f.state === 'hold' && dist(f.pos, p) < TUNING.pond.vision[f.size] + 30)) this.say('Nothing near. SPACE on the beat to strip it back, or CLICK to cast again.', t, 3);
    else this.say('SPACE on the beat to strip.', t, 2.5);
  }

  private spookNear(p: P, radius: number, t: number): void {
    for (const f of this.fishes) {
      if (dist(f.pos, p) > radius) continue;
      spook(f, p, t);
      this.world.splash(f.pos, 0.7);
      sfx.flee();
    }
  }

  // ------------------------------------------------------------------ fishing

  private updateFishing(presses: Press[], t: number, dt: number): void {
    driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
    this.fishT += dt;
    for (const p of presses) {
      if (p.key === 'Space') this.strip(p, t);
      else if (p.key === 'Mouse0') {
        // Pick up straight into the next back cast, keeping the line that is out.
        const keep = this.lineLen;
        const far = this.farReach();
        this.toDrive(keep);
        this.reachCap = far;
        this.onStroke(this.cast.press(p.time, this.castDist()), t);
        return;
      } else if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(p.key)) {
        this.say('Reeled in.', t, 1.2);
        sfx.reel(4);
        this.toDrive();
        return;
      }
      if (this.mode !== 'fish') return;
    }
    let fly = this.flyPos!;
    if (this.stripLeft > 0) {
      const d = Math.min(this.stripLeft, SW.stripSpeed * dt);
      const u = unit(fly, this.boat.pos);
      fly = { x: fly.x + u.x * d, y: fly.y + u.y * d };
      this.stripLeft -= d;
      this.lineLen -= d;
    }
    // The boat drifts: the fly cannot be farther away than the line is long.
    const d = dist(this.boat.pos, fly);
    if (d > this.lineLen) fly = lerpP(this.boat.pos, fly, this.lineLen / d);
    this.flyPos = fly;
    if (this.lineLen <= SW.pickup || this.fishT > SW.maxTime) {
      this.say('Line is in. Cast again.', t, 1.6);
      this.toDrive();
    }
  }

  private strip(p: Press, t: number): void {
    const { beat, error } = nearestBeat(music.timing, p.time, save.offset);
    const j = judge(error);
    this.stripLeft += SW.stripDist;
    this.stripCount++;
    this.rodKick = 0.5;
    const fly = this.flyPos!;
    const s = this.world.project(fly);
    sfx.strip(j === 'perfect' ? 1 : j === 'good' ? 0.5 : 0, this.stripCount);
    this.world.ripple(fly, 2, j === 'miss' ? 7 : 12, 0.4);
    this.world.spray(fly, 2, 14, 30);
    fx.ring(s.x, s.y, 1, 5, 0.25, j === 'miss' ? COLORS.dim : COLORS.ring);
    let watched = false;
    for (const f of this.fishes) {
      if (f.state !== 'follow') continue;
      watched = true;
      const res = onStrip(f, j, fly, t, 1);
      if (res === 'strike' && !this.striker) this.beginStrike(f, beat, t);
      else if (res === 'gain') sfx.interest(f.interest);
      else if (res === 'spook') {
        sfx.flee();
        this.say('Off the beat. It bolted.', t, 2);
      }
    }
    if (watched || j === 'miss') fx.word(s.x, s.y - 11, j === 'miss' ? 'off beat' : j, JCOLOR[j]);
  }

  private beginStrike(f: PondFish, beat: number, t: number): void {
    f.state = 'strike';
    this.striker = f;
    this.strikeBeat = beat + TUNING.take.beatsAfter;
    this.strippedAtStrike = false;
    this.mode = 'strike';
    sfx.strikeCue(beatTime(music.timing, this.strikeBeat) + save.offset);
    void t;
  }

  private updateStrike(presses: Press[], t: number): void {
    const f = this.striker!;
    const fly = this.flyPos!;
    // The fish closes on the fly as the beat comes.
    const due = beatTime(music.timing, this.strikeBeat);
    f.pos = lerpP(f.pos, fly, 0.2);
    f.heading = Math.atan2(fly.y - f.pos.y, fly.x - f.pos.x);
    const s = this.world.project(fly);
    for (const p of presses) {
      const lineHand = p.key === 'Space';
      if (!HIT_KEYS.includes(p.key) && !lineHand) continue;
      const err = p.time - save.offset - due;
      if (err < -TUNING.timing.miss) continue;
      if (lineHand && !TUNING.take.stripSets) {
        this.strippedAtStrike = true;
        fx.word(s.x, s.y - 14, 'CLICK!', COLORS.accent, { dur: 0.4 });
        continue;
      }
      const j = judge(err, GRADE);
      if (j === 'miss') return this.missHook(f, t, err < 0 ? 'Too early' : 'Too late');
      sfx.hooked();
      this.world.splash(fly, 1.8);
      shake(3, 0.2);
      fx.ring(s.x, s.y, 4, 30, 0.4, COLORS.accent);
      fx.burst(s.x, s.y, 16, COLORS.text, { speed: 70, up: 40, g: 160, life: 0.45 });
      this.rodKick = 1.5;
      return this.hook(f, { ...fly }, t);
    }
    if (t - save.offset > due + TUNING.timing.good * windowScale(GRADE)) this.missHook(f, t, this.strippedAtStrike ? 'You kept stripping' : 'Too late');
  }

  private missHook(f: PondFish, t: number, why: string): void {
    sfx.miss();
    f.state = 'hold';
    spook(f, this.flyPos ?? f.pos, t, A.missCooldown);
    this.striker = null;
    this.say(`${why}: it spat the fly. Click on the beat the ring closes.`, t, 3);
    this.mode = 'fish';
  }

  /** The hook is in. Ordinary fish get a little fight; rare ones start the big one. */
  private hook(f: PondFish, at: P, t: number): void {
    const sp = POND[f.species];
    f.state = 'hooked';
    this.striker = null;
    this.dropTrophy();
    const model = buildCreature(sp.look);
    model.group.scale.setScalar(TUNING.pond.showScale[sp.kind]);
    this.world.scene.add(model.group);
    const cm = Math.round(sp.cm[0] + (sp.cm[1] - sp.cm[0]) * this.rand());
    this.hooked = { fish: f, sp, model, pos: { ...at }, from: { ...at }, cm, heading: f.heading, height: 0 };
    if (!sp.fight) return this.beginSmall(at, t);
    this.startFight(at, t, this.strikeBeat);
  }

  // ------------------------------------------------------------------ small fish

  /**
   * An ordinary fish is on. No camera move and no spectacle, but each kind teaches one
   * move of the big fights: the real fight in miniature, played from behind the angler,
   * with the same circles, tracks and HOOK bar as a boss.
   */
  private beginSmall(at: P, t: number): void {
    const h = this.hooked!;
    const sp = h.sp;
    const big = h.cm >= sp.cm[0] + (sp.cm[1] - sp.cm[0]) * TUNING.quick.bigAt;
    const first = this.strikeBeat + TUNING.quick.startBeats;
    const s = this.world.project(at);
    fx.word(s.x, s.y - 26, 'FISH ON', COLORS.accent, { big: true, dur: 0.7 });
    if (big) this.big('A BIG ONE', t);
    this.cleanCatch = false;
    // The boat is where the net is; the notes are on the water in front of it.
    this.fightsStarted++;
    const bs = this.world.project(this.boat.pos, 16);
    const net = { x: Math.round(clamp(bs.x, 200, 280)), y: Math.round(clamp(bs.y, 176, 214)) };
    const maxY = net.y - 34;
    const start = { x: clamp(s.x, 80, W - 80), y: clamp(s.y, 100, maxY) };
    const notes = generatePattern({
      species: sp.key,
      size: 'small',
      bpm: music.baseTempo(),
      seed: Math.floor(this.rand() * 1e9),
      start,
      water: MINI_FIELD,
      net,
      pickup: (4 - (((first % 4) + 4) % 4)) % 4,
      // A big one gets a bar more, and jumps at the end of it.
      cfg: miniCfg(sp, big),
      avoid: { x: net.x, y: net.y, r: 22 },
      maxSpeed: TUNING.quick.miniSpeed * this.lure.swing,
      swing: { axis: net.x, min: 60 * this.lure.swing, maxY },
      noOpen: true,
    });
    this.fight = new Fight(notes, this.lureTiming(first), first, GRADE, save.offset, noteStart(notes[0]));
    this.applyLure(this.fight, t);
    this.net = net;
    this.flyPos = null;
    this.mode = 'mini';
  }

  /** The miniature fight: the same notes and rules as a big one, and none of the fuss. */
  private updateMini(presses: Press[], t: number): void {
    const fight = this.fight!;
    const h = this.hooked!;
    for (const p of presses) if (HIT_KEYS.includes(p.key)) fight.press(p.time, { x: p.x ?? input.x, y: p.y ?? input.y });
    fight.tick(t, { x: input.x, y: input.y }, input.isDown(...HIT_KEYS));
    for (const e of fight.drainEvents()) {
      switch (e.kind) {
        case 'hit':
          sfx.hit(e.judgement === 'perfect', fight.combo);
          sfx.reel(2);
          this.hitAt = t;
          this.rodKick = 0.7;
          this.world.splash(h.pos, 0.5);
          fx.ring(e.at.x, e.at.y, 5, 16, 0.25, JCOLOR[e.judgement!]);
          fx.word(e.at.x, e.at.y - 20, e.judgement!, JCOLOR[e.judgement!], { dur: 0.3 });
          if (e.net) sfx.net();
          break;
        case 'miss':
          sfx.miss();
          this.missAt = t;
          shake(1, 0.12);
          fx.word(e.at.x, e.at.y - 18, 'miss', COLORS.miss);
          break;
        case 'tick':
          sfx.tick(fight.combo);
          this.hitAt = t;
          break;
        case 'tickMiss':
          this.missAt = t;
          fx.word(e.at.x, e.at.y - 18, 'slack', COLORS.miss, { dur: 0.4 });
          break;
        case 'jumpOk':
          this.world.splash(h.pos, 1);
          fx.word(e.at.x, e.at.y - 26, 'nice', COLORS.jump);
          break;
        case 'jumpMiss':
          sfx.miss();
          this.missAt = t;
          fx.word(e.at.x, e.at.y - 26, 'let go!', COLORS.miss);
          break;
        case 'landed':
          this.cleanCatch = fight.accuracy() >= 95;
          this.startFling(t, fight.accuracy(), fight.maxCombo, true);
          return;
        case 'escaped':
          this.say(`It threw the hook. This one is all ${h.sp.teaches ?? 'timing'}.`, t, 3.5);
          this.quickStreak = 0;
          this.last = { species: h.sp.key, quick: true, landed: false };
          this.loseHooked(t);
          this.fight = null;
          this.toDrive();
          return;
      }
    }
  }

  /**
   * The timing a fight starting on `beat` runs on. With the Jig the music slows down on
   * that very beat, and the fight is built on the slow timing; otherwise it is the music's.
   */
  private lureTiming(beat: number): Timing {
    if (this.lure.tempo === 1) return music.timing;
    return music.setTempo(this.lure.tempo, beat);
  }

  /** What the lure does to a fight that is starting. */
  private applyLure(fight: Fight, t: number): void {
    fight.hitScale = TUNING.pond.noteScale * this.lure.noteScale;
    fight.lossScale = this.lure.hookLoss;
    if (this.lure.tempo !== 1) {
      sfx.slowmo();
      this.big('SLOW-MO', t);
    }
  }

  /** After a fight the music goes back to its own tempo, on the next bar. */
  private endSlowmo(): void {
    if (Math.abs(music.tempoFactor() - 1) < 1e-6 && this.lure.tempo === 1) return;
    music.setTempo(1, Math.ceil(this.beatNow / 4) * 4);
  }

  /** For the menu's small-fish test: a random ordinary fish, already on the hook. */
  private startSmallOnly(t: number): void {
    const kinds = POND_ORDER.filter((k) => !POND[k].fight);
    const sp = POND[this.smallPick ?? kinds[Math.floor(this.rand() * kinds.length)]];
    const f = forward(this.boat);
    const side = (this.rand() - 0.5) * 80;
    const at = { x: this.boat.pos.x + f.x * 105 - f.y * side, y: this.boat.pos.y + f.y * 105 + f.x * side };
    const fish = makePondFish(98, at, sp.key, sp.tier, t, 0);
    fish.state = 'hooked';
    this.dropTrophy();
    const model = buildCreature(sp.look);
    model.group.scale.setScalar(TUNING.pond.showScale[sp.kind]);
    this.world.scene.add(model.group);
    const cm = Math.round(sp.cm[0] + (sp.cm[1] - sp.cm[0]) * this.rand());
    this.hooked = { fish, sp, model, pos: { ...at }, from: { ...at }, cm, heading: 0, height: 0 };
    this.flyPos = { ...at };
    this.strikeBeat = Math.ceil(this.beatNow);
    this.aimYaw = Math.atan2(at.y - this.boat.pos.y, at.x - this.boat.pos.x);
    sfx.hooked();
    this.beginSmall(at, t);
  }

  private loseHooked(t: number): void {
    const h = this.hooked;
    if (!h) return;
    this.endSlowmo();
    this.world.scene.remove(h.model.group);
    h.fish.state = 'gone';
    h.fish.respawnAt = t + TUNING.pond.respawn;
    this.hooked = null;
    sfx.escaped();
  }

  // ------------------------------------------------------------------ fight

  private fightRig(focus: P, pump = 0): Rig {
    const fx_ = Math.cos(this.fightYaw);
    const fy = Math.sin(this.fightYaw);
    // It looks at the water ahead of the boat, which leaves the boat at the bottom
    // middle of the screen and the rest of the screen to the fish.
    const lx = focus.x + fx_ * K.fightAhead;
    const ly = focus.y + fy * K.fightAhead;
    return {
      pos: new THREE.Vector3(lx - fx_ * K.fightBack, K.fightHeight, ly - fy * K.fightBack),
      look: new THREE.Vector3(lx, 0, ly),
      fov: K.fightFov * (1 - pump),
    };
  }

  private driveRig(): Rig {
    const fx_ = Math.cos(this.camYaw);
    const fy = Math.sin(this.camYaw);
    const b = this.boat.pos;
    // While casting it backs off and rises, so the back cast behind the rod is in view.
    const cv = smooth(this.castView);
    const back = K.back + K.castBack * cv;
    return {
      pos: new THREE.Vector3(b.x - fx_ * back, K.up + K.castUp * cv + this.airY * 0.6, b.y - fy * back),
      look: new THREE.Vector3(b.x + fx_ * K.ahead, this.airY * 0.8, b.y + fy * K.ahead),
      fov: K.fov + (juice.on ? K.boostFov * this.boostView + 4 * this.boostPunch : 0),
    };
  }

  private startFightOnly(key: string, t: number): void {
    const sp = POND[key]?.fight ? POND[key] : POND.bogwump;
    const f = makePondFish(99, { x: this.boat.pos.x + 60, y: this.boat.pos.y - 130 }, sp.key, sp.tier, t, 0);
    f.state = 'hooked';
    const model = buildCreature(sp.look);
    model.group.scale.setScalar(TUNING.pond.showScale[sp.kind]);
    this.world.scene.add(model.group);
    this.hooked = { fish: f, sp, model, pos: { ...f.home }, from: { ...f.home }, cm: Math.round((sp.cm[0] + sp.cm[1]) / 2), heading: 0, height: 0 };
    this.startFight(f.home, t);
  }

  /** `hookBeat` is the beat the hook was set on; the first note comes a set number of beats later. */
  private startFight(at: P, t: number, hookBeat?: number): void {
    const h = this.hooked!;
    this.fightsStarted++;
    this.act = 0;
    this.fightYaw = this.camYaw;
    this.fightYaw0 = this.camYaw;
    this.trail = [];
    this.camKick = { x: 0, y: 0 };
    this.focus = { ...this.boat.pos };
    this.overTarget = 1;
    const delay = Math.max(1, Math.round(F.startDelayBeats));
    const startBeat = hookBeat !== undefined ? hookBeat + delay : nextBeatOnGrid(music.timing, t, (delay * 60) / music.timing.bpm, 1, save.offset);
    const pickup = (4 - (((startBeat % 4) + 4) % 4)) % 4;
    // Where the hooked fish will be on the overhead screen, kept on the field and off the boat.
    const rig = this.fightRig(this.boat.pos);
    const bs = this.world.project(this.boat.pos, 0, rig);
    this.net = { x: Math.round(bs.x), y: Math.round(bs.y) };
    const NET = this.net;
    const s = this.world.project(at, 0, rig);
    // On screen the fish always starts level with the boat or above it, never below.
    let start: P = { x: clamp(s.x, 40, W - 40), y: clamp(s.y, 42, NET.y - 4) };
    if (dist(start, NET) < BOAT_CLEAR + 16) {
      const u = dist(start, NET) < 1 ? { x: 0, y: -1 } : unit(NET, start);
      start = { x: NET.x + u.x * (BOAT_CLEAR + 16), y: Math.min(NET.y - 4, NET.y + u.y * (BOAT_CLEAR + 16)) };
    }
    const notes = generatePattern({
      species: h.sp.key,
      size: h.sp.tier,
      bpm: music.timing.bpm,
      seed: Math.floor(this.rand() * 1e9) + this.fightsStarted,
      start,
      water: FIELD,
      net: NET,
      pickup,
      cfg: h.sp.fight!,
      avoid: { x: NET.x, y: NET.y, r: BOAT_CLEAR },
      // Big swings left, right and forward. Only the net brings it back to the boat.
      maxSpeed: TUNING.pond.swingSpeed * this.lure.swing,
      swing: { axis: NET.x, min: TUNING.pond.swingMin * this.lure.swing, maxY: NET.y - 50 },
      escalate: true,
    });
    this.fight = new Fight(notes, this.lureTiming(startBeat), startBeat, GRADE, save.offset, noteStart(notes[0]));
    this.applyLure(this.fight, t);
    this.boat.vel = { x: forward(this.boat).x * this.boat.speed, y: forward(this.boat).y * this.boat.speed };
    this.jumped.clear();
    this.tugged.clear();
    this.splashed.clear();
    this.comboTier = 0;
    this.towed = 0;
    this.hitAt = -9;
    this.missAt = -9;
    this.flyPos = null;
    this.mode = 'fight';
    // The first lunge.
    tug(this.boat, at, TOW.jump * 0.6);
    this.world.splash(at, 2.2);
    this.big(h.sp.kind === 'monster' ? 'SOMETHING BIG' : 'FISH ON', t);
    sfx.hooked();
    shake(3, 0.3);
  }

  /**
   * The creature's own instrument plays the note you just hit: you are playing its
   * melody over the main track. Low on the left of the screen, high on the right, always
   * on the chord of the bar. A hit a hair early sounds exactly on the beat.
   */
  private sing(x: number, t: number, loud: number): void {
    const fight = this.fight!;
    const v = this.hooked?.sp.voice;
    if (!v) return void sfx.hit(loud >= 1, fight.combo);
    const absBeat = fight.startBeat + Math.round(fight.beat(t) * 2) / 2;
    const n = pitchFor(x, absBeat, v);
    sfx.voice(v.wave, n.freq, n.harmony, beatTime(music.timing, absBeat), v.ring, v.vol * loud, v.slide);
  }

  /**
   * Which way the overhead camera faces at fight beat `b`. Every hold is the fish
   * swinging right round the boat: the view (and so the boat) turns half a circle over it.
   */
  private spinAt(b: number): number {
    let yaw = this.fightYaw0;
    for (const n of this.fight?.notes ?? []) {
      if (n.kind !== 'run') continue;
      const k = clamp((b - n.beat) / (n.end - n.beat), 0, 1);
      const dir = n.path[n.path.length - 1].x >= n.path[0].x ? 1 : -1;
      yaw += dir * Math.PI * smooth(k);
    }
    return yaw;
  }

  /** A tug in the direction from one place on the fight screen to another. */
  private tugAlong(from: P, to: P, amount: number): void {
    const a = this.world.unproject(from.x, from.y);
    const b = this.world.unproject(to.x, to.y);
    if (!a || !b || dist(a, b) < 0.01) return;
    tugDir(this.boat, { x: b.x - a.x, y: b.y - a.y }, amount * (1 + 0.3 * this.act));
    const cu = unit(a, b);
    if (juice.on) this.camKick = { x: this.camKick.x + cu.x * K.kick * J, y: this.camKick.y + cu.y * K.kick * J };
    // The bow digs in the way it was yanked.
    const u = unit(a, b);
    const bow = { x: this.boat.pos.x + u.x * 22, y: this.boat.pos.y + u.y * 22 };
    this.world.splash(bow, 0.5 + amount / 180);
  }

  private big(s: string, t: number): void {
    this.bigText = s;
    this.bigAt = t;
  }

  private updateFight(presses: Press[], t: number, dt: number): void {
    const fight = this.fight!;
    const h = this.hooked!;
    const cur = { x: input.x, y: input.y };
    for (const p of presses) if (HIT_KEYS.includes(p.key)) fight.press(p.time, { x: p.x ?? input.x, y: p.y ?? input.y });
    fight.tick(t, cur, input.isDown(...HIT_KEYS));

    // Three rounds. Each one the creature is bigger, pulls harder and the water turns.
    const act = Math.min(2, Math.floor(fight.progress(t) * 3));
    if (act > this.act) {
      this.act = act;
      this.big(act === 1 ? 'ROUND 2' : 'FINAL ROUND', t);
      shake(4, 0.3);
      sfx.hooked();
      this.world.splash(h.pos, 3.5);
      this.world.ripple(h.pos, 10, 200, 1);
      this.flashAt = t;
    }
    // The fish drags the boat on each note, not all the time, and it drags it the way it
    // is about to go: toward the next note, or along the track for a hold.
    const b = fight.beat(t);
    fight.notes.forEach((n, i) => {
      if (this.tugged.has(i) || b < n.beat) return;
      this.tugged.add(i);
      if (n.kind === 'tap' && n.net) return; // that one is yours
      const here = noteStart(n);
      const next = fight.notes[i + 1];
      const there = n.kind === 'run' ? n.path[n.path.length - 1] : next ? noteStart(next) : here;
      const amount = n.kind === 'jump' ? TOW.jump : TOW.tug;
      // Nowhere new to go (a shake on the spot): it pulls straight away from the boat.
      if (dist(here, there) < 6) this.tugAlong(this.net, here, amount);
      else this.tugAlong(here, there, amount);
      // BOOM: the fish has slammed to a stop here and is off again.
      const big = dist(here, there) > 60;
      this.world.splash(h.pos, big ? 1.5 : 0.8);
      if (big) {
        this.world.ripple(h.pos, 6, 70, 0.6);
        sfx.boom();
        shake(2, 0.12);
        this.swingAt = t;
        this.swingDir = Math.sign(there.x - here.x);
      }
    });
    // Jumps are tricks.
    fight.notes.forEach((n, i) => {
      if (n.kind !== 'jump' || this.jumped.has(i) || b < n.beat) return;
      this.jumped.add(i);
      const s = fight.fishAt(t);
      const rock = !this.isle && ROCKS.some((k) => k.kind === 'rock' && dist(k, h.pos) < k.r + 70);
      const name = rock ? 'ROCK GRIND' : TRICKS[(this.fightsStarted * 3 + i) % TRICKS.length];
      fx.word(s.x, clamp(s.y - 44, 30, H - 40), name, COLORS.jump, { big: true, dur: 0.9 });
      fx.ring(s.x, s.y, 4, 34, 0.5, COLORS.text);
      fx.burst(s.x, s.y, 22, COLORS.text, { speed: 80, up: 60, g: 200, life: 0.6 });
      sfx.splash();
      this.world.splash(h.pos, 2.4);
      shake(3, 0.25);
    });
    // And it comes back down.
    fight.notes.forEach((n, i) => {
      if (n.kind !== 'jump' || this.splashed.has(i) || b < n.beat + 0.8) return;
      this.splashed.add(i);
      this.world.splash(h.pos, 2.8);
      sfx.splash();
      shake(2, 0.15);
    });

    for (const e of fight.drainEvents()) {
      switch (e.kind) {
        case 'hit': {
          const perfect = e.judgement === 'perfect';
          this.sing(e.at.x, t, perfect ? 1 : 0.7);
          sfx.reel(perfect ? 3 : 2);
          this.hitAt = t;
          this.rodKick = 1;
          this.world.splash(h.pos, perfect ? 1.2 : 0.8);
          fx.ring(e.at.x, e.at.y, 6, perfect ? 26 : 18, 0.3, JCOLOR[e.judgement!]);
          fx.burst(e.at.x, e.at.y, perfect ? 14 : 8, perfect ? COLORS.perfect : COLORS.text, { speed: 70, up: 30, g: 150, life: 0.4 });
          fx.word(e.at.x, e.at.y - 20, e.judgement!, JCOLOR[e.judgement!], { dur: 0.35 });
          if (perfect && fight.combo >= 5) shake(1, 0.08);
          if (e.net) {
            sfx.net();
            fx.burst(e.at.x, e.at.y, 30, COLORS.accent, { speed: 110, up: 60, g: 180, life: 0.7 });
            shake(4, 0.3);
          }
          break;
        }
        case 'miss':
          sfx.miss();
          this.missAt = t;
          tug(this.boat, h.pos, TOW.miss);
          this.world.splash(h.pos, 1.5);
          shake(3, 0.2);
          fx.word(e.at.x, e.at.y - 18, 'miss', COLORS.miss);
          break;
        case 'tick':
          this.sing(e.at.x, t, 0.5);
          this.hitAt = t;
          // Along a hold it keeps towing, a little, the way the track runs.
          this.tugAlong(fight.fishAt(t), fight.fishAt(t + 0.06), TOW.run);
          this.world.spray(h.pos, 3, 26, 50);
          fx.burst(e.at.x, e.at.y, 3, COLORS.run, { speed: 30, life: 0.25, up: 10 });
          break;
        case 'tickMiss':
          this.missAt = t;
          fx.word(e.at.x, e.at.y - 18, 'slack', COLORS.miss, { dur: 0.4 });
          break;
        case 'jumpOk':
          this.hitAt = t;
          fx.word(e.at.x, e.at.y - 26, 'nice', COLORS.jump);
          break;
        case 'jumpMiss':
          sfx.miss();
          this.missAt = t;
          shake(3, 0.2);
          fx.word(e.at.x, e.at.y - 26, 'let go!', COLORS.miss);
          break;
        case 'landed':
          this.startFling(t, fight.accuracy(), fight.maxCombo, false);
          return;
        case 'escaped': {
          const sp = h.sp;
          this.card = { at: t, landed: false, sp, cm: h.cm, accuracy: fight.accuracy(), combo: fight.maxCombo, fresh: false, quick: false };
          this.loseHooked(t);
          this.fight = null;
          this.mode = 'card';
          return;
        }
      }
    }

    // Every ten in a row gets called out, however it was reached.
    const tier = Math.floor(fight.combo / 10);
    if (tier > this.comboTier) {
      this.big(`x${tier * 10}`, t);
      shake(2, 0.15);
    }
    this.comboTier = tier;

    const before = { ...this.boat.pos };
    if (towBoat(this.boat, h.pos, dt)) {
      const s = this.world.project(this.boat.pos, 20);
      sfx.stamp();
      this.world.splash(this.boat.pos, 2);
      shake(4, 0.25);
      fx.word(s.x, s.y - 20, 'BONK', COLORS.accent, { big: true, dur: 0.5 });
    }
    this.towed += dist(before, this.boat.pos);
  }

  /** The catch leaves the water and lands in the boat. */
  private startFling(t: number, accuracy: number, combo: number, quick: boolean): void {
    this.endSlowmo();
    const h = this.hooked!;
    const fresh = !pond.catches.some((c) => c.species === h.sp.key);
    pond.catches.push({ species: h.sp.key, cm: h.cm, accuracy, combo, at: Date.now() });
    persistPond();
    // and into the cooler, to sell to the keeper, if there is room
    if (this.isle) {
      if (stow(pack, h.sp.key, h.cm)) persistPack();
      else this.say('The cooler is full. The lighthouse keeper buys fish.', t, 3);
    }
    this.card = { at: 0, landed: true, sp: h.sp, cm: h.cm, accuracy, combo, fresh, quick };
    this.fling = { from: new THREE.Vector3(h.pos.x, h.height, h.pos.y), at: t, dur: quick ? 0.45 : 60 / music.timing.bpm };
    this.last = { species: h.sp.key, quick, landed: true };
    h.model.reveal(1);
    h.fish.state = 'gone';
    h.fish.respawnAt = t + TUNING.pond.respawn;
    this.flyPos = null;
    this.fight = quick ? null : this.fight;
    this.mode = 'fling';
    sfx.splash();
    this.world.splash(h.pos, quick ? 1.6 : 3);
    sfx.landed(15 / music.timing.bpm);
    const s = this.world.project(h.pos);
    fx.burst(s.x, s.y, 26, COLORS.text, { speed: 90, up: 70, g: 200, life: 0.6 });
    if (!quick) this.big('LANDED', t);
  }

  private updateFling(t: number, dt: number): void {
    const fl = this.fling!;
    const h = this.hooked!;
    if (this.over > 0.5) towBoat(this.boat, null, dt);
    else driveBoat(this.boat, 0, 0, dt, 1, B.castDrag);
    const k = clamp((t - fl.at) / fl.dur, 0, 1);
    const to = new THREE.Vector3(this.boat.pos.x, 9, this.boat.pos.y);
    const p = fl.from.clone().lerp(to, k);
    p.y += Math.sin(k * Math.PI) * (this.card?.quick ? 90 : 165) * J;
    h.pos = { x: p.x, y: p.z };
    h.height = p.y;
    h.model.group.rotation.z = k * Math.PI * 4;
    if (k >= 1) {
      // It is in the boat. It stays there, across the deck, until the next cast.
      const s = this.world.project(this.boat.pos, 10);
      sfx.stamp();
      shake(3, 0.2);
      fx.burst(s.x, s.y, 14, COLORS.accent, { speed: 60, up: 40, g: 160, life: 0.5 });
      this.trophy = h.model;
      this.hooked = null;
      this.fling = null;
      this.fight = null;
      const cd = this.card!;
      if (cd.quick) {
        // No card for an ordinary fish: a banner, and straight back to fishing.
        this.quickStreak++;
        const clean = this.cleanCatch;
        const bits = [`${cd.cm} cm`];
        if (cd.fresh) bits.push('NEW');
        if (clean) bits.push('clean');
        if (this.quickStreak > 1) bits.push(`${this.quickStreak} in a row`);
        this.toast = { title: cd.sp.name.toUpperCase(), sub: bits.join('   '), until: t + TUNING.quick.toast, color: cd.fresh ? COLORS.accent : COLORS.text };
        // Shown off small and briefly, so it never hides the water you are about to cast at.
        this.trophy?.group.scale.setScalar(1.5);
        this.autoToss = t + 0.9;
        this.card = null;
        this.toDrive();
        return;
      }
      // A monster coming down on the deck, on the beat.
      this.flashAt = t;
      this.hopV = B.hop * 0.8;
      this.hopY = 0.01;
      shake(6, 0.4);
      this.world.splash(this.boat.pos, 4);
      this.world.ripple(this.boat.pos, 10, 160, 0.8);
      this.world.ripple(this.boat.pos, 10, 260, 1.2);
      sfx.boom();
      this.card!.at = t;
      this.mode = 'card';
    }
  }

  private closeCard(t: number): void {
    // The catch goes back over the side. It was only ever visiting.
    if (this.trophy) {
      const f = forward(this.boat);
      const g = this.trophy.group;
      this.tossed = { model: this.trophy, at: t, from: g.position.clone(), to: { x: this.boat.pos.x - f.y * 85, y: this.boat.pos.y + f.x * 85 }, size: clamp((g.scale.x * 30) / 45, 0.9, 3) };
      this.trophy = null;
    }
    if (this.over > 0.5) this.camYaw = this.fightYaw;
    if (this.rush && this.card) {
      this.rush.results.push({ key: this.card.sp.key, landed: this.card.landed, accuracy: this.card.accuracy });
      this.rush.at++;
      this.rush.next = 0;
      this.rush.cardAt = 0;
    }
    this.card = null;
    this.overTarget = 0;
    this.toDrive();
    this.say('W A S D drives. Bigger shadows are out past the middle.', t, 4);
  }

  private dropTrophy(): void {
    if (!this.trophy) return;
    this.world.scene.remove(this.trophy.group);
    this.trophy = null;
  }

  private clearCatch(): void {
    if (this.hooked) this.world.scene.remove(this.hooked.model.group);
    this.hooked = null;
    this.dropTrophy();
    if (this.tossed) this.world.scene.remove(this.tossed.model.group);
    this.tossed = null;
    this.fight = null;
    this.fling = null;
    this.card = null;
    this.striker = null;
  }

  // ------------------------------------------------------------------ fish, camera, world

  private updateFishes(t: number, dt: number): void {
    const fly = this.mode === 'fish' || this.mode === 'strike' ? this.flyPos : null;
    this.fishes.forEach((f, i) => {
      if (f.state === 'gone') {
        // Not while you are sitting on top of the spot.
        if (t >= f.respawnAt && (dist(this.boat.pos, f.home) > 120 || this.empty.has(i))) this.fishes[i] = this.spawn(i, t, poolFor(this.spots[i], this.night));
        return;
      }
      // On the island, only the fish on the boat's own water are about (and see the fly).
      const here = !this.isle || Math.abs((f.level ?? 0) - this.rootY) < 1;
      if (this.isle && (!here || dist(f.pos, this.boat.pos) > 4000)) return;
      // The boat itself scares fish it runs over.
      if (f.state === 'hold' && this.mode === 'drive' && Math.abs(this.boat.speed) > 40 && dist(f.pos, this.boat.pos) < 34) spook(f, this.boat.pos, t, 4);
      // A fish behind the lagoon wall only sees a fly cast from inside.
      const seen = this.spots[f.spot]?.walled && !inLagoon(this.boat.pos) ? null : fly;
      stepPondFish(f, t, dt, seen, this.beatNow);
    });
  }

  private updateCamera(dt: number): void {
    if (this.isle) return this.updateIsleCamera(dt);
    // Behind the angler, swinging round a little after the boat does.
    if (this.overTarget === 0) this.camYaw += angDiff(this.boat.heading, this.camYaw) * Math.min(1, 3.2 * dt);
    const rate = dt / ((K.swoopBeats * 60) / music.timing.bpm);
    this.over = clamp(this.over + clamp(this.overTarget - this.over, -rate, rate), 0, 1);
    this.focus = lerpP(this.focus, this.boat.pos, Math.min(1, K.follow * dt));
    const casting = this.mode === 'cast' || this.mode === 'shoot';
    this.castView = clamp(this.castView + (casting ? 1 : -1) * 3 * dt, 0, 1);
    const wantView = this.mode === 'drive' && this.boat.boosting ? clamp((this.boat.speed - B.maxSpeed) / (B.boostSpeed - B.maxSpeed), 0, 1) : 0;
    this.boostView += clamp(wantView - this.boostView, -3 * dt, 3 * dt);
    this.boostPunch = Math.max(0, this.boostPunch - 5 * dt);
    this.camKick = { x: this.camKick.x * Math.exp(-9 * dt), y: this.camKick.y * Math.exp(-9 * dt) };
    const s = smooth(this.over);
    // The picture punches in on every beat of a fight.
    const phase = this.beatNow - Math.floor(this.beatNow);
    const pump = juice.on && this.mode === 'fight' && this.fight?.state === 'running' ? K.pump * J * (1 + 0.5 * this.act) * Math.exp(-phase / K.pumpDecay) : 0;
    if (this.mode === 'fight' && this.fight) this.fightYaw = this.spinAt(this.fight.beat(now()));
    const a = this.driveRig();
    const b = this.fightRig({ x: this.focus.x + this.camKick.x, y: this.focus.y + this.camKick.y }, pump);
    this.world.setCamera(s <= 0 ? a : s >= 1 ? b : { pos: a.pos.lerp(b.pos, s), look: a.look.lerp(b.look, s), fov: a.fov + (b.fov - a.fov) * s });
  }

  /**
   * On the island: the island's own camera (it keeps out of the cliffs), swooping up to the
   * same overhead view as the lake for a fight. This scene's things sit in the island at
   * the height of the boat's water, so the two cameras are the same but for that height.
   */
  private updateIsleCamera(dt: number): void {
    const isle = this.isle!;
    // Slow (ready to cast) or fishing: look down at the water instead of up at the scenery.
    const fishy = this.mode !== 'drive' || (isle.floating && Math.abs(this.boat.speed) < TUNING.island.fishSpeed);
    isle.lookDown = clamp(isle.lookDown + (fishy ? 1 : -1) * 1.5 * dt, 0, 1);
    isle.follow(dt, now());
    if (isle.floating) this.rootY = isle.height;
    this.liftY = isle.height + isle.hop - this.rootY;
    const rate = dt / ((K.swoopBeats * 60) / music.timing.bpm);
    this.over = clamp(this.over + clamp(this.overTarget - this.over, -rate, rate), 0, 1);
    this.focus = lerpP(this.focus, this.boat.pos, Math.min(1, K.follow * dt));
    this.camKick = { x: this.camKick.x * Math.exp(-9 * dt), y: this.camKick.y * Math.exp(-9 * dt) };
    const phase = this.beatNow - Math.floor(this.beatNow);
    const pump = juice.on && this.mode === 'fight' && this.fight?.state === 'running' ? K.pump * J * (1 + 0.5 * this.act) * Math.exp(-phase / K.pumpDecay) : 0;
    if (this.mode === 'fight' && this.fight) this.fightYaw = this.spinAt(this.fight.beat(now()));
    const r = isle.camRig();
    const lift = new THREE.Vector3(0, this.rootY, 0);
    const a: Rig = { pos: r.pos.sub(lift), look: r.look.sub(lift), fov: r.fov };
    const s = smooth(this.over);
    const b = this.fightRig({ x: this.focus.x + this.camKick.x, y: this.focus.y + this.camKick.y }, pump);
    this.world.setCamera(s <= 0 ? a : s >= 1 ? b : { pos: a.pos.lerp(b.pos, s), look: a.look.lerp(b.look, s), fov: a.fov + (b.fov - a.fov) * s });
    // and the island's camera to match
    const lc = this.world.camera;
    const ic = isle.world3d.camera;
    ic.position.copy(lc.position).add(lift);
    ic.quaternion.copy(lc.quaternion);
    ic.fov = lc.fov;
    ic.updateProjectionMatrix();
    ic.updateMatrixWorld();
    this.world.scene.position.y = this.rootY;
  }

  /** Puts every 3D thing where the game says it is. */
  private syncWorld(t: number, dt: number): void {
    const w = this.world;
    const phase = this.beatNow - Math.floor(this.beatNow);
    const beatKick = Math.exp(-phase / 0.2);
    w.pulseWater(beatKick, this.boat.pos);

    // Boat: bobs on the beat, leans into turns and tugs.
    const bg = w.boat;
    const up = Math.max(this.airY, this.climb, this.liftY);
    bg.position.set(this.boat.pos.x, (up > 0 ? 0 : -B.bob * J * beatKick) + this.hopY * J + up, this.boat.pos.y);
    // A wipeout spins it round once.
    const wipe = clamp((t - this.wipeAt) / ((60 / music.timing.bpm) * 1.2), 0, 1);
    bg.rotation.set(0, -this.boat.heading + (wipe < 1 ? Math.PI * 2 * smooth(wipe) : 0), 0);
    w.boatShadow.visible = up > 2;
    if (w.boatShadow.visible) {
      w.boatShadow.position.set(this.boat.pos.x, 0.4, this.boat.pos.y);
      w.boatShadow.rotation.y = -this.boat.heading;
      w.boatShadow.scale.setScalar(Math.max(0.35, 1 - up / 260));
    }
    const lean = this.mode === 'fight' ? clamp((this.boat.vel.x * -Math.sin(this.boat.heading) + this.boat.vel.y * Math.cos(this.boat.heading)) / (300 / J), -0.3 * J, 0.3 * J) : 0;
    bg.rotateX(lean + (this.mode === 'drive' ? clamp(this.boat.speed / 900, -0.1, 0.14) * 0 : 0));
    // The bow comes up with speed, and well up on the boost.
    bg.rotateZ(this.mode === 'drive' ? clamp((this.boat.speed * J) / 1100, -0.05, 0.6) : 0);
    if (this.jump) {
      // Nose up going up, nose down coming down, and the trick on top of that.
      const k = (t - this.jump.t0) / (this.jump.landTime - this.jump.t0);
      bg.rotateZ(0.35 * (1 - 2 * clamp(k, 0, 1)));
      const tr = this.jump.trickAt(this.beatNow);
      if (tr) {
        const a = Math.PI * 2 * smooth(tr.k);
        if (tr.kind === 'front') bg.rotateZ(-a);
        else if (tr.kind === 'back') bg.rotateZ(a);
        else bg.rotateY(tr.kind === 'spinL' ? a : -a);
      }
    } else if (this.climb > 0) bg.rotateZ(Math.atan2(JT.rampHeight, JT.rampLen));

    // Angler faces what they are doing; the rod follows the stroke.
    let faceWorld = this.boat.heading;
    let tilt = -0.45;
    if (this.mode === 'cast' || this.mode === 'shoot') {
      faceWorld = this.aimYaw;
      tilt = this.stroke?.dir === 'back' ? 0.6 : -0.8;
    } else if (this.flyPos && (this.mode === 'fish' || this.mode === 'strike')) {
      faceWorld = Math.atan2(this.flyPos.y - this.boat.pos.y, this.flyPos.x - this.boat.pos.x);
      tilt = this.mode === 'fish' ? -1.0 : -0.5;
    } else if (this.hooked && (this.mode === 'fight' || this.mode === 'fling' || this.mode === 'mini')) {
      faceWorld = Math.atan2(this.hooked.pos.y - this.boat.pos.y, this.hooked.pos.x - this.boat.pos.x);
      tilt = -0.55;
    }
    this.rodKick = Math.max(0, this.rodKick - dt * 6);
    this.rodTilt += (tilt + this.rodKick * 0.45 * Math.sqrt(J) - this.rodTilt) * Math.min(1, 22 * dt);
    w.angler.rotation.y = -(faceWorld - this.boat.heading);
    w.rod.rotation.z = this.rodTilt;

    // Fish shadows.
    this.fishes.forEach((f, i) => {
      const key = f.species;
      if (this.shadowKey[i] !== key) {
        if (this.shadows[i]) w.scene.remove(this.shadows[i]!);
        const look = POND[key].look;
        const sh = buildShadow(look.len * TUNING.pond.shadowScale, look.girth * TUNING.pond.shadowScale);
        if (look.extras?.includes('lantern')) {
          const dot = new THREE.Mesh(new THREE.CircleGeometry(2.6, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe36a' }));
          dot.position.set(look.len * 0.45 * TUNING.pond.shadowScale, 0.1, 0);
          sh.add(dot);
        }
        w.scene.add(sh);
        this.shadows[i] = sh;
        this.shadowKey[i] = key;
      }
      const sh = this.shadows[i]!;
      sh.visible = f.state !== 'gone' && f.state !== 'hooked' && (!this.isle || (Math.abs((f.level ?? 0) - this.rootY) < 1 && dist(f.pos, this.boat.pos) < 4000));
      // At night a shadow is only plain to see in the lantern's light; beyond it, it fades into the water.
      const n = nightness(this.phase);
      const lamp = TUNING.day.lampRadius * (this.isle ? lampScale(pack) : 1);
      const out = clamp((dist(f.pos, this.boat.pos) - lamp * 0.75) / (lamp * 0.5), 0, 1);
      const mat = (sh.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.color.set(SHADOW_DAY).lerp(SHADOW_NIGHT, n).lerp((w.water.material as THREE.MeshBasicMaterial).color, n * out * 0.88);
      sh.position.set(f.pos.x, 0.3, f.pos.y);
      sh.rotation.y = -f.heading;
      const busy = f.state === 'follow' || f.state === 'flee' || f.state === 'strike';
      const tail = sh.getObjectByName('tail');
      if (tail) tail.rotation.y = Math.sin((this.beatNow + f.spot * 0.5) * Math.PI * 2 * (busy ? 2 : 1)) * 0.5;
    });

    // The fly.
    w.fly.visible = !!this.flyPos;
    (w.fly.material as THREE.MeshBasicMaterial).color.set(this.lure.color);
    if (this.flyPos) w.fly.position.set(this.flyPos.x, 0.8, this.flyPos.y);

    // The hooked creature.
    const h = this.hooked;
    if (h) {
      if (this.mode === 'mini' && this.fight) {
        // The little fight: the fish is wherever on the water its place on the screen is.
        const fight = this.fight;
        const s = fight.fishAt(t);
        const next = w.unproject(s.x, s.y) ?? h.pos;
        if (dist(next, h.pos) > 0.4) h.heading += angDiff(Math.atan2(next.y - h.pos.y, next.x - h.pos.x), h.heading) * Math.min(1, 14 * dt);
        h.pos = next;
        let lift = 0;
        const b = fight.beat(t);
        for (const n of fight.notes) {
          if (n.kind !== 'jump') continue;
          const d = (b - n.beat) / 0.8;
          if (d >= 0 && d < 1) lift = Math.sin(d * Math.PI) * 34;
        }
        h.height = lift;
        h.model.group.rotation.set(0, -h.heading, 0);
        h.model.reveal(1);
      } else if (this.mode === 'fight' && this.fight) {
        const fight = this.fight;
        const s = fight.fishAt(t);
        const sv = smooth(this.over);
        const under = w.unproject(s.x, s.y) ?? h.pos;
        const final = w.unproject(s.x, s.y, this.fightRig(this.focus)) ?? under;
        // A wake behind it whenever it moves fast, which with these swings is most of the time.
        const moved = dist(under, h.pos);
        if (sv >= 1 && moved > 2.5) {
          w.spray(h.pos, Math.min(5, Math.round(moved / 2)), 26, 55);
          if (moved > 7) w.ripple(h.pos, 4, 26, 0.4);
        }
        this.trail.push({ x: s.x, y: s.y });
        if (this.trail.length > 7) this.trail.shift();
        const next = sv >= 1 ? under : lerpP(h.from, final, sv);
        if (dist(next, h.pos) > 0.4) h.heading += angDiff(Math.atan2(next.y - h.pos.y, next.x - h.pos.x), h.heading) * Math.min(1, 14 * dt);
        h.pos = next;
        // Out of the water on a jump, with a flip.
        let lift = 0;
        let spin = 0;
        const b = fight.beat(t);
        fight.notes.forEach((n, i) => {
          if (n.kind !== 'jump') return;
          const d = (b - n.beat) / 0.8;
          if (d >= 0 && d < 1) {
            lift = Math.sin(d * Math.PI) * 70 * J * (1 + 0.4 * this.act);
            spin = d * Math.PI * 2 * (1 + (i % 2));
          }
        });
        h.height = lift;
        h.model.group.rotation.set(0, -h.heading, 0);
        h.model.group.rotateZ(spin);
        // It comes up out of the dark as you win it, and all at once in the air.
        h.model.reveal(lift > 2 ? 1 : 0.3 + 0.7 * fight.caught());
        // Every round it is bigger, and it throbs with the beat.
        h.model.group.scale.setScalar(TUNING.pond.showScale[h.sp.kind] * (1 + 0.22 * this.act + 0.05 * Math.exp(-phase / 0.2)));
        if (t - this.hitAt < 0.07) h.model.reveal(2);
      }
      const half = h.sp.look.girth * 0.1 * TUNING.pond.showScale[h.sp.kind]; // it rides high, so its whole back shows
      h.model.group.position.set(h.pos.x, h.height - (this.mode === 'fling' ? 0 : half), h.pos.y);
      h.model.tail.rotation.y = Math.sin(t * 26) * 0.6;
    }
    if (this.trophy) {
      const g = this.trophy.group;
      g.position.set(this.boat.pos.x, 9 - B.bob * beatKick, this.boat.pos.y);
      g.rotation.set(0, -this.boat.heading + Math.PI / 2, 0);
      this.trophy.tail.rotation.y = Math.sin(t * 9) * 0.5;
    }
    if (this.tossed) {
      const ts = this.tossed;
      const k = clamp((t - ts.at) / 0.55, 0, 1);
      const g = ts.model.group;
      g.position.set(ts.from.x + (ts.to.x - ts.from.x) * k, ts.from.y * (1 - k) + Math.sin(k * Math.PI) * 60, ts.from.z + (ts.to.y - ts.from.z) * k);
      g.rotateZ(dt * 14);
      if (k >= 1) {
        this.world.splash(ts.to, ts.size);
        sfx.plop(false);
        w.scene.remove(g);
        this.tossed = null;
      }
    }
    // The light of the time of day, and the water turning through the rounds of a fight.
    const tintTo = this.mode === 'fight' && this.act > 0 ? 0.7 : 0;
    this.tintAmt += clamp(tintTo - this.tintAmt, -2.5 * dt, 2.5 * dt);
    w.setTime(nightness(this.phase), glow(this.phase), ROUND_WATER[Math.max(1, this.act)], this.tintAmt, this.boat.pos, w.camera.position);
    if (this.isle) {
      w.lampPool.scale.setScalar(lampScale(pack));
      // the keeper's list of places: fish near you on the corner map
      this.isle.finder = owns(pack, 'finder') ? this.fishes.filter((f) => f.state !== 'gone' && dist(f.pos, this.boat.pos) < 3000 && Math.abs((f.level ?? 0) - this.rootY) < 1).map((f) => this.isle!.squareOf(f.pos)) : [];
      this.isle.setDaylight(nightness(this.phase), glow(this.phase));
      w.tintLamp(new THREE.Color(this.isle.waterColour));
    }
    w.updateSplashes(dt);
  }

  // ------------------------------------------------------------------ drawing

  /** A curve of 3D points drawn as a 1 px line on the screen. */
  private line3(c: Ctx, a: THREE.Vector3, ctrl: THREE.Vector3, b: THREE.Vector3, color: string): void {
    let prev: { x: number; y: number; ok: boolean } | null = null;
    // Anything about to pass the camera is left out; it would smear across the screen.
    const NEAR = 28;
    for (let i = 0; i <= 14; i++) {
      const k = i / 14;
      const x = (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * ctrl.x + k * k * b.x;
      const y = (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * ctrl.y + k * k * b.y;
      const z = (1 - k) * (1 - k) * a.z + 2 * (1 - k) * k * ctrl.z + k * k * b.z;
      const pr = this.world.project({ x, y: z }, y);
      const s = { x: pr.x, y: pr.y, ok: pr.depth > NEAR };
      if (prev && prev.ok && s.ok) line(c, prev.x, prev.y, s.x, s.y, color);
      prev = s;
    }
  }

  private drawLine(c: Ctx, t: number): void {
    const tip = this.world.rodTip();
    const spb = 60 / music.timing.bpm;
    const d = { x: Math.cos(this.aimYaw), y: Math.sin(this.aimYaw) };
    // The stroke leans out a little to the right, the way a real cast is canted off the shoulder.
    const side = { x: -d.y, y: d.x };
    const up = Math.cos(K.castLean);
    const out = Math.sin(K.castLean);
    const at = (ang: number, len: number): THREE.Vector3 =>
      new THREE.Vector3(
        tip.x + len * (Math.cos(ang) * d.x + Math.sin(ang) * out * side.x),
        tip.y + len * Math.sin(ang) * up,
        tip.z + len * (Math.cos(ang) * d.y + Math.sin(ang) * out * side.y),
      );
    const FWD = 0.2; // the line laid out ahead, a little above level
    // All the way back behind the rod, nearly level: from behind the angler that is a
    // line whipping down the screen past you, then forward again.
    const BACK = Math.PI - 0.2;
    const hot = t - this.hitAt < 0.08;
    const color = hot ? COLORS.perfect : COLORS.line;
    if (this.mode === 'cast' && this.stroke) {
      // The line sweeps over the top from one side to the other. Its middle lags behind
      // its end, which is the bend of the loop; it snaps straight just before the beat.
      const k = clamp((t - this.stroke.at) / (spb * C.loopTime), 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const [from, to] = this.stroke.dir === 'back' ? [FWD, BACK] : [BACK, FWD];
      const len = this.cast.line * 0.9;
      // The middle of the line gets there first and the end cracks over after it: the whip.
      const lag = Math.max(0, e * 1.6 - 0.6);
      const end = at(from + (to - from) * lag, len);
      const mid = at(from + (to - from) * e, len * 0.5);
      this.line3(c, tip, mid, end, this.stroke.j === 'miss' ? COLORS.dim : color);
      if (k >= 1 && t - this.stroke.at < spb * C.loopTime + 0.07) {
        const s = this.world.project({ x: end.x, y: end.z }, end.y);
        if (s.ok) rect(c, Math.round(s.x) - 1, Math.round(s.y) - 1, 3, 3, COLORS.text);
      }
    } else if (this.mode === 'shoot' && this.shoot) {
      const k = clamp((t - this.shoot.at) / (this.shoot.landAt - this.shoot.at), 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      const start = at(FWD, this.cast.line * 0.6);
      const land = new THREE.Vector3(this.shoot.landing.x, 0, this.shoot.landing.y);
      const end = start.clone().lerp(land, e);
      const mid = tip.clone().lerp(end, 0.5);
      mid.y += 26 * (1 - e);
      this.line3(c, tip, mid, end, color);
    } else if (this.flyPos && (this.mode === 'fish' || this.mode === 'strike')) {
      const end = new THREE.Vector3(this.flyPos.x, 0, this.flyPos.y);
      const mid = tip.clone().lerp(end, 0.5);
      mid.y = this.mode === 'fish' ? tip.y * 0.25 : mid.y;
      this.line3(c, tip, mid, end, color);
    } else if (this.hooked && (this.mode === 'fight' || this.mode === 'fling' || this.mode === 'mini')) {
      const h = this.hooked;
      const end = new THREE.Vector3(h.pos.x, h.height, h.pos.y);
      const mid = tip.clone().lerp(end, 0.5);
      // A miss puts a wobble of slack in it.
      if (t - this.missAt < 0.3) mid.y += Math.sin((t - this.missAt) * 60) * 14;
      this.line3(c, tip, mid, end, t - this.missAt < 0.15 ? COLORS.miss : color);
    }
  }

  draw(c: Ctx): void {
    if (this.ui.isOpen) {
      this.ui.draw(c);
      cursor(c, input.x, input.y);
      return;
    }
    const t = now();
    const phase = this.beatNow - Math.floor(this.beatNow);
    const overhead = this.over > 0.5;
    if (omar.on) textC(c, this.rush ? 'OMAR BOSS RUSH' : 'OMAR MODE', W / 2, 4, COLORS.jump);
    if (!juice.on) textR(c, 'calm (O)', W - 6, H - 30, COLORS.dim);
    if (this.rush && this.rush.at >= TUNING.island.rush.length && this.mode === 'drive' && !this.card) {
      const res = this.rush.results;
      const landed = res.filter((x) => x.landed).length;
      panel(c, W / 2 - 120, 40, 240, 40 + res.length * 11);
      textC(c, `BOSS RUSH: ${landed} OF ${res.length} LANDED`, W / 2, 48, landed === res.length ? COLORS.good : COLORS.accent);
      res.forEach((x, i) => {
        text(c, POND[x.key].name, W / 2 - 108, 64 + i * 11, x.landed ? COLORS.text : COLORS.miss);
        textR(c, x.landed ? `${x.accuracy}%` : 'got away', W / 2 + 108, 64 + i * 11, x.landed ? COLORS.good : COLORS.miss);
      });
      textC(c, 'R to go again   ESC for the menu', W / 2, 66 + res.length * 11, COLORS.dim);
    }
    // On the island: its map, area and dials, under everything else here (not in a fight).
    if (this.isle && !overhead && ['drive', 'cast', 'shoot', 'fish', 'strike'].includes(this.mode)) this.isle.draw(c);

    // Bubbles over anything that is a monster.
    if (!overhead && this.mode === 'drive' && Math.floor(this.beatNow * 2) % 2 === 0 && phase < 0.06) {
      for (const f of this.fishes) {
        if (POND[f.species].kind !== 'monster' || f.state !== 'hold') continue;
        const s = this.world.project(f.pos);
        if (s.ok && s.x > 0 && s.x < W && s.y > 0 && s.y < H) fx.burst(s.x, s.y, 2, '#cfe3ea', { speed: 8, up: 16, life: 0.7, g: -6 });
      }
    }

    this.drawLine(c, t);

    // Aiming: a mark on the water, and a ring that closes on it with every beat.
    if (!overhead && (this.mode === 'drive' || this.mode === 'cast' || this.mode === 'fish')) {
      const s = this.world.project(this.target);
      const slow = Math.abs(this.boat.speed) <= B.castSpeed;
      const live = this.targetOk && (slow || this.mode !== 'drive');
      if (s.ok && (this.mode === 'cast' || Math.abs(this.boat.speed) < B.maxSpeed * 0.6)) {
        const col = live ? COLORS.accent : COLORS.dim;
        circle(c, s.x, s.y, 5, col);
        rect(c, Math.round(s.x), Math.round(s.y), 1, 1, col);
        if (this.mode === 'fish') textC(c, 'click: cast here', s.x, s.y - 16, COLORS.dim);
        else if (live) circle(c, s.x, s.y, 5 + 16 * (1 - phase), this.cast.willDeliver(this.castDist()) ? COLORS.perfect : COLORS.ring);
        if (this.mode === 'cast') {
          const left = this.cast.strokesLeft(this.castDist());
          textC(c, this.cast.willDeliver(this.castDist()) ? 'LAY IT DOWN' : `${left} more`, s.x, s.y - 22, COLORS.text);
          const next = this.cast.nextDir();
          const hp = this.headPos();
          textC(c, next === 'back' ? 'BACK' : 'FORWARD', hp.x, hp.y - 12, COLORS.dim);
        }
      }
    }
    // The fly: a soft ring on each beat to strip by.
    if (this.mode === 'fish' && this.flyPos) {
      const s = this.world.project(this.flyPos);
      circle(c, s.x, s.y, 3 + 9 * (1 - phase), COLORS.dim);
      for (const f of this.fishes) {
        if (f.state !== 'follow') continue;
        const fs = this.world.project(f.pos);
        const bw = 14;
        rect(c, Math.round(fs.x - bw / 2), Math.round(fs.y - 12), bw, 2, '#15161a');
        rect(c, Math.round(fs.x - bw / 2), Math.round(fs.y - 12), Math.round(bw * clamp(f.interest, 0, 1)), 2, COLORS.accent);
      }
    }
    if (this.mode === 'strike' && this.flyPos) {
      const s = this.world.project(this.flyPos);
      const left = Math.max(0, beatTime(music.timing, this.strikeBeat) + save.offset - t);
      circle(c, s.x, s.y, 7, COLORS.text);
      circle(c, s.x, s.y, 7 + left * 40, COLORS.accent);
      circle(c, s.x, s.y, 8 + left * 40, COLORS.accent);
      textC(c, 'CLICK', s.x, s.y - 22 - Math.round(left * 40), COLORS.accent);
    }
    if ((this.mode === 'mini' || this.mode === 'fight') && this.fight) {
      // Which lure is helping.
      rect(c, 6, 7, 5, 5, this.lure.color);
      text(c, this.lure.name.toUpperCase(), 14, 6, COLORS.dim);
    }
    if (this.mode === 'mini' && this.fight && this.hooked) {
      // Only the notes and the meter: the same things a big fight shows, and nothing else.
      const held = input.isDown(...HIT_KEYS);
      const following = held && dist({ x: input.x, y: input.y }, this.fight.fishAt(t)) <= F.followRadius * TUNING.pond.noteScale * this.lure.noteScale;
      drawFight(c, this.fight, t, { size: 'small', held, following, heading: 0, pull: { x: 0, y: 0 }, hitAge: t - this.hitAt, flat: false, scale: TUNING.pond.noteScale * this.lure.noteScale, fade: !!this.hooked?.sp.fades });
    }
    if (this.mode === 'fight' && this.fight && this.hooked) {
      const fight = this.fight;
      // The picture pumps: bars at top and bottom punch in on each beat, hotter with the combo.
      const beatKick = fight.state === 'running' ? Math.exp(-phase / 0.25) : 0;
      const bar = Math.round(5 * J * beatKick);
      const hot = fight.combo >= 20 ? COLORS.perfect : fight.combo >= 10 ? COLORS.accent : '#1b1d22';
      if (bar > 0) {
        rect(c, 0, 0, W, bar, hot);
        rect(c, 0, H - bar, W, bar, hot);
      }
      if (t - this.missAt < 0.12) {
        rect(c, 0, 0, W, 3, COLORS.miss);
        rect(c, 0, H - 3, W, 3, COLORS.miss);
        rect(c, 0, 0, 3, H, COLORS.miss);
        rect(c, W - 3, 0, 3, H, COLORS.miss);
      }
      // Streaks behind the fish as it swings, and the edge of the screen it swung toward lights up.
      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1];
        const p1 = this.trail[i];
        if (dist(p0, p1) < 3) continue;
        const col = i > this.trail.length - 3 ? COLORS.text : '#9cc4d6';
        for (const o of [-2, 0, 2]) line(c, p0.x, p0.y + o, p1.x, p1.y + o, col);
      }
      const sk = 1 - (t - this.swingAt) / 0.22;
      if (sk > 0 && this.swingDir !== 0) {
        const wpx = Math.round(7 * J * sk);
        rect(c, this.swingDir < 0 ? 0 : W - wpx, 0, wpx, H, hot === '#1b1d22' ? COLORS.text : hot);
      }
      const held = input.isDown(...HIT_KEYS);
      const fishAt = fight.fishAt(t);
      const following = held && dist({ x: input.x, y: input.y }, fishAt) <= F.followRadius * TUNING.pond.noteScale * this.lure.noteScale;
      drawFight(c, fight, t, { size: this.hooked.sp.tier, held, following, heading: 0, pull: { x: 0, y: 0 }, hitAge: t - this.hitAt, flat: false, scale: TUNING.pond.noteScale * this.lure.noteScale, fade: !!this.hooked?.sp.fades });
      // What is it? You find out as you win it.
      const caught = fight.caught();
      const sp = this.hooked.sp;
      const label = caught < 0.3 ? '? ? ?' : caught < 0.7 ? (sp.kind === 'monster' ? 'what is that' : 'a big one') : sp.name;
      panel(c, W - 92, 3, 88, 14);
      textC(c, label, W - 48, 7, caught < 0.3 ? COLORS.dim : sp.kind === 'monster' ? COLORS.jump : COLORS.text);
    }

    fx.draw(c);

    if (t - this.flashAt < 0.07) rect(c, 0, 0, W, H, COLORS.text);
    // Big callouts.
    if (t - this.bigAt < 0.9) {
      const k = t - this.bigAt;
      const y = 62 - Math.round(Math.min(1, k * 8) * 6);
      textBigC(c, this.bigText, W / 2, y, k < 0.08 ? COLORS.text : COLORS.accent, Math.min(4, Math.round((k < 0.12 ? 2 : 1.5) * J)));
    }

    this.drawHud(c, t);
    if (this.mode === 'card' && this.card) this.drawCard(c, t);
    if (this.mode === 'fight' || this.mode === 'card' || this.mode === 'mini') cursor(c, input.x, input.y);
    else if (!overhead) cursor(c, input.x, input.y, COLORS.dim);
  }

  private drawHud(c: Ctx, t: number): void {
    if (this.toast && t < this.toast.until && this.mode !== 'fight') {
      const w = 150;
      const slide = Math.min(1, (t - (this.toast.until - TUNING.quick.toast)) * 9);
      const y = Math.round(-26 + 46 * slide);
      panel(c, W / 2 - w / 2, y, w, 26);
      textC(c, this.toast.title, W / 2, y + 5, this.toast.color);
      textC(c, this.toast.sub, W / 2, y + 15, COLORS.dim);
    }
    const b = this.beatNow;
    // Beat dots: four per bar, the current one lit.
    for (let i = 0; i < 4; i++) {
      const inBar = ((Math.floor(b) % 4) + 4) % 4;
      rect(c, W / 2 - 22 + i * 12, H - 7, 8, 3, i === inBar ? COLORS.accent : '#22323c');
    }
    if (this.mode !== 'fight' && this.mode !== 'card') {
      const seen = Object.keys(tally(pond.catches)).length;
      text(c, `LOG ${seen} / ${POND_ORDER.length}`, 6, 6, COLORS.text);
      rect(c, 6, 18, 5, 5, this.lure.color);
      text(c, `${this.lure.name.toUpperCase()}  ${this.lure.help}`, 14, 17, COLORS.text);
      text(c, this.isle ? 'L: next lure   TAB: book, map, tackle' : '1 2 3 4: lures   TAB: book', 14, 26, COLORS.dim);
      if (this.isle && this.mode === 'drive' && this.nearKeeper()) {
        panel(c, W / 2 - 80, 58, 160, 15);
        textC(c, 'F  tie up at the lighthouse', W / 2, 62, COLORS.accent);
      }
      // The clock: sun or moon, the part of the day, and the time.
      const part = partOf(this.phase);
      const isUp = part === 'day' || part === 'dawn';
      circle(c, W - 62, 10, 3, isUp ? COLORS.accent : COLORS.text);
      if (!isUp) rect(c, W - 61, 7, 3, 5, '#1b1d22');
      text(c, `${part.toUpperCase()}  ${clockText(this.phase)}`, W - 54, 7, COLORS.text);
      text(c, 'T: skip', W - 54, 16, COLORS.dim);
      if (this.mode === 'drive') {
        // The boost. PULSE shows the chain and a ring that closes on each beat; SLING shows the wind-up.
        const ph = this.beatNow - Math.floor(this.beatNow);
        if (this.boostMode === 'triple') {
          // Three pips for the taps and a gap for the rest; the bars above are the streak.
          const tb = this.triple;
          const resting = tb.locked(now());
          text(c, 'TRIPLE', 6, H - 10, tb.step > 0 || tb.streak > 0 ? COLORS.text : COLORS.dim);
          for (let i = 0; i < 3; i++) rect(c, 42 + i * 9, H - 10, 7, 6, resting || i < tb.step ? (i === 2 ? COLORS.perfect : COLORS.accent) : '#15161a');
          for (let i = 0; i < B.tripleCap; i++) rect(c, 42 + i * 7, H - 14, 5, 2, i < tb.streak ? COLORS.perfect : '#15161a');
          circle(c, 80, H - 7, 2 + Math.round(5 * (1 - ph)), ph < 0.12 ? COLORS.text : COLORS.dim);
          text(c, resting ? 'rest' : tb.step === 0 && tb.streak === 0 ? 'SHIFT on 3 beats in a row' : tb.step === 2 ? 'BOOST!' : '', 92, H - 10, resting ? COLORS.dim : COLORS.accent);
        } else {
          const held = this.sling.held(now());
          text(c, 'SLING', 6, H - 10, this.sling.charging ? COLORS.text : COLORS.dim);
          for (let i = 0; i < B.slingMax; i++) rect(c, 38 + i * 9, H - 10, 7, 6, held >= i + 0.5 ? (i >= 2 ? COLORS.perfect : COLORS.accent) : '#15161a');
          circle(c, 84, H - 7, 2 + Math.round(5 * (1 - ph)), ph < 0.12 ? COLORS.text : COLORS.dim);
          text(c, this.sling.charging ? 'let go on a beat' : this.sling.streak > 1 ? `x${this.sling.streak}` : 'hold SHIFT, let go on a beat', 96, H - 10, COLORS.dim);
        }
        textR(c, 'B: other boost', W - 6, H - 20, COLORS.dim);
      }
    }
    if (this.jump && !overheadNow(this.over)) {
      const j = this.jump;
      const s = this.headPos();
      const n = j.trickBeats.length;
      const x0 = Math.round(s.x - (n * 12) / 2);
      j.trickBeats.forEach((b, i) => {
        const done = j.tricks.find((tr) => tr.beat === b);
        const now_ = this.beatNow >= b - 0.5 && this.beatNow < b + 0.5;
        rect(c, x0 + i * 12, Math.round(s.y) + 20, 9, 5, done ? JCOLOR[done.j] : now_ ? COLORS.accent : '#15161a');
      });
      text(c, 'LAND', x0 + n * 12 + 2, Math.round(s.y) + 19, COLORS.dim);
    }
    let prompt = '';
    if (t < this.hintUntil) prompt = this.hint;
    else if (this.jump) prompt = 'W S A D on each lit beat: a trick. Nothing on LAND.';
    else if (this.mode === 'cast') prompt = 'CLICK on every beat. SPACE between clicks hauls.';
    else if (this.mode === 'fish') prompt = 'SPACE on the beat strips. CLICK casts again, and farther if you aim farther. W drives off.';
    if (this.mode === 'strike') prompt = 'Set the hook: CLICK on the beat the ring closes!';
    else if (this.mode === 'mini' && this.fight) {
      const tch = this.hooked?.sp.teaches;
      const jumpy = this.fight.notes.some((n) => n.kind === 'jump');
      prompt = tch === 'holds' ? 'Press on the track, KEEP HOLDING, follow the fish.' : tch === 'triplets' ? 'Three quick ones on the spot, then across.' : 'Mouse onto each circle. Click as its ring closes.';
      if (jumpy) prompt += ' Orange end: LET GO.';
    }
    else if (this.mode === 'fight' && this.fight && pond.catches.filter((x) => POND[x.species]?.fight).length < 3) {
      const fb = this.fight.beat(t);
      const run = this.fight.notes.findIndex((n) => n.kind === 'run' && fb > n.beat - 2.5 && fb < n.end);
      prompt = '';
      if (run >= 0 && this.fight.endsInJump(run)) prompt = 'Hold along the track, then LET GO as it jumps at the orange end.';
      else if (run >= 0) prompt = 'Purple track: press on its start, keep holding, follow the fish.';
      else if (fb < 3) prompt = 'Mouse onto each circle. Z, X or click as its ring closes.';
    } else if (this.mode === 'fight' || this.mode === 'fling' || this.mode === 'card') prompt = '';
    if (prompt) {
      const wpx = Math.min(W - 8, prompt.length * 5 + 16);
      const y = H - 26;
      panel(c, Math.round(W / 2 - wpx / 2), y, wpx, 13);
      textC(c, prompt, W / 2, y + 3, this.mode === 'strike' ? COLORS.accent : COLORS.text);
    }
  }

  private drawCard(c: Ctx, t: number): void {
    const cd = this.card!;
    const w = 330;
    const h = 96;
    const x = Math.round(W / 2 - w / 2);
    const y = cd.landed ? 150 : 86;
    panel(c, x, y, w, h);
    if (!cd.landed) {
      textC(c, 'IT GOT AWAY', W / 2, y + 12, COLORS.miss);
      textC(c, cd.sp.kind === 'monster' ? 'Whatever that was.' : `Probably a ${cd.sp.name.toLowerCase()}.`, W / 2, y + 30, COLORS.text);
      textC(c, `You hit ${cd.accuracy}% of it. Best run x${cd.combo}.`, W / 2, y + 44, COLORS.dim);
      textC(c, 'It will be back at the same spot.', W / 2, y + 58, COLORS.dim);
    } else {
      const tag = cd.sp.kind === 'monster' ? 'MONSTER' : cd.sp.kind === 'rare' ? 'RARE' : 'FISH';
      text(c, tag, x + 10, y + 9, cd.sp.kind === 'monster' ? COLORS.jump : cd.sp.kind === 'rare' ? COLORS.perfect : COLORS.dim);
      if (cd.fresh) text(c, 'NEW', x + w - 30, y + 9, COLORS.accent);
      textBigC(c, cd.sp.name.toUpperCase(), W / 2, y + 22, COLORS.accent, cd.sp.name.length > 12 ? 1 : 2);
      textC(c, `${cd.cm} cm`, W / 2, y + 44, COLORS.text);
      textC(c, cd.sp.blurb, W / 2, y + 57, COLORS.dim);
      if (!cd.quick) textC(c, `clean ${cd.accuracy}%   best run x${cd.combo}`, W / 2, y + 70, COLORS.text);
    }
    if (t - cd.at > 0.6) textC(c, 'click to carry on', W / 2, y + h - 12, Math.floor(t * 2) % 2 ? COLORS.accent : COLORS.dim);
  }

  // ------------------------------------------------------------------ testing

  /** A scripted player for the browser tests. It uses the same input path a person does. */
  private botStep(t: number): void {
    if (this.botMode === 'none') return;
    const off = save.offset;
    const spb = 60 / music.timing.bpm;
    for (const r of this.botReleases.filter((r) => t >= r.at)) input.release(r.key, t);
    this.botReleases = this.botReleases.filter((r) => t < r.at);
    const tap = (key: string, when: number, hold = 0.05): void => {
      input.press(key, when);
      this.botReleases.push({ key, at: t + hold });
    };
    /** Once per beat, just as the beat arrives. */
    const onBeat = (tag: string, fn: (due: number) => void): void => {
      const beat = Math.round(beatAt(music.timing, t, off));
      const due = beatTime(music.timing, beat) + off;
      if (t >= due - 0.004 && t < due + 0.05 && !this.botDone.has(tag + beat)) {
        this.botDone.add(tag + beat);
        fn(due);
      }
    };
    if (this.mode === 'card') {
      if (this.botMode !== 'loop') return;
      return;
    }
    if ((this.mode === 'fight' || this.mode === 'mini') && this.fight) {
      if (this.botMode === 'fightIdle') return;
      const f = this.fight;
      const fish = f.fishAt(t);
      input.move(fish.x, fish.y);
      const b = f.beat(t);
      for (const n of f.notes) {
        if ((n.kind !== 'roll' && n.kind !== 'spin') || b < n.beat - 0.1 || b > n.end + 0.1) continue;
        if (n.kind === 'spin') {
          // round and round, a turn a beat
          const a = b * Math.PI * 2;
          input.move(n.x + Math.cos(a) * 24, n.y + Math.sin(a) * 24);
        }
      }
      f.notes.forEach((n, i) => {
        const id = `n${this.fightsStarted}:${i}`;
        if (n.kind === 'jump' || n.kind === 'spin' || this.botDone.has(id)) return;
        if (n.kind === 'roll') {
          // a drumroll: hit four times a beat while it lasts
          const b = f.beat(t);
          if (b < n.beat || b > n.end) return;
          const hit = Math.floor((b - n.beat) * 4);
          if (!this.botDone.has(id + ':' + hit)) {
            this.botDone.add(id + ':' + hit);
            tap('KeyZ', t, 0.02);
          }
          return;
        }
        const due = f.timeOf(n.beat) + off;
        if (t >= due - 0.004) {
          this.botDone.add(id);
          const at = n.kind === 'run' ? n.path[0] : n;
          input.move(at.x, at.y);
          tap('KeyZ', due, n.kind === 'run' ? (n.end - n.beat) * spb + (f.endsInJump(i) ? -0.08 : 0.07) - (t - due) : 0.04);
          input.move(fish.x, fish.y);
        }
      });
      return;
    }
    if (this.botMode === 'jump' && this.jump) {
      const j = this.jump;
      for (const b of j.trickBeats) {
        const due = beatTime(music.timing, b) + off;
        if (t >= due - 0.004 && !this.botDone.has('trick' + this.jumps + ':' + b)) {
          this.botDone.add('trick' + this.jumps + ':' + b);
          tap(b % 2 ? 'KeyS' : 'KeyA', due);
        }
      }
      return;
    }
    if (this.isle && this.botMode !== 'loop') return; // the island plays its own driving bot
    if (this.botMode === 'drive' || this.botMode === 'boost' || this.botMode === 'jump') {
      if (!input.isDown('KeyW')) input.press('KeyW', t);
      // The triple bot taps three beats and rests one, round and round.
      // (The jump bot only boosts until it is fast enough for a good jump.)
      if ((this.botMode === 'boost' || (this.botMode === 'jump' && this.boat.speed < 230)) && this.boostMode === 'triple')
        onBeat('boost', (due) => {
          if (Math.round(beatAt(music.timing, due - off)) % 4 !== 0) tap('ShiftLeft', due);
        });
      // The sling bot winds up for two beats and lets go on the beat, over and over.
      if (this.botMode === 'boost' && this.boostMode === 'sling')
        onBeat('sling', (due) => {
          const beat = Math.round(beatAt(music.timing, due - off));
          if (beat % 2 === 0) {
            if (input.isDown('ShiftLeft')) input.release('ShiftLeft', due);
            input.press('ShiftLeft', due + 0.02);
          }
        });
      return;
    }
    if (this.botMode !== 'loop') return;
    const spot = this.fishes[this.botSpot];
    if (this.mode === 'drive' && spot) {
      const s = this.world.project(spot.home);
      input.move(s.x, s.y);
      if (t > music.timing.beat0 + 1 && spot.state === 'hold') onBeat('cast', (due) => tap('Mouse0', due));
    } else if (this.mode === 'cast') {
      onBeat('cast', (due) => tap('Mouse0', due));
    } else if (this.mode === 'fish') {
      onBeat('strip', (due) => tap('Space', due));
    } else if (this.mode === 'strike') {
      const due = beatTime(music.timing, this.strikeBeat) + off;
      if (t >= due - 0.004 && !this.botDone.has('hook' + this.strikeBeat)) {
        this.botDone.add('hook' + this.strikeBeat);
        tap('KeyZ', due);
      }
    }
  }

  /** The kinds of note in the fight under way (for the tests). */
  noteKinds(): string[] {
    return [...new Set((this.fight?.notes ?? []).map((n) => n.kind))];
  }

  /** What the tests read. */
  debug(): Record<string, unknown> {
    return {
      mode: this.mode,
      view: this.over,
      boat: { x: this.boat.pos.x, y: this.boat.pos.y, heading: this.boat.heading, speed: this.boat.speed, inLake: place.inWater(this.boat.pos, B.radius - 0.5), boost: this.boostMode, triples: this.triple.streak, streak: this.sling.streak, boosting: this.boat.boosting },
      net: this.net,
      trophy: !!this.trophy || !!this.tossed,
      line: this.lineLen,
      fly: this.flyPos,
      target: this.target,
      towed: this.towed,
      fight: this.fight ? { state: this.fight.state, hold: this.fight.hold, accuracy: this.fight.accuracy(), notes: this.fight.notes.length, combo: this.fight.maxCombo } : null,
      card: this.card ? { landed: this.card.landed, species: this.card.sp.key, quick: this.card.quick, accuracy: this.card.accuracy } : null,
      caught: pond.catches.length,
      phase: this.phase,
      night: this.night,
      part: partOf(this.phase),
      lure: this.lure.key,
      bpm: music.timing.bpm,
      fightBpm: this.fight?.timing.bpm ?? null,
      hitScale: this.fight?.hitScale ?? null,
      lossScale: this.fight?.lossScale ?? null,
      air: this.airY,
      maxAir: this.maxAir,
      jumps: this.jumps,
      lastJump: this.lastJump,
      inLagoon: !this.isle && inLagoon(this.boat.pos),
      level: this.rootY,
      rush: this.rush ? { at: this.rush.at, done: this.rush.results.length } : null,
      ui: this.ui.open,
      coins: pack.coins,
      owned: [...pack.owned],
      cooler: pack.cooler.length,
      nearKeeper: this.nearKeeper(),
      spots: this.spots.length,
      last: this.last,
      height: this.hooked?.height ?? 0,
      fish: this.fishes.map((f) => ({ species: f.species, state: f.state })),
    };
  }
}

void scenes;
