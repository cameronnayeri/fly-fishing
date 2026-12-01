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
  | { kind: 'run'; beat: number; end: number; path: P[]; n: number; back?: boolean; still?: boolean }
  | { kind: 'jump'; beat: number; x: number; y: number; n: number }
  | { kind: 'roll'; beat: number; end: number; x: number; y: number; n: number } // hit as many times as you can until `end`
  | { kind: 'spin'; beat: number; end: number; x: number; y: number; n: number }; // circle the mouse round it until `end`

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
  maxSpeed?: number; // px per second the player is assumed able to move (default: tuning)
  /**
   * Big swings instead of small steps: each note jumps to the other side of `axis` by at
   * least `min` px, and nothing but the net comes below `maxY` (toward the boat).
   */
  swing?: { axis: number; min: number; maxY: number };
  noOpen?: boolean; // skip the gentle opening phrase (for very short fights)
  escalate?: boolean; // the fight builds: busy phrases get likelier, and easy ones rarer, as it goes on
}

/** Where a note starts and ends, for chaining moves. */
export const noteStart = (n: Note): P => (n.kind === 'run' ? n.path[0] : { x: n.x, y: n.y });
export const noteEnd = (n: Note): P => (n.kind === 'run' ? n.path[n.path.length - 1] : { x: n.x, y: n.y });
export const noteEndBeat = (n: Note): number => ('end' in n ? n.end : n.beat);

export function seedFor(species: string, size: Size, extra = 0): number {
  return hashStr(`${species}:${size}:${extra}`);
}

const BUSY = ['dbl2', 'trip', 'gallop', 'run3', 'runrun'];
const EASY = ['q3', 'q4'];
/** Phrase weights `k` (0..1) of the way through a fight that builds. */
function build(w: Record<string, number>, k: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, v] of Object.entries(w)) out[name] = v * (BUSY.includes(name) ? 1 + 2 * k : EASY.includes(name) ? 1 - 0.7 * k : 1);
  return out;
}

/** px: how far out from the boat's line a swing lands at most. */
const SWING_REACH = 150;

export function generatePattern(inp: PatternInput): Note[] {
  const F = TUNING.fight;
  const cfg = inp.cfg ?? FISH[inp.species].sizes[inp.size];
  const water = inp.water ?? WATER;
  const net = inp.net ?? NET;
  const spb = 60 / inp.bpm;
  const r = rng(inp.seed);
  // Leave headroom so the player is never asked for their absolute top speed.
  const reach = (beats: number) => (inp.maxSpeed ?? F.maxSpeed) * beats * spb * 0.85;
  // The bottom strip of the screen is kept clear for the beat dots.
  const av = inp.avoid;
  const sw = inp.swing;
  const ok = (p: P) => insideWith(p, water, F.waterMargin, 480, 264) && (!av || Math.hypot(p.x - av.x, p.y - av.y) >= av.r) && (!sw || p.y <= sw.maxY);

  const phraseCount = Math.floor(cfg.beats / 4);
  const pickup = Math.max(0, Math.min(3, Math.round(inp.pickup ?? 0)));
  const jumpAt = new Set<number>();
  for (let tries = 0; jumpAt.size < cfg.jumps && tries < 50; tries++) jumpAt.add(1 + Math.floor(r() * Math.max(1, phraseCount - 2)));

  // With swings the fish is never between the notes and the boat, so a start down there is lifted clear.
  const s0 = sw && inp.start ? { x: inp.start.x, y: Math.min(inp.start.y, sw.maxY) } : inp.start;
  const start: P = s0 && ok(s0) ? s0 : nearestInside(s0 ?? net, ok, sw ? { x: sw.axis + (s0 && s0.x < sw.axis ? -80 : 80), y: sw.maxY - 60 } : net);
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
  /** A jump to the other side of the boat: left, right, left, and as often forward as back. */
  const swingFrom = (from: P, maxD: number): P => {
    // It lands on the other side of the boat's line, and never so far out that the
    // next swing could not get back across in a beat. That is what keeps it left,
    // right, left instead of drifting off to one side.
    const side = from.x < sw!.axis ? 1 : -1;
    for (let tries = 0; tries < 60; tries++) {
      const x = sw!.axis + side * (25 + r() * (SWING_REACH - 25));
      const dx = x - from.x;
      if (Math.abs(dx) > maxD || (tries < 40 && Math.abs(dx) < sw!.min)) continue;
      const room = Math.sqrt(Math.max(0, maxD * maxD - dx * dx));
      const p = { x, y: from.y + (r() * 2 - 1) * Math.min(room, 70) };
      if (ok(p)) return p;
    }
    // Too far out to cross in the time there is: as far that way as it can get.
    for (const f of [0.95, 0.8, 0.6]) {
      const p = { x: from.x + side * maxD * f, y: from.y };
      if (ok(p)) return p;
    }
    return stepFrom(from, Math.min(34, maxD * 0.5), Math.min(110, maxD), { x: sw!.axis + side * 90, y: sw!.maxY - 60 }, 9999);
  };

  for (let ph = pickup > 0 ? -1 : 0; ph < phraseCount; ph++) {
    const base = ph < 0 ? 0 : pickup + ph * 4;
    const anchor = anchorAt(Math.max(0, ph));
    const range = rangeAt(Math.max(0, ph));
    const last = ph === phraseCount - 1;
    const name = last ? 'net' : jumpAt.has(ph) ? 'jump' : ph === 0 && !inp.noOpen ? 'open' : pickWeighted(r, inp.escalate ? build(cfg.phrases, k(Math.max(0, ph))) : cfg.phrases);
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
      if (ev.kind === 'roll' || ev.kind === 'spin') {
        // The fish stops in one place for the length of it: a step away, like a tap.
        const len = ev.len ?? 2;
        if (notes.length === 0) pos = start;
        else if (sw) pos = swingFrom(pos, maxD);
        else pos = stepFrom(pos, Math.min(34, maxD * 0.5), Math.min(110, maxD), anchor, range);
        notes.push({ kind: ev.kind, beat, end: beat + len, x: pos.x, y: pos.y, n });
        lastBeat = beat + len;
        continue;
      }
      if (ev.kind === 'tap') {
        // Near the end a fish that is still far from the net is hauled in, not left to shake in place.
        // With swings, only a note squeezed in on the half beat is a stutter on the spot. Everything on the beat is a swing.
        const shake = sw ? ev.move === 'shake' && beat - lastBeat < 1 : ev.move === 'shake' && !(last && dist(pos, net) > 60);
        // In the last phrase the fish is dragged close to the net.
        const a = last ? net : anchor;
        const rg = last ? 40 + (av ? av.r : 0) : range;
        // The very first note is right where the fish was hooked: that is where the
        // player is already looking, so the fight can start almost at once.
        if (notes.length === 0) pos = start;
        else if (sw) pos = shake ? stepFrom(pos, Math.min(30, maxD), Math.min(70, maxD), pos, 9999) : swingFrom(pos, maxD);
        else pos = shake ? stepFrom(pos, 9, Math.min(22, maxD), a, rg + 20) : stepFrom(pos, Math.min(34, maxD * 0.5), Math.min(110, maxD), a, rg);
        notes.push({ kind: 'tap', beat, x: pos.x, y: pos.y, n });
        lastBeat = beat;
        continue;
      }
      // A run: the head is a short step away, then the fish bolts along a curve. A sticky
      // hold stays put; an echo run goes out and comes straight back down the same track.
      const len = ev.len ?? 2;
      const head = stepFrom(pos, Math.min(18, maxD * 0.4), Math.min(60, maxD), sw ? pos : anchor, sw ? 9999 : range);
      let path: P[];
      if (ev.still) path = [head, head];
      else if (ev.back) {
        const out = makeRun(r, head, reach(len / 2) * 0.9, ok, sw ? head : anchor, sw ? 9999 : range + 30, sw);
        path = [...out, ...out.slice(0, -1).reverse()];
      } else path = makeRun(r, head, reach(len) * 0.9, ok, sw ? head : anchor, sw ? 9999 : range + 30, sw);
      notes.push({ kind: 'run', beat, end: beat + len, path, n, ...(ev.back ? { back: true } : {}), ...(ev.still ? { still: true } : {}) });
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
function makeRun(r: () => number, head: P, maxLen: number, ok: (p: P) => boolean, anchor: P, range: number, sw?: { axis: number; min: number; maxY: number }): P[] {
  // With swings, a run is one long sweep right across to the other side, bowing forward.
  if (sw) {
    const side = head.x < sw.axis ? 1 : -1;
    for (let tries = 0; tries < 60; tries++) {
      const end = { x: tries < 30 ? sw.axis + side * (25 + r() * (SWING_REACH - 25)) : head.x + side * (sw.min + r() * Math.max(0, maxLen * 0.8 - sw.min)), y: head.y + (r() * 2 - 1) * 50 };
      const mid = { x: (head.x + end.x) / 2, y: Math.min(head.y, end.y) - r() * 60 };
      const pts: P[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        pts.push({ x: (1 - t) * (1 - t) * head.x + 2 * (1 - t) * t * mid.x + t * t * end.x, y: (1 - t) * (1 - t) * head.y + 2 * (1 - t) * t * mid.y + t * t * end.y });
      }
      // Right across the boat if it can reach; if not, as far that way as it can.
      if (Math.abs(end.x - head.x) >= sw.min && pts.every(ok) && pathLength(pts) <= maxLen) return pts;
    }
  }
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
    if ((n.kind === 'roll' || n.kind === 'spin') && beat <= n.end) return { x: n.x, y: n.y };
    prevEnd = noteEnd(n);
    prevBeat = noteEndBeat(n);
  }
  return prevEnd;
}
