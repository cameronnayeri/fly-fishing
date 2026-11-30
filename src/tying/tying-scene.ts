// The tying studio (SPEC 3). Second pass: a Woolly Bugger in five quick, hands-on steps.
//
//   THREAD  hold the mouse button and circle the hook 3 times, keeping the bobbin in the ring
//   TAIL    drag the marabou to the hook, match its tip to the ghost, let go; 2 wraps lock it
//   BODY    grab the chenille, 4 fat wraps forward
//   HACKLE  grab the feather, 4 wraps while the ring shrinks as the feather runs out
//   FINISH  3 fast wraps against the clock, then snip the thread close to the head
//
// A few wraps stand in for the dozens a real fly takes. What you control is tension:
// inside the ring is tight, too close is slack (loose, messy wraps you can see on the
// fly), too far and the thread snaps.

import * as THREE from 'three';
import { TUNING } from '../tuning';
import { sfx } from '../core/audio';
import { COLORS } from '../core/colors';
import { cursor, disc, frame, line, panel, rect, text, textBigC, textC, type Ctx } from '../core/draw';
import { fx } from '../core/fx';
import { input } from '../core/input';
import { persist, save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { W } from '../core/screen';
import { emptyRecord, gradeFly, partScores, tailScore, trimScore, type GradeResult, type TieRecord } from './grade';
import { layerS, SHANK_LEN, SHANK_X0, shankX, Tying3D, type Item, type Layer, type StrandKind, type Tension } from './tying3d';
import { Spinner, type Zone } from './wrap';

type Step = 'thread' | 'tail' | 'lock' | 'body' | 'hackle' | 'whip' | 'snip' | 'done';
type WrapStep = 'thread' | 'lock' | 'body' | 'hackle' | 'whip';

const T = TUNING.tying;

const WRAPS: Record<WrapStep, { layer: Layer; turns: number; strand: StrandKind; needs?: Item }> = {
  thread: { layer: 'thread', turns: T.turns.thread, strand: 'thread' },
  lock: { layer: 'lock', turns: T.turns.tailLock, strand: 'thread' },
  body: { layer: 'body', turns: T.turns.body, strand: 'chenille', needs: 'chenille' },
  hackle: { layer: 'hackle', turns: T.turns.hackle, strand: 'hackle', needs: 'hackle' },
  whip: { layer: 'head', turns: T.turns.whip, strand: 'thread' },
};

const CHIPS = ['THREAD', 'TAIL', 'BODY', 'HACKLE', 'FINISH'];
const CHIP_OF: Record<Step, number> = { thread: 0, tail: 1, lock: 1, body: 2, hackle: 3, whip: 4, snip: 4, done: 5 };

// Dark inks: the bench backdrop is light, like the card a tyer props behind the vise.
const INK = { good: '#1f6b34', warn: '#b3261e', dim: '#6f6a5c', dark: '#22242a', gold: '#8a6410', hatch: '#8fae8a' };

const isWrap = (s: Step): s is WrapStep => s in WRAPS;
const HANG = 1.0; // length of thread the bobbin hangs on

export class TyingScene implements Scene {
  name = 'tying';
  controls = [
    'Hold the mouse button and circle the hook to wrap',
    'Keep the bobbin inside the ring: that is good tension',
    'Too close is slack. Too far and the thread snaps',
    'Click the hopping material to pick it up',
    'Tail: drag it on, match the ghost, let go',
    'R  start this fly over',
  ];

  private t3 = new Tying3D();
  private step: Step = 'thread';
  private rec: TieRecord = emptyRecord();
  private spinner = new Spinner(T.turns.thread);
  private grabbed = true; // the material for this step is in hand
  private used = new Set<Item>(); // bench items already picked up
  private held = false; // mouse button down with the thread engaged
  private angle = 0;
  private radius = 1;
  private zone: Zone = 'good';
  private dragging = false;
  private plumeAt = new THREE.Vector3();
  private time = 0;
  private pauseUntil = 0;
  private swingFrom = 0; // pendulum: starting angle and when it was let go
  private swingAt = 0;
  private turnsShown = 0;
  private tightAtTurn = 0;
  private lastEighth = 0;
  private whipLeft: number = T.whipTime;
  private whipRunning = false;
  private cut: { at: number; from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  private result: GradeResult | null = null;
  private doneAt = 0;
  private stamped = false;
  private banner: { text: string; color: string; at: number } | null = null;
  private hint = '';
  private hintUntil = 0;
  private bot: 'careful' | 'sloppy' | null = null;
  private botAngle = -Math.PI / 2;
  private botStepSeen: Step | null = null;
  private botT = 0;

  view() {
    return { scene: this.t3.scene, camera: this.t3.camera as THREE.Camera };
  }

  enter(): void {
    input.clear();
    this.restart();
  }

  exit(): void {
    input.botDriving = false;
    this.bot = null;
  }

  private restart(): void {
    fx.clear();
    this.t3.clear();
    this.rec = emptyRecord();
    this.used.clear();
    this.result = null;
    this.banner = null;
    this.cut = null;
    this.stamped = false;
    this.begin('thread');
    this.pauseUntil = 0;
  }

  // ---------------------------------------------------------------- steps

  private begin(step: Step): void {
    this.step = step;
    this.held = false;
    this.dragging = false;
    this.pauseUntil = this.time + 0.45; // a breath between steps
    this.swingFrom = 0.5;
    this.swingAt = this.time;
    if (isWrap(step)) {
      const w = WRAPS[step];
      this.spinner = new Spinner(w.turns);
      this.grabbed = !w.needs;
      this.turnsShown = 0;
      this.tightAtTurn = 0;
      this.lastEighth = 0;
      this.whipLeft = T.whipTime;
      this.whipRunning = false;
    } else this.grabbed = false;
    if (step === 'done') {
      this.result = gradeFly(this.rec);
      this.doneAt = this.time;
      this.t3.hideStrand();
    }
  }

  private say(s: string, secs = 2.2): void {
    this.hint = s;
    this.hintUntil = this.time + secs;
  }

  /** Shows the step's verdict and moves on. */
  private finishStep(chip: number, next: Step): void {
    const part = partScores(this.rec)[chip];
    const good = part.score >= 0.85;
    const color = good ? INK.good : part.score >= 0.55 ? INK.gold : INK.warn;
    this.banner = { text: `${part.name}: ${part.word}`, color, at: this.time };
    sfx.stepDone(part.score >= 0.55);
    const c = this.t3.shankScreen(0.5);
    fx.burst(c.x, c.y, good ? 16 : 6, good ? INK.good : INK.dim, { speed: 70, life: 0.5, size: 2 });
    this.begin(next);
  }

  /** Where the thread leaves the hook right now. */
  private wrapS(): number {
    if (isWrap(this.step)) return layerS(WRAPS[this.step].layer, this.spinner.turns / this.spinner.need);
    return this.step === 'tail' ? 0.02 : layerS('head', 1);
  }

  /** The middle of this step's stretch of shank: the hand circles here, the ring is drawn here. */
  private ringS(): number {
    return isWrap(this.step) ? layerS(WRAPS[this.step].layer, 0.5) : this.wrapS();
  }

  /** The tension ring shrinks during the hackle step, as the feather runs out. */
  private ringScale(): number {
    return this.step === 'hackle' ? 1 - (1 - T.hackleShrink) * (this.spinner.turns / this.spinner.need) : 1;
  }

  // ---------------------------------------------------------------- update

  update(dt: number): void {
    this.time += dt;
    this.botStep(dt);
    const moves = input.drainMoves();
    const presses = input.drain();
    this.t3.update(dt);

    for (const p of presses) {
      if (p.type === 'down' && p.key === 'KeyR') {
        this.restart();
        return;
      }
    }

    if (this.step === 'done') {
      this.updateDone(presses);
      return;
    }
    const ready = this.time >= this.pauseUntil;

    for (const p of presses) {
      if (p.key !== 'Mouse0') continue;
      if (p.type === 'up') {
        if (this.held) this.letGo();
        if (this.dragging) this.dropPlume();
        continue;
      }
      if (!ready) continue;
      const need = this.neededItem();
      if (need) {
        if (this.t3.itemDistance(need, p.x, p.y) <= 16) this.pickUp(need, p.x, p.y);
        else {
          sfx.nope();
          this.say(`Pick up the ${need} first. It is hopping on the bench.`);
        }
      } else if (isWrap(this.step)) this.grip(p.x, p.y);
      else if (this.step === 'snip') this.snip(p.x, p.y);
    }

    if (this.dragging) this.plumeAt = this.t3.onHookPlane(input.x, input.y);

    if (isWrap(this.step) && this.grabbed) {
      if (this.held) {
        for (const m of moves) {
          this.wrapSample(m.x, m.y);
          if (!this.held || !isWrap(this.step)) break;
        }
      }
      if (this.step === 'whip' && this.whipRunning) this.whipLeft = Math.max(0, this.whipLeft - dt);
    }
    this.pose();
  }

  /** Which bench item the player has to pick up next, if any. */
  private neededItem(): Item | null {
    if (this.grabbed || this.dragging) return null;
    if (this.step === 'tail') return 'marabou';
    if (this.step === 'snip') return 'scissors';
    return isWrap(this.step) ? (WRAPS[this.step].needs ?? null) : null;
  }

  private pickUp(item: Item, x: number, y: number): void {
    sfx.grab();
    fx.ring(x, y, 4, 14, 0.25, INK.dark);
    if (item === 'marabou') {
      this.dragging = true;
      this.plumeAt = this.t3.onHookPlane(x, y);
    } else {
      this.grabbed = true;
      this.used.add(item);
      this.swingFrom = 0.6;
      this.swingAt = this.time;
    }
  }

  private grip(x: number, y: number): void {
    const p = this.t3.polar(this.ringS(), x, y);
    if (p.r > T.ringSnap * this.ringScale() * 0.97) {
      sfx.nope();
      this.say('Grab closer to the hook.');
      return;
    }
    this.held = true;
    this.spinner.lift();
    this.angle = p.a;
    this.radius = p.r;
    sfx.grab();
  }

  private letGo(): void {
    this.held = false;
    this.spinner.lift();
    this.swingFrom = Math.max(-0.9, Math.min(0.9, Math.sin(this.angle) * 0.8));
    this.swingAt = this.time;
  }

  private wrapSample(x: number, y: number): void {
    const step = this.step as WrapStep;
    const w = WRAPS[step];
    const sp = this.spinner;
    const k = this.ringScale();
    const p = this.t3.polar(this.ringS(), x, y);
    this.angle = p.a;
    this.radius = p.r;
    if (p.r > T.ringSnap * k) return this.snap();
    this.zone = p.r < T.ringDead ? 'dead' : p.r < T.ringMin * k ? 'slack' : 'good';
    const d = sp.feed(p.a, this.zone);
    if (d === 0) return;
    if (step === 'whip' && !this.whipRunning && sp.turns > 0.03) this.whipRunning = true;

    const frac = sp.turns / sp.need;
    this.t3.setProgress(w.layer, frac, this.zone !== 'good', p.a);

    // A ratchet tick every eighth of a turn, pitched up as the step fills.
    const eighth = Math.floor(sp.turns * 8);
    if (eighth !== this.lastEighth) {
      this.lastEighth = eighth;
      if (d > 0) {
        sfx.ratchet(frac);
        const c = this.t3.orbitScreen(this.wrapS(), p.a, 0.25);
        fx.burst(c.x, c.y, 1, this.zone === 'good' ? INK.dark : INK.dim, { speed: 30, life: 0.3, g: 80 });
      }
    }
    // A pop and a verdict on every full turn.
    const whole = Math.floor(sp.turns + 1e-6);
    if (whole > this.turnsShown) {
      const tight = sp.tight - this.tightAtTurn >= 0.8 * (whole - this.turnsShown);
      this.tightAtTurn = sp.tight;
      this.turnsShown = whole;
      sfx.wrapDone(whole, tight);
      const c = this.t3.shankScreen(this.wrapS());
      fx.word(c.x, c.y - 30, tight ? 'TIGHT' : 'LOOSE', tight ? INK.good : INK.warn);
      fx.ring(c.x, c.y, 6, 16, 0.25, tight ? INK.good : INK.warn);
    } else if (whole < this.turnsShown) {
      this.turnsShown = whole;
      this.tightAtTurn = Math.min(this.tightAtTurn, sp.tight);
    }
    if (sp.done) this.wrapDone(step);
  }

  private snap(): void {
    const c = this.t3.orbitScreen(this.ringS(), this.angle, this.radius * 0.5);
    sfx.snap();
    fx.shake(3, 0.3);
    fx.word(c.x, c.y - 10, 'SNAP', INK.warn, { big: true, dur: 0.9 });
    fx.burst(c.x, c.y, 12, INK.dark, { speed: 90, life: 0.4 });
    this.rec.snaps++;
    this.spinner.rewind(1);
    const w = WRAPS[this.step as WrapStep];
    this.t3.setProgress(w.layer, this.spinner.turns / this.spinner.need, false);
    this.turnsShown = Math.floor(this.spinner.turns + 1e-6);
    this.tightAtTurn = Math.min(this.tightAtTurn, this.spinner.tight);
    this.held = false;
    this.pauseUntil = this.time + 0.5;
    this.swingFrom = 0.9;
    this.swingAt = this.time;
    this.say('Too much pull: the thread snapped. Stay inside the ring.');
  }

  private wrapDone(step: WrapStep): void {
    const q = this.spinner.quality();
    switch (step) {
      case 'thread':
        this.rec.thread = q;
        return this.finishStep(0, 'tail');
      case 'lock':
        this.rec.lock = q;
        return this.finishStep(1, 'body');
      case 'body':
        this.rec.body = q;
        return this.finishStep(2, 'hackle');
      case 'hackle':
        this.rec.hackle = q;
        return this.finishStep(3, 'whip');
      case 'whip': {
        // Full marks with 40% of the clock left; a little credit even if it ran out.
        const left = this.whipLeft / T.whipTime;
        this.rec.whipSpeed = this.whipLeft <= 0 ? 0.25 : Math.min(1, 0.4 + left * 1.5);
        this.rec.whipTight = q;
        sfx.stepDone(true);
        this.begin('snip');
        return;
      }
    }
  }

  private dropPlume(): void {
    this.dragging = false;
    const p = this.plumeAt;
    const onHook = Math.abs(p.y) <= 0.75 && p.x >= SHANK_X0 - 0.5 && p.x <= shankX(1) + 0.3;
    this.t3.setPlume(null);
    if (!onHook) {
      sfx.nope();
      this.say('Lay it along the top of the hook, then let go.');
      return;
    }
    // Whatever lies forward of the bend is trimmed off; the rest is the tail.
    const forward = Math.max(0, p.x - SHANK_X0);
    const ratio = Math.max(0.1, (T.plumeLen * SHANK_LEN - forward) / SHANK_LEN);
    this.rec.tail = Math.round(ratio * 100) / 100;
    this.t3.setTail(ratio);
    this.used.add('marabou');
    sfx.place();
    sfx.snip();
    const at = this.t3.shankScreen(0.1);
    fx.burst(at.x, at.y - 4, 10, '#5d6b2a', { speed: 50, up: 30, g: 200, life: 0.5, size: 2 });
    const s = tailScore(this.rec.tail);
    fx.word(at.x, at.y - 34, s >= 0.99 ? 'SPOT ON' : this.rec.tail > 1 ? 'LONG' : 'SHORT', s >= 0.99 ? INK.good : s > 0.5 ? INK.gold : INK.warn);
    this.begin('lock');
  }

  /** World positions of the hanging thread: head of the fly, and the bobbin on its end. */
  private hanging(): { from: THREE.Vector3; to: THREE.Vector3 } {
    const from = new THREE.Vector3(shankX(this.wrapS()), 0, 0);
    const age = this.time - this.swingAt;
    const th = this.swingFrom * Math.exp(-1.6 * age) * Math.cos(5.2 * age);
    return { from, to: new THREE.Vector3(from.x + Math.sin(th) * HANG, -Math.cos(th) * HANG, 0.12) };
  }

  private snip(x: number, y: number): void {
    const { from, to } = this.hanging();
    const a = this.t3.toScreen(from);
    const b = this.t3.toScreen(to);
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const u = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / l2));
    const near = Math.hypot(x - (a.x + (b.x - a.x) * u), y - (a.y + (b.y - a.y) * u));
    if (near > 13) {
      sfx.nope();
      this.say('Snip the thread itself, close to the head.');
      return;
    }
    this.rec.trim = u * HANG;
    const cutAt = from.clone().lerp(to, u);
    this.t3.setTag(from, cutAt);
    this.cut = { at: this.time, from: cutAt, to };
    sfx.snip();
    sfx.clatter();
    fx.burst(x, y, 8, INK.dark, { speed: 50, life: 0.35 });
    const s = trimScore(this.rec.trim);
    fx.word(x, y - 14, s >= 0.99 ? 'CLEAN CUT' : 'LONG TAG', s >= 0.99 ? INK.good : INK.warn);
    this.finishStep(4, 'done');
  }

  /** Places the strand, bobbin, plume and bench items for this frame. */
  private pose(): void {
    const t3 = this.t3;
    const need = this.neededItem();
    for (const item of ['marabou', 'chenille', 'hackle', 'scissors'] as Item[]) {
      const used = this.used.has(item) || (item === 'marabou' && this.dragging);
      t3.setItem(item, used ? 'gone' : item === need && this.time >= this.pauseUntil ? 'hop' : 'idle', this.time);
    }
    t3.setPlume(this.dragging ? this.plumeAt : null);

    if (this.step === 'tail') {
      const { from, to } = this.hanging();
      t3.setStrand('thread', from, to, 'ok');
      return;
    }
    if (this.step === 'snip') {
      const { from, to } = this.hanging();
      t3.setStrand('thread', from, to, 'ok');
      return;
    }
    if (!isWrap(this.step)) return;
    const w = WRAPS[this.step];
    if (!this.grabbed) {
      // Thread still hangs from where the last step left it.
      const { from, to } = this.hanging();
      t3.setStrand('thread', from, to, 'ok');
      return;
    }
    if (!this.held) {
      const { from, to } = this.hanging();
      t3.setStrand(w.strand, from, to, 'ok');
      return;
    }
    const k = this.ringScale();
    const tension: Tension = this.radius < T.ringMin * k ? 'slack' : this.radius > T.ringMax * k ? 'danger' : 'ok';
    const from = new THREE.Vector3(shankX(this.wrapS()), 0, 0);
    t3.setStrand(w.strand, from, t3.orbitWorld(this.ringS(), this.angle, this.radius), tension);
    if (tension === 'danger' && Math.floor(this.time * 20) % 3 === 0) sfx.creak((this.radius - T.ringMax * k) / ((T.ringSnap - T.ringMax) * k));
  }

  private updateDone(presses: ReturnType<typeof input.drain>): void {
    const age = this.time - this.doneAt;
    // The rotary vise gives the finished fly one slow turn, then the stamp comes down.
    const k = Math.min(1, age / 1.1);
    this.t3.rotor.rotation.x = (1 - Math.pow(1 - k, 3)) * Math.PI * 2;
    if (this.cut) {
      const fall = this.time - this.cut.at;
      const drop = new THREE.Vector3(0, -3.2 * fall * fall, 0);
      if (fall < 1.2) this.t3.setStrand('thread', this.cut.from.clone().add(drop), this.cut.to.clone().add(drop), 'ok');
      else this.t3.hideStrand();
    }
    if (!this.stamped && age > 0.75) {
      this.stamped = true;
      sfx.stamp();
      fx.shake(3, 0.25);
      fx.burst(W / 2, 196, 22, this.result!.score >= 60 ? INK.good : INK.dim, { speed: 110, life: 0.6, size: 2 });
    }
    if (age < 1.2) return;
    for (const p of presses) {
      if (p.type !== 'down') continue;
      if (p.key === 'Enter' || p.key === 'Mouse0' || p.key === 'Space') {
        const id = 'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
        save.flies.push({ id, pattern: 'woolly', grade: this.result!.score, stamp: this.result!.stamp, tiedAt: Date.now() });
        save.selectedFly = id;
        save.recipesDone++;
        persist();
        scenes.goto('flybox', { then: 'river', fresh: id });
        return;
      }
    }
  }

  // ---------------------------------------------------------------- drawing

  private dottedOrbit(c: Ctx, s: number, r: number, color: string, gap = 2): void {
    c.fillStyle = color;
    const n = Math.max(48, Math.round(r * 420));
    for (let i = 0; i < n; i += gap) {
      const p = this.t3.orbitScreen(s, (i / n) * Math.PI * 2, r);
      c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  }

  draw(c: Ctx): void {
    const ready = this.time >= this.pauseUntil;

    if (isWrap(this.step) && this.grabbed && ready) this.drawRing(c);
    if (this.step === 'tail') this.drawTailGhost(c);
    if (this.step === 'snip' && this.grabbed) {
      const { from } = this.hanging();
      const a = this.t3.toScreen(from);
      frame(c, a.x - 5, a.y + 2, 11, 11, INK.good);
    }

    // The item to pick up gets a label.
    const need = this.neededItem();
    if (need && ready) {
      const span = this.t3.itemSpan(need);
      const at = { x: (span.a.x + span.b.x) / 2, y: Math.min(span.a.y, span.b.y) };
      const label = need === 'marabou' ? 'DRAG ME' : 'CLICK';
      panel(c, at.x - 22, at.y - 32, 44, 11);
      textC(c, label, at.x, at.y - 30, COLORS.accent);
    }

    fx.draw(c);
    this.drawHeader(c);
    if (this.step === 'done') this.drawResult(c);

    // Cursor: nothing while wrapping (the bobbin is the cursor), scissors when snipping.
    if (this.step === 'snip' && this.grabbed) {
      line(c, input.x - 5, input.y - 5, input.x + 4, input.y + 4, INK.dark);
      line(c, input.x - 5, input.y + 5, input.x + 4, input.y - 4, INK.dark);
      disc(c, input.x - 6, input.y - 6, 1, INK.gold);
      disc(c, input.x - 6, input.y + 6, 1, INK.gold);
    } else if (!this.held) cursor(c, input.x, input.y, INK.dark);
  }

  private drawRing(c: Ctx): void {
    const s = this.ringS();
    const k = this.ringScale();
    const sp = this.spinner;
    const slack = this.held && this.radius < T.ringMin * k;
    const danger = this.held && this.radius > T.ringMax * k;
    // The good band: two solid edges with a light hatch between them.
    for (const f of [0.25, 0.5, 0.75]) this.dottedOrbit(c, s, (T.ringMin + (T.ringMax - T.ringMin) * f) * k, INK.hatch, 6);
    this.dottedOrbit(c, s, T.ringMin * k, slack ? INK.warn : INK.good, 1);
    this.dottedOrbit(c, s, T.ringMax * k, danger ? INK.warn : INK.good, 1);
    this.dottedOrbit(c, s, T.ringSnap * k, INK.warn, 4);
    const mid = this.t3.shankScreen(s);
    if (slack) textC(c, 'pull tighter', mid.x, mid.y - 84, INK.warn);
    // Still holding the button from the last step: say what to do.
    if (!this.held && input.isDown('Mouse0')) textC(c, 'let go, then grip again', mid.x, mid.y - 84, INK.dark);
    else if (!this.held && sp.turns < 0.05) textC(c, 'hold the mouse button here', mid.x, mid.y - 84, INK.dark);
    // Until the first wrap is underway, a ghost orbits to show the move.
    if (!this.held && sp.turns < 0.3) {
      const midR = ((T.ringMin + T.ringMax) / 2) * k;
      for (let i = 0; i < 6; i++) {
        const p = this.t3.orbitScreen(s, this.time * 4 - i * 0.22, midR);
        rect(c, p.x - 1, p.y - 1, i === 0 ? 3 : 2, i === 0 ? 3 : 2, i < 2 ? INK.dark : INK.dim);
      }
    }
    // Turn pips.
    const at = this.t3.shankScreen(s);
    const n = sp.need;
    for (let i = 0; i < n; i++) {
      const x = Math.round(at.x - n * 6 + i * 12);
      const y = Math.round(at.y + 78);
      rect(c, x, y, 9, 5, INK.dark);
      const fill = Math.max(0, Math.min(1, sp.turns - i));
      if (fill > 0) rect(c, x + 1, y + 1, Math.round(7 * fill), 3, fill >= 1 ? COLORS.accent : COLORS.text);
    }
    if (this.step === 'whip') {
      const w = 90;
      rect(c, at.x - w / 2 - 1, at.y + 86, w + 2, 6, INK.dark);
      const left = this.whipLeft / T.whipTime;
      rect(c, at.x - w / 2, at.y + 87, Math.round(w * left), 4, left > 0.4 ? COLORS.good : COLORS.miss);
    }
  }

  private drawTailGhost(c: Ctx): void {
    const idealTip = SHANK_X0 - SHANK_LEN;
    const pts = [
      new THREE.Vector3(SHANK_X0, 0.14, 0),
      new THREE.Vector3(idealTip, 0.34, 0),
      new THREE.Vector3(idealTip, -0.22, 0),
      new THREE.Vector3(SHANK_X0, -0.06, 0),
    ].map((v) => this.t3.toScreen(v));
    let color = INK.dark;
    if (this.dragging) {
      const tip = this.plumeAt.x - T.plumeLen * SHANK_LEN;
      const onHook = Math.abs(this.plumeAt.y) <= 0.75;
      const err = Math.abs(tip - idealTip) / SHANK_LEN;
      color = !onHook ? INK.dim : err <= T.tailSpot ? INK.good : INK.warn;
      if (onHook) {
        // A marker at the plume's tip, to line up with the end of the ghost.
        const a = this.t3.toScreen(new THREE.Vector3(tip, 0.5, 0));
        const b = this.t3.toScreen(new THREE.Vector3(tip, -0.4, 0));
        line(c, a.x, a.y, b.x, b.y, color);
        if (err <= T.tailSpot) textC(c, 'let go', a.x, a.y - 10, INK.good);
      }
    }
    if (!this.dragging) textC(c, 'tail goes here', (pts[0].x + pts[1].x) / 2, pts[1].y - 12, INK.dark);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      c.fillStyle = color;
      for (let s = 0; s < d; s += 3) c.fillRect(Math.round(a.x + ((b.x - a.x) * s) / d), Math.round(a.y + ((b.y - a.y) * s) / d), 2, 1);
    }
  }

  private prompt(): string {
    if (this.time < this.hintUntil) return this.hint;
    const grab = this.neededItem();
    switch (this.step) {
      case 'thread':
        return 'Hold the mouse button and circle the hook. Keep the bobbin in the ring.';
      case 'tail':
        return this.dragging ? 'Line the tip up with the end of the ghost, then let go.' : 'Drag the marabou onto the hook.';
      case 'lock':
        return 'Two wraps to tie the tail in.';
      case 'body':
        return grab ? 'Pick up the chenille.' : 'Four wraps forward for the body.';
      case 'hackle':
        return grab ? 'Pick up the hackle feather.' : 'Four wraps. The ring tightens as the feather runs out.';
      case 'whip':
        return 'Whip finish: three wraps, fast!';
      case 'snip':
        return grab ? 'Pick up the scissors.' : 'Snip the thread close to the head.';
      default:
        return '';
    }
  }

  private drawHeader(c: Ctx): void {
    panel(c, 0, 0, W, 29);
    const parts = partScores(this.rec);
    const cur = CHIP_OF[this.step];
    CHIPS.forEach((name, i) => {
      const x = 24 + i * 90;
      const done = i < cur;
      const color = i === cur ? COLORS.accent : done ? (parts[i].score >= 0.85 ? COLORS.good : parts[i].score >= 0.55 ? COLORS.accent : COLORS.miss) : COLORS.dim;
      rect(c, x, 4, 7, 7, done ? color : '#15161a');
      frame(c, x, 4, 7, 7, color);
      text(c, name, x + 11, 5, color);
      if (done) text(c, parts[i].word, x + 11 + name.length * 5 + 5, 5, COLORS.dim);
    });
    if (this.step !== 'done') textC(c, this.prompt(), W / 2, 18, this.time < this.hintUntil ? COLORS.accent : COLORS.text);
    else textC(c, 'Woolly Bugger', W / 2, 18, COLORS.text);
    if (this.banner && this.time - this.banner.at < 1.1 && this.step !== 'done') {
      const k = Math.min(1, (this.time - this.banner.at) / 0.12);
      const y = 40 - Math.round((1 - k) * 8);
      textBigC(c, this.banner.text, W / 2, y, this.banner.color, 2);
    }
  }

  private drawResult(c: Ctx): void {
    const r = this.result!;
    const age = this.time - this.doneAt;
    if (age < 0.75) return;
    const y = 176;
    panel(c, W / 2 - 120, y, 240, 78);
    // The stamp slams in oversized, then settles.
    const big = age < 0.87 ? 3 : 2;
    textBigC(c, r.stamp.toUpperCase(), W / 2, y + (big === 3 ? 4 : 7), COLORS.accent, big);
    textC(c, `grade ${r.score}`, W / 2, y + 24, COLORS.text);
    r.parts.forEach((p, i) => {
      const x = W / 2 - 108 + i * 44;
      const col = p.score >= 0.85 ? COLORS.good : p.score >= 0.55 ? COLORS.accent : COLORS.miss;
      rect(c, x, y + 37, 38, 4, '#15161a');
      rect(c, x, y + 37, Math.round(38 * p.score), 4, col);
      text(c, p.name, x, y + 44, COLORS.dim);
    });
    if (this.rec.snaps) textC(c, `${this.rec.snaps} snapped thread${this.rec.snaps > 1 ? 's' : ''}`, W / 2, y + 55, COLORS.miss);
    if (age > 1.2) textC(c, 'ENTER or click: into the fly box     R: tie another', W / 2, y + 66, COLORS.dim);
  }

  // ---------------------------------------------------------------- test bot

  /** A scripted hand for the browser tests: 'careful' or 'sloppy'. */
  startBot(kind: 'careful' | 'sloppy'): void {
    this.bot = kind;
    this.botStepSeen = null;
    input.botDriving = true;
  }

  private botStep(dt: number): void {
    if (!this.bot) return;
    const careful = this.bot === 'careful';
    const click = (x: number, y: number) => {
      input.move(x, y);
      input.press('Mouse0', 0);
      input.release('Mouse0', 0);
    };
    if (this.step !== this.botStepSeen) {
      this.botStepSeen = this.step;
      this.botT = 0;
      input.release('Mouse0', 0);
      return;
    }
    if (this.step === 'done') {
      this.bot = null;
      input.botDriving = false;
      return;
    }
    if (this.time < this.pauseUntil + 0.1) return;
    this.botT += dt;
    const need = this.neededItem();
    if (this.step === 'tail') {
      const from = this.t3.itemScreen('marabou');
      // Careful: the tip lands on the ghost. Sloppy: far up the shank, so the tail is a stub.
      const forward = careful ? (T.plumeLen - 1) * SHANK_LEN : 3.0;
      const to = this.t3.toScreen(new THREE.Vector3(SHANK_X0 + forward, 0.1, 0));
      if (!this.dragging) {
        if (this.botT < 0.1) return;
        input.move(from.x, from.y);
        input.press('Mouse0', 0);
        this.botT = 0;
        return;
      }
      const k = Math.min(1, this.botT / 0.6);
      input.move(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
      if (this.botT > 0.8) input.release('Mouse0', 0);
      return;
    }
    if (need) {
      const at = this.t3.itemScreen(need);
      if (this.botT > 0.15) {
        click(at.x, at.y);
        this.botT = 0;
      }
      return;
    }
    if (this.step === 'snip') {
      if (this.botT < 0.3) return;
      const { from, to } = this.hanging();
      const p = this.t3.toScreen(from.clone().lerp(to, careful ? 0.1 : 0.78));
      click(p.x, p.y);
      this.botT = 0;
      return;
    }
    if (isWrap(this.step)) {
      const k = this.ringScale();
      const r = careful ? ((T.ringMin + T.ringMax) / 2) * k : T.ringMin * k * 0.6;
      const speed = this.step === 'whip' ? (careful ? 3 : 0.8) : careful ? 1.8 : 1.3;
      if (!this.held) {
        const p = this.t3.orbitScreen(this.ringS(), this.botAngle, r);
        input.move(p.x, p.y);
        input.press('Mouse0', 0);
        return;
      }
      this.botAngle += speed * Math.PI * 2 * Math.min(dt, 0.05);
      const p = this.t3.orbitScreen(this.ringS(), this.botAngle, r);
      input.move(p.x, p.y);
    }
  }

  debug() {
    return { step: this.step, rec: this.rec, result: this.result, bot: this.bot, age: this.time - this.doneAt };
  }
}
