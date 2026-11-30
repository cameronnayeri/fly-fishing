// Rhythm casting (PLAN 1.9, SPEC 4). Pure: the scene passes in audio times.
//
// Press the stroke key on each beat: back, forward, back, forward. Every cleanly timed
// back+forward pair adds line (the reach ring grows). Deliver on a forward beat to drop
// the fly. Timing decides how close to the target it lands and whether it lands softly.

import { TUNING, type Judgement } from '../tuning';
import { beatAt, judge, nearestBeat, type Timing } from '../core/clock';
import { dist, type P } from '../core/geom';

export interface StrokeResult {
  judgement: Judgement;
  dir: 'back' | 'forward';
  line: number;
}

export interface Landing {
  point: P;
  target: P;
  judgement: Judgement;
  soft: boolean; // false = it slapped the water and spooks nearby fish
  short: boolean; // the line did not reach the target
}

const C = TUNING.cast;

export class Caster {
  line: number = C.startLine;
  next: 'back' | 'forward' = 'back';
  airborne = false; // false casting in progress
  lastBeat: number | null = null;
  private backJ: Judgement = 'good';

  constructor(public timing: Timing, public offset: number) {}

  stroke(time: number): StrokeResult {
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    const j = judge(error);
    // A gap of more than one beat breaks the rhythm: start over from a back cast.
    if (this.lastBeat !== null && beat > this.lastBeat + 1) this.next = 'back';
    if (j === 'miss') {
      this.loseLine();
      this.lastBeat = beat;
      this.airborne = true;
      this.next = 'back';
      return { judgement: j, dir: 'back', line: this.line };
    }
    const dir = this.next;
    if (dir === 'back') {
      this.backJ = j;
      this.next = 'forward';
    } else {
      const both = j === 'perfect' && this.backJ === 'perfect';
      this.line = Math.min(C.maxLine, this.line + (both ? C.gainPerfect : C.gainGood));
      this.next = 'back';
    }
    this.lastBeat = beat;
    this.airborne = true;
    return { judgement: j, dir, line: this.line };
  }

  private loseLine(): void {
    this.line = Math.max(C.startLine, this.line - C.lossMiss);
  }

  /** Call every frame: if a beat goes by with no stroke, the line drops and shortens. */
  tick(time: number): boolean {
    if (this.airborne && this.lastBeat !== null && beatAt(this.timing, time, this.offset) > this.lastBeat + 1.5) {
      this.loseLine();
      this.airborne = false;
      this.next = 'back';
      this.lastBeat = null;
      return true;
    }
    return false;
  }

  canDeliver(): boolean {
    return this.airborne && this.line >= C.minDeliver;
  }

  /**
   * Drops the fly. `from` is where the reach is measured from (the angler), `rand`
   * gives 0..1 numbers for the landing scatter.
   */
  deliver(time: number, from: P, target: P, rand: () => number): Landing | null {
    if (!this.canDeliver()) return null;
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    // Delivering is the forward stroke, so it must come on the beat after a back cast.
    const onForward = this.next === 'forward' && (this.lastBeat === null || beat === this.lastBeat + 1);
    const j: Judgement = onForward ? judge(error) : 'miss';
    const d = dist(from, target);
    const short = this.line + C.shortSlack < d;
    let aim = target;
    if (short) {
      const k = this.line / d;
      aim = { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k };
    }
    const spread = j === 'perfect' ? C.scatterPerfect : j === 'good' ? C.scatterGood : C.scatterMiss;
    const a = rand() * Math.PI * 2;
    const r = spread * (j === 'miss' ? 0.6 + 0.4 * rand() : Math.sqrt(rand()));
    this.airborne = false;
    this.next = 'back';
    this.lastBeat = null;
    return {
      point: { x: aim.x + Math.cos(a) * r, y: aim.y + Math.sin(a) * r * 0.7 },
      target,
      judgement: j,
      soft: j !== 'miss',
      short,
    };
  }
}
