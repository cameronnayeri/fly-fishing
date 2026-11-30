// Fight pattern generator (SPEC 5). Pure and seeded.
//
// Builds a note list on the beat grid out of four-beat phrases drawn from the species'
// move set. The fight has an arc: the fish starts where it was hooked and is worked
// toward the net, so each phrase is placed around an anchor that slides from the hook
// point to the net. The last note is always the scoop at the net.
//
// Phrases sit on the music's bars. The fight can start on any beat, so it opens with a
// short pickup (0 to 3 beats) that runs up to the next bar line, and the scoop lands on
// the downbeat after the last bar. A jump is always the end of a run, on the same beat.
//
// Guarantees (unit tested): every note is inside the water with a margin, and every
// move between notes is reachable with the mouse at the track's tempo.

import { TUNING } from '../tuning';
import { FISH, PHRASES, type Size } from '../data/fish';
import { NET, WATER } from '../data/river';
import { along, dist, hashStr, insideWith, lerpP, pathLength, pickWeighted, rng, type P } from '../core/geom';

export type Note =
  | { kind: 'tap'; beat: number; x: number; y: number; net?: boolean; n: number }
  | { kind: 'run'; beat: number; end: number; path: P[]; n: number }
  | { kind: 'jump'; beat: number; x: number; y: number; n: number };

export interface PatternInput {
  species: string;
  size: Size;
  bpm: number;
  seed: number;
  start?: P; // where the fish is when hooked
  water?: P[];
  net?: P;
  pickup?: number; // whole beats from the first note to the music's next bar line (0 to 3)
  cfg?: { beats: number; jumps: number; phrases: Record<string, number> }; // overrides the species and size lookup
  avoid?: { x: number; y: number; r: number }; // keep notes out of this circle (the boat), except the net
}

/** Where a note starts and ends, for chaining moves. */
export const noteStart = (n: Note): P => (n.kind === 'run' ? n.path[0] : { x: n.x, y: n.y });
export const noteEnd = (n: Note): P => (n.kind === 'run' ? n.path[n.path.length - 1] : { x: n.x, y: n.y });
export const noteEndBeat = (n: Note): number => (n.kind === 'run' ? n.end : n.beat);

export function seedFor(species: string, size: Size, extra = 0): number {
  return hashStr(`${species}:${size}:${extra}`);
}

export function generatePattern(inp: PatternInput): Note[] {
  const F = TUNING.fight;
  const cfg = inp.cfg ?? FISH[inp.species].sizes[inp.size];
  const water = inp.water ?? WATER;
  const net = inp.net ?? NET;
  const spb = 60 / inp.bpm;
  const r = rng(inp.seed);
  // Leave headroom so the player is never asked for their absolute top speed.
  const reach = (beats: number) => F.maxSpeed * beats * spb * 0.85;
  // The bottom strip of the screen is kept clear for the beat dots.
  const av = inp.avoid;
  const ok = (p: P) => insideWith(p, water, F.waterMargin, 480, 264) && (!av || Math.hypot(p.x - av.x, p.y - av.y) >= av.r);

  const phraseCount = Math.floor(cfg.beats / 4);
  const pickup = Math.max(0, Math.min(3, Math.round(inp.pickup ?? 0)));
  const jumpAt = new Set<number>();
  for (let tries = 0; jumpAt.size < cfg.jumps && tries < 50; tries++) jumpAt.add(1 + Math.floor(r() * Math.max(1, phraseCount - 2)));

  const start: P = inp.start && ok(inp.start) ? inp.start : nearestInside(inp.start ?? net, ok, net);
  const k = (ph: number) => (phraseCount > 1 ? ph / (phraseCount - 1) : 1);
  const anchorAt = (ph: number) => lerpP(start, net, Math.pow(k(ph), 1.3));
  const rangeAt = (ph: number) => F.anchorStart + (F.anchorEnd - F.anchorStart) * k(ph);

  let pos = start;
  let lastBeat = -4; // beat where the previous note ended
  const notes: Note[] = [];

  /** A point lo..hi px from `from`, inside the water and within `range` of the anchor. */
  const stepFrom = (from: P, lo: number, hi: number, anchor: P, range: number): P => {
    hi = Math.max(lo, hi);
    for (let tries = 0; tries < 80; tries++) {
      const d = lo + r() * (hi - lo);
      const a = r() * Math.PI * 2;
      const p = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d * 0.8 };
      if (ok(p) && dist(p, anchor) <= range) return p;
    }
    // Nothing fit (the fish is far from its anchor or cornered): head for the anchor.
    const da = dist(from, anchor);
    for (const f of [1, 0.6, 0.3]) {
      const d = Math.min(hi, da) * f;
      const p = da > 0 ? { x: from.x + ((anchor.x - from.x) * d) / da, y: from.y + ((anchor.y - from.y) * d) / da } : from;
      if (ok(p)) return p;
    }
    return from;
  };

  const dart = (at: number) => ({ at, kind: 'tap' as const, move: 'dart' as const, len: undefined });
  const PICKUPS = [[], [dart(0)], [dart(0), dart(1)], [dart(0), dart(2)]];

  // ph -1 is the pickup, if there is one.
  for (let ph = pickup > 0 ? -1 : 0; ph < phraseCount; ph++) {
    const base = ph < 0 ? 0 : pickup + ph * 4;
    const anchor = anchorAt(Math.max(0, ph));
    const range = rangeAt(Math.max(0, ph));
    const last = ph === phraseCount - 1;
    const name = last ? 'net' : jumpAt.has(ph) ? 'jump' : ph === 0 ? 'open' : pickWeighted(r, cfg.phrases);
    const events =
      ph < 0
        ? PICKUPS[pickup]
        : last
          ? [dart(0), { at: 1, kind: 'tap' as const, move: 'shake' as const, len: undefined }, dart(2)]
          : PHRASES[name].events;
    let n = 0;
    for (const ev of events) {
      const beat = base + ev.at;
      const maxD = reach(beat - lastBeat);
      n++;
      if (ev.kind === 'jump') {
        notes.push({ kind: 'jump', beat, x: pos.x, y: pos.y, n });
        lastBeat = beat;
        continue;
      }
      if (ev.kind === 'tap') {
        // Near the end a fish that is still far from the net is hauled in, not left to shake in place.
        const shake = ev.move === 'shake' && !(last && dist(pos, net) > 60);
        // In the last phrase the fish is dragged close to the net.
        const a = last ? net : anchor;
        const rg = last ? 40 + (av ? av.r : 0) : range;
        // The very first note is right where the fish was hooked: that is where the
        // player is already looking, so the fight can start almost at once.
        if (notes.length === 0) pos = start;
        else pos = shake ? stepFrom(pos, 9, Math.min(22, maxD), a, rg + 20) : stepFrom(pos, Math.min(34, maxD * 0.5), Math.min(110, maxD), a, rg);
        notes.push({ kind: 'tap', beat, x: pos.x, y: pos.y, n });
        lastBeat = beat;
        continue;
      }
      // A run: the head is a short step away, then the fish bolts along a curve.
      const len = ev.len ?? 2;
      const head = stepFrom(pos, Math.min(18, maxD * 0.4), Math.min(60, maxD), anchor, range);
      const path = makeRun(r, head, reach(len) * 0.9, ok, anchor, range + 30);
      notes.push({ kind: 'run', beat, end: beat + len, path, n });
      pos = path[path.length - 1];
      lastBeat = beat + len;
    }
    if (last) {
      // The scoop, on the downbeat after the last bar. Two beats of room so the last
      // drag to the net is always reachable.
      const beat = base + 4;
      const far = dist(pos, net) > reach(beat - lastBeat);
      const at = far ? pos : net; // (never happens in practice; keeps the guarantee airtight)
      notes.push({ kind: 'tap', beat, x: at.x, y: at.y, net: true, n: n + 1 });
    }
  }
  return notes;
}

/** A curved run starting at `head`, no longer than maxLen, staying inside. */
function makeRun(r: () => number, head: P, maxLen: number, ok: (p: P) => boolean, anchor: P, range: number): P[] {
  for (let tries = 0; tries < 80; tries++) {
    // If long runs keep leaving the fish's range, try shorter ones. A run never ends
    // outside the range: that is what keeps the net reachable at the end of the fight.
    const len = maxLen * (tries < 50 ? 0.55 + r() * 0.4 : 0.2 + r() * 0.3);
    const a = r() * Math.PI * 2;
    const end = { x: head.x + Math.cos(a) * len, y: head.y + Math.sin(a) * len * 0.8 };
    if (dist(end, anchor) > range) continue;
    const bend = (r() - 0.5) * len * 0.7;
    const mid = { x: (head.x + end.x) / 2 - Math.sin(a) * bend, y: (head.y + end.y) / 2 + Math.cos(a) * bend * 0.8 };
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
  return [head, head]; // cornered: the fish holds and you hold with it
}

function nearestInside(p: P, ok: (p: P) => boolean, toward: P): P {
  for (let i = 0; i <= 40; i++) {
    const q = lerpP(p, toward, i / 40);
    if (ok(q)) return q;
  }
  return toward;
}

/** Where the fish is at a beat (pattern-relative): darting between notes, or along a run. */
export function fishPosAt(notes: Note[], beat: number, start: P): P {
  let prevEnd = start;
  let prevBeat = -Infinity;
  for (const n of notes) {
    if (beat < n.beat) {
      // Darting toward this note: fast at first, settling as the beat arrives.
      const to = noteStart(n);
      const span = Math.min(1.25, n.beat - (prevBeat === -Infinity ? n.beat - 1.25 : prevBeat));
      const t = Math.max(0, Math.min(1, 1 - (n.beat - beat) / Math.max(0.25, span)));
      const e = 1 - Math.pow(1 - t, 3);
      return { x: prevEnd.x + (to.x - prevEnd.x) * e, y: prevEnd.y + (to.y - prevEnd.y) * e };
    }
    if (n.kind === 'run' && beat <= n.end) return along(n.path, (beat - n.beat) / (n.end - n.beat));
    prevEnd = noteEnd(n);
    prevBeat = noteEndBeat(n);
  }
  return prevEnd;
}
