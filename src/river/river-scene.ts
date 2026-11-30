// The river (PLAN 1.7-1.10) and the fight that happens in it (PLAN 1.6).
//
// Modes:
//   ready  - aim with the mouse, false cast on the beat (SPACE), deliver (F or click)
//   drift  - the fly rides the current; fish may take it
//   take   - a fish has it: hit Z/X/click/SPACE on the marked beat to set the hook
//   fight  - osu-style pattern battle
//   card   - catch card (or "it got away"), then back to ready
//
// ?scene=cast opens it ready to cast. ?scene=fight skips straight to a hooked fish
// (add &size=small|medium|large).

import * as THREE from 'three';
import { TUNING } from '../tuning';
import { audioRunning, now, sfx } from '../core/audio';
import { beatAt, beatTime, judge, nextBeatOnGrid, windowScale } from '../core/clock';
import { COLORS } from '../core/colors';
import { circle, cursor, disc, ellipse, line, panel, polyline, rect, text, textC, type Ctx } from '../core/draw';
import { HIT_KEYS, input, type Press } from '../core/input';
import { music } from '../core/music';
import { dist, lerpP, rng, type P } from '../core/geom';
import { persist, save, selectedFly, type Fly } from '../core/save';
import type { Params, Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { FISH, type Size } from '../data/fish';
import { FLIES } from '../data/flies';
import { ANGLER, ROD_TIP, SPOTS } from '../data/river';
import { Fight } from '../fight/fight';
import { generatePattern, noteStart, seedFor } from '../fight/patterns';
import { Caster, type Landing } from './cast';
import { driftStep, inWater, upstreamOf } from './flow';
import { River3D } from './river3d';

type Mode = 'ready' | 'drift' | 'take' | 'fight' | 'card';
type BotMode = 'none' | 'fightPerfect' | 'fightIdle' | 'castOnBeat' | 'castOffBeat' | 'loop';

interface SpotFish {
  spot: number;
  home: P;
  pos: P;
  species: string;
  size: Size;
  state: 'hold' | 'rush' | 'hooked' | 'gone';
  spookedUntil: number;
  ignoreUntil: number;
  rushFrom?: P;
  rushStart?: number;
  respawnAt: number;
  phase: number;
}

interface Pop {
  x: number;
  y: number;
  start: number;
  dur: number;
  color: string;
  r0: number;
  r1: number;
}

interface Word {
  x: number;
  y: number;
  text: string;
  color: string;
  start: number;
}

const HAND: P = { x: ANGLER.x + 4, y: ANGLER.y - 20 };
const TEST_FLY: Fly = { id: 'test', pattern: 'woolly', grade: 60, stamp: 'Test', tiedAt: 0 };
const SIZE_RX: Record<Size, number> = { small: 6, medium: 8, large: 11 };
const SHADOW = '#22465a';

export class RiverScene implements Scene {
  name = 'river';
  controls = [
    'Mouse  aim where the fly should land',
    'SPACE  false cast on every beat (back, forward...)',
    'F or click  deliver on a forward beat',
    'Z, X, click or SPACE  set the hook on the marked beat',
    'Fight: mouse to the notes, Z / X / click on the beat',
    'Runs: hold and follow the fish. Jumps: let go.',
  ];

  private r3d = new River3D();
  private mode: Mode = 'ready';
  private fly: Fly = TEST_FLY;
  private caster = new Caster(music.timing, 0);
  private target: P = { x: 300, y: 190 };
  private flyPos: P | null = null;
  private driftT = 0;
  private fishes: SpotFish[] = [];
  private takeFish: SpotFish | null = null;
  private hookBeat = 0;
  private fight: Fight | null = null;
  private fightFish: SpotFish | null = null;
  private card: { title: string; lines: string[]; good: boolean } | null = null;
  private pops: Pop[] = [];
  private words: Word[] = [];
  private hint = '';
  private hintUntil = 0;
  private lastStroke: { dir: 'back' | 'forward'; time: number; from: P } | null = null;
  private pendingFight: Size | null = null;
  private fightsStarted = 0;
  private rand = rng(Date.now() & 0xffff);
  private lastLanding: Landing | null = null;

  // Test bot (e2e). Drives the same input path as a player.
  private botMode: BotMode = 'none';
  private botTarget: P | null = null;
  private botPressed = new Set<string>();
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
    this.fly = selectedFly() ?? TEST_FLY;
    this.mode = 'ready';
    this.flyPos = null;
    this.fight = null;
    this.card = null;
    this.caster = new Caster(music.timing, save.offset);
    this.fishes = SPOTS.map((_, i) => this.newFish(i, 0));
    this.pendingFight = p.mode === 'fight' ? ((p.size as Size) || this.rollSize()) : null;
    this.botMode = (p.bot as BotMode) || 'none';
  }

  exit(): void {
    music.stop();
    input.botDriving = false;
    this.botMode = 'none';
  }

  // ---------------------------------------------------------------- fish

  private rollSize(): Size {
    const odds = FISH.brook.sizeOdds;
    const x = this.rand();
    return x < odds.small ? 'small' : x < odds.small + odds.medium ? 'medium' : 'large';
  }

  private newFish(spot: number, t: number): SpotFish {
    return {
      spot,
      home: SPOTS[spot],
      pos: { ...SPOTS[spot] },
      species: 'brook',
      size: this.rollSize(),
      state: 'hold',
      spookedUntil: 0,
      ignoreUntil: 0,
      respawnAt: 0,
      phase: this.rand() * 10 + t,
    };
  }

  private updateFish(t: number): void {
    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      if (f.state === 'gone') {
        if (t >= f.respawnAt) this.fishes[i] = this.newFish(f.spot, t);
        continue;
      }
      if (f.state === 'hold') {
        const spooked = t < f.spookedUntil;
        // Holding fish sway in the current; spooked fish slide off and sulk downstream.
        const away = spooked ? 16 : 0;
        const goal = { x: f.home.x + away + Math.sin(t * 1.3 + f.phase) * 2, y: f.home.y + Math.cos(t * 0.9 + f.phase) * 1.2 };
        f.pos = lerpP(f.pos, goal, spooked ? 0.06 : 0.1);
      }
      if (f.state === 'rush' && this.flyPos && f.rushFrom && f.rushStart !== undefined) {
        const k = Math.min(1, (t - f.rushStart) / TUNING.take.rushTime);
        f.pos = lerpP(f.rushFrom, this.flyPos, k * k);
        if (k >= 1) this.startTake(f, t);
      }
    }
  }

  private spookNear(p: P, t: number): void {
    for (const f of this.fishes) {
      if (f.state === 'hold' && dist(f.pos, p) <= TUNING.cast.spookRadius) f.spookedUntil = t + TUNING.cast.spookTime;
    }
  }

  // ---------------------------------------------------------------- update

  update(dt: number): void {
    if (!audioRunning()) {
      input.drain();
      return;
    }
    if (!music.playing) music.start();
    this.caster.timing = music.timing;
    this.caster.offset = save.offset;
    const t = now();

    if (this.pendingFight && t > music.timing.beat0 + 0.05) {
      const f = this.fishes[1];
      f.size = this.pendingFight;
      this.pendingFight = null;
      this.startFight(f, { ...f.home }, t);
    }

    this.botStep(t);
    const presses = input.drain();
    this.target = { x: Math.max(0, Math.min(W, input.x)), y: Math.max(0, Math.min(H, input.y)) };

    this.updateFish(t);
    switch (this.mode) {
      case 'ready':
        this.updateReady(presses, t);
        break;
      case 'drift':
        this.updateDrift(presses, t, dt);
        break;
      case 'take':
        this.updateTake(presses, t);
        break;
      case 'fight':
        this.updateFight(presses, t);
        break;
      case 'card':
        for (const p of presses) if (p.type === 'down' && ['Enter', 'Space', 'Mouse0', 'KeyZ', 'KeyX'].includes(p.key)) this.toReady();
        break;
    }
    this.pops = this.pops.filter((p) => t < p.start + p.dur);
    this.words = this.words.filter((w) => t < w.start + 0.7);
  }

  private say(s: string, t: number, secs = 2.5): void {
    this.hint = s;
    this.hintUntil = t + secs;
  }

  private word(p: P, s: string, color: string, t: number): void {
    this.words.push({ x: p.x, y: p.y, text: s, color, start: t });
  }

  private pop(p: P, color: string, t: number, r0 = 4, r1 = 14, dur = 0.3): void {
    this.pops.push({ x: p.x, y: p.y, color, start: t, dur, r0, r1 });
  }

  private toReady(): void {
    this.mode = 'ready';
    this.flyPos = null;
    this.card = null;
    this.fight = null;
    this.fightFish = null;
    this.takeFish = null;
  }

  private stroke(p: Press, t: number): void {
    const r = this.caster.stroke(p.time);
    sfx.whoosh(r.dir === 'forward');
    const prevEnd = this.lineEnd(t);
    this.lastStroke = { dir: r.dir, time: t, from: prevEnd };
    const color = r.judgement === 'perfect' ? COLORS.perfect : r.judgement === 'good' ? COLORS.good : COLORS.miss;
    this.word({ x: HAND.x - 10, y: HAND.y - 34 }, r.judgement === 'miss' ? 'off beat' : r.dir, color, t);
  }

  private updateReady(presses: Press[], t: number): void {
    for (const p of presses) {
      if (p.type !== 'down') continue;
      if (p.key === TUNING.cast.strokeKey) this.stroke(p, t);
      else if (p.key === TUNING.cast.deliverKey || p.key === 'Mouse0') {
        if (!this.caster.airborne) {
          this.say('False cast first: SPACE on the beat to build line', t);
          continue;
        }
        if (!this.caster.canDeliver()) {
          this.say('Not enough line yet. Keep false casting.', t);
          continue;
        }
        const land = this.caster.deliver(p.time, HAND, { ...this.target }, this.rand)!;
        this.lastLanding = land;
        this.lastStroke = null;
        this.land(land, t);
      }
    }
    if (this.caster.tick(t)) this.say('You missed a beat and the line dropped', t, 1.5);
  }

  private land(land: Landing, t: number): void {
    const p = land.point;
    if (!inWater(p)) {
      this.say('Landed on the bank. Cast again.', t);
      return;
    }
    this.flyPos = { ...p };
    this.driftT = 0;
    this.mode = 'drift';
    const col = land.judgement === 'perfect' ? COLORS.perfect : land.judgement === 'good' ? COLORS.good : COLORS.miss;
    if (land.soft) {
      sfx.plop();
      this.pop(p, COLORS.ring, t, 2, 8, 0.4);
    } else {
      sfx.slap();
      this.pop(p, COLORS.miss, t, 4, TUNING.cast.spookRadius * 0.5, 0.5);
      this.spookNear(p, t);
      this.say('Slap! Fish nearby spooked.', t);
    }
    this.word({ x: p.x, y: p.y - 12 }, land.judgement === 'miss' ? 'slap' : land.judgement, col, t);
    if (land.short) this.say('Short: build more line before you deliver', t);
  }

  private updateDrift(presses: Press[], t: number, dt: number): void {
    for (const p of presses) {
      if (p.type === 'down' && p.key === TUNING.cast.strokeKey) {
        // Picking up the line to cast again: the pick-up is your back cast.
        this.toReady();
        this.stroke(p, t);
        return;
      }
    }
    this.flyPos = driftStep(this.flyPos!, dt);
    this.driftT += dt;
    if (!inWater(this.flyPos) || this.driftT > TUNING.drift.maxTime) {
      this.toReady();
      return;
    }
    const fam = FLIES[this.fly.pattern].family;
    for (const f of this.fishes) {
      if (f.state !== 'hold' || t < f.spookedUntil || t < f.ignoreUntil) continue;
      if (!FISH[f.species].likes.includes(fam)) continue;
      if (dist(f.pos, this.flyPos) <= TUNING.take.radius) {
        f.state = 'rush';
        f.rushFrom = { ...f.pos };
        f.rushStart = t;
        break;
      }
    }
  }

  private startTake(f: SpotFish, t: number): void {
    if (this.mode !== 'drift') return;
    f.state = 'hooked';
    this.takeFish = f;
    this.mode = 'take';
    this.hookBeat = nextBeatOnGrid(music.timing, t, TUNING.take.reaction, 1, save.offset);
    sfx.take();
    this.pop(this.flyPos!, COLORS.accent, t, 3, 16, 0.4);
  }

  private updateTake(presses: Press[], t: number): void {
    const f = this.takeFish!;
    const scale = windowScale(this.fly.grade);
    const due = beatTime(music.timing, this.hookBeat);
    for (const p of presses) {
      if (p.type !== 'down' || !(HIT_KEYS.includes(p.key) || p.key === 'Space')) continue;
      const err = p.time - save.offset - due;
      const j = judge(err, this.fly.grade);
      if (j !== 'miss') {
        sfx.hooked();
        this.word({ x: this.flyPos!.x, y: this.flyPos!.y - 14 }, 'hooked!', COLORS.accent, t);
        this.startFight(f, { ...this.flyPos! }, t);
      } else this.missHook(f, t, err < 0 ? 'Too early' : 'Too late');
      return;
    }
    if (t - save.offset > due + TUNING.timing.good * scale) this.missHook(f, t, 'Too late');
  }

  private missHook(f: SpotFish, t: number, why: string): void {
    sfx.miss();
    f.state = 'hold';
    f.ignoreUntil = t + TUNING.take.missCooldown;
    this.say(`${why}: it spat the fly`, t);
    this.toReady();
  }

  private startFight(f: SpotFish, at: P, t: number): void {
    f.state = 'hooked';
    this.fightsStarted++;
    const notes = generatePattern({
      species: f.species,
      size: f.size,
      bpm: music.timing.bpm,
      seed: seedFor(f.species, f.size, save.catches.length * 131 + this.fightsStarted * 7 + Math.floor(this.rand() * 1e6)),
      start: at,
    });
    const startBeat = nextBeatOnGrid(music.timing, t, (TUNING.fight.startDelayBeats * 60) / music.timing.bpm, 2, save.offset);
    this.fight = new Fight(notes, music.timing, startBeat, this.fly.grade, save.offset, at);
    this.fightFish = f;
    this.mode = 'fight';
    this.flyPos = null;
  }

  private updateFight(presses: Press[], t: number): void {
    const fight = this.fight!;
    for (const p of presses) if (p.type === 'down' && HIT_KEYS.includes(p.key)) fight.press(p.time, { x: p.x, y: p.y });
    fight.tick(t, { x: input.x, y: input.y }, input.isDown(...HIT_KEYS));
    for (const e of fight.drainEvents()) {
      switch (e.kind) {
        case 'hit':
          (e.judgement === 'perfect' ? sfx.hitPerfect : sfx.hitGood)();
          this.pop(e.at, e.judgement === 'perfect' ? COLORS.perfect : COLORS.good, t);
          this.word({ x: e.at.x, y: e.at.y - 14 }, e.judgement!, e.judgement === 'perfect' ? COLORS.perfect : COLORS.good, t);
          break;
        case 'miss':
          sfx.miss();
          this.word({ x: e.at.x, y: e.at.y - 14 }, 'miss', COLORS.miss, t);
          break;
        case 'tick':
          sfx.tick();
          this.pop(e.at, COLORS.run, t, 2, 8, 0.2);
          break;
        case 'tickMiss':
          this.word({ x: e.at.x, y: e.at.y - 14 }, 'slack', COLORS.miss, t);
          break;
        case 'jumpOk':
          sfx.splash();
          this.pop(e.at, COLORS.jump, t, 4, 22, 0.5);
          this.word({ x: e.at.x, y: e.at.y - 16 }, 'nice', COLORS.jump, t);
          break;
        case 'jumpMiss':
          sfx.miss();
          sfx.splash();
          this.word({ x: e.at.x, y: e.at.y - 16 }, 'too tight', COLORS.miss, t);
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
    f.state = 'gone';
    f.respawnAt = t + TUNING.take.respawn;
    const sp = FISH[f.species];
    const pat = FLIES[this.fly.pattern];
    if (landed) {
      sfx.landed();
      const [lo, hi] = sp.sizes[f.size].cm;
      const cm = Math.round(lo + this.rand() * (hi - lo));
      save.catches.push({ species: f.species, size: f.size, lengthCm: cm, accuracy: fight.accuracy(), flyId: this.fly.id, at: Date.now() });
      persist();
      this.card = {
        title: sp.name,
        good: true,
        lines: [`${cap(f.size)}, ${cm} cm`, `Clean fight: ${fight.accuracy()}%`, `On a ${pat.name} (grade ${this.fly.grade})`],
      };
    } else {
      sfx.escaped();
      this.card = { title: 'It threw the hook', good: false, lines: [`A ${f.size} ${sp.name.toLowerCase()} got away.`, 'Your fly is safe. Cast again.'] };
    }
    this.mode = 'card';
  }

  // ---------------------------------------------------------------- drawing

  /** Where the end of the line is right now (for animating the false cast). */
  private lineEnd(t: number): P {
    const tip = this.rodTip(t);
    if (this.flyPos) return this.flyPos;
    if (!this.caster.airborne || !this.lastStroke) return { x: tip.x + 6, y: tip.y + 26 };
    const len = Math.min(this.caster.line, 200);
    const d = dist(HAND, this.target) || 1;
    const fwd = { x: (this.target.x - HAND.x) / d, y: (this.target.y - HAND.y) / d };
    const goal =
      this.lastStroke.dir === 'back'
        ? { x: tip.x - fwd.x * len * 0.7, y: tip.y - fwd.y * len * 0.4 - 18 }
        : { x: tip.x + fwd.x * len * 0.9, y: tip.y + fwd.y * len * 0.7 - 10 };
    const k = Math.min(1, (t - this.lastStroke.time) / (60 / music.timing.bpm) / 0.8);
    return lerpP(this.lastStroke.from, goal, 1 - Math.pow(1 - k, 2));
  }

  private rodTip(t: number): P {
    if (this.mode === 'fight') return { x: HAND.x + 14, y: HAND.y - 32 };
    if (!this.lastStroke || !this.caster.airborne) return ROD_TIP;
    const k = Math.min(1, (t - this.lastStroke.time) / 0.15);
    const to = this.lastStroke.dir === 'back' ? { x: HAND.x - 4, y: HAND.y - 34 } : { x: HAND.x + 30, y: HAND.y - 22 };
    return lerpP(ROD_TIP, to, k);
  }

  draw(c: Ctx): void {
    const t = now();
    // Fish shadows.
    for (const f of this.fishes) {
      if (f.state === 'gone' || (f.state === 'hooked' && this.mode === 'fight')) continue;
      const rx = SIZE_RX[f.size];
      ellipse(c, f.pos.x, f.pos.y, rx, Math.max(2, rx * 0.4), SHADOW);
      ellipse(c, f.pos.x + rx, f.pos.y, 2, 2, SHADOW); // tail side, downstream
    }

    // Rod and line.
    const tip = this.rodTip(t);
    line(c, HAND.x, HAND.y, tip.x, tip.y, '#2b2116');
    const end = this.mode === 'fight' && this.fight ? this.fight.fishAt(t) : this.lineEnd(t);
    const mid = { x: (tip.x + end.x) / 2, y: (tip.y + end.y) / 2 + (this.mode === 'fight' ? -6 : 8) };
    polyline(c, bezier(tip, mid, end, 18), COLORS.line);

    if (this.flyPos) {
      disc(c, this.flyPos.x, this.flyPos.y, 1, COLORS.fly);
      rect(c, this.flyPos.x - 3, this.flyPos.y + 2, 2, 1, COLORS.line); // little wake
    }

    if (this.mode === 'ready') this.drawReady(c, t);
    if (this.mode === 'take') this.drawTake(c, t);
    if (this.mode === 'fight') this.drawFight(c, t);

    for (const p of this.pops) {
      const k = (t - p.start) / p.dur;
      circle(c, p.x, p.y, p.r0 + (p.r1 - p.r0) * k, p.color);
    }
    for (const w of this.words) textC(c, w.text, w.x, w.y - Math.round((t - w.start) * 14), w.color);

    this.drawHud(c, t);
    if (this.mode === 'card' && this.card) this.drawCard(c);
    if (this.mode === 'fight') {
      circle(c, input.x, input.y, 3, COLORS.cursor);
    } else cursor(c, input.x, input.y, this.mode === 'ready' ? COLORS.accent : COLORS.cursor);
  }

  private drawReady(c: Ctx, t: number): void {
    // Reach ring: how far the line would go right now.
    const reach = this.caster.line;
    const ok = reach + TUNING.cast.shortSlack >= dist(HAND, this.target);
    const col = ok ? COLORS.accent : COLORS.dim;
    dashedEllipse(c, HAND.x, HAND.y + 10, reach, reach * 0.62, col);
    if (this.caster.airborne) {
      const nb = this.caster.next === 'back' ? 'BACK' : 'FORWARD';
      textC(c, `next: ${nb}${this.caster.next === 'forward' && this.caster.canDeliver() ? '  or F to deliver' : ''}`, W / 2, H - 22, COLORS.text);
    }
    void t;
  }

  private drawTake(c: Ctx, t: number): void {
    const p = this.flyPos!;
    const due = beatTime(music.timing, this.hookBeat) + save.offset;
    const left = Math.max(0, due - t);
    circle(c, p.x, p.y, 6 + left * 40, COLORS.accent);
    circle(c, p.x, p.y, 6, COLORS.text);
    textC(c, 'SET THE HOOK on the beat!', W / 2, 40, COLORS.accent);
  }

  private drawFight(c: Ctx, t: number): void {
    const f = this.fight!;
    const b = f.beat(t);
    const spb = 60 / music.timing.bpm;
    const fish = f.fishAt(t);
    const rx = SIZE_RX[this.fightFish!.size];

    // Count-in before the first note.
    if (b < 0) textC(c, `${Math.ceil(-b)}`, fish.x, fish.y - 26, COLORS.accent);

    // Notes, latest first so the next one is drawn on top.
    for (let i = f.notes.length - 1; i >= 0; i--) {
      const n = f.notes[i];
      const s = f.states[i];
      const until = (n.beat - b) * spb;
      if (until > TUNING.fight.approach) continue;
      const ring = TUNING.fight.noteRadius + 26 * Math.max(0, until / TUNING.fight.approach);
      if (n.kind === 'run') {
        if (b > n.end) continue;
        polyline(c, n.path, COLORS.run);
        const endP = n.path[n.path.length - 1];
        circle(c, endP.x, endP.y, 4, COLORS.run);
        if (!s.judged) {
          disc(c, n.path[0].x, n.path[0].y, TUNING.fight.noteRadius - 3, COLORS.run);
          circle(c, n.path[0].x, n.path[0].y, TUNING.fight.noteRadius, COLORS.text);
          if (until > 0) circle(c, n.path[0].x, n.path[0].y, ring, COLORS.run);
        }
        if (b >= n.beat) circle(c, fish.x, fish.y, TUNING.fight.followRadius, input.isDown(...HIT_KEYS) ? COLORS.run : COLORS.miss);
        continue;
      }
      if (s.judged) continue;
      if (n.kind === 'tap') {
        disc(c, n.x, n.y, TUNING.fight.noteRadius - 3, COLORS.ring);
        circle(c, n.x, n.y, TUNING.fight.noteRadius, COLORS.text);
        if (until > 0) circle(c, n.x, n.y, ring, COLORS.ring);
        // Faint link to the next note so the player can read where the fish goes.
        const nx = f.notes[i + 1];
        if (nx && nx.kind !== 'jump' && (nx.beat - b) * spb < TUNING.fight.approach) {
          const s2 = noteStart(nx);
          dotted(c, n.x, n.y, s2.x, s2.y, COLORS.dim);
        }
      } else {
        circle(c, n.x, n.y, TUNING.fight.noteRadius + 2, COLORS.jump);
        if (until > 0) circle(c, n.x, n.y, ring + 4, COLORS.jump);
        textC(c, 'LET GO', n.x, n.y - 24, COLORS.jump);
      }
    }

    // The fish itself, above the water while hooked.
    ellipse(c, fish.x, fish.y, rx, Math.max(2, rx * 0.45), COLORS.fishBody);
    ellipse(c, fish.x - rx, fish.y, 2, 3, COLORS.fishBody);

    // Hook hold bar.
    const bw = 140;
    panel(c, W / 2 - bw / 2 - 2, 10, bw + 4, 12);
    const k = f.hold / TUNING.fight.hold.start;
    rect(c, W / 2 - bw / 2, 12, Math.round(bw * k), 8, k > 0.35 ? COLORS.good : COLORS.miss);
    textC(c, 'HOOK HOLD', W / 2, 25, COLORS.text);
  }

  private drawHud(c: Ctx, t: number): void {
    const pat = FLIES[this.fly.pattern];
    text(c, `${pat.name}  grade ${this.fly.grade}`, 6, 6, COLORS.text);
    text(c, `${pat.family}`, 6, 15, COLORS.dim);

    // Beat dots: four per bar, the current one lit.
    if (music.playing) {
      const b = beatAt(music.timing, t, save.offset);
      const inBar = ((Math.floor(b) % 4) + 4) % 4;
      const phase = b - Math.floor(b);
      for (let i = 0; i < 4; i++) {
        const lit = i === inBar && phase < 0.35;
        rect(c, W / 2 - 22 + i * 12, H - 10, 8, 4, lit ? COLORS.accent : COLORS.panel);
      }
    }

    if (this.mode === 'ready' || this.mode === 'drift') {
      // Line length meter.
      const k = this.caster.line / TUNING.cast.maxLine;
      text(c, 'LINE', 6, H - 18, COLORS.dim);
      rect(c, 30, H - 17, 80, 4, COLORS.panel);
      rect(c, 30, H - 17, Math.round(80 * k), 4, COLORS.accent);
    }

    if (t < this.hintUntil) {
      panel(c, W / 2 - 120, 30, 240, 13);
      textC(c, this.hint, W / 2, 33, COLORS.text);
    } else if (this.mode === 'ready' && !this.caster.airborne && this.flyPos === null) {
      textC(c, 'Aim with the mouse. SPACE on the beat to false cast.', W / 2, H - 22, COLORS.dim);
    } else if (this.mode === 'drift') {
      textC(c, 'Drifting...  SPACE to pick up and cast again', W / 2, H - 22, COLORS.dim);
    }
  }

  private drawCard(c: Ctx): void {
    const cd = this.card!;
    const h = 30 + cd.lines.length * 10 + 16;
    panel(c, W / 2 - 100, H / 2 - h / 2, 200, h);
    textC(c, cd.title, W / 2, H / 2 - h / 2 + 8, cd.good ? COLORS.accent : COLORS.miss);
    cd.lines.forEach((l, i) => textC(c, l, W / 2, H / 2 - h / 2 + 24 + i * 10));
    textC(c, 'ENTER or click to keep fishing', W / 2, H / 2 + h / 2 - 12, COLORS.dim);
  }

  // ---------------------------------------------------------------- test bot

  private botStep(t: number): void {
    if (this.botMode === 'none') return;
    input.botDriving = true;
    const off = save.offset;
    for (const r of this.botReleases.filter((r) => t >= r.at)) input.release(r.key, t);
    this.botReleases = this.botReleases.filter((r) => t < r.at);
    const tap = (key: string, hold = 0.05) => {
      input.press(key, t);
      this.botReleases.push({ key, at: t + hold });
    };

    if (this.mode === 'fight' && this.fight) {
      if (this.botMode === 'fightIdle') return;
      const f = this.fight;
      const fish = f.fishAt(t);
      input.move(fish.x, fish.y);
      f.notes.forEach((n, i) => {
        const id = `n${this.fightsStarted}:${i}`;
        if (n.kind === 'jump' || this.botPressed.has(id)) return;
        if (t >= f.timeOf(n.beat) + off - 0.004) {
          this.botPressed.add(id);
          const hold = n.kind === 'run' ? (n.end - n.beat) * (60 / music.timing.bpm) + 0.05 : 0.05;
          tap('KeyZ', hold);
        }
      });
      return;
    }
    if (this.mode === 'card') {
      if (this.botMode === 'loop' || this.botMode === 'fightPerfect' || this.botMode === 'fightIdle') this.botMode = 'none';
      input.botDriving = this.botMode !== 'none';
      return;
    }
    if (this.mode === 'take') {
      if (t >= beatTime(music.timing, this.hookBeat) + off - 0.004 && !this.botPressed.has('hook' + this.hookBeat)) {
        this.botPressed.add('hook' + this.hookBeat);
        tap('KeyZ');
      }
      return;
    }
    if (this.botMode === 'fightPerfect' || this.botMode === 'fightIdle') return;

    if (this.mode === 'ready') {
      if (!this.botTarget) {
        const spot = this.fishes[1].home;
        this.botTarget =
          this.botMode === 'loop' ? upstreamOf(spot, 2) : this.botMode === 'castOffBeat' ? { x: spot.x - 20, y: spot.y - 14 } : { x: spot.x - 40, y: spot.y + 10 };
      }
      input.move(this.botTarget.x, this.botTarget.y);
      this.target = { ...this.botTarget };
      const b = beatAt(music.timing, t, off);
      const k = Math.round(b);
      const offBeat = this.botMode === 'castOffBeat';
      const ready = this.caster.canDeliver() && this.caster.next === 'forward' && this.caster.line >= dist(HAND, this.botTarget);
      if (ready && offBeat) {
        // Deliver half a beat late.
        if (b >= Math.floor(b) + 0.5 && Math.floor(b) === this.botLastBeat) {
          this.botLastBeat = 1e9;
          tap(TUNING.cast.deliverKey);
        }
        return;
      }
      if (k > this.botLastBeat && t >= beatTime(music.timing, k) + off - 0.004 && Math.abs(b - k) < 0.2) {
        this.botLastBeat = k;
        tap(ready ? TUNING.cast.deliverKey : TUNING.cast.strokeKey);
      }
    }
  }

  /** Read-only state for browser tests. */
  debug() {
    return {
      mode: this.mode,
      line: this.caster.line,
      landing: this.lastLanding,
      fishes: this.fishes.map((f) => ({ spot: f.spot, x: f.pos.x, y: f.pos.y, size: f.size, state: f.state, spooked: now() < f.spookedUntil })),
      fight: this.fight ? { state: this.fight.state, hold: this.fight.hold, accuracy: this.fight.accuracy(), notes: this.fight.notes.length } : null,
      card: this.card,
      bot: this.botMode,
      fly: this.fly,
    };
  }

  setBot(mode: BotMode): void {
    this.botMode = mode;
    this.botTarget = null;
    this.botLastBeat = -999;
  }
}

function cap(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}

function bezier(a: P, m: P, b: P, n: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * m.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * m.y + t * t * b.y });
  }
  return out;
}

function dashedEllipse(c: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  // One dash every ~6 px around the ring, so it reads at any size.
  const perimeter = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2);
  const n = Math.max(24, Math.round(perimeter / 3));
  c.fillStyle = color;
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * Math.PI * 2;
    c.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 2, 1);
  }
}

function dotted(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string): void {
  const d = Math.hypot(x1 - x0, y1 - y0);
  c.fillStyle = color;
  for (let s = 0; s < d; s += 4) c.fillRect(Math.round(x0 + ((x1 - x0) * s) / d), Math.round(y0 + ((y1 - y0) * s) / d), 1, 1);
}

