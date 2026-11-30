// The river (SPEC 4) and the fight that happens in it (SPEC 5).
//
// Modes:
//   aim    - point at the water; a tap on the beat starts the cast
//   cast   - tap on every beat (back, forward, ...); the cast lays down by itself
//   shoot  - the line is unrolling onto the water
//   swing  - the fly is in the water: it drifts and swings on the line; tap on the beat
//            to strip it past a fish
//   strike - a fish is charging the fly: hit as the ring closes to set the hook
//   fight  - osu-style pattern battle, working the fish to the net
//   card   - catch card (or "it got away"), then back to aim
//
// ?scene=cast opens it ready to cast. ?scene=fight skips straight to a hooked fish
// (add &size=small|medium|large).

import * as THREE from 'three';
import { TUNING, type Judgement } from '../tuning';
import { audioRunning, now, sfx } from '../core/audio';
import { beatAt, beatTime, judge, nearestBeat, nextBeatOnGrid, windowScale } from '../core/clock';
import { COLORS } from '../core/colors';
import { circle, cursor, disc, panel, polyline, rect, text, textBigC, textC, type Ctx } from '../core/draw';
import { textWidth } from '../core/font';
import { fx } from '../core/fx';
import { HIT_KEYS, input, type Press } from '../core/input';
import { music } from '../core/music';
import { clamp, dist, lerpP, rng, type P } from '../core/geom';
import { persist, save, selectedFly, type Fly } from '../core/save';
import type { Params, Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { FISH, type Size } from '../data/fish';
import { FLIES } from '../data/flies';
import { ANGLER, CLIFF_FOOT, SPOTS } from '../data/river';
import { Fight } from '../fight/fight';
import { drawFight, drawFish, drawTroutSide, TROUT_LEN } from '../fight/fight-view';
import { generatePattern, seedFor } from '../fight/patterns';
import { CastPhrase, type StrokeResult } from './cast';
import { makeFish, onStrip, spook, stepFish, type RiverFish } from './fish';
import { beatPulse, driftStep, flowAt, inWater } from './flow';
import { River3D } from './river3d';

type Mode = 'aim' | 'cast' | 'shoot' | 'swing' | 'strike' | 'fight' | 'card';
export type BotMode = 'none' | 'fightPerfect' | 'fightIdle' | 'castOnBeat' | 'castOffBeat' | 'loop';

interface Landing {
  point: P;
  target: P;
  judgement: Judgement;
}

interface Streak {
  x: number;
  y: number;
  life: number;
  max: number;
}

const C = TUNING.cast;
const S = TUNING.swing;
const A = TUNING.fishAI;

const HAND: P = { x: ANGLER.x + 4, y: ANGLER.y - 12 };
const TIP_REST: P = { x: HAND.x + 15, y: HAND.y - 27 };
const TIP_BACK: P = { x: HAND.x - 9, y: HAND.y - 29 };
const TIP_FWD: P = { x: HAND.x + 25, y: HAND.y - 17 };
const BEAT_RING: P = { x: ANGLER.x - 16, y: ANGLER.y - 34 };
const TEST_FLY: Fly = { id: 'test', pattern: 'woolly', grade: 60, movement: 70, profile: 70, stamp: 'Test', tiedAt: 0 };
const SHADOW = '#234a5e';
const STREAK = '#4d7d94';
const STREAK_HOT = '#6a9ab0';
const ROD_KEYS = ['Mouse0']; // the rod hand: cast strokes
const LINE_KEYS = ['Space']; // the line hand: hauls, strips, strip-sets
const JCOLOR: Record<Judgement, string> = { perfect: COLORS.perfect, good: COLORS.good, miss: COLORS.miss };

const unit = (a: P, b: P): P => {
  const d = dist(a, b) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};

export class RiverScene implements Scene {
  name = 'river';
  controls = [
    'Mouse  aim.  CLICK on the beat  cast (the rod hand)',
    'SPACE  the line hand:',
    '   between clicks while casting: haul for more line',
    '   on the beat with the fly in the water: strip it',
    'Click with the fly in the water: pick up and recast',
    'Hookset  CLICK on the beat the ring closes',
    'Fight  mouse on the circles, Z / X / click on the beat',
    'Purple track: press, keep holding, follow the fish',
    'Orange end: LET GO as the fish jumps',
  ];

  private r3d = new River3D();
  private mode: Mode = 'aim';
  private fly: Fly = TEST_FLY;
  private cast = new CastPhrase(music.timing, 0);
  private target: P = { x: 260, y: 180 };
  private targetOk = true;
  private stroke: { dir: 'back' | 'forward'; at: number; j: Judgement; from: P } | null = null;
  private shoot: { from: P; at: number; landAt: number; landing: Landing } | null = null;
  private flyPos: P | null = null;
  private lineLen = 0;
  private stripLeft = 0;
  private stripCount = 0;
  private swingT = 0;
  private fishes: RiverFish[] = [];
  private striker: RiverFish | null = null;
  private strikeBeat = 0;
  private strikeFrom: P = { x: 0, y: 0 };
  private strikeBegan = 0;
  private fight: Fight | null = null;
  private fightFish: RiverFish | null = null;
  private fightHeading = 0;
  private fightsStarted = 0;
  private card: { title: string; lines: string[]; good: boolean; size: Size; at: number } | null = null;
  private hint = '';
  private hintUntil = 0;
  private streaks: Streak[] = [];
  private pendingFight: Size | null = null;
  private rand = rng((Date.now() & 0xffff) + 1);
  private lastLanding: Landing | null = null;
  private lastCollapse: P | null = null;
  private wobbleAt = -9;
  private hauledAt = -9;
  private beatNow = 0; // beat position of the music this frame
  private flow = 1; // how fast the current is moving this instant (it surges on the beat)
  private strippedAtStrike = false;
  private hitAt = -9;
  private tug = 0; // +1 just after a hit (the fish is pulled toward you), -1 after a miss
  private tugAt = -9;

  // Test bot (browser tests). Drives the same input path as a player.
  private botMode: BotMode = 'none';
  private botTarget: P | null = null;
  private botDone = new Set<string>();
  private botReleases: { key: string; at: number }[] = [];
  private botLastBeat = -999;

  /** A second scene name ("cast", "fight") that opens this scene in that mode. */
  alias(name: string): Scene {
    const self = this;
    return {
      name,
      get controls() {
        return self.controls;
      },
      enter: (p: Params) => self.enter({ ...p, mode: name }),
      exit: () => self.exit(),
      update: (dt: number) => self.update(dt),
      draw: (c: Ctx) => self.draw(c),
      view: () => self.view(),
    };
  }

  view() {
    return { scene: this.r3d.scene, camera: this.r3d.camera as THREE.Camera };
  }

  enter(p: Params): void {
    input.clear();
    fx.clear();
    this.fly = selectedFly() ?? TEST_FLY;
    this.cast = new CastPhrase(music.timing, save.offset);
    this.toAim();
    this.fishes = SPOTS.map((_, i) => this.newFish(i, 0));
    this.streaks = [];
    for (let i = 0; i < 80; i++) this.streaks.push(this.newStreak(true));
    this.pendingFight = p.mode === 'fight' ? ((p.size as Size) || this.rollSize(1)) : null;
    this.setBot((p.bot as BotMode) || 'none');
  }

  exit(): void {
    music.stop();
    input.botDriving = false;
    this.botMode = 'none';
  }

  // ---------------------------------------------------------------- fish

  private rollSize(spot: number): Size {
    const odds = SPOTS[spot].odds ?? FISH.brook.sizeOdds;
    const x = this.rand();
    return x < odds.small ? 'small' : x < odds.small + odds.medium ? 'medium' : 'large';
  }

  private newFish(spot: number, t: number): RiverFish {
    return makeFish(spot, SPOTS[spot], 'brook', this.rollSize(spot), t, this.rand() * 10);
  }

  /** How far away fish notice this fly (more soft, moving material = farther). */
  private sight(): number {
    return 0.6 + 0.8 * ((this.fly.movement ?? 70) / 100);
  }

  /** How convincing each good strip is to the bigger fish (more of a mouthful = more). */
  private appeal(): number {
    return 0.75 + 0.5 * ((this.fly.profile ?? 70) / 100);
  }

  private flyName(): string {
    return this.fly.name ?? FLIES[this.fly.pattern]?.name ?? 'Fly';
  }

  private updateFish(t: number, dt: number): void {
    const fly = this.mode === 'swing' ? this.flyPos : null;
    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      if (f.state === 'gone') {
        if (t >= f.respawnAt) this.fishes[i] = this.newFish(f.spot, t);
        continue;
      }
      stepFish(f, t, dt, fly, this.sight(), this.beatNow);
    }
  }

  private spookNear(p: P, radius: number, t: number): number {
    let n = 0;
    for (const f of this.fishes) {
      if (dist(f.pos, p) <= radius && f.state !== 'gone' && f.state !== 'hooked' && f.state !== 'flee') {
        spook(f, p, t);
        n++;
      }
    }
    if (n) sfx.flee();
    return n;
  }

  // ---------------------------------------------------------------- update

  update(dt: number): void {
    if (!audioRunning()) {
      input.drain();
      return;
    }
    if (!music.playing) music.start();
    this.cast.timing = music.timing;
    this.cast.offset = save.offset;
    const t = now();

    if (this.pendingFight && t > music.timing.beat0 + 0.05) {
      const f = this.fishes[1];
      f.size = this.pendingFight;
      this.pendingFight = null;
      this.startFight(f, { ...f.home }, t);
    }

    this.botStep(t);
    const presses = input.drain().filter((p) => p.type === 'down');
    // Where we are in the music. The water and the fish move to it.
    this.beatNow = beatAt(music.timing, t, save.offset);
    this.flow = beatPulse(this.beatNow);
    this.updateStreaks(dt);
    this.updateFish(t, dt);

    switch (this.mode) {
      case 'aim':
        this.aimAt(input.x, input.y);
        for (const p of presses) if (this.mode === 'aim' && ROD_KEYS.includes(p.key)) this.beginCast(p, t);
        break;
      case 'cast': {
        this.aimAt(input.x, input.y);
        for (const p of presses) {
          if (this.mode !== 'cast') break;
          if (ROD_KEYS.includes(p.key)) this.onStroke(this.cast.press(p.time, dist(HAND, this.target)), t);
          else if (LINE_KEYS.includes(p.key)) this.onHaul(p, t);
        }
        const skipped = this.mode === 'cast' ? this.cast.tick(t, dist(HAND, this.target)) : null;
        if (skipped) this.onStroke(skipped, t);
        break;
      }
      case 'shoot':
        if (t >= this.shoot!.landAt) this.land(this.shoot!.landing, t);
        break;
      case 'swing':
        this.updateSwing(presses, t, dt);
        break;
      case 'strike':
        this.updateStrike(presses, t);
        break;
      case 'fight':
        this.updateFight(presses, t);
        break;
      case 'card':
        if (t - this.card!.at > 0.5) for (const p of presses) if (['Enter', 'Space', 'Mouse0', 'KeyZ', 'KeyX'].includes(p.key)) this.toAim();
        break;
    }
  }

  private say(s: string, t: number, secs = 2.6): void {
    this.hint = s;
    this.hintUntil = t + secs;
  }

  private toAim(line: number = C.startLine): void {
    this.mode = 'aim';
    this.cast.reset(line);
    this.flyPos = null;
    this.stroke = null;
    this.shoot = null;
    this.card = null;
    this.fight = null;
    this.fightFish = null;
    this.striker = null;
    this.stripLeft = 0;
  }

  /** Keeps the target inside casting range. */
  private aimAt(x: number, y: number): void {
    let p = { x: clamp(x, 0, W), y: clamp(y, 0, H) };
    const d = dist(HAND, p);
    if (d > C.maxLine) p = lerpP(HAND, p, C.maxLine / d);
    if (d < 30) p = { x: HAND.x + 30, y: HAND.y - 8 };
    this.target = p;
    this.targetOk = inWater(p);
  }

  // ---------------------------------------------------------------- cast

  private beginCast(p: Press, t: number): void {
    if (!this.targetOk) {
      sfx.nope();
      this.say('Aim at the water first.', t, 1.6);
      return;
    }
    this.onStroke(this.cast.press(p.time, dist(HAND, this.target)), t);
  }

  private onStroke(r: StrokeResult, t: number): void {
    const at = { x: BEAT_RING.x, y: BEAT_RING.y + 30 };
    const big = { x: ANGLER.x + 40, y: ANGLER.y - 70 };
    const from = this.rodTip(t);
    this.stroke = { dir: r.dir, at: t, j: r.judgement, from };
    this.hauledAt = -9;
    if (r.kind === 'start') this.mode = 'cast';
    if (r.kind === 'collapse') {
      // The whole cast falls in a heap a little way out and scares everything near it.
      const u = unit(HAND, this.target);
      const d = Math.min(this.cast.line, dist(HAND, this.target)) * 0.55;
      let heap = { x: HAND.x + u.x * d, y: HAND.y + u.y * d };
      if (!inWater(heap)) heap = { x: HAND.x + 26, y: HAND.y - 22 };
      this.lastCollapse = heap;
      sfx.tangle();
      sfx.slap();
      fx.shake(2, 0.3);
      fx.ring(heap.x, heap.y, 4, 30, 0.5, COLORS.miss);
      fx.burst(heap.x, heap.y, 14, COLORS.text, { speed: 45, up: 20, g: 120 });
      fx.word(big.x, big.y, 'TANGLED', COLORS.miss, { big: true, dur: 1 });
      this.spookNear(heap, C.collapseSpook, t);
      this.say('Two bad strokes and the cast collapsed. Click on the beat to start again.', t);
      this.toAim();
      return;
    }
    if (r.judgement === 'miss') {
      sfx.tangle();
      fx.word(at.x, at.y, r.skipped ? 'missed a beat' : 'off beat', COLORS.miss);
      return;
    }
    const perfect = r.judgement === 'perfect';
    // The stroke itself: a crack of line through the air, sharper the longer the line.
    sfx.whip(r.dir === 'forward', perfect ? 1 : 0.5, this.cast.line / C.maxLine);
    fx.word(at.x, at.y, r.judgement, JCOLOR[r.judgement], { dur: 0.4 });
    fx.ring(BEAT_RING.x, BEAT_RING.y, 5, 9, 0.16, JCOLOR[r.judgement]);
    fx.burst(from.x, from.y, perfect ? 3 : 1, COLORS.text, { speed: 40, life: 0.18 });
    if (this.cast.streak === 4 && r.kind !== 'deliver') fx.word(big.x, big.y, 'TIGHT LOOPS', COLORS.perfect, { dur: 0.8 });
    if (r.kind === 'deliver') {
      const landing = this.pickLanding(r.judgement);
      // The fly touches down a fixed slice of a beat after the stroke, so it lands in time too.
      const landAt = Math.max(t + 0.12, beatTime(music.timing, r.beat + C.shootBeats) + save.offset);
      this.shoot = { from, at: t, landAt, landing };
      this.mode = 'shoot';
      sfx.zip();
    }
  }

  /** The line hand pulls down between strokes: more line speed, so more line out. */
  private onHaul(p: Press, t: number): void {
    const j = this.cast.haul(p.time);
    if (!j) return;
    const at = { x: HAND.x + 2, y: HAND.y + 14 };
    if (j === 'miss') {
      fx.word(at.x, at.y, 'early', COLORS.dim, { dur: 0.3 });
      return;
    }
    this.hauledAt = t;
    sfx.haul(j === 'perfect');
    fx.word(at.x, at.y, 'haul', JCOLOR[j], { dur: 0.35 });
  }

  private pickLanding(j: Judgement): Landing {
    const target = { ...this.target };
    const spread = j === 'perfect' ? C.scatterPerfect : C.scatterGood;
    for (let i = 0; i < 12; i++) {
      const a = this.rand() * Math.PI * 2;
      const r = spread * Math.sqrt(this.rand());
      const p = { x: target.x + Math.cos(a) * r, y: target.y + Math.sin(a) * r * 0.8 };
      if (inWater(p)) return { point: p, target, judgement: j };
    }
    return { point: target, target, judgement: j };
  }

  private land(landing: Landing, t: number): void {
    const p = landing.point;
    this.lastLanding = landing;
    this.flyPos = { ...p };
    this.lineLen = dist(HAND, p);
    this.stripLeft = 0;
    this.stripCount = 0;
    this.swingT = 0;
    this.shoot = null;
    this.stroke = null;
    this.mode = 'swing';
    const soft = landing.judgement === 'perfect';
    sfx.plop(soft);
    fx.ring(p.x, p.y, 1, soft ? 6 : 11, 0.45, COLORS.ring);
    if (!soft) fx.burst(p.x, p.y, 5, COLORS.text, { speed: 22, up: 12, g: 90, life: 0.3 });
    fx.word(p.x, p.y - 12, soft ? 'soft' : 'plop', JCOLOR[landing.judgement]);
    if (this.spookNear(p, soft ? C.landSpookPerfect : C.landSpookGood, t)) this.say('Too close: the landing spooked a fish.', t);
  }

  // ---------------------------------------------------------------- swing

  private updateSwing(presses: Press[], t: number, dt: number): void {
    for (const p of presses) {
      if (LINE_KEYS.includes(p.key)) this.strip(p, t);
      else if (ROD_KEYS.includes(p.key)) {
        // The rod hand lifts the line straight into the next back cast. No pause.
        this.pickUp();
        this.aimAt(p.x, p.y);
        return this.beginCast(p, t);
      } else if (p.key === 'Mouse2' || p.key === 'KeyF') return this.pickUp();
      if (this.mode !== 'swing') return;
    }
    let fly = driftStep(this.flyPos!, dt * this.flow);
    if (this.stripLeft > 0) {
      const d = Math.min(this.stripLeft, S.stripSpeed * dt);
      this.stripLeft -= d;
      this.lineLen -= d;
    }
    // The fly is on a line: it cannot get farther away than the line is long, so the
    // current swings it across toward your own bank.
    const d = dist(HAND, fly);
    if (d > this.lineLen) fly = lerpP(HAND, fly, this.lineLen / d);
    this.flyPos = fly;
    this.swingT += dt;
    if (!inWater(fly) || this.lineLen <= S.pickup || this.swingT > S.maxTime) this.pickUp();
  }

  private strip(p: Press, t: number): void {
    const { beat, error } = nearestBeat(music.timing, p.time, save.offset);
    const j = judge(error);
    this.stripLeft += S.stripDist;
    this.stripCount++;
    this.hauledAt = t;
    const fly = this.flyPos!;
    sfx.strip(j === 'perfect' ? 1 : j === 'good' ? 0.5 : 0, this.stripCount);
    fx.ring(fly.x, fly.y, 1, 5, 0.25, j === 'miss' ? COLORS.dim : COLORS.ring);
    let watched = false;
    for (const f of this.fishes) {
      if (f.state !== 'follow') continue;
      watched = true;
      const res = onStrip(f, j, fly, t, this.appeal());
      if (res === 'strike' && !this.striker) this.beginStrike(f, beat, t);
      else if (res === 'gain') {
        sfx.interest(f.interest);
        fx.ring(f.pos.x, f.pos.y, 2, 7, 0.3, COLORS.accent);
      } else if (res === 'spook') {
        sfx.flee();
        this.say('That jerky strip put it off. Strip on the beat.', t);
      }
    }
    if (watched || j === 'miss') fx.word(fly.x, fly.y - 11, j === 'miss' ? 'off beat' : j, JCOLOR[j]);
  }

  private pickUp(): void {
    const line = this.flyPos ? dist(HAND, this.flyPos) : C.startLine;
    this.toAim(line);
  }

  // ---------------------------------------------------------------- strike

  private beginStrike(f: RiverFish, beat: number, t: number): void {
    f.state = 'strike';
    this.striker = f;
    this.strikeBeat = beat + TUNING.take.beatsAfter;
    this.strikeFrom = { ...f.pos };
    this.strikeBegan = t;
    this.strippedAtStrike = false;
    this.mode = 'strike';
    sfx.strikeCue(beatTime(music.timing, this.strikeBeat) + save.offset);
    for (const o of this.fishes) if (o !== f && o.state === 'follow') o.state = 'return';
  }

  private updateStrike(presses: Press[], t: number): void {
    const f = this.striker!;
    const fly = this.flyPos!;
    const due = beatTime(music.timing, this.strikeBeat);
    // The fish hangs back, then lunges over the last third of the wait.
    const k = clamp((t - this.strikeBegan) / Math.max(0.05, due + save.offset - this.strikeBegan), 0, 1);
    const lunge = clamp((k - 0.6) / 0.4, 0, 1);
    f.pos = lerpP(this.strikeFrom, fly, lunge * lunge);
    f.heading = Math.atan2(fly.y - f.pos.y, fly.x - f.pos.x);
    for (const p of presses) {
      const line = p.key === 'Space';
      if (!HIT_KEYS.includes(p.key) && !line) continue;
      const err = p.time - save.offset - due;
      if (err < -TUNING.timing.miss) continue; // an ordinary strip while the fish winds up
      if (line && !TUNING.take.stripSets) {
        // Still stripping when it hit. That is the line hand; the hook is set with the rod.
        this.strippedAtStrike = true;
        fx.word(fly.x, fly.y - 14, 'CLICK!', COLORS.accent, { dur: 0.4 });
        continue;
      }
      const j = judge(err, this.fly.grade);
      if (j === 'miss') return this.missHook(f, t, err < 0 ? 'Too early' : 'Too late');
      sfx.hooked();
      fx.shake(2, 0.25);
      fx.ring(fly.x, fly.y, 4, 26, 0.4, COLORS.accent);
      fx.burst(fly.x, fly.y, 12, COLORS.text, { speed: 55, up: 25, g: 140 });
      fx.word(fly.x, fly.y - 26, 'FISH ON', COLORS.accent, { big: true, dur: 1.1 });
      return this.startFight(f, { ...fly }, t, this.strikeBeat);
    }
    if (t - save.offset > due + TUNING.timing.good * windowScale(this.fly.grade)) this.missHook(f, t, this.strippedAtStrike ? 'You kept stripping' : 'Too late');
  }

  private missHook(f: RiverFish, t: number, why: string): void {
    sfx.miss();
    const fly = this.flyPos!;
    fx.burst(fly.x, fly.y, 8, COLORS.text, { speed: 40, up: 15, g: 120 });
    f.state = 'hold';
    spook(f, fly, t, A.missCooldown);
    this.say(`${why}: it spat the fly. Click on the beat the ring closes.`, t, 3);
    this.striker = null;
    this.mode = 'swing';
  }

  // ---------------------------------------------------------------- fight

  /** `hookBeat` is the beat the hook was set on; the first note comes a set number of beats later. */
  private startFight(f: RiverFish, at: P, t: number, hookBeat?: number): void {
    f.state = 'hooked';
    this.fightsStarted++;
    const delay = Math.max(1, Math.round(TUNING.fight.startDelayBeats));
    const startBeat = hookBeat !== undefined ? hookBeat + delay : nextBeatOnGrid(music.timing, t, (delay * 60) / music.timing.bpm, 1, save.offset);
    // The fight can start on any beat. A short pickup carries it to the music's next
    // bar line, so its phrases sit on the bars and the net lands on a downbeat.
    const pickup = (4 - (((startBeat % 4) + 4) % 4)) % 4;
    const notes = generatePattern({
      species: f.species,
      size: f.size,
      bpm: music.timing.bpm,
      seed: seedFor(f.species, f.size, save.catches.length * 131 + this.fightsStarted * 7 + Math.floor(this.rand() * 1e6)),
      start: at,
      pickup,
    });
    this.fight = new Fight(notes, music.timing, startBeat, this.fly.grade, save.offset, at);
    this.fightFish = f;
    this.fightHeading = f.heading;
    this.tug = 0;
    this.hitAt = -9;
    this.striker = null;
    this.flyPos = null;
    this.mode = 'fight';
  }

  private updateFight(presses: Press[], t: number): void {
    const fight = this.fight!;
    for (const p of presses) if (HIT_KEYS.includes(p.key)) fight.press(p.time, { x: p.x, y: p.y });
    fight.tick(t, { x: input.x, y: input.y }, input.isDown(...HIT_KEYS));
    const a = fight.fishAt(t - 0.04);
    const b = fight.fishAt(t);
    if (dist(a, b) > 0.4) this.fightHeading = Math.atan2(b.y - a.y, b.x - a.x);
    const rodward = unit(b, HAND);
    const pull = (dir: number) => {
      this.tug = dir;
      this.tugAt = t;
    };
    for (const e of fight.drainEvents()) {
      switch (e.kind) {
        case 'hit': {
          const perfect = e.judgement === 'perfect';
          if (e.net) sfx.net();
          else sfx.hit(perfect, fight.combo);
          sfx.reel(perfect ? 4 : 2);
          pull(1);
          this.hitAt = t;
          if (perfect) fx.shake(1, 0.07);
          const R = TUNING.fight.noteRadius;
          fx.ring(e.at.x, e.at.y, R, R + (perfect ? 7 : 4), 0.16, JCOLOR[e.judgement!]);
          fx.ring(e.at.x, e.at.y, 3, R + (perfect ? 16 : 10), 0.3, COLORS.text);
          // Spray thrown back toward the rod: the fish is being hauled your way.
          for (let i = 0; i < (perfect ? 10 : 5); i++) {
            fx.particles.push({ x: e.at.x, y: e.at.y, vx: rodward.x * (40 + Math.random() * 70) + (Math.random() - 0.5) * 50, vy: rodward.y * (40 + Math.random() * 70) - 30 - Math.random() * 40, g: 190, life: 0.4, max: 0.4, color: perfect ? COLORS.perfect : COLORS.text, size: i % 3 === 0 ? 2 : 1 });
          }
          fx.word(e.at.x, e.at.y - 18, e.judgement!, JCOLOR[e.judgement!], { dur: 0.4 });
          if (fight.combo > 0 && fight.combo % 5 === 0) fx.word(e.at.x, e.at.y - 34, `x${fight.combo}`, COLORS.accent, { big: true, dur: 0.6 });
          break;
        }
        case 'miss':
          sfx.miss();
          this.wobbleAt = t;
          pull(-1);
          fx.shake(1, 0.12);
          fx.word(e.at.x, e.at.y - 18, 'miss', COLORS.miss, { dur: 0.45 });
          break;
        case 'tick':
          sfx.tick(fight.combo);
          sfx.reel(1);
          pull(0.5);
          this.hitAt = t;
          fx.burst(e.at.x, e.at.y, 3, COLORS.run, { speed: 30, life: 0.25, up: 10 });
          break;
        case 'tickMiss':
          this.wobbleAt = t;
          pull(-0.6);
          fx.word(e.at.x, e.at.y - 18, 'slack', COLORS.miss, { dur: 0.4 });
          break;
        case 'jumpOk':
          sfx.splash();
          this.hitAt = t;
          fx.ring(e.at.x, e.at.y, 4, 24, 0.5, COLORS.jump);
          fx.burst(e.at.x, e.at.y, 16, COLORS.text, { speed: 60, up: 45, g: 200, life: 0.5 });
          fx.word(e.at.x, e.at.y - 30, 'nice', COLORS.jump);
          break;
        case 'jumpMiss':
          sfx.miss();
          sfx.splash();
          this.wobbleAt = t;
          pull(-1);
          fx.shake(2, 0.2);
          fx.word(e.at.x, e.at.y - 30, 'let go!', COLORS.miss);
          break;
        case 'landed':
          this.finishFight(true, t);
          break;
        case 'escaped':
          this.finishFight(false, t);
          break;
      }
    }
  }

  private finishFight(landed: boolean, t: number): void {
    const f = this.fightFish!;
    const fight = this.fight!;
    const at = fight.fishAt(t);
    f.state = 'gone';
    f.respawnAt = t + A.respawn;
    const sp = FISH[f.species];
    if (landed) {
      sfx.landed(15 / music.timing.bpm);
      fx.shake(2, 0.25);
      fx.burst(at.x, at.y, 26, COLORS.text, { speed: 80, up: 50, g: 220, life: 0.6 });
      fx.burst(at.x, at.y, 12, COLORS.accent, { speed: 60, up: 40, g: 160, life: 0.7 });
      const [lo, hi] = sp.sizes[f.size].cm;
      const cm = Math.round(lo + this.rand() * (hi - lo));
      const best = save.catches.reduce((m, ct) => Math.max(m, ct.lengthCm), 0);
      save.catches.push({ species: f.species, size: f.size, lengthCm: cm, accuracy: fight.accuracy(), combo: fight.maxCombo, flyId: this.fly.id, at: Date.now() });
      persist();
      const lines = [`${cm} cm`, `Clean fight ${fight.accuracy()}%   Best run x${fight.maxCombo}`, `on your ${this.flyName()}`];
      if (cm > best && best > 0) lines.push('Your biggest yet');
      this.card = { title: sp.name, good: true, size: f.size, at: t, lines };
    } else {
      sfx.escaped();
      fx.shake(3, 0.35);
      fx.burst(at.x, at.y, 14, COLORS.text, { speed: 70, up: 20, g: 120 });
      this.card = { title: 'It threw the hook', good: false, size: f.size, at: t, lines: [`A ${f.size} ${sp.name.toLowerCase()} got away.`, 'Your fly is safe. Cast again.'] };
    }
    this.mode = 'card';
  }

  // ---------------------------------------------------------------- water life

  private newStreak(anyAge: boolean): Streak {
    for (let i = 0; i < 30; i++) {
      const p = { x: this.rand() * W, y: 56 + this.rand() * (H - 56) };
      if (inWater(p)) {
        const max = 1.6 + this.rand() * 2;
        return { ...p, max, life: anyAge ? this.rand() * max : max };
      }
    }
    return { x: 300, y: 180, max: 2, life: 2 };
  }

  private updateStreaks(dt: number): void {
    for (let i = 0; i < this.streaks.length; i++) {
      const s = this.streaks[i];
      const v = flowAt(s);
      s.x += v.x * dt * 1.6 * this.flow;
      s.y += v.y * dt * 1.6 * this.flow;
      s.life -= dt;
      if (s.life <= 0 || !inWater(s)) this.streaks[i] = this.newStreak(false);
    }
    // Foam where the falls hit the pool: it comes down in gouts on the beat.
    const a = CLIFF_FOOT[1];
    const b = CLIFF_FOOT[2];
    const gouts = Math.random() < this.flow * 0.9 ? Math.min(6, Math.ceil(this.flow)) : 0;
    for (let i = 0; i < gouts; i++) {
      const k = 0.18 + Math.random() * 0.64;
      fx.burst(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 3, 1, '#cfe3ea', { speed: 10 + 6 * this.flow, life: 0.5, g: 30 });
    }
  }

  // ---------------------------------------------------------------- drawing

  private rodTip(t: number): P {
    if (this.mode === 'fight' && this.fight) {
      const u = unit(HAND, this.fight.fishAt(t));
      const pull = clamp(1 - (t - this.tugAt) / 0.18, 0, 1) * this.tug;
      return { x: HAND.x + 8 + u.x * (9 - pull * 4), y: HAND.y - 25 + u.y * 5 - pull * 3 };
    }
    if ((this.mode === 'swing' || this.mode === 'strike') && this.flyPos) {
      const u = unit(HAND, this.flyPos);
      return { x: HAND.x + u.x * 22, y: HAND.y + u.y * 14 - 13 };
    }
    if (this.stroke && (this.mode === 'cast' || this.mode === 'shoot')) {
      // The rod snaps over in a few frames, then stops dead. The stop is what throws the loop.
      const k = clamp((t - this.stroke.at) / 0.07, 0, 1);
      return lerpP(this.stroke.from, this.stroke.dir === 'back' ? TIP_BACK : TIP_FWD, 1 - (1 - k) * (1 - k));
    }
    return TIP_REST;
  }

  /** Which way the line travels in the air on a forward and a back cast. */
  private castDirs(): { fwd: P; back: P } {
    const f = unit(HAND, this.target);
    const n = (p: P): P => {
      const l = Math.hypot(p.x, p.y) || 1;
      return { x: p.x / l, y: p.y / l };
    };
    return { fwd: n({ x: f.x, y: f.y * 0.6 - 0.35 }), back: n({ x: -f.x * 0.75, y: -f.y * 0.4 - 0.6 }) };
  }

  /**
   * A fly line in the air: a loop that unrolls. The part nearest the rod (the rod leg)
   * already points the new way; the rest (the fly leg) still trails the old way; the
   * loop is the fold between them, and it travels out to the end of the line. When it
   * gets there the line is straight, and that is the moment for the next stroke.
   *   e: how far the loop has travelled (0 just after the stroke, 1 straight)
   *   h: loop width in px (tight loops are good casting)
   */
  private loopLine(tip: P, to: P, from: P, L: number, e: number, h: number, wobble: number, t: number): P[] {
    let n = { x: to.y, y: -to.x };
    if (n.y > 0) n = { x: -n.x, y: -n.y }; // the fold always opens upward
    const F = { x: tip.x + to.x * L * e, y: tip.y + to.y * L * e };
    const pts: P[] = [tip];
    if (e > 0.02) pts.push(F);
    const rest = L * (1 - e);
    if (rest > 1) {
      // The fold, then the fly leg trailing back the way the line came from.
      pts.push({ x: F.x + to.x * h * 0.7 + n.x * h * 0.5, y: F.y + to.y * h * 0.7 + n.y * h * 0.5 });
      const top = { x: F.x + n.x * h, y: F.y + n.y * h };
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const w = wobble * Math.sin(k * 9 + t * 30) * 4 * k;
        pts.push({ x: top.x + from.x * rest * k + n.x * w, y: top.y + from.y * rest * k + n.y * w });
      }
    }
    return pts;
  }

  /** The line during false casting. */
  private aerialLine(tip: P, t: number): P[] {
    const st = this.stroke!;
    const spb = 60 / music.timing.bpm;
    const p = clamp((t - st.at) / (spb * C.loopTime), 0, 1);
    const { fwd, back } = this.castDirs();
    const L = 24 + Math.min(this.cast.line, 320) * 0.42;
    const sloppy = st.j === 'miss';
    const h = sloppy ? 11 : this.cast.streak >= 3 ? 3 : st.j === 'perfect' ? 4 : 7;
    return this.loopLine(tip, st.dir === 'back' ? back : fwd, st.dir === 'back' ? fwd : back, L, Math.sin((p * Math.PI) / 2), h, sloppy ? 1 : 0, t);
  }

  draw(c: Ctx): void {
    const t = now();

    // Current streaks: they show which way, and how fast, the water moves.
    for (const s of this.streaks) {
      const k = Math.min(s.life, s.max - s.life);
      if (k < 0.25) continue;
      const v = flowAt(s);
      // On the surge the streaks stretch and catch the light.
      const len = this.flow > 1.6 ? 5 : this.flow > 0.8 ? 3 : 2;
      c.fillStyle = this.flow > 1.6 ? STREAK_HOT : STREAK;
      c.fillRect(Math.round(s.x), Math.round(s.y), Math.abs(v.x) > Math.abs(v.y) ? len : 1, Math.abs(v.x) > Math.abs(v.y) ? 1 : len);
    }

    // Fish shadows.
    for (const f of this.fishes) {
      if (f.state === 'gone' || (f.state === 'hooked' && this.mode === 'fight')) continue;
      const busy = f.state === 'follow' || f.state === 'flee' || f.state === 'strike';
      // One sweep of the tail per beat (two when it is excited, half for the big ones).
      const sweeps = busy ? 2 : f.size === 'large' ? 0.5 : 1;
      drawFish(c, f.pos, f.heading, f.size, SHADOW, (this.beatNow + f.spot) * Math.PI * 2 * sweeps);
    }

    // Aim line and target.
    if (this.mode === 'aim' || this.mode === 'cast') this.drawAim(c, t);

    // Rod, line, fly.
    const tip = this.rodTip(t);
    let linePts: P[];
    if (this.mode === 'fight' && this.fight) {
      const fish = this.fight.fishAt(t);
      const wob = clamp(1 - (t - this.wobbleAt) / 0.35, 0, 1);
      linePts = [];
      for (let i = 0; i <= 14; i++) {
        const k = i / 14;
        const p = lerpP(tip, fish, k);
        linePts.push({ x: p.x, y: p.y + Math.sin(k * 14 + t * 40) * 3 * wob * Math.sin(k * Math.PI) });
      }
    } else if (this.mode === 'shoot' && this.shoot) {
      // The delivery: the same loop, unrolling all the way out over the water.
      const k = clamp((t - this.shoot.at) / (this.shoot.landAt - this.shoot.at), 0, 1);
      const land = this.shoot.landing.point;
      const d = dist(tip, land);
      const to = unit(tip, land);
      const drop = (1 - k) * (1 - k) * 14; // it starts in the air and settles onto the water
      linePts = this.loopLine({ x: tip.x, y: tip.y }, { x: to.x, y: to.y - drop / Math.max(40, d) }, this.castDirs().back, d, 1 - (1 - k) * (1 - k), 4, 0, t);
      const e = linePts[linePts.length - 1];
      disc(c, e.x, e.y, 1, COLORS.fly);
    } else if (this.mode === 'cast' && this.stroke) {
      linePts = this.aerialLine(tip, t);
      const e = linePts[linePts.length - 1];
      disc(c, e.x, e.y, 1, COLORS.fly);
      // The instant the line snaps straight: a tick of light at its end. Stroke now.
      const spb = 60 / music.timing.bpm;
      const since = t - this.stroke.at - spb * C.loopTime;
      if (since >= 0 && since < 0.07 && this.stroke.j !== 'miss') {
        rect(c, e.x - 2, e.y, 5, 1, COLORS.text);
        rect(c, e.x, e.y - 2, 1, 5, COLORS.text);
      }
    } else if (this.flyPos) {
      const fly = this.flyPos;
      const mid = lerpP(tip, fly, 0.55);
      const v = flowAt(mid);
      const belly = Math.min(16, dist(tip, fly) * 0.1);
      const vl = Math.hypot(v.x, v.y) || 1;
      linePts = bezier(tip, { x: mid.x + (v.x / vl) * belly, y: mid.y + (v.y / vl) * belly }, fly, 16);
    } else {
      linePts = [tip, { x: tip.x + 3, y: tip.y + 22 }];
    }
    const hot = this.mode === 'fight' && t - this.tugAt < 0.09 && this.tug > 0;
    polyline(c, linePts, hot ? COLORS.accent : COLORS.line);
    if (this.flyPos) {
      const fly = this.flyPos;
      disc(c, fly.x, fly.y, 1, COLORS.fly);
      const u = unit(fly, HAND);
      if (this.stripLeft > 0) rect(c, fly.x - u.x * 5, fly.y - u.y * 5, 2, 1, COLORS.text);
    }
    this.drawAngler(c, tip, t);

    if (this.mode === 'strike') this.drawStrike(c, t);
    if (this.mode === 'fight' && this.fight) {
      // A hit yanks the fish a few pixels toward the rod; a miss lets it surge away.
      const fishAt = this.fight.fishAt(t);
      const k = clamp(1 - (t - this.tugAt) / 0.2, 0, 1) * this.tug * 6;
      const u = unit(fishAt, HAND);
      const held = input.isDown(...HIT_KEYS);
      const following = held && dist({ x: input.x, y: input.y }, fishAt) <= TUNING.fight.followRadius;
      drawFight(c, this.fight, t, { size: this.fightFish!.size, held, following, heading: this.fightHeading, pull: { x: u.x * k, y: u.y * k }, hitAge: t - this.hitAt });
    }

    fx.draw(c);
    this.drawHud(c, t);
    if (this.mode === 'card' && this.card) this.drawCard(c, t);

    if (this.mode === 'fight') {
      circle(c, input.x, input.y, 4, COLORS.cursor);
      disc(c, input.x, input.y, 1, COLORS.cursor);
    } else if (this.mode !== 'aim' && this.mode !== 'cast') cursor(c, input.x, input.y);
  }

  private drawAngler(c: Ctx, tip: P, t: number): void {
    const { x, y } = ANGLER;
    const casting = this.stroke && (this.mode === 'cast' || this.mode === 'shoot');
    const lean = casting ? (this.stroke!.dir === 'back' ? -1 : 1) : 0;
    const nod = this.beatNow - Math.floor(this.beatNow) < 0.14 ? 1 : 0; // a small nod on every beat
    rect(c, x - 3, y - 2, 3, 3, '#3b3b3b'); // boots
    rect(c, x + 1, y - 2, 3, 3, '#3b3b3b');
    rect(c, x - 3 + lean, y - 14 + nod, 7, 12 - nod, '#c8553d'); // body
    disc(c, x + lean, y - 17 + nod, 3, '#e8c9a0'); // head
    rect(c, x - 4 + lean, y - 21 + nod, 9, 2, '#3b3b3b'); // hat brim
    rect(c, x - 2 + lean, y - 23 + nod, 5, 2, '#3b3b3b');
    // The rod bends against the stroke for an instant (it is loading), then springs straight.
    let flex = 0;
    if (casting) flex = (this.stroke!.dir === 'back' ? 1 : -1) * 5 * clamp(1 - (t - this.stroke!.at) / 0.14, 0, 1);
    if (this.mode === 'fight') flex = -3 - 2 * clamp(1 - (t - this.tugAt) / 0.18, 0, 1) * Math.max(0, this.tug);
    const mid = { x: (HAND.x + tip.x) / 2 + flex, y: (HAND.y + tip.y) / 2 + Math.abs(flex) * 0.4 };
    polyline(c, bezier(HAND, mid, tip, 6), '#2b2116');
    // The line hand: it drops when you haul or strip.
    const pulled = clamp(1 - (t - this.hauledAt) / 0.14, 0, 1);
    rect(c, x + 2 + lean, y - 8 + Math.round(pulled * 4), 2, 2, '#e8c9a0');
  }

  private drawAim(c: Ctx, t: number): void {
    const tg = this.target;
    const d = dist(HAND, tg);
    const u = unit(HAND, tg);
    // Dotted line to the target: the bright part is how far the line reaches now.
    for (let s = 14; s < d - 6; s += 6) {
      c.fillStyle = s <= this.cast.line ? COLORS.accent : COLORS.dim;
      c.fillRect(Math.round(HAND.x + u.x * s), Math.round(HAND.y + u.y * s), 1, 1);
    }
    const col = this.targetOk ? COLORS.accent : COLORS.miss;
    circle(c, tg.x, tg.y, 5, col);
    rect(c, tg.x, tg.y, 1, 1, col);
    if (this.targetOk) text(c, `${this.cast.strokesLeft(d)} strokes`, tg.x + 9, tg.y - 3, COLORS.text);
    else text(c, 'not here', tg.x + 9, tg.y - 3, COLORS.miss);

    // The beat ring: it closes on every beat while aiming, and on your next stroke while casting.
    const spb = 60 / music.timing.bpm;
    let until: number;
    if (this.cast.active) until = this.cast.nextTime()! + save.offset - t;
    else {
      const b = beatAt(music.timing, t, save.offset);
      until = (Math.ceil(b) - b) * spb;
    }
    const k = clamp(until / spb, 0, 1);
    const lay = this.cast.willDeliver(d);
    const ringCol = lay ? COLORS.accent : COLORS.text;
    circle(c, BEAT_RING.x, BEAT_RING.y, 5, ringCol);
    circle(c, BEAT_RING.x, BEAT_RING.y, 5 + 16 * k, ringCol);
    if (k < 0.12 || k > 0.93) disc(c, BEAT_RING.x, BEAT_RING.y, 3, ringCol);
    const label = !this.cast.active ? 'CLICK' : lay ? 'LAY IT DOWN' : this.cast.nextDir() === 'back' ? 'BACK' : 'FORWARD';
    textC(c, label, BEAT_RING.x, BEAT_RING.y - 32, ringCol);

    // One pip per stroke so far.
    const hist = this.cast.active ? this.cast.history.slice(-12) : [];
    hist.forEach((j, i) => rect(c, ANGLER.x - 30 + i * 5, ANGLER.y + 8, 4, 4, JCOLOR[j]));
  }

  private drawStrike(c: Ctx, t: number): void {
    const p = this.flyPos!;
    const due = beatTime(music.timing, this.strikeBeat) + save.offset;
    const left = Math.max(0, due - t);
    circle(c, p.x, p.y, 7, COLORS.text);
    circle(c, p.x, p.y, 7 + left * 40, COLORS.accent);
    circle(c, p.x, p.y, 8 + left * 40, COLORS.accent);
    textC(c, 'CLICK', p.x, p.y - 22 - Math.round(left * 40), COLORS.accent);
  }

  private drawHud(c: Ctx, t: number): void {
    text(c, this.flyName(), 5, 5, COLORS.text);
    text(c, this.fly.stamp, 5, 14, COLORS.dim);

    // Beat dots: four per bar, the current one lit.
    if (music.playing) {
      const b = beatAt(music.timing, t, save.offset);
      const inBar = ((Math.floor(b) % 4) + 4) % 4;
      const phase = b - Math.floor(b);
      for (let i = 0; i < 4; i++) rect(c, W / 2 - 22 + i * 12, H - 7, 8, 3, i === inBar && phase < 0.35 ? COLORS.accent : '#1f3f4f');
    }

    let prompt = '';
    if (t < this.hintUntil) prompt = this.hint;
    else if (this.mode === 'aim') prompt = 'Aim at the water. Click on the beat to start the cast.';
    else if (this.mode === 'cast') prompt = save.catches.length < 2 ? 'Click on every beat: back, forward.  SPACE between clicks hauls for more line.' : '';
    else if (this.mode === 'swing') prompt = this.fishes.some((f) => f.state === 'follow') ? 'It is following! SPACE on the beat to make it strike.' : 'SPACE on the beat strips the fly.  Click to pick up and cast again.';
    else if (this.mode === 'strike') prompt = 'Set the hook: CLICK on the beat the ring closes!';
    else if (this.mode === 'fight' && this.fight && save.catches.length < 3) {
      // Teach the two note shapes while the first few fish are being fought.
      const b = this.fight.beat(t);
      const run = this.fight.notes.findIndex((n) => n.kind === 'run' && b > n.beat - 2.5 && b < n.end);
      if (run >= 0 && this.fight.endsInJump(run)) prompt = 'Hold along the track, then LET GO as the fish jumps at the orange end.';
      else if (run >= 0) prompt = 'Purple track: press on its start, keep holding, follow the fish.';
      else if (b < 3 && save.catches.length === 0) prompt = 'Mouse onto each circle. Z, X or click as its ring closes.';
    }
    if (prompt) {
      const w = textWidth(prompt) + 16;
      const hot = t < this.hintUntil || this.mode === 'strike';
      const y = this.mode === 'fight' ? 26 : H - 26; // out of the way of the notes
      panel(c, W / 2 - w / 2, y, w, 13);
      textC(c, prompt, W / 2, y + 3, hot ? COLORS.accent : COLORS.text);
    }
  }

  private drawCard(c: Ctx, t: number): void {
    const cd = this.card!;
    const k = clamp((t - cd.at) / 0.18, 0, 1);
    const h = 72 + cd.lines.length * 10;
    const y = Math.round(H / 2 - h / 2 + (1 - k) * 30);
    panel(c, W / 2 - 105, y, 210, h);
    if (cd.good) {
      drawTroutSide(c, W / 2, y + 16, Math.round(TROUT_LEN[cd.size] * 1.5), clamp((t - cd.at - 0.15) / 0.5, 0, 1), true);
      textBigC(c, cd.title, W / 2, y + 34, COLORS.accent, 2);
    } else textBigC(c, cd.title, W / 2, y + 16, COLORS.miss, 2);
    cd.lines.forEach((l, i) => textC(c, l, W / 2, y + (cd.good ? 54 : 48) + i * 10));
    textC(c, 'ENTER or click to keep fishing', W / 2, y + h - 11, COLORS.dim);
  }

  // ---------------------------------------------------------------- test bot

  private botStep(t: number): void {
    if (this.botMode === 'none') return;
    input.botDriving = true;
    const off = save.offset;
    const spb = 60 / music.timing.bpm;
    for (const r of this.botReleases.filter((r) => t >= r.at)) input.release(r.key, t);
    this.botReleases = this.botReleases.filter((r) => t < r.at);
    // The bot stamps each press with the exact time it meant, like a player with perfect timing.
    const tap = (key: string, when: number, hold = 0.05) => {
      input.press(key, when);
      this.botReleases.push({ key, at: t + hold });
    };

    if (this.mode === 'fight' && this.fight) {
      if (this.botMode === 'fightIdle') return;
      const f = this.fight;
      const fish = f.fishAt(t);
      input.move(fish.x, fish.y);
      f.notes.forEach((n, i) => {
        const id = `n${this.fightsStarted}:${i}`;
        if (n.kind === 'jump' || this.botDone.has(id)) return;
        const due = f.timeOf(n.beat) + off;
        if (t >= due - 0.004) {
          this.botDone.add(id);
          const at = n.kind === 'run' ? n.path[0] : n;
          input.move(at.x, at.y);
          // A run is held to its end, or let go just before it when the fish jumps there.
          tap('KeyZ', due, n.kind === 'run' ? (n.end - n.beat) * spb + (f.endsInJump(i) ? -0.08 : 0.07) - (t - due) : 0.04);
          input.move(fish.x, fish.y);
        }
      });
      return;
    }
    if (this.mode === 'card') {
      this.botMode = 'none';
      input.botDriving = false;
      return;
    }
    if (this.botMode === 'fightPerfect' || this.botMode === 'fightIdle') return;

    if (this.mode === 'strike') {
      const due = beatTime(music.timing, this.strikeBeat) + off;
      if (t >= due - 0.004 && !this.botDone.has('hook' + this.strikeBeat)) {
        this.botDone.add('hook' + this.strikeBeat);
        tap('KeyZ', due);
      }
      return;
    }
    const b = beatAt(music.timing, t, off);
    if (this.mode === 'swing') {
      if (this.botMode !== 'loop') {
        this.botMode = 'none';
        input.botDriving = false;
        return;
      }
      const k = Math.round(b);
      if (k > this.botLastBeat && b >= k - 0.01 && b - k < 0.12) {
        this.botLastBeat = k;
        tap('Space', beatTime(music.timing, k) + off);
      }
      return;
    }
    if (this.mode === 'aim' || this.mode === 'cast') {
      if (!this.botTarget) {
        // loop + on-beat: just past a fish, so strips pull the fly by its nose.
        // off-beat: the near side-arm fish, so the collapsed cast lands close to it.
        const fish = this.fishes[this.botMode === 'castOffBeat' ? 3 : 4];
        const u = unit(HAND, fish.home);
        this.botTarget = { x: fish.home.x + u.x * 30, y: fish.home.y + u.y * 30 };
        this.botLastBeat = Math.round(b);
      }
      input.move(this.botTarget.x, this.botTarget.y);
      // Off-beat bot: first stroke on time, then every tap half a beat late.
      const late = this.botMode === 'castOffBeat' && this.cast.active ? 0.5 : 0;
      const k = Math.round(b - late);
      if (k > this.botLastBeat && b - late >= k - 0.01 && b - late - k < 0.12) {
        this.botLastBeat = k;
        tap('Mouse0', beatTime(music.timing, k + late) + off);
      }
    }
  }

  /** Read-only state for browser tests. */
  debug() {
    const t = now();
    return {
      mode: this.mode,
      line: this.cast.line,
      landing: this.lastLanding,
      collapse: this.lastCollapse,
      fishes: this.fishes.map((f) => ({ spot: f.spot, x: f.pos.x, y: f.pos.y, size: f.size, state: f.state, wary: t < f.waryUntil })),
      fight: this.fight ? { state: this.fight.state, hold: this.fight.hold, accuracy: this.fight.accuracy(), notes: this.fight.notes.length, combo: this.fight.maxCombo } : null,
      card: this.card,
      bot: this.botMode,
      fly: this.fly,
    };
  }

  setBot(mode: BotMode): void {
    this.botMode = mode;
    this.botTarget = null;
    this.botLastBeat = -999;
    this.botReleases = [];
    if (mode === 'none') input.botDriving = false;
  }
}

function bezier(a: P, m: P, b: P, n: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * m.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * m.y + t * t * b.y });
  }
  return out;
}
