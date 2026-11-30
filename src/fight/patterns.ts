// Fight pattern generator (PLAN 1.5, SPEC 5). Pure and seeded.
//
// Builds a note list on the beat grid out of four-beat phrases drawn from the species'
// move set. Guarantees: every note is inside the water (with a margin), and every move
// between notes is reachable with the mouse at the track's tempo (TUNING.fight.maxSpeed).

import { TUNING } from '../tuning';
import { FISH, PHRASES, type Size } from '../data/fish';
import { WATER } from '../data/river';
import { along, dist, hashStr, insideWith, pathLength, pickWeighted, rng, type P } from '../core/geom';

export type Note =
  | { kind: 'tap'; beat: number; x: number; y: number }
  | { kind: 'run'; beat: number; end: number; path: P[] }
  | { kind: 'jump'; beat: number; x: number; y: number };

export interface PatternInput {
  species: string;
  size: Size;
  bpm: number;
  seed: number;
  start?: P; // where the fish is when hooked
  water?: P[];
}

/** Where a note starts and ends, for chaining moves. */
export const noteStart = (n: Note): P => (n.kind === 'run' ? n.path[0] : { x: n.x, y: n.y });
export const noteEnd = (n: Note): P => (n.kind === 'run' ? n.path[n.path.length - 1] : { x: n.x, y: n.y });
export const noteEndBeat = (n: Note): number => (n.kind === 'run' ? n.end : n.beat);

export function seedFor(species: string, size: Size, extra = 0): number {
  return hashStr(`${species}:${size}:${extra}`);
}

export function generatePattern(inp: PatternInput): Note[] {
  const sp = FISH[inp.species];
  const cfg = sp.sizes[inp.size];
  const water = inp.water ?? WATER;
  const margin = TUNING.fight.waterMargin;
  const spb = 60 / inp.bpm;
  const r = rng(inp.seed);
  // Leave a little headroom so the player is never asked for their absolute top speed.
  const reach = (beats: number) => TUNING.fight.maxSpeed * beats * spb * 0.85;
  const ok = (p: P) => insideWith(p, water, margin);

  const phraseCount = Math.floor(cfg.beats / 4);
  const jumpAt = new Set<number>();
  for (let j = 0; j < cfg.jumps; j++) jumpAt.add(1 + Math.floor(r() * Math.max(1, phraseCount - 2)));

  let pos: P = inp.start && ok(inp.start) ? inp.start : findInside(r, water, margin);
  let lastBeat = -4; // beat of the previous note's end, for reach checks
  const notes: Note[] = [];

  /** Picks a point near `from` at a distance in [lo, hi], inside the water. */
  const stepFrom = (from: P, lo: number, hi: number): P => {
    for (let tries = 0; tries < 60; tries++) {
      const d = lo + r() * (hi - lo);
      const a = r() * Math.PI * 2;
      const p = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d * 0.7 };
      if (ok(p) && dist(p, from) <= hi) return p;
    }
    // Could not find one (fish backed into a corner): step toward open water instead.
    const c = findInside(r, water, margin + 10);
    const d = Math.min(hi, dist(from, c));
    const k = dist(from, c) ? d / dist(from, c) : 0;
    const p = { x: from.x + (c.x - from.x) * k, y: from.y + (c.y - from.y) * k };
    return ok(p) ? p : from;
  };

  for (let ph = 0; ph < phraseCount; ph++) {
    const base = ph * 4;
    const name = jumpAt.has(ph) ? 'jump' : ph === 0 ? 'dart2' : pickWeighted(r, cfg.phrases);
    for (const ev of PHRASES[name].events) {
      const beat = base + ev.at;
      const gap = beat - lastBeat; // beats since the previous note ended
      const maxD = reach(gap);
      if (ev.kind === 'jump') {
        notes.push({ kind: 'jump', beat, x: pos.x, y: pos.y });
        lastBeat = beat;
        continue;
      }
      if (ev.kind === 'tap') {
        const lo = ev.move === 'shake' ? 8 : Math.min(30, maxD * 0.5);
        const hi = ev.move === 'shake' ? Math.min(22, maxD) : Math.min(110, maxD);
        pos = stepFrom(pos, lo, Math.max(lo, hi));
        notes.push({ kind: 'tap', beat, x: pos.x, y: pos.y });
        lastBeat = beat;
        continue;
      }
      // A run: the head is a short step away, then the fish bolts along a curve.
      const len = ev.len ?? 2;
      const head = stepFrom(pos, Math.min(20, maxD * 0.4), Math.min(70, maxD));
      const path = makeRun(r, head, reach(len) * 0.9, ok);
      notes.push({ kind: 'run', beat, end: beat + len, path });
      pos = path[path.length - 1];
      lastBeat = beat + len;
    }
  }
  return notes;
}

/** A curved run starting at `head`, no longer than maxLen, staying inside. */
function makeRun(r: () => number, head: P, maxLen: number, ok: (p: P) => boolean): P[] {
  for (let tries = 0; tries < 60; tries++) {
    const len = maxLen * (0.55 + r() * 0.4);
    const a = r() * Math.PI * 2;
    const end = { x: head.x + Math.cos(a) * len, y: head.y + Math.sin(a) * len * 0.7 };
    const bend = (r() - 0.5) * len * 0.6;
    const mid = { x: (head.x + end.x) / 2 - Math.sin(a) * bend, y: (head.y + end.y) / 2 + Math.cos(a) * bend * 0.7 };
    const pts: P[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      pts.push({
        x: (1 - t) * (1 - t) * head.x + 2 * (1 - t) * t * mid.x + t * t * end.x,
        y: (1 - t) * (1 - t) * head.y + 2 * (1 - t) * t * mid.y + t * t * end.y,
      });
    }
    if (pts.every(ok) && pathLength(pts) <= maxLen) return pts;
  }
  // Tight spot: a short straight run toward open water.
  const pts = [head];
  for (let i = 1; i <= 4; i++) pts.push({ x: head.x + i * 3, y: head.y });
  return pts.every(ok) ? pts : [head, head];
}

function findInside(r: () => number, water: P[], margin: number): P {
  for (let i = 0; i < 500; i++) {
    const p = { x: 40 + r() * 420, y: 120 + r() * 140 };
    if (insideWith(p, water, margin)) return p;
  }
  return { x: 300, y: 200 };
}

/** Where the fish is at a beat (pattern-relative): gliding between notes, or along a run. */
export function fishPosAt(notes: Note[], beat: number, start: P): P {
  let prevEnd = start;
  let prevBeat = -Infinity;
  for (const n of notes) {
    if (beat < n.beat) {
      // Gliding toward this note. Ease so the fish darts, then settles.
      const from = prevEnd;
      const to = noteStart(n);
      const span = Math.min(1.5, n.beat - (prevBeat === -Infinity ? n.beat - 1.5 : prevBeat));
      const t = Math.max(0, Math.min(1, 1 - (n.beat - beat) / Math.max(0.25, span)));
      const e = 1 - Math.pow(1 - t, 3);
      return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
    }
    if (n.kind === 'run' && beat <= n.end) return along(n.path, (beat - n.beat) / (n.end - n.beat));
    prevEnd = noteEnd(n);
    prevBeat = noteEndBeat(n);
  }
  return prevEnd;
}
