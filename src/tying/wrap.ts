// The wrap gesture (PLAN 1.12). Pure.
//
// Seen from the side, thread wrapped around a hook goes over the shank, then under it,
// then over again. So a turn is counted each time the cursor has gone to one side of the
// shank, to the other side, and back. Circling the mouse around the hook does exactly
// that. A band of TUNING.tying.minRadius px on each side of the shank is a dead zone, so
// small jitter near the hook never counts. Counting crossings (instead of measuring
// angles) means speed and mouse sample rate can't skip or double a turn.
//
// The turn is laid at the average sideways position of the cursor during that turn, so
// moving sideways while circling walks the wraps along the shank.

export interface Turn {
  x: number; // screen x where the turn was laid
}

export class WrapCounter {
  private side: 'above' | 'below' | null = null;
  private halves = 0;
  private sumX = 0;
  private n = 0;
  /** Fires each half turn (for a small sound and the thread animation). */
  onHalf: ((side: 'above' | 'below') => void) | null = null;

  constructor(
    public shankY: number,
    public band: number,
    /** Only movement this close to the hook counts (so reaching for the drawer is not a wrap). */
    public area: { x0: number; x1: number; maxDy: number } = { x0: -Infinity, x1: Infinity, maxDy: Infinity },
  ) {}

  reset(): void {
    this.side = null;
    this.halves = 0;
    this.sumX = 0;
    this.n = 0;
  }

  /** Progress toward the next turn, 0..1 (for drawing). */
  progress(): number {
    return this.halves / 2;
  }

  feed(x: number, y: number): Turn | null {
    if (x < this.area.x0 || x > this.area.x1 || Math.abs(y - this.shankY) > this.area.maxDy) {
      // Left the hook: any half-finished turn is dropped.
      this.reset();
      return null;
    }
    this.sumX += x;
    this.n++;
    const dy = y - this.shankY;
    const now = dy < -this.band ? 'above' : dy > this.band ? 'below' : null;
    if (!now || now === this.side) return null;
    if (this.side === null) {
      // First time we know which side we're on: the turn starts here.
      this.side = now;
      this.sumX = x;
      this.n = 1;
      return null;
    }
    this.side = now;
    this.halves++;
    this.onHalf?.(now);
    if (this.halves < 2) return null;
    const turn = { x: this.sumX / this.n };
    this.halves = 0;
    this.sumX = x;
    this.n = 1;
    return turn;
  }
}
