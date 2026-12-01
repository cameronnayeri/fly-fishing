// The quick yank: how an ordinary fish is landed. Pure.
//
// After the hookset there are a few beats, one click on each. Every click on the beat
// hauls the fish closer; the last one swings it into the boat. A miss or two is
// forgiven. Too many and it throws the hook.

import { TUNING, type Judgement } from '../tuning';
import { beatTime, judge, type Timing } from '../core/clock';

const Q = TUNING.quick;

/** One step of a fish's rhythm: a click on a beat, or [start, length]: press on `start`, hold for `length` beats, let go. */
export type Yank = number | [number, number];

const start = (y: Yank): number => (typeof y === 'number' ? y : y[0]);
const length = (y: Yank): number => (typeof y === 'number' ? 0 : y[1]);

export class QuickReel {
  hits = 0;
  misses = 0;
  perfects = 0;
  done: 'landed' | 'lost' | null = null;
  holding = false; // a hold has been pressed and is waiting to be let go
  private i = 0; // which step is next
  readonly pattern: Yank[];

  /**
   * `pattern` is the fish's rhythm, in beats after `firstBeat` (whole and half beats).
   * Left out, it is one click a beat for quick.beats beats.
   */
  constructor(
    readonly timing: Timing,
    readonly offset: number,
    readonly firstBeat: number, // absolute beat of the first click
    readonly grade = 0,
    pattern?: Yank[],
  ) {
    this.pattern = pattern && pattern.length ? pattern : Array.from({ length: Q.beats }, (_, k) => k);
  }

  /** How many things there are to get right (a hold is two: the press and the let-go). */
  total(): number {
    return this.pattern.reduce((n: number, y) => n + (length(y) > 0 ? 2 : 1), 0);
  }

  /** The absolute beat of the next thing to do (a press, or the let-go of the hold in hand), or null when it is over. */
  nextBeat(): number | null {
    if (this.done) return null;
    const y = this.pattern[this.i];
    return this.firstBeat + start(y) + (this.holding ? length(y) : 0);
  }

  /** Beats the next press has to be held for (0 for a plain click). */
  nextHold(): number {
    return this.done || this.holding ? 0 : length(this.pattern[this.i]);
  }

  /** What is still to come, as absolute beats: for drawing the rhythm sliding in. */
  upcoming(): { beat: number; len: number; held: boolean }[] {
    if (this.done) return [];
    return this.pattern.slice(this.i).map((y, k) => ({ beat: this.firstBeat + start(y), len: length(y), held: k === 0 && this.holding }));
  }

  /** 0..1: how far in the fish has been hauled. */
  progress(): number {
    return this.hits / this.total();
  }

  /** True when it was landed without a single miss. */
  clean(): boolean {
    return this.done === 'landed' && this.misses === 0;
  }

  /** The button went down at audio time `time`. Returns how it was judged, or null if it does not count. */
  press(time: number): Judgement | null {
    if (this.done || this.holding) return null;
    const y = this.pattern[this.i];
    const err = time - this.offset - beatTime(this.timing, this.firstBeat + start(y));
    if (err < -Math.min(TUNING.timing.miss, this.gapBefore() * 0.5)) return null;
    const j = judge(err, this.grade);
    if (j !== 'miss' && length(y) > 0) {
      // The start of a hold: it is only finished when it is let go.
      this.holding = true;
      this.hits++;
      if (j === 'perfect') this.perfects++;
      return j;
    }
    this.resolve(j);
    return j;
  }

  /** The button came up. Only matters during a hold: let go as it ends. */
  release(time: number): Judgement | null {
    if (this.done || !this.holding) return null;
    const y = this.pattern[this.i];
    const err = time - this.offset - beatTime(this.timing, this.firstBeat + start(y) + length(y));
    this.holding = false;
    const j = judge(err, this.grade);
    this.resolve(j);
    return j;
  }

  /** Seconds between the step that is due and the one before it (so a click belongs to the nearer of the two). */
  private gapBefore(): number {
    if (this.i === 0) return 9;
    const prev = this.pattern[this.i - 1];
    return ((start(this.pattern[this.i]) - start(prev) - length(prev)) * 60) / this.timing.bpm;
  }

  /** Call every frame. Returns 'miss' when a step's moment goes by (no click, or a hold held too long). */
  tick(time: number): 'miss' | null {
    if (this.done) return null;
    const y = this.pattern[this.i];
    const due = beatTime(this.timing, this.firstBeat + start(y) + (this.holding ? length(y) : 0));
    if (time - this.offset > due + TUNING.timing.good) {
      this.holding = false;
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
