// The fly grader (PLAN 1.14, SPEC 3). Pure. Scores 0..100 from proportions, evenness
// and neatness, and names it with a one-word stamp.
// Shank positions ("s") run from 0 at the bend to 1 at the eye.

import { TUNING } from '../tuning';

export interface TieRecord {
  tailRatio: number | null; // tail length / shank length
  thread: number[]; // base wraps
  tailTie: number[]; // wraps that tied the tail in
  body: number[]; // chenille turns
  hackle: number[]; // hackle turns
  finish: number[]; // whip finish turns
  trimPx: number | null; // how far from the head the thread was snipped
}

export interface GradeResult {
  score: number;
  stamp: string;
  parts: { name: string; score: number; note: string }[];
}

const T = TUNING.tying;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function gaps(s: number[]): number[] {
  const a = [...s].sort((x, y) => x - y);
  return a.slice(1).map((v, i) => v - a[i]);
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function gradeFly(r: TieRecord): GradeResult {
  // Tail: as long as the shank is ideal.
  const tail = r.tailRatio === null ? 0 : clamp01(1 - Math.abs(r.tailRatio - T.tailRatio) / 0.6);

  // Body: touching turns from the bend to just short of the eye.
  let body = 0;
  if (r.body.length >= 3) {
    const g = gaps(r.body);
    const err = mean(g.map((x) => Math.abs(x - T.chenilleWidth))) / T.chenilleWidth;
    const lo = Math.min(...r.body);
    const hi = Math.max(...r.body);
    const cover = clamp01(1 - Math.max(0, lo - 0.08) * 5) * clamp01(1 - Math.abs(hi - T.bodyEnd) * 4);
    body = clamp01(1 - err * 0.9) * cover;
  }

  // Hackle: open, evenly spaced turns, a sensible number of them.
  let hackle = 0;
  if (r.hackle.length >= 2) {
    const g = gaps(r.hackle);
    const m = mean(g);
    const cv = m > 0 ? Math.sqrt(mean(g.map((x) => (x - m) ** 2))) / m : 1;
    const [lo, hi] = T.hackleTurns;
    const n = r.hackle.length;
    const countOk = n < lo ? 1 - (lo - n) * 0.25 : n > hi ? 1 - (n - hi) * 0.15 : 1;
    hackle = clamp01(1 - cv * 1.4) * clamp01(countOk);
  }

  // Neatness: nothing crowding the eye, tail tied in at the bend, a tidy whip finish.
  const all = [...r.thread, ...r.tailTie, ...r.body, ...r.hackle, ...r.finish];
  const crowd = all.filter((s) => s > T.eyeCrowd).length;
  const tieOk = r.tailTie.length ? r.tailTie.filter((s) => s < 0.2).length / r.tailTie.length : 0;
  const finOk = r.finish.length ? r.finish.filter((s) => s >= 0.78 && s <= T.eyeCrowd).length / r.finish.length : 0;
  const neat = clamp01((tieOk * 0.4 + finOk * 0.6) - crowd * 0.12);

  // Trim: snip close to the head.
  const trim = r.trimPx === null ? 0 : clamp01(1 - (r.trimPx - 4) / 26);

  const parts = [
    { name: 'Tail', score: tail, note: r.tailRatio === null ? 'no tail' : r.tailRatio > T.tailRatio + 0.15 ? 'tail a bit long' : r.tailRatio < T.tailRatio - 0.15 ? 'tail a bit short' : 'tail length right' },
    { name: 'Body', score: body, note: body > 0.8 ? 'even body' : 'lumpy body' },
    { name: 'Hackle', score: hackle, note: hackle > 0.8 ? 'even hackle' : 'uneven hackle' },
    { name: 'Head', score: neat, note: crowd ? 'crowded eye' : neat > 0.8 ? 'neat head' : 'messy head' },
    { name: 'Trim', score: trim, note: trim > 0.8 ? 'clean trim' : 'long tag' },
  ];
  const w = [0.2, 0.3, 0.25, 0.15, 0.1];
  const score = Math.round(100 * parts.reduce((s, p, i) => s + p.score * w[i], 0));
  return { score, stamp: stampFor(score), parts };
}

export function stampFor(score: number): string {
  if (score >= 90) return 'Sharp';
  if (score >= 75) return 'Clean';
  if (score >= 60) return 'Tidy';
  if (score >= 40) return 'Fishable';
  return 'Messy';
}
