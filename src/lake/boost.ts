// The boost, as a rhythm game of its own. Pure.
//
// Tap on the beat and the engine kicks. Tap on the next beat too and it kicks harder:
// each beat in a row is another gear, up to the top one. Skip a beat and you drop a
// gear. Tap off the beat and the engine sputters back to nothing.

import { TUNING, type Judgement } from '../tuning';
import { beatTime, judge, nearestBeat, type Timing } from '../core/clock';

const B = TUNING.boat;

export class BoostChain {
  level = 0; // 0 = not boosting, up to boat.boostLevels
  private lastBeat = -99; // the last beat that was tapped (or let go by)

  constructor(
    public timing: Timing,
    public offset: number,
  ) {}

  /**
   * A tap at audio time `time`. Returns how it was timed, or null if that beat had
   * already been tapped (a double tap does nothing).
   */
  press(time: number): Judgement | null {
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    if (beat === this.lastBeat && this.level > 0) return null;
    const j = judge(error);
    if (j === 'miss') {
      this.level = 0;
      this.lastBeat = beat;
      return j;
    }
    this.level = Math.min(B.boostLevels, this.level + 1);
    this.lastBeat = beat;
    return j;
  }

  /** Call every frame. Returns true when a beat went by untapped and a gear was lost. */
  tick(time: number): boolean {
    if (this.level === 0) return false;
    if (time - this.offset > beatTime(this.timing, this.lastBeat + 1) + TUNING.timing.good) {
      this.lastBeat++;
      this.level--;
      return true;
    }
    return false;
  }

  reset(): void {
    this.level = 0;
    this.lastBeat = -99;
  }
}
