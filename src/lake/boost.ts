// The boost, as a rhythm game of its own. Pure. There are two versions; the game switches
// between them with the B key (and boat.boostMode in tuning picks the default).
//
// TRIPLE: like a triple jump. Tap, tap, BOOST on three beats in a row: a hop, a bigger
//   hop, then the big one. The boost itself takes the next beat (taps during it are
//   ignored), so the rhythm is "two, three, four, (rest)" and you come straight back
//   in on the beat after. Triples back to back build a streak, each boost a little
//   bigger than the last, up to boat.tripleCap.
//
// SLING: hold to wind up, let go on the beat to launch. The longer the wind-up (in
//   whole beats, up to four) the bigger the launch. Start winding again straight after
//   a launch and the launches build a streak. Let go off the beat and it fizzles.

import { TUNING, type Judgement } from '../tuning';
import { beatTime, judge, nearestBeat, type Timing } from '../core/clock';

const B = TUNING.boat;

export type BoostMode = 'triple' | 'sling';

export interface TripleTap {
  j: Judgement;
  step: 1 | 2 | 3; // which tap of the triple this was (3 is the boost)
  streak: number; // which triple in a row this one is (1 = the first), capped
  beat: number; // the beat it landed on
}

export class TripleBoost {
  step = 0; // taps made so far in the triple under way (0, 1 or 2)
  streak = 0; // triples finished back to back
  private lastBeat = -99; // beat of the last tap
  private lockUntil = -99; // the beat you can come back in on after a boost

  constructor(
    public timing: Timing,
    public offset: number,
  ) {}

  /** True while a boost is under way and taps do nothing. */
  locked(time: number): boolean {
    return nearestBeat(this.timing, time, this.offset).beat < this.lockUntil;
  }

  /**
   * A tap. Null if it does not count (during the boost, or a second tap on one beat).
   * Off the beat, the triple and the streak are both lost.
   */
  press(time: number): TripleTap | null {
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    if (beat < this.lockUntil || beat === this.lastBeat) return null;
    const j = judge(error);
    if (j === 'miss') {
      this.reset();
      this.lastBeat = beat;
      return { j, step: 1, streak: 0, beat };
    }
    // A tap that is not on the very next beat starts a new triple from nothing.
    if (this.step > 0 && beat !== this.lastBeat + 1) {
      this.step = 0;
      this.streak = 0;
    }
    // Coming back in late after a boost breaks the streak.
    if (this.step === 0 && this.streak > 0 && beat !== this.lockUntil) this.streak = 0;
    this.lastBeat = beat;
    this.step++;
    if (this.step === 3) {
      this.step = 0;
      this.streak = Math.min(B.tripleCap, this.streak + 1);
      this.lockUntil = beat + 2;
      return { j, step: 3, streak: this.streak, beat };
    }
    return { j, step: this.step as 1 | 2, streak: Math.min(B.tripleCap, this.streak + 1), beat };
  }

  /** The speed a tap is worth: two hops, then the boost, which grows with the streak. */
  kick(tap: TripleTap): number {
    if (tap.step < 3) return B.tripleHop[tap.step - 1];
    return B.tripleBoost * (1 + B.tripleGrow * (tap.streak - 1));
  }

  /** Call every frame. True when the rhythm was dropped (a beat went by, or you came back in late). */
  tick(time: number): boolean {
    const late = (beat: number): boolean => time - this.offset > beatTime(this.timing, beat) + TUNING.timing.good;
    if (this.step > 0 && late(this.lastBeat + 1)) {
      this.step = 0;
      this.streak = 0;
      return true;
    }
    if (this.step === 0 && this.streak > 0 && late(this.lockUntil)) {
      this.streak = 0;
      return true;
    }
    return false;
  }

  reset(): void {
    this.step = 0;
    this.streak = 0;
    this.lastBeat = -99;
    this.lockUntil = -99;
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
