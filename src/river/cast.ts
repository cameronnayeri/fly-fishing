// Rhythm casting (SPEC 4). Pure: the scene passes in audio times.
//
// The rod hand taps on every beat: back, forward, back, forward. Each clean stroke lets
// out more line. The cast lays itself down on the first forward stroke that has enough
// line to reach the target. A stroke off the beat (or a beat with no tap) loses line;
// two bad strokes in a row and the whole cast falls in a heap.
//
// The line hand can haul: a tap halfway between two strokes pulls extra line speed, so
// the cast gets there in fewer strokes. Hauling is optional. Rod on the beat, line hand
// on the "and", is the double haul.

import { TUNING, type Judgement } from '../tuning';
import { beatTime, judge, nearestBeat, type Timing } from '../core/clock';

export interface StrokeResult {
  kind: 'start' | 'stroke' | 'deliver' | 'collapse';
  judgement: Judgement;
  dir: 'back' | 'forward';
  line: number;
  beat: number;
  skipped?: boolean; // the beat went by with no tap
}

const C = TUNING.cast;

export class CastPhrase {
  line: number = C.startLine;
  active = false;
  firstBeat = 0;
  lastBeat = 0; // the last beat that has been played (or skipped)
  missesInRow = 0;
  history: Judgement[] = [];
  streak = 0; // clean strokes in a row (tight loops)
  private hauled = false; // already hauled since the last stroke

  constructor(public timing: Timing, public offset: number) {}

  dirOf(beat: number): 'back' | 'forward' {
    return (((beat - this.firstBeat) % 2) + 2) % 2 === 0 ? 'back' : 'forward';
  }

  /** The stroke the player has to make next. */
  nextDir(): 'back' | 'forward' {
    return this.active ? this.dirOf(this.lastBeat + 1) : 'back';
  }

  /** Audio time the next stroke is due (not counting the player's latency offset). */
  nextTime(): number | null {
    return this.active ? beatTime(this.timing, this.lastBeat + 1) : null;
  }

  /** How many more strokes (at "good" timing) until the cast lays down. */
  strokesLeft(dist: number): number {
    const need = Math.max(0, dist - C.slack - this.line);
    let k = Math.max(1, Math.ceil(need / C.gainGood));
    const firstOfThose = this.active ? this.lastBeat + 1 : 0;
    const base = this.active ? this.firstBeat : 0;
    if ((firstOfThose + k - 1 - base) % 2 === 0) k++; // must end on a forward stroke
    return k;
  }

  /** True if the next stroke, played well, will lay the cast down. */
  willDeliver(dist: number): boolean {
    return this.active && this.nextDir() === 'forward' && this.line + C.gainGood >= dist - C.slack;
  }

  reset(line: number = C.startLine): void {
    this.active = false;
    this.missesInRow = 0;
    this.history = [];
    this.streak = 0;
    this.hauled = false;
    this.line = Math.max(C.startLine, Math.min(C.maxLine, line));
  }

  /** A tap at audio time `time`. `dist` is how far the target is from the angler. */
  press(time: number, dist: number): StrokeResult {
    if (!this.active) {
      // The first tap always starts the back cast, on whichever beat is nearest. Off the
      // beat it is a sloppy start: no line gained, and one bad stroke already on the count.
      const { beat, error } = nearestBeat(this.timing, time, this.offset);
      const j = judge(error);
      this.active = true;
      this.firstBeat = beat;
      this.lastBeat = beat;
      this.missesInRow = j === 'miss' ? 1 : 0;
      this.streak = j === 'miss' ? 0 : 1;
      this.hauled = false;
      this.history = [j];
      if (j !== 'miss') this.line = Math.min(C.maxLine, this.line + (j === 'perfect' ? C.gainPerfect : C.gainGood));
      return { kind: 'start', judgement: j, dir: 'back', line: this.line, beat };
    }
    // Every tap after the first is an attempt at the next beat, however early it is.
    const beat = this.lastBeat + 1;
    const error = time - this.offset - beatTime(this.timing, beat);
    return this.resolve(beat, judge(error), dist, false);
  }

  /**
   * The line hand hauls. Counts if it lands halfway between the last stroke and the
   * next. Returns how well it was timed, or null if it was nowhere near (ignored).
   */
  haul(time: number): Judgement | null {
    if (!this.active || this.hauled) return null;
    const error = time - this.offset - beatTime(this.timing, this.lastBeat + 0.5);
    const j = judge(error);
    if (j === 'miss') return Math.abs(error) < TUNING.timing.miss ? 'miss' : null;
    this.hauled = true;
    this.line = Math.min(C.maxLine, this.line + (j === 'perfect' ? C.haulPerfect : C.haulGood));
    return j;
  }

  /** Call every frame: a beat that goes by with no tap counts as a bad stroke. */
  tick(time: number, dist: number): StrokeResult | null {
    if (!this.active) return null;
    const beat = this.lastBeat + 1;
    if (time - this.offset > beatTime(this.timing, beat) + TUNING.timing.good) return this.resolve(beat, 'miss', dist, true);
    return null;
  }

  private resolve(beat: number, j: Judgement, dist: number, skipped: boolean): StrokeResult {
    const dir = this.dirOf(beat);
    this.lastBeat = beat;
    this.history.push(j);
    this.hauled = false;
    if (j === 'miss') {
      this.streak = 0;
      this.missesInRow++;
      this.line = Math.max(C.startLine, this.line - C.lossMiss);
      if (this.missesInRow >= C.missesToCollapse) {
        this.active = false;
        return { kind: 'collapse', judgement: j, dir, line: this.line, beat, skipped };
      }
      return { kind: 'stroke', judgement: j, dir, line: this.line, beat, skipped };
    }
    this.missesInRow = 0;
    this.streak++;
    this.line = Math.min(C.maxLine, this.line + (j === 'perfect' ? C.gainPerfect : C.gainGood));
    if (dir === 'forward' && this.line >= dist - C.slack) {
      this.active = false;
      return { kind: 'deliver', judgement: j, dir, line: this.line, beat };
    }
    return { kind: 'stroke', judgement: j, dir, line: this.line, beat };
  }
}
