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
  done: 'landed' | 'lost' | null = null;
  private i = 0; // which of the beats is next

  constructor(
    readonly timing: Timing,
    readonly offset: number,
    readonly firstBeat: number, // absolute beat of the first yank
    readonly grade = 0,
  ) {}

  /** The absolute beat the next click is due on, or null when it is over. */
  nextBeat(): number | null {
    return this.done ? null : this.firstBeat + this.i;
  }

  /** 0..1: how far in the fish has been hauled. */
  progress(): number {
    return this.hits / Q.beats;
  }

  /** A click at audio time `time`. Returns how it was judged, or null if it was too early to count. */
  press(time: number): Judgement | null {
    if (this.done) return null;
    const err = time - this.offset - beatTime(this.timing, this.firstBeat + this.i);
    if (err < -TUNING.timing.miss) return null;
    const j = judge(err, this.grade);
    this.resolve(j);
    return j;
  }

  /** Call every frame. Returns 'miss' when a beat goes by with no click. */
  tick(time: number): 'miss' | null {
    if (this.done) return null;
    if (time - this.offset > beatTime(this.timing, this.firstBeat + this.i) + TUNING.timing.good) {
      this.resolve('miss');
      return 'miss';
    }
    return null;
  }

  private resolve(j: Judgement): void {
    if (j === 'miss') this.misses++;
    else this.hits++;
    this.i++;
    if (this.misses > Q.missesAllowed) this.done = 'lost';
    else if (this.i >= Q.beats) this.done = 'landed';
  }
}
