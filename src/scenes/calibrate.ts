// Latency calibration (PLAN 1.3, SPEC 10). Tap along to a click; the average distance
// between your taps and the clicks becomes the offset every judgment uses.

import { TUNING } from '../tuning';
import { audio, audioRunning, now, tone } from '../core/audio';
import { beatAt, calibrationOffset, type Timing } from '../core/clock';
import { COLORS } from '../core/colors';
import { circle, disc, panel, rect, textC } from '../core/draw';
import { HIT_KEYS, input } from '../core/input';
import { dueSteps } from '../core/music';
import { persist, save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';

export class CalibrateScene implements Scene {
  name = 'calibrate';
  controls = ['SPACE, Z, X or click  tap on each click', 'R  start over', 'ENTER  keep the offset and go back'];
  private timing: Timing = { bpm: TUNING.timing.calibrationBpm, beat0: 0 };
  private next = 0;
  private taps: number[] = [];
  private result: number | null = null;
  private started = false;

  enter(): void {
    input.clear();
    this.reset();
  }

  exit(): void {
    this.started = false;
  }

  private reset(): void {
    this.taps = [];
    this.result = null;
    this.started = false;
  }

  private start(): void {
    this.timing = { bpm: TUNING.timing.calibrationBpm, beat0: now() + 0.3 };
    this.next = 0;
    this.started = true;
  }

  update(): void {
    if (!audioRunning()) {
      input.drain();
      return;
    }
    if (!this.started) this.start();
    // Schedule the clicks: an accented click on every fourth beat.
    for (const { index, time } of dueSteps(this.timing, this.next, audio().currentTime + 0.15, 1)) {
      tone(index % 4 === 0 ? 1760 : 1320, time, 0.04, 0.2, 'square');
      this.next = index + 1;
    }
    for (const p of input.drain()) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyR') return this.reset();
      if (p.key === 'Enter') {
        if (this.result !== null) {
          save.offset = this.result;
          save.calibrated = true;
          persist();
        }
        return scenes.goto('menu');
      }
      if ((HIT_KEYS.includes(p.key) || p.key === 'Space') && this.result === null) {
        // Ignore taps during the first bar so the player can find the beat.
        if (beatAt(this.timing, p.time) < 3.5) continue;
        this.taps.push(p.time);
        if (this.taps.length >= TUNING.timing.calibrationTaps) {
          this.result = calibrationOffset(this.timing, this.taps);
        }
      }
    }
  }

  draw(c: CanvasRenderingContext2D): void {
    rect(c, 0, 0, W, H, COLORS.bg);
    textC(c, 'CALIBRATE TIMING', W / 2, 30, COLORS.accent);
    textC(c, 'Tap SPACE (or Z, X, click) exactly on each click.', W / 2, 50);
    textC(c, 'Listen, do not watch. Headphones help.', W / 2, 60, COLORS.dim);

    const b = this.started ? beatAt(this.timing, now()) : 0;
    const phase = b - Math.floor(b);
    const r = 18 + Math.round((1 - Math.min(1, phase * 3)) * 6);
    circle(c, W / 2, 125, r, COLORS.dim);
    if (phase < 0.15 && b > 0) disc(c, W / 2, 125, 6, COLORS.accent);

    const n = TUNING.timing.calibrationTaps;
    for (let i = 0; i < n; i++) rect(c, W / 2 - n * 4 + i * 8, 165, 6, 6, i < this.taps.length ? COLORS.good : COLORS.panel);

    if (this.result !== null) {
      panel(c, W / 2 - 110, 190, 220, 44);
      const ms = Math.round(this.result * 1000);
      textC(c, `Your offset: ${ms} ms ${ms > 0 ? '(you hear it late)' : ms < 0 ? '(you tap early)' : ''}`, W / 2, 198);
      textC(c, 'ENTER keep it     R try again', W / 2, 214, COLORS.accent);
    } else {
      textC(c, `Current offset: ${Math.round(save.offset * 1000)} ms`, W / 2, 200, COLORS.dim);
      textC(c, 'ENTER back without changing it', W / 2, 212, COLORS.dim);
    }
  }
}
