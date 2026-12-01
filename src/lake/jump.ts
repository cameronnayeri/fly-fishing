// Jumps and tricks. Pure: no DOM, no clock of its own.
//
// Hit a ramp fast enough and the boat leaves the water. How fast you were going decides
// how many beats you are in the air, and the jump always comes down exactly on a beat,
// the way the fly does. While you are up there, W, S, A or D on a beat is a trick
// (front flip, backflip, spin left, spin right) that takes the whole beat. Every clean
// trick is speed when you land. Press off the beat, or on the beat you land on, and the
// landing is a wipeout.

import { TUNING, type Judgement } from '../tuning';
import { beatAt, beatTime, judge, nearestBeat, type Timing } from '../core/clock';
import type { P } from '../core/geom';
import type { Ramp } from '../data/lake';

const J = TUNING.jump;

export type TrickKind = 'front' | 'back' | 'spinL' | 'spinR';

export const TRICK_KEYS: Record<string, TrickKind> = {
  KeyW: 'front',
  ArrowUp: 'front',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'spinL',
  ArrowLeft: 'spinL',
  KeyD: 'spinR',
  ArrowRight: 'spinR',
};

export const TRICK_NAMES: Record<TrickKind, string> = { front: 'FRONT FLIP', back: 'BACKFLIP', spinL: '360', spinR: '360' };

/** Beats in the air for a takeoff at this speed: 0 means too slow to leave the ramp. */
export function airBeats(speed: number): number {
  if (speed < J.minSpeed) return 0;
  return Math.min(J.maxBeats, 1 + Math.floor((speed - J.minSpeed) / J.perBeat));
}

/** The ramp the boat is on, if it is on one and heading up it (not across or down it). */
export function rampUnder(p: P, heading: number, ramps: Ramp[]): { ramp: Ramp; along: number } | null {
  for (const r of ramps) {
    const fx = Math.cos(r.heading);
    const fy = Math.sin(r.heading);
    const dx = p.x - r.x;
    const dy = p.y - r.y;
    const along = dx * fx + dy * fy;
    const across = -dx * fy + dy * fx;
    if (along < 0 || along > J.rampLen || Math.abs(across) > J.rampWidth / 2) continue;
    if (Math.cos(heading - r.heading) < 0.6) continue;
    return { ramp: r, along };
  }
  return null;
}

export interface Trick {
  beat: number;
  kind: TrickKind;
  j: Judgement;
}

export class Jump {
  readonly beats: number; // beats in the air it was launched for
  readonly landBeat: number; // the beat it comes down on
  readonly landTime: number; // audio time of the landing
  readonly trickBeats: number[]; // the beats you can trick on
  readonly peak: number; // how high it goes
  tricks: Trick[] = [];
  sloppy = false;

  constructor(
    readonly timing: Timing,
    readonly offset: number,
    readonly t0: number, // audio time it left the ramp
    speed: number,
  ) {
    this.beats = Math.max(1, airBeats(speed));
    const spb = 60 / timing.bpm;
    this.landBeat = Math.ceil(beatAt(timing, t0 + this.beats * spb * J.fill, offset) - 1e-9);
    this.landTime = beatTime(timing, this.landBeat) + offset;
    const T = this.landTime - t0;
    this.peak = (J.gravity * T * T) / 8;
    this.trickBeats = [];
    for (let b = this.landBeat - 1; b > this.landBeat - 1 - J.maxBeats; b--) if (beatTime(timing, b) + offset > t0 + 0.12) this.trickBeats.unshift(b);
  }

  /** How high the boat is at audio time `t`. It leaves from the top of the ramp and comes down to the water. */
  height(t: number): number {
    const k = (t - this.t0) / (this.landTime - this.t0);
    if (k >= 1) return 0;
    if (k <= 0) return J.rampHeight;
    return J.rampHeight * (1 - k) + 4 * this.peak * k * (1 - k);
  }

  /** True once it has come down. */
  landed(t: number): boolean {
    return t >= this.landTime;
  }

  /**
   * A key went down in the air at audio time `time`. Returns the trick, 'sloppy' if it
   * spoiled the landing, or null if the key is not a trick key.
   */
  press(key: string, time: number): Trick | 'sloppy' | null {
    const kind = TRICK_KEYS[key];
    if (!kind) return null;
    const { beat, error } = nearestBeat(this.timing, time, this.offset);
    const j = judge(error);
    if (j === 'miss' || !this.trickBeats.includes(beat) || this.tricks.some((tr) => tr.beat === beat)) {
      this.sloppy = true;
      return 'sloppy';
    }
    const tr = { beat, kind, j };
    this.tricks.push(tr);
    return tr;
  }

  /** The trick under way at music beat `b`, and how far through it is (0..1). */
  trickAt(b: number): { kind: TrickKind; k: number } | null {
    for (const tr of this.tricks) if (b >= tr.beat && b < tr.beat + 1) return { kind: tr.kind, k: b - tr.beat };
    return null;
  }

  /** How it went: clean or not, and how many tricks. */
  result(): { clean: boolean; tricks: number } {
    return { clean: !this.sloppy, tricks: this.sloppy ? 0 : this.tricks.length };
  }
}
