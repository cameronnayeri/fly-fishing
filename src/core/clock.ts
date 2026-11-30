// Beat math. Pure functions, no DOM, so they can be unit tested.
//
// A "timing" says where beats fall on the Web Audio clock: beat n happens at
//   beat0 + n * (60 / bpm)
// Beat times are always computed by multiplication from beat 0, never by adding up
// beat lengths, so they cannot drift no matter how long the music plays.
//
// "offset" is the player's calibrated latency in seconds (SPEC 10). A press made at
// audio time t is judged as if it happened at t - offset.

import { TUNING, type Judgement } from '../tuning';

export interface Timing {
  bpm: number;
  beat0: number; // audio-clock time (seconds) of beat 0
}

export const secondsPerBeat = (t: Timing): number => 60 / t.bpm;

/** Audio time of beat n (n may be fractional). */
export function beatTime(t: Timing, n: number): number {
  return t.beat0 + n * secondsPerBeat(t);
}

/** Beat position (fractional) at audio time `time`, after removing the latency offset. */
export function beatAt(t: Timing, time: number, offset = 0): number {
  return (time - offset - t.beat0) / secondsPerBeat(t);
}

/** Nearest whole beat to a press, and how far off the press was in seconds (+ = late). */
export function nearestBeat(t: Timing, time: number, offset = 0): { beat: number; error: number } {
  const beat = Math.round(beatAt(t, time, offset));
  return { beat, error: time - offset - beatTime(t, beat) };
}

/** Seconds until the next whole beat. */
export function timeToNextBeat(t: Timing, time: number, offset = 0): number {
  const b = Math.floor(beatAt(t, time, offset)) + 1;
  return beatTime(t, b) - (time - offset);
}

/** First whole beat at or after `time + minLead` that also starts a bar (multiple of `every`). */
export function nextBeatOnGrid(t: Timing, time: number, minLead: number, every = 1, offset = 0): number {
  let b = Math.ceil(beatAt(t, time + minLead, offset) - 1e-9);
  b = Math.ceil(b / every) * every;
  return b + 0; // turns -0 into 0
}

/** How much a fly's grade widens the timing windows (SPEC 6). */
export function windowScale(grade: number): number {
  const g = Math.max(0, Math.min(100, grade)) / 100;
  return 1 + Math.min(TUNING.timing.gradeBonusCap, TUNING.timing.gradeBonus * g);
}

/** Judge an error (seconds from the beat) for a fly of a given grade. */
export function judge(error: number, grade = 0): Judgement {
  const s = windowScale(grade);
  const e = Math.abs(error);
  if (e <= TUNING.timing.perfect * s) return 'perfect';
  if (e <= TUNING.timing.good * s) return 'good';
  return 'miss';
}

/** Calibration: average error of taps against their nearest beats. Ignores wild outliers. */
export function calibrationOffset(t: Timing, tapTimes: number[]): number {
  const errs = tapTimes.map((tt) => nearestBeat(t, tt).error).sort((a, b) => a - b);
  if (errs.length === 0) return 0;
  // Drop the earliest and latest quarter so one fumbled tap does not skew it.
  const cut = Math.floor(errs.length / 4);
  const mid = errs.slice(cut, errs.length - cut);
  return mid.reduce((a, b) => a + b, 0) / mid.length;
}

/**
 * The drum loop scheduler asks: which beats (by index) fall in [from, to)?
 * Returning indices (not times) keeps scheduling drift-free.
 */
export function beatsInWindow(t: Timing, from: number, to: number, step = 1): number[] {
  const out: number[] = [];
  const first = Math.ceil((from - t.beat0) / (secondsPerBeat(t) * step) - 1e-9);
  for (let i = first; ; i++) {
    const tm = beatTime(t, i * step);
    if (tm >= to) break;
    if (tm >= from) out.push(i * step + 0);
  }
  return out;
}
