// The boost, as a rhythm game of its own. Pure. There are two versions to try; the game
// switches between them with the B key (and boat.boostMode in tuning picks the default).
//
// PULSE: tap on the beat. Every tap is a surge that fades before the next beat, so you
//   feel each one. The chain has no top: it just keeps counting, the surges get bigger
//   for a while, and every fourth tap in a row is a NITRO. Skip a beat and the chain
//   halves; tap off the beat and it is gone.
//
// SLING: hold to wind up, let go on the beat to launch. The longer the wind-up (in
//   whole beats, up to four) the bigger the launch. Start winding again straight after
//   a launch and the launches build a streak. Let go off the beat and it fizzles.

import { TUNING, type Judgement } from '../tuning';
import { beatTime, judge, nearestBeat, type Timing } from '../core/clock';

const B = TUNING.boat;

export type BoostMode = 'pulse' | 'sling';

export class PulseBoost {
  chain = 0; // taps on the beat in a row
  private lastBeat = -99;

  constructor(
    public timing: Timing,
    public offset: number,
  ) {}

  /** A tap. Null if that beat was already tapped. `nitro` marks every fourth in a row. */
  press(time: number): { j: Judgement; chain: number; nitro: boolean } | null {
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    if (beat === this.lastBeat && this.chain > 0) return null;
    const j = judge(error);
    this.lastBeat = beat;
    if (j === 'miss') {
      this.chain = 0;
      return { j, chain: 0, nitro: false };
    }
    this.chain++;
    return { j, chain: this.chain, nitro: this.chain % B.nitroEvery === 0 };
  }

  /** The speed the tap just made is worth. Bigger as the chain grows, to a point; much bigger on a nitro. */
  kick(): number {
    const grow = 1 + 0.12 * Math.min(this.chain, 10);
    return B.boostKick * grow * (this.chain > 0 && this.chain % B.nitroEvery === 0 ? B.nitro : 1);
  }

  /** Call every frame. True when a beat went by untapped (the chain halves). */
  tick(time: number): boolean {
    if (this.chain === 0) return false;
    if (time - this.offset > beatTime(this.timing, this.lastBeat + 1) + TUNING.timing.good) {
      this.lastBeat++;
      this.chain = Math.floor(this.chain / 2);
      return true;
    }
    return false;
  }

  reset(): void {
    this.chain = 0;
    this.lastBeat = -99;
  }
}

export class SlingBoost {
  charging = false;
  streak = 0; // launches in a row with no gap between them
  private t0 = 0;
  private lastLaunch = -99; // the beat of the last good launch

  constructor(
    public timing: Timing,
    public offset: number,
  ) {}

  /** The button went down: start winding up. */
  down(time: number): void {
    this.charging = true;
    this.t0 = time;
  }

  /** Beats wound up so far, 0 to boat.slingMax. */
  held(time: number): number {
    if (!this.charging) return 0;
    return Math.max(0, Math.min(B.slingMax, ((time - this.t0) * this.timing.bpm) / 60));
  }

  /**
   * The button came up. On the beat it launches with `power` 1 to boat.slingMax (the
   * whole beats it was wound for); off the beat it fizzles (power 0) and the streak ends.
   */
  up(time: number): { j: Judgement; power: number; streak: number } | null {
    if (!this.charging) return null;
    const heldBeats = this.held(time);
    this.charging = false;
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    const j = judge(error);
    if (j === 'miss') {
      this.streak = 0;
      return { j, power: 0, streak: 0 };
    }
    const power = Math.max(1, Math.min(B.slingMax, Math.round(heldBeats)));
    // Back to back: the wind-up began within a beat or so of the last launch.
    this.streak = beat - power - this.lastLaunch <= 1.5 ? this.streak + 1 : 1;
    this.lastLaunch = beat;
    return { j, power, streak: this.streak };
  }

  /** The speed a launch is worth. */
  speed(power: number, streak: number): number {
    return (B.slingBase + power * B.slingPer) * (1 + 0.08 * Math.min(5, Math.max(0, streak - 1)));
  }

  reset(): void {
    this.charging = false;
    this.streak = 0;
    this.lastLaunch = -99;
  }
}
