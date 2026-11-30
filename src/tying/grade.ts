// The fly grader (SPEC 3). Pure. Scores 0..100 from what happened at each step and
// names it with a one-word stamp. Every input is something the player saw happen.

import { TUNING } from '../tuning';

export interface TieRecord {
  thread: number; // 0..1 share of the thread base that was tight
  tail: number | null; // tail length / shank length (1 is ideal)
  lock: number; // 0..1 tightness of the wraps that tied the tail in
  body: number; // 0..1 tightness of the body
  hackle: number; // 0..1 tightness of the hackle
  whipSpeed: number; // 0..1 how quickly the whip finish was done
  whipTight: number; // 0..1 tightness of the whip finish
  trim: number | null; // length of the thread tag left after the snip, in hook units
  snaps: number; // times the thread snapped
}

export interface GradePart {
  name: string;
  score: number; // 0..1
  word: string;
}

export interface GradeResult {
  score: number;
  stamp: string;
  parts: GradePart[];
}

const T = TUNING.tying;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const emptyRecord = (): TieRecord => ({ thread: 0, tail: null, lock: 0, body: 0, hackle: 0, whipSpeed: 0, whipTight: 0, trim: null, snaps: 0 });

/** Tail length score: full marks inside the "spot on" band, zero at tailZero. */
export function tailScore(ratio: number | null): number {
  if (ratio === null) return 0;
  const err = Math.abs(ratio - 1);
  return err <= T.tailSpot ? 1 : clamp01(1 - (err - T.tailSpot) / (T.tailZero - T.tailSpot));
}

export function trimScore(tag: number | null): number {
  if (tag === null) return 0;
  return clamp01(1 - (tag - T.trimClose) / (T.trimFar - T.trimClose));
}

const word = (score: number, great: string, poor: string): string => (score >= 0.85 ? great : score >= 0.55 ? 'OK' : poor);

export function partScores(r: TieRecord): GradePart[] {
  const tail = tailScore(r.tail) * 0.75 + r.lock * 0.25;
  const finish = (r.whipSpeed * 0.6 + r.whipTight * 0.4) * 0.5 + trimScore(r.trim) * 0.5;
  return [
    { name: 'THREAD', score: r.thread, word: word(r.thread, 'TIGHT', 'LOOSE') },
    { name: 'TAIL', score: tail, word: word(tail, 'SPOT ON', r.tail !== null && r.tail > 1 ? 'LONG' : 'SHORT') },
    { name: 'BODY', score: r.body, word: word(r.body, 'TIGHT', 'LUMPY') },
    { name: 'HACKLE', score: r.hackle, word: word(r.hackle, 'EVEN', 'RAGGED') },
    { name: 'FINISH', score: finish, word: word(finish, 'CRISP', 'SCRUFFY') },
  ];
}

const WEIGHTS = [0.15, 0.2, 0.25, 0.25, 0.15];

export function gradeFly(r: TieRecord): GradeResult {
  const parts = partScores(r);
  const raw = 100 * parts.reduce((s, p, i) => s + p.score * WEIGHTS[i], 0) - r.snaps * T.snapPenalty;
  const score = Math.round(Math.max(0, Math.min(100, raw)));
  return { score, stamp: stampFor(score), parts };
}

export function stampFor(score: number): string {
  if (score >= 90) return 'Sharp';
  if (score >= 75) return 'Clean';
  if (score >= 60) return 'Tidy';
  if (score >= 40) return 'Fishable';
  return 'Messy';
}
