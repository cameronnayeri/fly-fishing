// The wrap gesture (SPEC 3). Pure.
//
// The bench is seen at a three-quarter angle, so circling the mouse around the hook is
// a real orbit around the shank. The scene turns each mouse sample into an angle around
// the shank and a distance from it; this class adds the angles up into turns.
//
// - Adding up angle (instead of counting crossings or full circles) means progress is
//   continuous, so the material can be laid down smoothly as the hand moves, and speed
//   or mouse sample rate cannot skip or double a turn.
// - The first eighth of a turn decides the direction. Going back the other way unwinds.
// - Each bit of progress is filed as "tight" (thread held in the tension band) or
//   "loose" (thread slack), which is what the grader looks at.

export type Zone = 'dead' | 'slack' | 'good';

const TAU = Math.PI * 2;

export class Spinner {
  turns = 0; // progress, 0..need
  tight = 0; // turns laid with good tension
  loose = 0; // turns laid slack
  dir = 0; // +1 or -1 once the player has picked a direction
  private last: number | null = null;
  private pending = 0;

  constructor(public need: number) {}

  /** The player let go: the next sample starts fresh instead of jumping. */
  lift(): void {
    this.last = null;
  }

  get done(): boolean {
    return this.turns >= this.need - 1e-6;
  }

  /** 0..1: share of the wraps that were tight. */
  quality(): number {
    const total = this.tight + this.loose;
    return total > 0 ? this.tight / total : 0;
  }

  /** One mouse sample. Returns the progress it added (negative if it unwound). */
  feed(angle: number, zone: Zone): number {
    if (zone === 'dead') {
      this.last = null; // too close to the hook for the angle to mean anything
      return 0;
    }
    if (this.last === null) {
      this.last = angle;
      return 0;
    }
    let d = angle - this.last;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    this.last = angle;
    let turns = d / TAU;
    if (this.dir === 0) {
      this.pending += turns;
      if (Math.abs(this.pending) < 0.12) return 0;
      this.dir = Math.sign(this.pending);
      turns = this.pending;
      this.pending = 0;
    }
    return this.apply(turns * this.dir, zone);
  }

  /** Undo n turns (the thread snapped). */
  rewind(n: number): void {
    this.apply(-Math.abs(n), 'good');
    this.last = null;
  }

  private apply(delta: number, zone: Zone): number {
    const before = this.turns;
    this.turns = Math.max(0, Math.min(this.need, before + delta));
    const applied = this.turns - before;
    if (applied > 0) {
      if (zone === 'good') this.tight += applied;
      else this.loose += applied;
    } else if (applied < 0) {
      const total = this.tight + this.loose;
      const keep = total > 0 ? Math.max(0, total + applied) / total : 0;
      this.tight *= keep;
      this.loose *= keep;
    }
    if (this.turns === 0 && delta < 0) {
      this.dir = 0; // fully unwound: either direction can start again
      this.pending = 0;
    }
    return applied;
  }
}
