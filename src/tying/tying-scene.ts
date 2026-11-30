// The tying studio (PLAN 1.11-1.14, SPEC 3). Graybox Woolly Bugger, five steps:
//   1 start the thread   2 tail   3 body   4 hackle   5 whip finish + snip
// Each step has a one-line prompt and a ghost outline of the target.

import * as THREE from 'three';
import { TUNING } from '../tuning';
import { sfx } from '../core/audio';
import { COLORS } from '../core/colors';
import { circle, cursor, frame, line, panel, polyline, rect, text, textC, type Ctx } from '../core/draw';
import { input } from '../core/input';
import { persist, save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { W } from '../core/screen';
import { gradeFly, type GradeResult, type TieRecord } from './grade';
import { Tying3D } from './tying3d';
import { WrapCounter } from './wrap';

type Step = 'thread' | 'tail' | 'tailTie' | 'body' | 'hackle' | 'finish' | 'snip' | 'done';
type Tool = 'bobbin' | 'marabou' | 'chenille' | 'hackle' | 'scissors';

const PROMPTS: Record<Step, string> = {
  thread: '1/5  Start the thread: circle the hook, working from behind the eye back to the bend.',
  tail: '2/5  Pick the marabou from the drawer, then click to set the tail length.',
  tailTie: '2/5  Tie the tail in: three turns right at the bend.',
  body: '3/5  Pick the chenille. Wrap it forward in touching turns. ENTER when done.',
  hackle: '4/5  Pick the hackle. Wrap it forward in open, even turns. ENTER when done.',
  finish: '5/5  Whip finish: three small turns just behind the eye.',
  snip: '5/5  Pick the scissors and snip the thread close to the head.',
  done: '',
};

const DRAWER: { tool: Tool; label: string; color: string }[] = [
  { tool: 'marabou', label: 'Marabou', color: '#2e3a24' },
  { tool: 'chenille', label: 'Chenille', color: '#56683a' },
  { tool: 'hackle', label: 'Hackle', color: '#7a4a2a' },
  { tool: 'scissors', label: 'Scissors', color: '#c9ccd1' },
];

const NEEDS: Partial<Record<Step, Tool>> = { tail: 'marabou', body: 'chenille', hackle: 'hackle', snip: 'scissors' };

interface RopePt {
  x: number;
  y: number;
  px: number;
  py: number;
}

export class TyingScene implements Scene {
  name = 'tying';
  controls = [
    'Mouse  circle the hook to wrap (go over, under, over)',
    'Move sideways while circling to walk wraps along',
    'Click  pick from the drawer, place, snip',
    'ENTER  finish the body or hackle step',
    'R  start this fly over',
  ];

  private t3 = new Tying3D();
  private step: Step = 'thread';
  private tool: Tool = 'bobbin';
  private rec: TieRecord = this.emptyRec();
  private counter: WrapCounter;
  private shank = this.t3.shankScreen();
  private rope: RopePt[] = [];
  private tight = 0;
  private result: GradeResult | null = null;
  private stepPause = 0;
  private flash = '';
  private flashT = 0;
  private time = 0;
  private bot: { x: number; y: number; click?: boolean; key?: string }[] = [];

  constructor() {
    const sh = this.shank;
    const pad = (sh.x1 - sh.x0) * 0.25;
    this.counter = new WrapCounter(sh.y, TUNING.tying.minRadius, { x0: sh.x0 - pad, x1: sh.x1 + pad, maxDy: TUNING.tying.reach });
    this.counter.onHalf = () => sfx.wrap(0.7);
  }

  private emptyRec(): TieRecord {
    return { tailRatio: null, thread: [], tailTie: [], body: [], hackle: [], finish: [], trimPx: null };
  }

  view() {
    return { scene: this.t3.scene, camera: this.t3.camera as THREE.Camera };
  }

  enter(): void {
    input.clear();
    this.restart();
  }

  private restart(): void {
    this.t3.clear();
    this.rec = this.emptyRec();
    this.step = 'thread';
    this.tool = 'bobbin';
    this.result = null;
    this.counter.reset();
    this.initRope();
  }

  // ---------------------------------------------------------------- helpers

  /** Screen x -> shank fraction (0 bend, 1 eye). */
  private sAt(x: number): number {
    return (x - this.shank.x0) / (this.shank.x1 - this.shank.x0);
  }
  private xAt(s: number): number {
    return this.shank.x0 + (this.shank.x1 - this.shank.x0) * s;
  }

  /** Where the thread leaves the hook: the last wrap, or near the eye before any. */
  private anchor(): { x: number; y: number } {
    const all = [...this.rec.thread, ...this.rec.tailTie, ...this.rec.body, ...this.rec.hackle, ...this.rec.finish];
    const last = this.lastWrapS ?? (all.length ? all[all.length - 1] : 0.85);
    return { x: this.xAt(last), y: this.shank.y };
  }
  private lastWrapS: number | null = null;

  private initRope(): void {
    const a = this.anchor();
    this.rope = Array.from({ length: TUNING.tying.ropeLinks }, (_, i) => ({ x: a.x, y: a.y + i * 3, px: a.x, py: a.y + i * 3 }));
  }

  private say(s: string): void {
    this.flash = s;
    this.flashT = this.time + 2.2;
  }

  private goto(step: Step): void {
    this.step = step;
    this.counter.reset();
    this.stepPause = this.time + 0.35; // a breath between steps so a last circle doesn't spill over
    if (step === 'tailTie' || step === 'finish' || step === 'thread') this.tool = 'bobbin';
    if (step === 'done') this.finish();
  }

  private finish(): void {
    this.result = gradeFly(this.rec);
    sfx.stamp();
  }

  // ---------------------------------------------------------------- update

  update(dt: number): void {
    this.time += dt;
    this.runBot();
    const moves = input.drainMoves();
    const presses = input.drain();

    if (this.result) {
      for (const p of presses) {
        if (p.type !== 'down') continue;
        if (p.key === 'Enter' || p.key === 'Mouse0') {
          const id = 'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
          save.flies.push({ id, pattern: 'woolly', grade: this.result.score, stamp: this.result.stamp, tiedAt: Date.now() });
          save.selectedFly = id;
          save.recipesDone++;
          persist();
          scenes.goto('flybox', { then: 'river', fresh: id });
          return;
        }
        if (p.key === 'KeyR') this.restart();
      }
      return;
    }

    for (const p of presses) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyR') return this.restart();
      if (p.key === 'Enter') {
        if (this.step === 'body' && this.tool === 'chenille' && this.rec.body.length >= 2) this.goto('hackle');
        else if (this.step === 'hackle' && this.tool === 'hackle' && this.rec.hackle.length >= 2) this.goto('finish');
      }
      if (p.key === 'Mouse0') this.click(p.x, p.y);
    }

    // Wrapping: only with something on the bobbin, and only in wrapping steps.
    const wrapping =
      this.time > this.stepPause &&
      (this.step === 'thread' || this.step === 'tailTie' || this.step === 'finish' || (this.step === 'body' && this.tool === 'chenille') || (this.step === 'hackle' && this.tool === 'hackle'));
    for (const m of moves) {
      if (!wrapping) continue;
      const turn = this.counter.feed(m.x, m.y);
      if (turn) this.laid(this.sAt(turn.x));
    }

    this.updateRope(dt);
  }

  private click(x: number, y: number): void {
    // Drawer slots.
    const slot = this.slotAt(x, y);
    if (slot) {
      const need = NEEDS[this.step];
      if (need === slot) {
        this.tool = slot;
        this.counter.reset();
        sfx.click();
      } else this.say(need ? `Not yet. This step needs the ${need}.` : 'Not yet. Keep wrapping with the bobbin.');
      return;
    }
    if (this.step === 'tail' && this.tool === 'marabou') {
      const ratio = Math.max(0.2, (this.shank.x0 - x) / (this.shank.x1 - this.shank.x0));
      this.rec.tailRatio = Math.round(ratio * 100) / 100;
      this.t3.setTail(this.rec.tailRatio);
      sfx.click();
      this.tool = 'bobbin';
      this.goto('tailTie');
      return;
    }
    if (this.step === 'snip' && this.tool === 'scissors') {
      // The thread hangs from the head; distance from the head along it is the tag length.
      const head = this.anchor();
      const d = Math.hypot(x - head.x, y - head.y);
      if (d > 60) return this.say('Snip the thread, near the head.');
      this.rec.trimPx = Math.round(d);
      sfx.snip();
      this.goto('done');
    }
  }

  /** A turn was laid at shank fraction s. */
  private laid(s: number): void {
    sfx.wrap(1 + s * 0.3);
    this.tight = 0.12;
    this.lastWrapS = s;
    const T = TUNING.tying;
    switch (this.step) {
      case 'thread':
        this.rec.thread.push(s);
        this.t3.addWrap('thread', s);
        if (Math.min(...this.rec.thread) <= 0.06 && Math.max(...this.rec.thread) >= 0.65 && this.rec.thread.length >= 5) this.goto('tail');
        break;
      case 'tailTie':
        this.rec.tailTie.push(s);
        this.t3.addWrap('thread', s);
        if (this.rec.tailTie.length >= T.tailTurns) this.goto('body');
        break;
      case 'body':
        this.rec.body.push(s);
        this.t3.addWrap('body', s);
        if (s >= T.bodyEnd + 0.06) this.goto('hackle');
        break;
      case 'hackle':
        this.rec.hackle.push(s);
        this.t3.addWrap('hackle', s);
        if (s >= T.bodyEnd + 0.04) this.goto('finish');
        break;
      case 'finish':
        this.rec.finish.push(s);
        this.t3.addWrap('head', s);
        if (this.rec.finish.length >= T.finishTurns) this.goto('snip');
        break;
    }
  }

  /** Thread as a rope from the hook to the bobbin (the cursor). */
  private updateRope(dt: number): void {
    const a = this.anchor();
    const b = { x: input.x, y: input.y };
    const n = this.rope.length;
    this.tight = Math.max(0, this.tight - dt);
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    const rest = (this.tight > 0 ? span : Math.max(span * 1.08, 40)) / (n - 1);
    for (const p of this.rope) {
      const vx = (p.x - p.px) * 0.96;
      const vy = (p.y - p.py) * 0.96;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + 30 * dt * dt * 60;
    }
    for (let it = 0; it < 8; it++) {
      this.rope[0].x = a.x;
      this.rope[0].y = a.y;
      this.rope[n - 1].x = b.x;
      this.rope[n - 1].y = b.y;
      for (let i = 1; i < n; i++) {
        const p = this.rope[i - 1];
        const q = this.rope[i];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const k = (d - rest) / d / 2;
        if (i > 1) {
          p.x += dx * k;
          p.y += dy * k;
        }
        if (i < n - 1) {
          q.x -= dx * k;
          q.y -= dy * k;
        }
      }
    }
  }

  // ---------------------------------------------------------------- drawing

  private slotRect(i: number) {
    return { x: 96 + i * 76, y: 228, w: 68, h: 34 };
  }

  private slotAt(x: number, y: number): Tool | null {
    for (let i = 0; i < DRAWER.length; i++) {
      const r = this.slotRect(i);
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return DRAWER[i].tool;
    }
    return null;
  }

  draw(c: Ctx): void {
    const sh = this.shank;
    // Ghost outline of the target for this step.
    const ghost = COLORS.accent;
    const T = TUNING.tying;
    if (!this.result) {
      if (this.step === 'thread') {
        dashed(c, this.xAt(0), sh.y - 6, this.xAt(0.85), sh.y - 6, ghost);
        dashed(c, this.xAt(0), sh.y + 6, this.xAt(0.85), sh.y + 6, ghost);
        arrow(c, this.xAt(0.7), sh.y - 14, this.xAt(0.15), ghost);
      }
      if (this.step === 'tail') {
        const len = (sh.x1 - sh.x0) * T.tailRatio;
        dashed(c, sh.x0 - len, sh.y - 7, sh.x0, sh.y - 4, ghost);
        dashed(c, sh.x0 - len, sh.y + 5, sh.x0, sh.y + 4, ghost);
        if (this.tool === 'marabou') {
          const l = Math.max(0, sh.x0 - input.x);
          rect(c, sh.x0 - l, sh.y - 3, l, 6, '#2e3a24');
        }
      }
      if (this.step === 'tailTie') {
        frame(c, this.xAt(-0.02), sh.y - 9, this.xAt(0.15) - this.xAt(-0.02), 18, ghost);
      }
      if (this.step === 'body' || this.step === 'hackle') {
        const w = this.step === 'body' ? T.chenilleWidth : T.hackleSpacing;
        for (let s = 0.02; s <= T.bodyEnd + 0.001; s += w) {
          const x = Math.round(this.xAt(s));
          rect(c, x, sh.y - 13, 1, 3, ghost);
          rect(c, x, sh.y + 11, 1, 3, ghost);
        }
      }
      if (this.step === 'finish') frame(c, this.xAt(0.8), sh.y - 8, this.xAt(T.eyeCrowd) - this.xAt(0.8), 16, ghost);
      if (this.step === 'snip') circle(c, this.anchor().x, this.anchor().y, 6, ghost);
    }

    // Thread rope and bobbin.
    if (!this.result && this.tool !== 'scissors') {
      polyline(c, this.rope, this.tight > 0 ? COLORS.text : '#141414');
    }
    if (!this.result && this.step === 'snip') polyline(c, this.rope.slice(0, 6), '#141414');

    // Wrap progress: a small arc so the player sees a half-turn registered.
    if (!this.result && this.counter.progress() > 0 && this.tool !== 'scissors') {
      const a = this.anchor();
      rect(c, a.x - 1, sh.y - 18, 3, 3, COLORS.accent);
    }

    // Prompt.
    if (!this.result) {
      panel(c, 0, 0, W, 16);
      textC(c, PROMPTS[this.step], W / 2, 5, COLORS.text);
      if (this.time < this.flashT) {
        panel(c, W / 2 - 120, 20, 240, 13);
        textC(c, this.flash, W / 2, 23, COLORS.accent);
      }
      // Drawer.
      panel(c, 88, 222, 312, 46);
      DRAWER.forEach((d, i) => {
        const r = this.slotRect(i);
        const need = NEEDS[this.step] === d.tool;
        const held = this.tool === d.tool;
        rect(c, r.x, r.y, r.w, r.h, held ? '#3a3d45' : COLORS.panel);
        frame(c, r.x, r.y, r.w, r.h, need && !held && Math.floor(this.time * 3) % 2 === 0 ? COLORS.accent : COLORS.panelEdge);
        rect(c, r.x + 24, r.y + 5, 20, 12, d.color);
        textC(c, d.label, r.x + r.w / 2, r.y + 22, need ? COLORS.accent : COLORS.text);
      });
      text(c, `Turns  thread ${this.rec.thread.length + this.rec.tailTie.length}  body ${this.rec.body.length}  hackle ${this.rec.hackle.length}`, 6, 22, COLORS.dim);
    }

    if (this.result) this.drawResult(c);

    // Cursor: the bobbin, the material, or the scissors.
    if (this.tool === 'scissors') {
      line(c, input.x - 4, input.y - 4, input.x + 4, input.y + 4, COLORS.text);
      line(c, input.x - 4, input.y + 4, input.x + 4, input.y - 4, COLORS.text);
    } else if (!this.result && this.step !== 'tail') {
      rect(c, input.x - 2, input.y - 3, 5, 7, '#9a9686');
      rect(c, input.x - 1, input.y - 2, 3, 5, '#141414');
    } else cursor(c, input.x, input.y);
  }

  private drawResult(c: Ctx): void {
    const r = this.result!;
    panel(c, W / 2 - 110, 150, 220, 70);
    textC(c, 'Woolly Bugger', W / 2, 158, COLORS.text);
    textC(c, r.stamp.toUpperCase(), W / 2, 172, COLORS.accent);
    textC(c, `grade ${r.score}`, W / 2, 183, COLORS.dim);
    const sorted = [...r.parts].sort((a, b) => b.score - a.score);
    textC(c, `${sorted[0].note}, ${sorted[sorted.length - 1].note}`, W / 2, 195, COLORS.text);
    textC(c, 'ENTER or click: into the fly box     R: tie another', W / 2, 208, COLORS.dim);
  }

  // ---------------------------------------------------------------- test bot

  /** Scripted mouse for browser tests: 'careful' or 'sloppy'. */
  startBot(kind: 'careful' | 'sloppy'): void {
    input.botDriving = true;
    const sh = this.shank;
    const T = TUNING.tying;
    const script: { x: number; y: number; click?: boolean; key?: string }[] = [];
    const circleAt = (s0: number, s1: number, turns: number) => {
      const per = 16;
      for (let i = 0; i <= turns * per; i++) {
        const s = s0 + (s1 - s0) * (i / (turns * per));
        const a = (i / per) * Math.PI * 2 - Math.PI / 2;
        script.push({ x: this.xAt(s) + Math.cos(a) * 18, y: sh.y + Math.sin(a) * 22 });
      }
      // finish back above the shank so the last half counts
      script.push({ x: this.xAt(s1), y: sh.y - 24 });
    };
    const wait = (x: number, y: number, n = 75) => {
      for (let i = 0; i < n; i++) script.push({ x, y }); // wait out the step pause
    };
    const clickAt = (x: number, y: number) => {
      script.push({ x, y });
      script.push({ x, y, click: true });
      wait(x, y);
    };
    const slot = (tool: Tool) => {
      const i = DRAWER.findIndex((d) => d.tool === tool);
      const r = this.slotRect(i);
      clickAt(r.x + r.w / 2, r.y + r.h / 2);
    };
    const careful = kind === 'careful';
    wait(this.xAt(0.85), sh.y - 24);
    circleAt(0.85, 0.0, 12);
    wait(sh.x0 - 40, sh.y - 30);
    slot('marabou');
    clickAt(sh.x0 - (sh.x1 - sh.x0) * (careful ? 1.0 : 1.7), sh.y);
    circleAt(0.04, careful ? 0.08 : 0.5, 3);
    wait(this.xAt(0.1), sh.y - 30);
    slot('chenille');
    if (careful) circleAt(0.02, 0.02 + T.chenilleWidth * 12, 12);
    else circleAt(0.1, 0.45, 6);
    script.push({ x: this.xAt(0.9), y: sh.y - 30, key: 'Enter' });
    wait(this.xAt(0.1), sh.y - 30);
    slot('hackle');
    if (careful) circleAt(0.1, 0.85, 5);
    else circleAt(0.2, 0.3, 2);
    script.push({ x: this.xAt(0.9), y: sh.y - 30, key: 'Enter' });
    wait(this.xAt(0.88), sh.y - 30);
    circleAt(careful ? 0.86 : 0.97, careful ? 0.9 : 0.99, 3);
    wait(this.xAt(0.9), sh.y - 30);
    slot('scissors');
    clickAt(this.xAt(careful ? 0.9 : 0.9) + (careful ? 2 : 0), sh.y + (careful ? 1 : 26));
    this.bot = script;
  }

  private runBot(): void {
    if (!this.bot.length) return;
    // A few samples per frame, like a fast real mouse.
    for (let k = 0; k < 3 && this.bot.length; k++) {
      const s = this.bot.shift()!;
      input.move(s.x, s.y);
      if (s.click) {
        input.press('Mouse0', 0);
        input.release('Mouse0', 0);
        break;
      }
      if (s.key) {
        input.press(s.key, 0);
        input.release(s.key, 0);
        break;
      }
    }
    if (!this.bot.length) input.botDriving = false;
  }

  debug() {
    return { step: this.step, tool: this.tool, rec: this.rec, result: this.result, botLeft: this.bot.length };
  }
}

function dashed(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string): void {
  const d = Math.hypot(x1 - x0, y1 - y0);
  c.fillStyle = color;
  for (let s = 0; s < d; s += 4) c.fillRect(Math.round(x0 + ((x1 - x0) * s) / d), Math.round(y0 + ((y1 - y0) * s) / d), 2, 1);
}

function arrow(c: Ctx, x0: number, y: number, x1: number, color: string): void {
  dashed(c, x0, y, x1, y, color);
  const dir = Math.sign(x1 - x0);
  line(c, x1, y, x1 - dir * 4, y - 3, color);
  line(c, x1, y, x1 - dir * 4, y + 3, color);
}
