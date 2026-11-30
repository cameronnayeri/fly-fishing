// The quick yank: how an ordinary fish is landed. Pure.
//
// After the hookset there are a few beats, one click on each. Every click on the beat
// hauls the fish closer; the last one swings it into the boat. A miss or two is
// forgiven. Too many and it throws the hook.

import { TUNING, type Judgement } from '../tuning';
import { beatTime, judge, type Timing } from '../core/clock';

const Q = TUNING.quick;

export class QuickReel {
  hits = 0;
  misses = 0;
  perfects = 0;
  done: 'landed' | 'lost' | null = null;
  private i = 0; // which click is next
  readonly pattern: number[];

  /**
   * `pattern` is the fish's rhythm: when each click is due, in beats after `firstBeat`
   * (whole and half beats). Left out, it is one click a beat for quick.beats beats.
   */
  constructor(
    readonly timing: Timing,
    readonly offset: number,
    readonly firstBeat: number, // absolute beat of the first click
    readonly grade = 0,
    pattern?: number[],
  ) {
    this.pattern = pattern && pattern.length ? pattern : Array.from({ length: Q.beats }, (_, k) => k);
  }

  /** The absolute beat the next click is due on, or null when it is over. */
  nextBeat(): number | null {
    return this.done ? null : this.firstBeat + this.pattern[this.i];
  }

  /** Absolute beats of the clicks still to come. */
  upcoming(): number[] {
    return this.done ? [] : this.pattern.slice(this.i).map((b) => this.firstBeat + b);
  }

  /** 0..1: how far in the fish has been hauled. */
  progress(): number {
    return this.hits / this.pattern.length;
  }

  /** True when it was landed without a single miss. */
  clean(): boolean {
    return this.done === 'landed' && this.misses === 0;
  }

  /** A click at audio time `time`. Returns how it was judged, or null if it was too early to count. */
  press(time: number): Judgement | null {
    if (this.done) return null;
    const err = time - this.offset - beatTime(this.timing, this.firstBeat + this.pattern[this.i]);
    if (err < -Math.min(TUNING.timing.miss, this.gapBefore() * 0.5)) return null;
    const j = judge(err, this.grade);
    this.resolve(j);
    return j;
  }

  /** Seconds between the click that is due and the one before it (so a click belongs to the nearer of the two). */
  private gapBefore(): number {
    if (this.i === 0) return 9;
    return ((this.pattern[this.i] - this.pattern[this.i - 1]) * 60) / this.timing.bpm;
  }

  /** Call every frame. Returns 'miss' when a click's moment goes by with no click. */
  tick(time: number): 'miss' | null {
    if (this.done) return null;
    if (time - this.offset > beatTime(this.timing, this.firstBeat + this.pattern[this.i]) + TUNING.timing.good) {
      this.resolve('miss');
      return 'miss';
    }
    return null;
  }

  private resolve(j: Judgement): void {
    if (j === 'miss') this.misses++;
    else this.hits++;
    if (j === 'perfect') this.perfects++;
    this.i++;
    if (this.misses > Q.missesAllowed) this.done = 'lost';
    else if (this.i >= this.pattern.length) this.done = 'landed';
  }
}
