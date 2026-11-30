// The tying studio (third pass): a sandbox. No steps and no recipe to pass. There is a
// hook in a vise, thread, a few materials and scissors, and you tie whatever you like
// however you like. The fly model (tying/model.ts) is the simulation; this file is the
// hands: it turns the mouse into picking things up, laying them on the hook, winding
// and snipping.
//
//   Drag a material from the bench onto the hook to lay it there.
//   Hold a loose end (the bobbin, or the end of a material) and circle the hook to wind it.
//   Thread is what holds everything on. Scissors trim.
//   Mouse wheel or Q / E turns the vise. Right-drag looks around.

import * as THREE from 'three';
import { TUNING } from '../tuning';
import { sfx } from '../core/audio';
import { COLORS } from '../core/colors';
import { cursor, disc, frame, line, panel, rect, text, textBigC, textC, type Ctx } from '../core/draw';
import { textWidth } from '../core/font';
import { fx } from '../core/fx';
import { input, type MoveSample, type Press } from '../core/input';
import { persist, save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { FlyModel, sToX, xToS, type Bundle, type FlySummary, type Strand, type StrandKind } from './model';
import { ITEMS, MARABOU_LEN, segDist, Tying3D, type Item, type Tension } from './tying3d';

const T = TUNING.tying;
const TAU = Math.PI * 2;

type Hand =
  | { kind: 'empty' }
  | { kind: 'wind'; s: Strand }
  | { kind: 'carry'; item: Exclude<Item, 'scissors'>; color: string; dir: number }
  | { kind: 'scissors' };

const SWATCHES = [
  { name: 'olive', hex: '#7c8f3a' },
  { name: 'black', hex: '#26262b' },
  { name: 'brown', hex: '#8a4a22' },
  { name: 'white', hex: '#e9e2cf' },
];
const WIRE = '#c9a23a';
const THREAD = '#1c1c1c'; // thread is always black: it has to show up against everything
const LABEL: Record<Item, string> = { bobbin: 'thread', marabou: 'marabou', chenille: 'chenille', hackle: 'hackle', wire: 'wire', scissors: 'scissors' };
const STRAND_OF: Partial<Record<Item, StrandKind>> = { bobbin: 'thread', chenille: 'chenille', hackle: 'hackle', wire: 'wire' };
const ITEM_OF: Record<StrandKind, Exclude<Item, 'scissors'>> = { thread: 'bobbin', chenille: 'chenille', hackle: 'hackle', wire: 'wire' };

// Dark inks: the bench backdrop is light, like the card a tyer props behind the vise.
const INK = { good: '#1f6b34', warn: '#b3261e', dim: '#6f6a5c', dark: '#22242a', gold: '#8a6410', hatch: '#8fae8a' };

const BTN_FINISH = { x: W - 64, y: 18, w: 58, h: 13 };
const BTN_RECIPE = { x: W - 64, y: 34, w: 58, h: 13 };
const inRect = (r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const wrapPi = (a: number): number => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

const RECIPE = [
  'WOOLLY BUGGER (one way to do it)',
  '1 Thread on behind the eye, wrap',
  '  back to the bend.',
  '2 Marabou on top for a tail.',
  '  Thread over it.',
  '3 Chenille and a hackle on at the',
  '  bend. Thread over both, then',
  '  wrap the thread to the eye.',
  '4 Wind the chenille forward. Let',
  '  it hang, thread over it, snip.',
  '5 Wind the hackle forward the',
  '  same way. Thread, snip.',
  '6 A few wraps behind the eye.',
];

export class TyingScene implements Scene {
  name = 'tying';
  controls = [
    'Drag a material from the bench onto the hook',
    'Hold a loose end and circle the hook to wind it',
    'Thread over a material ties it on',
    'Click the scissors (or X), then click to snip',
    'Wheel or Q / E  turn the vise',
    'Right-drag  look around',
    'F  flip a carried marabou     R  start over',
  ];

  private t3 = new Tying3D();
  private model = new FlyModel();
  private hand: Hand = { kind: 'empty' };
  private color = 0;
  private free = new Map<number, { pos: THREE.Vector3; vel: THREE.Vector3 }>();
  private secured = new Map<number, boolean>(); // strand or bundle id -> thread holds it
  private tied = new Map<number, boolean>(); // strand id -> wound end is tied off
  private checkAt = 0;
  private time = 0;
  // Winding: where the player's circles are centred along the shank.
  private ringS = 0.5;
  private peak: { up: number; s: number; a: number; rising: boolean; fresh: boolean } | null = null;
  private lastTurnPoint: { s: number; a: number } | null = null;
  private centre: { s: number; a: number; v: number } | null = null;
  private orbitA = 0; // radians circled since the grip, either way
  private orbitLast: number | null = null;
  private heldR = 0;
  private eighth = 0;
  private grippedAt = 0;
  private lastMouse = { x: 0, y: 0 };
  private showRecipe = false;
  private hint = '';
  private hintUntil = 0;
  private done: { at: number; summary: FlySummary; stamped: boolean; turn0: number } | null = null;
  private botGen: Generator<void, void, void> | null = null;

  view() {
    return { scene: this.t3.scene, camera: this.t3.camera as THREE.Camera };
  }

  enter(): void {
    input.clear();
    this.restart();
  }

  exit(): void {
    input.botDriving = false;
    this.botGen = null;
  }

  private restart(): void {
    fx.clear();
    this.t3.clear();
    this.t3.setView(0.6, 0.14);
    this.model = new FlyModel();
    this.hand = { kind: 'empty' };
    this.free.clear();
    this.secured.clear();
    this.tied.clear();
    this.done = null;
    this.hintUntil = 0;
  }

  private say(s: string, secs = 2.6): void {
    this.hint = s;
    this.hintUntil = this.time + secs;
  }

  private hex(): string {
    return SWATCHES[this.color].hex;
  }

  /** The live thread, if there is one on the hook with its bobbin still attached. */
  private thread(): Strand | null {
    return this.model.strands.find((s) => s.kind === 'thread' && !s.cut) ?? null;
  }

  // ---------------------------------------------------------------- update

  update(dt: number): void {
    this.time += dt;
    if (this.botGen && this.botGen.next().done) {
      this.botGen = null;
      input.botDriving = false;
    }
    const moves = input.drainMoves();
    const presses = input.drain();
    const wheel = input.drainWheel();

    for (const p of presses) {
      if (p.type === 'down' && p.key === 'KeyR') {
        this.restart();
        return;
      }
    }
    if (this.done) {
      this.updateDone(presses);
      return;
    }

    // Look around (right-drag) and turn the vise (wheel, Q / E).
    if (input.isDown('Mouse2')) this.t3.setView(this.t3.yaw - (input.x - this.lastMouse.x) * 0.008, this.t3.pitch + (input.y - this.lastMouse.y) * 0.006);
    this.lastMouse = { x: input.x, y: input.y };
    let turn = wheel * T.wheelTurn;
    if (input.isDown('KeyQ')) turn -= T.keyTurn * dt;
    if (input.isDown('KeyE')) turn += T.keyTurn * dt;
    if (turn) this.t3.rotor.rotation.x += turn;

    for (const p of presses) {
      if (p.type === 'down') {
        if (p.key === 'KeyX') this.toggleScissors();
        else if (p.key === 'KeyF' && this.hand.kind === 'carry') this.hand.dir = -this.hand.dir;
        else if (p.key === 'Enter') this.finish();
        else if (p.key === 'Mouse0') this.onPress(p);
      } else if (p.key === 'Mouse0') this.onRelease(p);
    }

    this.simulate(dt, moves);
    if (this.time >= this.checkAt) {
      this.checkAt = this.time + 0.15;
      this.checkHolds();
    }
    this.pose();
  }

  // ---------------------------------------------------------------- hands

  private onPress(p: Press): void {
    const { x, y } = p;
    if (inRect(BTN_FINISH, x, y)) return this.finish();
    if (inRect(BTN_RECIPE, x, y)) {
      this.showRecipe = !this.showRecipe;
      sfx.click();
      return;
    }
    for (let i = 0; i < SWATCHES.length; i++) {
      if (inRect({ x: 5, y: 34 + i * 14, w: 12, h: 12 }, x, y)) {
        this.color = i;
        sfx.click();
        return;
      }
    }
    if (this.hand.kind === 'scissors') {
      if (this.t3.itemDistance('scissors', x, y) <= 16) this.toggleScissors();
      else this.snipAt(x, y);
      return;
    }
    if (this.hand.kind !== 'empty') return;

    // 1. A loose end: the bobbin, or the end of a material.
    let best: Strand | null = null;
    let bestD: number = T.grab;
    for (const s of this.model.strands) {
      const f = this.free.get(s.id);
      if (s.cut || !f) continue;
      const q = this.t3.toScreen(f.pos);
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best) {
      if (this.model.anchorBound(best)) return this.grip(best, x, y);
      // Not tied in yet: it just comes away in your hand.
      const item = ITEM_OF[best.kind];
      this.forget(best.id);
      this.model.removeStrand(best);
      this.hand = { kind: 'carry', item, color: best.color, dir: -1 };
      sfx.grab();
      return;
    }
    // 2. Something on the bench.
    for (const item of ITEMS) {
      if (!this.itemVisible(item) || this.t3.itemDistance(item, x, y) > 16) continue;
      sfx.grab();
      if (item === 'scissors') this.hand = { kind: 'scissors' };
      else this.hand = { kind: 'carry', item, color: item === 'wire' ? WIRE : item === 'bobbin' ? THREAD : this.hex(), dir: -1 };
      return;
    }
    // 3. A plume that is lying on the hook but not tied in yet.
    for (const b of this.model.bundles) {
      if (this.model.bundleBound(b) || this.bundleDist(b, x, y).d > 9) continue;
      this.forget(b.id);
      this.model.removeBundle(b);
      this.hand = { kind: 'carry', item: 'marabou', color: b.color, dir: Math.sign(b.xTip - b.xHand) || -1 };
      sfx.grab();
      return;
    }
  }

  private onRelease(p: Press): void {
    if (this.hand.kind === 'wind') {
      this.hand = { kind: 'empty' };
      return;
    }
    if (this.hand.kind !== 'carry') return;
    const h = this.hand;
    this.hand = { kind: 'empty' };
    this.t3.hideCarry();
    const hit = this.t3.shankHit(p.x, p.y);
    if (hit.dist > T.dropNear || hit.s < -0.08 || hit.s > 1.1) {
      sfx.nope();
      return; // back to the bench
    }
    const x = sToX(Math.max(0, Math.min(1, hit.s)));
    const top = -this.t3.rotor.rotation.x; // "up" right now, in the hook's own frame
    const at = this.t3.shankScreen(xToS(x));
    sfx.place();
    fx.ring(at.x, at.y, 3, 10, 0.25, INK.dark);
    if (h.item === 'marabou') {
      const b = this.model.addBundle(h.color, x, x + h.dir * MARABOU_LEN, top);
      if (!this.model.onShank(b)) {
        this.model.removeBundle(b);
        return;
      }
      this.secured.set(b.id, false);
      if (!this.thread()) this.say('It is only resting there. Get thread on the hook and wrap over it.');
      return;
    }
    const kind = STRAND_OF[h.item]!;
    const s = this.model.addStrand(kind, h.color, x, top);
    this.free.set(s.id, { pos: this.t3.onHookPlane(p.x, p.y), vel: new THREE.Vector3() });
    this.secured.set(s.id, kind === 'thread');
    if (kind === 'thread') fx.word(at.x, at.y - 16, 'THREAD ON', INK.good);
  }

  private grip(s: Strand, x: number, y: number): void {
    this.hand = { kind: 'wind', s };
    this.ringS = Math.max(-0.02, Math.min(1.03, xToS(this.model.end(s).x)));
    this.peak = null;
    this.lastTurnPoint = null;
    this.centre = null;
    this.orbitA = 0;
    this.orbitLast = null;
    this.eighth = Math.floor(this.model.turns(s) * 8);
    this.grippedAt = this.time;
    const p = this.t3.polar(this.ringS, x, y);
    this.heldR = p.r;
    sfx.grab();
  }

  private toggleScissors(): void {
    if (this.hand.kind === 'scissors') this.hand = { kind: 'empty' };
    else if (this.hand.kind === 'empty') this.hand = { kind: 'scissors' };
    sfx.click();
  }

  private forget(id: number): void {
    this.free.delete(id);
    this.secured.delete(id);
    this.tied.delete(id);
  }

  private itemVisible(item: Item): boolean {
    if (item === 'bobbin') return !this.thread() && !(this.hand.kind === 'carry' && this.hand.item === 'bobbin');
    if (item === 'scissors') return this.hand.kind !== 'scissors';
    return !(this.hand.kind === 'carry' && this.hand.item === item);
  }

  // ---------------------------------------------------------------- the simulation step

  private simulate(dt: number, moves: MoveSample[]): void {
    const held = this.hand.kind === 'wind' ? this.hand.s : null;
    if (held) {
      // Every mouse sample counts, so a fast hand cannot skip part of a turn.
      for (const m of moves) {
        if (this.hand.kind !== 'wind') break;
        this.windSample(held, m.x, m.y);
      }
      if (this.hand.kind === 'wind' && !moves.length) this.windSample(held, input.x, input.y);
    }
    for (const s of this.model.strands) {
      if (s.cut || s === held) continue;
      const f = this.free.get(s.id);
      if (!f) continue;
      // Let go, a bobbin (or the clip on a material) swings down and hangs under the
      // hook. Its weight keeps the wraps on, and turning the vise winds it.
      const e = this.model.end(s);
      const target = new THREE.Vector3(e.x, -(s.kind === 'thread' ? T.hang : T.hang * 0.85), 0);
      f.vel.addScaledVector(target.sub(f.pos), T.swing * dt).multiplyScalar(Math.max(0, 1 - T.damp * dt));
      f.pos.addScaledVector(f.vel, dt);
      if (this.secured.get(s.id)) this.model.wind(s, this.t3.worldToRotor(f.pos), true);
    }
  }

  private windSample(s: Strand, mx: number, my: number): void {
    this.followCircles(mx, my);
    const p = this.t3.polar(this.ringS, mx, my);
    if (this.orbitLast !== null) this.orbitA += Math.abs(wrapPi(p.a - this.orbitLast));
    this.orbitLast = p.a;
    let r = p.r;
    if (s.kind === 'thread') {
      // (Not in the first instant of a grip: a bobbin caught mid-swing should not snap.)
      // Only a clear pull straight away from the hook counts: sliding along the hook
      // should never snap anything.
      const pull = Math.abs(Math.cos(p.a) * r);
      if (pull > T.ringSnap && this.time - this.grippedAt > 0.2) return this.snap(s);
      r = Math.min(r, T.ringSnap);
    } else r = Math.min(r, T.reach);
    this.heldR = r;
    const pos = this.t3.orbitWorld(this.ringS, p.a, r);
    const f = this.free.get(s.id)!;
    f.pos.copy(pos);
    f.vel.set(0, 0, 0);
    const d = this.model.wind(s, this.t3.worldToRotor(pos), r >= T.ringMin);
    if (d === 0) return;
    // A ratchet tick every eighth of a turn, and a pop on every full one.
    const turns = this.model.turns(s);
    const e8 = Math.floor(turns * 8);
    if (e8 === this.eighth) return;
    const up = e8 > this.eighth;
    this.eighth = e8;
    if (!up) return;
    const at = this.t3.toScreen(this.t3.rotorToWorld(this.model.end(s).x, this.model.end(s).th, this.model.end(s).r));
    sfx.ratchet(s.kind === 'thread' ? 0.6 : s.kind === 'chenille' ? 0.1 : 0.35);
    if (e8 % 8 === 0) {
      sfx.wrapDone(Math.round(turns), r >= T.ringMin);
      fx.ring(at.x, at.y, 4, 12, 0.22, r >= T.ringMin ? INK.good : INK.warn);
    } else fx.burst(at.x, at.y, 1, s.kind === 'thread' ? INK.dark : s.color, { speed: 26, life: 0.3, g: 80 });
    if (s.lengthLeft <= 0) this.say(`That is all the ${s.kind} there is.`);
  }

  /**
   * Finds where along the shank the player is circling, so wraps land there.
   *
   * Seen at an angle, sliding the hand along the hook and swinging it around the hook
   * look alike, except at the very top and bottom of each circle. So the middle of the
   * circle is read at those two moments (twice a turn), and between them it is assumed
   * to keep sliding at the speed it has been going.
   */
  private followCircles(mx: number, my: number): void {
    const f = this.t3.flat(mx, my);
    const HYST = 0.07;
    if (!this.peak) this.peak = { up: f.up, s: f.s, a: this.orbitA, rising: true, fresh: false };
    const pk = this.peak;
    if (pk.rising ? f.up >= pk.up : f.up <= pk.up) {
      pk.up = f.up;
      pk.s = f.s;
      pk.a = this.orbitA;
      pk.fresh = true;
    } else if (Math.abs(f.up - pk.up) > HYST) {
      // Turned around: the remembered point was the top (or bottom) of a circle.
      if (pk.fresh) {
        const prev = this.lastTurnPoint;
        this.lastTurnPoint = { s: pk.s, a: pk.a };
        const c = prev ? { s: (prev.s + pk.s) / 2, a: (prev.a + pk.a) / 2 } : { s: pk.s, a: pk.a };
        const v = this.centre && c.a - this.centre.a > 0.5 ? Math.max(-0.12, Math.min(0.12, (c.s - this.centre.s) / (c.a - this.centre.a))) : 0;
        this.centre = { s: c.s, a: c.a, v };
      }
      this.peak = { up: f.up, s: f.s, a: this.orbitA, rising: !pk.rising, fresh: false };
    }
    if (this.centre) {
      const want = this.centre.s + this.centre.v * Math.min(Math.PI * 1.5, this.orbitA - this.centre.a);
      this.ringS += (Math.max(-0.02, Math.min(1.03, want)) - this.ringS) * T.follow;
    }
    // Circling can only explain the hand being a little to either side of the ring. Any
    // farther and the hand has plainly been moved along the hook: bring the ring with it.
    const SIDE = 0.22;
    if (f.s - this.ringS > SIDE) this.ringS = f.s - SIDE;
    if (this.ringS - f.s > SIDE) this.ringS = f.s + SIDE;
    this.ringS = Math.max(-0.02, Math.min(1.03, this.ringS));
  }

  private snap(s: Strand): void {
    const f = this.free.get(s.id)!;
    const c = this.t3.toScreen(f.pos);
    this.model.snap(s);
    this.forget(s.id);
    this.hand = { kind: 'empty' };
    sfx.snap();
    fx.shake(3, 0.3);
    fx.word(c.x, c.y - 10, 'SNAP', INK.warn, { big: true, dur: 0.9 });
    fx.burst(c.x, c.y, 12, INK.dark, { speed: 90, life: 0.4 });
    this.say('Too much pull: the thread snapped. Drag the bobbin back onto the hook.', 3.5);
  }

  /** Notices when thread starts (or stops) holding something, and says so. */
  private checkHolds(): void {
    for (const b of this.model.bundles) this.setHeld(b.id, this.model.bundleBound(b), this.bundleMid(b), 'TIED IN');
    for (const s of this.model.strands) {
      if (s.kind === 'thread') continue;
      const anchor = this.t3.toScreen(this.t3.rotorToWorld(s.anchorX, s.anchorTh, this.model.surfaceR(s.anchorX)));
      this.setHeld(s.id, this.model.anchorBound(s), anchor, 'TIED IN');
      const tied = this.model.tiedOff(s);
      if (tied && !this.tied.get(s.id) && !s.cut) {
        const e = this.model.end(s);
        const at = this.t3.toScreen(this.t3.rotorToWorld(e.x, e.th, e.r));
        fx.word(at.x, at.y - 18, 'TIED OFF', INK.good);
        fx.ring(at.x, at.y, 5, 16, 0.3, INK.good);
        sfx.stepDone(true);
      }
      this.tied.set(s.id, tied);
    }
  }

  private setHeld(id: number, now: boolean, at: { x: number; y: number }, word: string): void {
    const was = this.secured.get(id) ?? false;
    if (now && !was) {
      fx.word(at.x, at.y - 18, word, INK.good);
      fx.ring(at.x, at.y, 5, 16, 0.3, INK.good);
      fx.burst(at.x, at.y, 8, INK.good, { speed: 50, life: 0.4 });
      sfx.stepDone(true);
    }
    this.secured.set(id, now);
  }

  // ---------------------------------------------------------------- scissors

  /** Where a bundle is on screen, and how close a point is to it. */
  private bundleDist(b: Bundle, x: number, y: number): { d: number; u: number } {
    const r = b.r;
    return segDist(x, y, this.t3.toScreen(this.t3.rotorToWorld(b.xHand, b.th, r)), this.t3.toScreen(this.t3.rotorToWorld(b.xTip, b.th, r)));
  }

  private bundleMid(b: Bundle): { x: number; y: number } {
    const span = this.model.onShank(b);
    const x = span ? (span[0] + span[1]) / 2 : b.xHand;
    return this.t3.toScreen(this.t3.rotorToWorld(x, b.th, b.r));
  }

  private snipAt(x: number, y: number): void {
    let best: { d: number; go: () => void } | null = null;
    for (const s of this.model.strands) {
      const f = this.free.get(s.id);
      if (s.cut || !f) continue;
      const e = this.model.end(s);
      const d = segDist(x, y, this.t3.toScreen(this.t3.rotorToWorld(e.x, e.th, e.r)), this.t3.toScreen(f.pos)).d;
      if (d <= 9 && (!best || d < best.d)) best = { d, go: () => this.snipStrand(s, x, y) };
    }
    for (const b of this.model.bundles) {
      const h = this.bundleDist(b, x, y);
      if (h.d <= 9 && (!best || h.d < best.d)) best = { d: h.d, go: () => this.snipBundle(b, b.xHand + (b.xTip - b.xHand) * h.u, x, y) };
    }
    if (!best) {
      sfx.nope();
      return;
    }
    best.go();
  }

  private snipStrand(s: Strand, x: number, y: number): void {
    const wasTied = s.kind === 'thread' || this.model.tiedOff(s);
    const res = this.model.cutStrand(s);
    this.free.delete(s.id);
    sfx.snip();
    fx.burst(x, y, 8, s.kind === 'thread' ? INK.dark : s.color, { speed: 55, up: 10, g: 220, life: 0.5, size: 2 });
    if (s.kind === 'thread') {
      sfx.clatter();
      fx.word(x, y - 14, 'CUT', INK.dark);
    } else if (res.gone) {
      this.forget(s.id);
      fx.word(x, y - 14, 'FELL OFF', INK.warn);
      this.say('It was never tied in, so it fell off. Wrap thread over a material to hold it.');
    } else if (res.unraveled > 0.5 && !wasTied) {
      fx.shake(2, 0.2);
      fx.word(x, y - 14, 'UNRAVELED', INK.warn);
      this.say('It was not tied off, so it came unwound. Thread over the end first, then snip.', 3.5);
    } else fx.word(x, y - 14, 'CLEAN CUT', INK.good);
  }

  private snipBundle(b: Bundle, at: number, x: number, y: number): void {
    const res = this.model.cutBundle(b, at);
    if (!res.cut) {
      sfx.nope();
      return;
    }
    sfx.snip();
    fx.burst(x, y, 12, b.color, { speed: 60, up: 20, g: 240, life: 0.6, size: 2 });
    fx.word(x, y - 14, 'TRIMMED', INK.good);
  }

  // ---------------------------------------------------------------- finishing

  private finish(): void {
    if (this.done) return;
    if (this.hand.kind === 'wind' || this.hand.kind === 'carry') return;
    this.hand = { kind: 'empty' };
    const res = this.model.finish();
    const summary = this.model.summary(res.dropped, res.unraveled);
    if (res.dropped || res.unraveled) {
      const c = this.t3.shankScreen(0.5);
      fx.burst(c.x, c.y, 18, INK.dim, { speed: 60, up: 0, g: 260, life: 0.7, size: 2 });
      sfx.nope();
    }
    this.free.clear();
    this.done = { at: this.time, summary, stamped: false, turn0: this.t3.rotor.rotation.x };
    this.t3.hideCarry();
  }

  private updateDone(presses: Press[]): void {
    const d = this.done!;
    const age = this.time - d.at;
    // The vise gives the finished fly one slow turn, then the stamp comes down.
    const k = Math.min(1, age / 1.2);
    this.t3.rotor.rotation.x = d.turn0 + (1 - Math.pow(1 - k, 3)) * TAU;
    this.t3.sync(this.model);
    for (const s of this.model.strands) this.t3.hideFree(s);
    if (!d.stamped && age > 0.8) {
      d.stamped = true;
      sfx.stamp();
      fx.shake(3, 0.25);
      fx.burst(W / 2, 190, 22, d.summary.build >= 60 ? INK.good : INK.dim, { speed: 110, life: 0.6, size: 2 });
    }
    if (age < 1.3) return;
    for (const p of presses) {
      if (p.type !== 'down') continue;
      if (p.key === 'Enter' || p.key === 'Mouse0' || p.key === 'Space') {
        const id = 'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
        const s = d.summary;
        save.flies.push({ id, pattern: 'custom', name: s.name, grade: s.build, movement: s.movement, profile: s.profile, stamp: s.stamp, look: s.look, tiedAt: Date.now() });
        save.selectedFly = id;
        save.recipesDone++;
        persist();
        scenes.goto('flybox', { then: 'river', fresh: id });
        return;
      }
    }
  }

  // ---------------------------------------------------------------- drawing

  /** Places everything that depends on the hand for this frame. */
  private pose(): void {
    const t3 = this.t3;
    t3.sync(this.model);
    for (const item of ITEMS) {
      const tint = item === 'marabou' || item === 'chenille' || item === 'hackle' ? this.hex() : undefined;
      t3.setItem(item, this.itemVisible(item), 0, tint);
    }
    for (const s of this.model.strands) {
      const f = this.free.get(s.id);
      if (s.cut || !f) {
        t3.hideFree(s);
        continue;
      }
      const e = this.model.end(s);
      let tension: Tension = 'ok';
      if (this.hand.kind === 'wind' && this.hand.s === s) {
        tension = this.heldR < T.ringMin ? 'slack' : s.kind === 'thread' && this.heldR > T.ringMax ? 'danger' : 'ok';
        if (tension === 'danger' && Math.floor(this.time * 20) % 3 === 0) sfx.creak((this.heldR - T.ringMax) / (T.ringSnap - T.ringMax));
      }
      t3.setFree(s, t3.rotorToWorld(e.x, e.th, e.r), f.pos, tension);
    }
    if (this.hand.kind === 'carry') {
      const at = t3.onHookPlane(input.x, input.y);
      if (this.hand.item === 'marabou') t3.showCarryBundle(at, this.hand.dir, this.hand.color);
      else t3.showCarryStrand(at, STRAND_OF[this.hand.item]!, this.hand.color);
    } else t3.hideCarry();
  }

  private dottedOrbit(c: Ctx, s: number, r: number, color: string, gap: number): void {
    c.fillStyle = color;
    const n = Math.max(48, Math.round(r * 420));
    for (let i = 0; i < n; i += gap) {
      const p = this.t3.orbitScreen(s, (i / n) * TAU, r);
      c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  }

  private contextHint(): string {
    if (this.time < this.hintUntil) return this.hint;
    const m = this.model;
    const thread = this.thread();
    if (this.hand.kind === 'carry') return this.hand.item === 'marabou' ? 'Let go on the hook to lay it there. F flips it end for end.' : 'Let go on the hook where you want it to start.';
    if (this.hand.kind === 'scissors') return 'Click a strand, a loose end or a plume to snip it. X puts the scissors down.';
    if (this.hand.kind === 'wind') return this.hand.s.kind === 'thread' ? 'Circle the hook to wrap. Circle farther along the hook to move the wraps.' : 'Wind it on. When you are done, let it hang and tie it off with thread.';
    if (!thread && !m.strands.length && !m.bundles.length) return 'Drag the bobbin onto the hook to start your thread. Then tie whatever you like.';
    if (!thread) return 'No thread on the hook. Drag the bobbin onto it.';
    for (const b of m.bundles) if (!this.secured.get(b.id)) return 'The marabou is only resting there. Wrap thread over it to tie it in.';
    for (const s of m.strands) if (s.kind !== 'thread' && !s.cut && !this.secured.get(s.id)) return `Wrap thread over the end of the ${s.kind} to tie it in.`;
    for (const s of m.strands) if (s.kind !== 'thread' && !s.cut && m.turns(s) > 1 && !this.tied.get(s.id)) return `Let the ${s.kind} hang, wrap thread over its end to tie it off, then snip the extra.`;
    for (const s of m.strands) if (s.kind !== 'thread' && !s.cut && this.tied.get(s.id)) return `The ${s.kind} is tied off. Snip the extra with the scissors.`;
    for (const s of m.strands) if (s.kind !== 'thread' && !s.cut && m.turns(s) <= 1) return `Hold the end of the ${s.kind} and circle the hook to wind it on.`;
    return 'Hold the bobbin and circle to wrap. Drag materials on. FINISH when you like it.';
  }

  draw(c: Ctx): void {
    const t3 = this.t3;
    if (this.done) {
      fx.draw(c);
      this.drawResult(c);
      cursor(c, input.x, input.y, INK.dark);
      return;
    }

    // Where a material is resting but not yet held: a dashed bracket to wrap over.
    for (const b of this.model.bundles) {
      if (this.secured.get(b.id)) continue;
      const span = this.model.onShank(b);
      if (!span) continue;
      const a = t3.shankScreen(xToS(span[0]));
      const e = t3.shankScreen(xToS(Math.min(span[1], span[0] + 0.9)));
      this.bracket(c, a, e);
    }
    for (const s of this.model.strands) {
      if (s.kind === 'thread' || s.cut || this.secured.get(s.id)) continue;
      const a = t3.shankScreen(xToS(s.anchorX - 0.14));
      const e = t3.shankScreen(xToS(s.anchorX + 0.14));
      this.bracket(c, a, e);
    }

    if (this.hand.kind === 'wind') this.drawRing(c, this.hand.s);
    if (this.hand.kind === 'carry') {
      const hit = t3.shankHit(input.x, input.y);
      if (hit.dist <= T.dropNear && hit.s > -0.08 && hit.s < 1.1) {
        const p = t3.shankScreen(Math.max(0, Math.min(1, hit.s)));
        frame(c, p.x - 4, p.y - 4, 9, 9, INK.good);
      }
    }

    // Loose ends you can pick up light up under the cursor.
    if (this.hand.kind === 'empty') {
      for (const s of this.model.strands) {
        const f = this.free.get(s.id);
        if (s.cut || !f) continue;
        const q = t3.toScreen(f.pos);
        if (Math.hypot(q.x - input.x, q.y - input.y) <= T.grab) frame(c, q.x - 7, q.y - 7, 15, 15, INK.good);
      }
    }

    // Bench labels.
    for (const item of ITEMS) {
      if (!this.itemVisible(item)) continue;
      const sp = t3.itemSpan(item);
      const hot = this.hand.kind === 'empty' && t3.itemDistance(item, input.x, input.y) <= 16;
      textC(c, LABEL[item], (sp.a.x + sp.b.x) / 2, Math.max(sp.a.y, sp.b.y) + 9, hot ? COLORS.accent : '#c9bfa8');
    }

    fx.draw(c);

    // Top bar: one line about what would make sense next. It is a hint, never a rule.
    const hint = this.contextHint();
    panel(c, 0, 0, W, 14);
    textC(c, hint, W / 2, 4, this.time < this.hintUntil ? COLORS.accent : COLORS.text);

    // Colors.
    text(c, 'COLOR', 4, 22, INK.dark);
    SWATCHES.forEach((s, i) => {
      rect(c, 5, 34 + i * 14, 12, 12, s.hex);
      frame(c, 4, 33 + i * 14, 14, 14, i === this.color ? INK.dark : INK.dim);
      if (i === this.color) frame(c, 3, 32 + i * 14, 16, 16, INK.dark);
    });

    this.button(c, BTN_FINISH, 'FINISH', true);
    this.button(c, BTN_RECIPE, this.showRecipe ? 'HIDE' : 'RECIPE', false);
    if (this.showRecipe) {
      const w = 178;
      panel(c, W - w - 4, 50, w, RECIPE.length * 9 + 8);
      RECIPE.forEach((l, i) => text(c, l, W - w, 54 + i * 9, i === 0 ? COLORS.accent : COLORS.text));
    }

    // Cursor.
    if (this.hand.kind === 'scissors') {
      line(c, input.x - 5, input.y - 5, input.x + 4, input.y + 4, INK.dark);
      line(c, input.x - 5, input.y + 5, input.x + 4, input.y - 4, INK.dark);
      disc(c, input.x - 6, input.y - 6, 1, INK.gold);
      disc(c, input.x - 6, input.y + 6, 1, INK.gold);
    } else if (this.hand.kind === 'empty') cursor(c, input.x, input.y, INK.dark);
  }

  private bracket(c: Ctx, a: { x: number; y: number }, b: { x: number; y: number }): void {
    const blink = Math.floor(this.time * 3) % 2 === 0;
    const col = blink ? INK.warn : INK.gold;
    for (const p of [a, b]) {
      line(c, p.x, p.y - 12, p.x, p.y + 12, col);
    }
    textC(c, 'thread here', (a.x + b.x) / 2, Math.min(a.y, b.y) - 22, col);
  }

  private button(c: Ctx, r: { x: number; y: number; w: number; h: number }, label: string, strong: boolean): void {
    const hot = inRect(r, input.x, input.y);
    panel(c, r.x, r.y, r.w, r.h, hot ? '#3a3d45' : COLORS.panel);
    textC(c, label, r.x + r.w / 2, r.y + 3, strong || hot ? COLORS.accent : COLORS.text);
  }

  private drawRing(c: Ctx, s: Strand): void {
    const at = this.ringS;
    const slack = this.heldR < T.ringMin;
    if (s.kind === 'thread') {
      const danger = this.heldR > T.ringMax;
      for (const f of [0.25, 0.5, 0.75]) this.dottedOrbit(c, at, T.ringMin + (T.ringMax - T.ringMin) * f, INK.hatch, 6);
      this.dottedOrbit(c, at, T.ringMin, slack ? INK.warn : INK.good, 1);
      this.dottedOrbit(c, at, T.ringMax, danger ? INK.warn : INK.good, 1);
      this.dottedOrbit(c, at, T.ringSnap, INK.warn, 4);
    } else {
      this.dottedOrbit(c, at, T.ringMin, slack ? INK.warn : INK.good, 2);
      this.dottedOrbit(c, at, T.reach, INK.dim, 4);
    }
    const mid = this.t3.shankScreen(at);
    if (slack) textC(c, 'pull tighter', mid.x, mid.y - 74, INK.warn);
    const turns = this.model.turns(s);
    const label = `${turns.toFixed(1)} turns`;
    panel(c, mid.x - textWidth(label) / 2 - 4, mid.y + 72, textWidth(label) + 8, 11);
    textC(c, label, mid.x, mid.y + 74, COLORS.text);
  }

  private drawResult(c: Ctx): void {
    const d = this.done!;
    const s = d.summary;
    const age = this.time - d.at;
    panel(c, 0, 0, W, 14);
    textC(c, 'Your fly', W / 2, 4, COLORS.text);
    if (age < 0.8) return;
    const notes = s.notes.slice(0, 3);
    const h = 86 + notes.length * 9;
    const y = H - h - 4;
    panel(c, W / 2 - 130, y, 260, h);
    textC(c, s.name === 'Something New' || s.name === 'Bare Hook' ? s.name : `Looks like a ${s.name}`, W / 2, y + 6, COLORS.text);
    const big = age < 0.92 ? 3 : 2;
    textBigC(c, s.stamp.toUpperCase(), W / 2, y + (big === 3 ? 15 : 18), COLORS.accent, big);
    const rows: [string, number, string][] = [
      ['MOVEMENT', s.movement, 'fish notice it from farther'],
      ['PROFILE', s.profile, 'tempts bigger fish'],
      ['BUILD', s.build, 'kinder timing on the water'],
    ];
    rows.forEach(([name, v, what], i) => {
      const ry = y + 36 + i * 11;
      text(c, name, W / 2 - 120, ry, COLORS.text);
      rect(c, W / 2 - 68, ry + 1, 60, 5, '#15161a');
      rect(c, W / 2 - 68, ry + 1, Math.round(60 * (v / 100)), 5, v >= 70 ? COLORS.good : v >= 40 ? COLORS.accent : COLORS.miss);
      text(c, what, W / 2 - 2, ry, COLORS.dim);
    });
    notes.forEach((n, i) => textC(c, n, W / 2, y + 71 + i * 9, COLORS.miss));
    if (age > 1.3) textC(c, 'ENTER or click: into the fly box     R: tie another', W / 2, y + h - 11, COLORS.dim);
  }

  // ---------------------------------------------------------------- test bot

  /** A scripted pair of hands for the browser tests. It uses the same mouse path a player does. */
  startBot(kind: 'bugger' | 'untied'): void {
    input.botDriving = true;
    this.botGen = this.botScript(kind);
  }

  private *botScript(kind: 'bugger' | 'untied'): Generator<void, void, void> {
    const t3 = this.t3;
    const m = this.model;
    const self = this;
    function* wait(n: number): Generator<void, void, void> {
      for (let i = 0; i < n; i++) yield;
    }
    function* glide(x: number, y: number, n = 6): Generator<void, void, void> {
      const x0 = input.x;
      const y0 = input.y;
      for (let i = 1; i <= n; i++) {
        input.move(x0 + ((x - x0) * i) / n, y0 + ((y - y0) * i) / n);
        yield;
      }
    }
    function* click(x: number, y: number): Generator<void, void, void> {
      yield* glide(x, y, 4);
      input.press('Mouse0', 0);
      yield;
      input.release('Mouse0', 0);
      yield* wait(4);
    }
    function* drag(item: Item, s: number): Generator<void, void, void> {
      const sp = t3.itemSpan(item);
      yield* glide((sp.a.x + sp.b.x) / 2, (sp.a.y + sp.b.y) / 2, 5);
      input.press('Mouse0', 0);
      yield;
      const g = t3.shankScreen(s);
      yield* glide(g.x, g.y - 3, 10);
      input.release('Mouse0', 0);
      yield* wait(16);
    }
    function* wind(str: Strand, turns: number, s0: number, s1: number, r = 0.7): Generator<void, void, void> {
      const f = self.free.get(str.id)!;
      const q = t3.toScreen(f.pos);
      yield* glide(q.x, q.y, 5);
      input.press('Mouse0', 0);
      yield;
      let a = t3.polar(s0, input.x, input.y).a;
      const st = t3.orbitScreen(s0, a, r);
      yield* glide(st.x, st.y, 5);
      const n = Math.ceil((Math.abs(turns) * TAU) / 0.4);
      for (let i = 1; i <= n; i++) {
        a += Math.sign(turns) * 0.4;
        const p = t3.orbitScreen(s0 + ((s1 - s0) * i) / n, a, r);
        input.move(p.x, p.y);
        yield;
      }
      input.release('Mouse0', 0);
      yield* wait(28); // let it swing down and settle
    }
    function* snip(str: Strand): Generator<void, void, void> {
      const f = self.free.get(str.id)!;
      const e = m.end(str);
      const a = t3.toScreen(t3.rotorToWorld(e.x, e.th, e.r));
      const b = t3.toScreen(f.pos);
      yield* click((a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    const last = () => m.strands[m.strands.length - 1];

    yield* wait(10);
    if (kind === 'untied') {
      // Lays things on and winds them, but never uses thread to hold anything.
      yield* drag('marabou', 0.3);
      yield* drag('chenille', 0.1);
      yield* wait(10);
      yield* click(BTN_FINISH.x + 10, BTN_FINISH.y + 5);
      return;
    }
    yield* drag('bobbin', 0.9);
    const thread = last();
    yield* wind(thread, 5, 0.9, 0.05);
    yield* drag('marabou', 0.3);
    yield* wind(thread, 4, 0.07, 0.07);
    yield* drag('chenille', 0.1);
    const chen = last();
    yield* click(11, 34 + 2 * 14 + 6); // brown
    yield* drag('hackle', 0.13);
    const hack = last();
    yield* wind(thread, 4.5, 0.11, 0.12);
    yield* wind(thread, 4, 0.12, 0.9);
    yield* wind(chen, 7.5, 0.1, 0.84, 0.75);
    yield* wind(thread, 4, 0.86, 0.85);
    const sc = t3.itemSpan('scissors');
    yield* click((sc.a.x + sc.b.x) / 2, (sc.a.y + sc.b.y) / 2);
    yield* snip(chen);
    input.press('KeyX', 0);
    input.release('KeyX', 0);
    yield* wait(4);
    yield* wind(hack, 5, 0.13, 0.84, 0.75);
    yield* wind(thread, 4, 0.86, 0.86);
    input.press('KeyX', 0);
    input.release('KeyX', 0);
    yield* wait(4);
    yield* snip(hack);
    // Trim the marabou butt that is lying forward over the shank.
    const butt = t3.toScreen(t3.rotorToWorld(sToX(0.17), m.bundles[0].th, m.bundles[0].r));
    yield* click(butt.x, butt.y);
    input.press('KeyX', 0);
    input.release('KeyX', 0);
    yield* wait(4);
    yield* wind(thread, 4, 0.9, 0.93);
    yield* click(BTN_FINISH.x + 10, BTN_FINISH.y + 5);
  }

  debug() {
    return {
      done: !!this.done,
      age: this.done ? this.time - this.done.at : 0,
      summary: this.done?.summary ?? null,
      live: this.model.summary(),
      hand: this.hand.kind,
      strands: this.model.strands.map((s) => ({ kind: s.kind, turns: this.model.turns(s), cut: s.cut, secured: this.secured.get(s.id) ?? false, x: xToS(this.model.end(s).x) })),
      bundles: this.model.bundles.map((b) => ({ bound: this.model.bundleBound(b), from: xToS(Math.min(b.xHand, b.xTip)), to: xToS(Math.max(b.xHand, b.xTip)) })),
      bot: !!this.botGen,
    };
  }
}
