// Drawing for the fight and for fish in general. No game logic here.

import { TUNING } from '../tuning';
import { COLORS } from '../core/colors';
import { circle, disc, panel, rect, text, textC, type Ctx } from '../core/draw';
import { along, pathLength, type P } from '../core/geom';
import { W } from '../core/screen';
import { textWidth } from '../core/font';
import type { Size } from '../data/fish';
import type { Fight } from './fight';
import { noteStart, type Note } from './patterns';

export const FISH_LEN: Record<Size, number> = { small: 11, medium: 15, large: 21 };
export const FISH_GIRTH: Record<Size, number> = { small: 2, medium: 3, large: 4 };

/** Blends two "#rrggbb" colors. */
export function mix(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) + (((pb >> sh) & 255) - ((pa >> sh) & 255)) * Math.max(0, Math.min(1, k)));
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** A fish seen from above: a tapering row of discs with a wagging tail. */
export function drawFish(c: Ctx, at: P, heading: number, size: Size, color: string, wag: number, scale = 1, back?: string): void {
  const len = FISH_LEN[size] * scale;
  const girth = FISH_GIRTH[size] * scale;
  const dx = Math.cos(heading);
  const dy = Math.sin(heading);
  const n = Math.max(4, Math.round(len / 2));
  for (let i = n; i >= 0; i--) {
    const k = i / n; // 0 head, 1 tail
    const sway = Math.sin(wag - k * 2.4) * k * k * girth * 0.9;
    const x = at.x - dx * len * (k - 0.35) - dy * sway;
    const y = at.y - dy * len * (k - 0.35) + dx * sway;
    const r = k < 0.25 ? girth * (0.7 + k * 1.2) : girth * (1 - (k - 0.25) * 1.15);
    disc(c, x, y, Math.max(0.6, r), color);
    if (back && k > 0.1 && k < 0.7) rect(c, x, y, 1, 1, back);
    if (i === n) {
      // tail fin
      rect(c, x - dx * 2 - dy * 2, y - dy * 2 + dx * 2, 1, 1, color);
      rect(c, x - dx * 2 + dy * 2, y - dy * 2 - dx * 2, 1, 1, color);
      rect(c, x - dx, y - dy, 1, 1, color);
    }
  }
}

const hash2 = (x: number, y: number): number => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * A brook trout seen from the side, head to the right. Columns left of `reveal` are
 * drawn in full color; the rest is a dark shape. The column at the edge can flash.
 */
export function drawTroutSide(c: Ctx, cx: number, cy: number, len: number, reveal = 1, flash = false): void {
  const x0 = Math.round(cx - len / 2);
  const maxH = len * 0.15;
  const edge = Math.round(reveal * len);
  for (let i = 0; i < len; i++) {
    const k = i / (len - 1); // 0 tail, 1 nose
    let top: number;
    let bot: number;
    if (k < 0.14) {
      // tail fin: flares toward the back
      const f = 1 - k / 0.14;
      top = -(maxH * (0.28 + 0.75 * f));
      bot = maxH * (0.28 + 0.75 * f);
    } else {
      const b = (k - 0.14) / 0.86;
      const prof = Math.pow(Math.sin(Math.PI * Math.pow(b, 0.72)), 0.75);
      top = -(maxH * (0.28 + 0.72 * prof));
      bot = maxH * (0.28 + 0.8 * prof);
      if (b > 0.93) {
        top *= 0.75;
        bot *= 0.7;
      }
    }
    const shown = i < edge;
    const lit = flash && Math.abs(i - edge) <= 1 && edge < len;
    for (let y = Math.round(top); y <= Math.round(bot); y++) {
      let col = '#1c262c';
      if (lit) col = '#f4efe0';
      else if (shown) {
        const v = (y - top) / Math.max(1, bot - top); // 0 back, 1 belly
        if (k < 0.14) col = v < 0.12 || v > 0.88 ? '#f4efe0' : '#b9632e';
        else if (v < 0.3) col = hash2(i, y) < 0.2 ? '#7d8a45' : '#4f5f33';
        else if (v < 0.68) col = hash2(i, y) < 0.1 ? '#e9d98a' : hash2(i + 9, y) < 0.03 ? '#d9483a' : '#8b8750';
        else col = '#d9823a';
      }
      rect(c, x0 + i, cy + y, 1, 1, col);
    }
    // fins along the belly, and one on the back
    if (k > 0.3 && k < 0.4) rect(c, x0 + i, cy + Math.round(bot) + 1, 1, 2, shown ? '#d9483a' : '#1c262c');
    if (k > 0.6 && k < 0.7) rect(c, x0 + i, cy + Math.round(bot) + 1, 1, 2, shown ? '#d9483a' : '#1c262c');
    if (k > 0.45 && k < 0.6) rect(c, x0 + i, cy + Math.round(top) - 2, 1, 2, shown ? '#4f5f33' : '#1c262c');
  }
  if (edge >= len * 0.9) rect(c, x0 + Math.round(len * 0.9), cy - Math.round(maxH * 0.25), 1, 1, '#101010'); // eye
}

export const TROUT_LEN: Record<Size, number> = { small: 30, medium: 40, large: 52 };

function dotted(c: Ctx, a: P, b: P, color: string): void {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  c.fillStyle = color;
  for (let s = 0; s < d; s += 4) c.fillRect(Math.round(a.x + ((b.x - a.x) * s) / d), Math.round(a.y + ((b.y - a.y) * s) / d), 1, 1);
}

export interface FightLook {
  size: Size;
  held: boolean; // a hit key is down
  following: boolean; // a hit key is down and the cursor is on the fish
  heading: number;
  pull: P; // px: the fish is yanked this way for an instant after a hit (or away after a miss)
  hitAge: number; // seconds since the last hit
  scale?: number; // draw notes this many times bigger
  flat?: boolean; // false: the fish and its portrait are drawn elsewhere (in 3D); only notes and meters here
  fade?: boolean; // the gorge's fading notes: a note disappears before its ring closes, so you hit it by the music
}

/** Notes can be drawn bigger than the tuning's size (FightLook.scale). Set at the top of drawFight. */
let SC = 1;
const NR = (): number => Math.round(TUNING.fight.noteRadius * SC);
const FR = (): number => Math.round(TUNING.fight.followRadius * SC);
const TRACK0 = 6; // px: half the width of a hold track, before scaling
const TRACK_FILL = '#2c2440';
const TRACK_DONE = '#8a6fd0'; // the part ridden, while you are on it
const TRACK_LOST = '#4d2a2e'; // the same part while you are off it

/** A small filled tag with dark lettering, centered on cx. */
function tag(c: Ctx, s: string, cx: number, y: number, fill: string): void {
  const w = textWidth(s) + 6;
  rect(c, Math.round(cx - w / 2), y - 2, w, 11, fill);
  textC(c, s, cx + 1, y, '#1b1d22');
}

/**
 * A hold note. It is drawn as a thick track, so it can never be mistaken for a tap:
 * press on the head, keep the button down and ride the fish to the far end. The pips
 * are the half beats where the hold is checked. The part already ridden fills in.
 *
 * `leapIn` is set when the fish jumps at the end of this run (seconds until it does).
 * Then the far end is orange with a closing ring: that is where you let go.
 */
function drawRun(c: Ctx, n: Extract<Note, { kind: 'run' }>, b: number, started: boolean, ring: number, fish: P, following: boolean, leapIn: number | null): void {
  const F = TUNING.fight;
  const TRACK = Math.round(TRACK0 * SC);
  const active = b >= n.beat;
  const done = active ? Math.min(1, (b - n.beat) / (n.end - n.beat)) : 0;
  const steps = Math.max(2, Math.ceil(pathLength(n.path) / 2));
  const edge = active && !following ? COLORS.miss : COLORS.run;
  // The track: an outline pass, then the inside, then the part already ridden.
  for (let i = 0; i <= steps; i++) {
    const p = along(n.path, i / steps);
    disc(c, p.x, p.y, TRACK + 1, edge);
  }
  for (let i = 0; i <= steps; i++) {
    const p = along(n.path, i / steps);
    disc(c, p.x, p.y, TRACK - 1, i / steps < done ? (following ? TRACK_DONE : TRACK_LOST) : TRACK_FILL);
  }
  // Half-beat pips still to come.
  const ticks = Math.round((n.end - n.beat) / 0.5);
  for (let j = 1; j < ticks; j++) {
    if (j / ticks <= done) continue;
    const p = along(n.path, j / ticks);
    rect(c, Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2, COLORS.text);
  }
  // The far end. Plain: the hold is over, nothing more to do. Orange: the fish jumps
  // here, and the button has to come up as the ring closes.
  const endP = n.path[n.path.length - 1];
  const ex = Math.round(endP.x);
  const ey = Math.round(endP.y);
  const soon = leapIn !== null && b > n.end - 0.5; // the last half beat before the jump
  if (leapIn === null) {
    disc(c, ex, ey, TRACK + 1, COLORS.text);
    disc(c, ex, ey, TRACK - 1, TRACK_FILL);
    rect(c, ex - 1, ey - 1, 3, 3, COLORS.text);
  } else {
    disc(c, ex, ey, TRACK + 3, COLORS.jump);
    disc(c, ex, ey, TRACK, TRACK_FILL);
    // an arrow pointing up, out of the water
    rect(c, ex, ey - 3, 1, 7, COLORS.jump);
    rect(c, ex - 1, ey - 2, 3, 1, COLORS.jump);
    rect(c, ex - 2, ey - 1, 5, 1, COLORS.jump);
    if (leapIn > 0 && leapIn < F.approach) {
      const rr = TRACK + 3 + (24 * leapIn) / F.approach;
      circle(c, ex, ey, rr, COLORS.jump);
      circle(c, ex, ey, rr + 1, COLORS.jump);
    }
    tag(c, 'LET GO', ex, Math.max(22, ey - TRACK - 17), COLORS.jump);
  }
  // The head, until it has been pressed (or missed).
  const h = n.path[0];
  if (!started) {
    disc(c, h.x, h.y, NR(), COLORS.text);
    disc(c, h.x, h.y, NR() - 2, COLORS.run);
    if (ring > 0) {
      circle(c, h.x, h.y, ring, COLORS.run);
      circle(c, h.x, h.y, ring + 1, COLORS.run);
    }
  }
  if (!active) {
    tag(c, 'HOLD', h.x, Math.max(22, Math.round(h.y) - NR() - 13), COLORS.run);
    return;
  }
  // Riding it: the ring around the fish is the thing to stay inside. It goes red and
  // shouts the moment the button is up or the cursor has fallen off.
  circle(c, fish.x, fish.y, FR(), edge);
  circle(c, fish.x, fish.y, FR() + 1, edge);
  const y = Math.max(22, Math.round(fish.y) - FR() - 14);
  if (soon) return; // the LET GO tag at the end has the floor now
  if (following) tag(c, 'HOLD', fish.x, y, COLORS.run);
  else if (Math.floor(b * 4) % 2 === 0) tag(c, 'HOLD!', fish.x, y, COLORS.miss);
}

/** Notes, the fish and the meters. `t` is the audio time. */
export function drawFight(c: Ctx, f: Fight, t: number, look: FightLook): void {
  const F = TUNING.fight;
  SC = look.scale ?? 1;
  const b = f.beat(t);
  const spb = 60 / f.timing.bpm;
  const fish = f.fishAt(t);
  const caught = f.caught();

  // Notes, latest first so the next one is drawn on top.
  for (let i = f.notes.length - 1; i >= 0; i--) {
    const n = f.notes[i];
    const s = f.states[i];
    const until = (n.beat - b) * spb;
    if (until > F.approach) continue;
    const k = Math.max(0, until / F.approach);
    const ring = NR() + 24 * k;
    if (n.kind === 'run') {
      if (b > n.end) continue;
      drawRun(c, n, b, s.judged, until > 0 ? ring : 0, fish, look.following, f.endsInJump(i) ? (n.end - b) * spb : null);
      continue;
    }
    if (n.kind === 'roll' || n.kind === 'spin') {
      if (s.judged || b > n.end + 0.25) continue;
      const on = b >= n.beat;
      const col = n.kind === 'roll' ? COLORS.accent : COLORS.perfect;
      if (n.kind === 'roll') {
        // a drum: hit it as many times as you can while it lasts
        disc(c, n.x, n.y, NR() + 4, on && Math.floor(b * 8) % 2 ? COLORS.text : col);
        circle(c, n.x, n.y, NR() + 6, COLORS.text);
        const need = Math.max(2, Math.round((n.end - n.beat) * F.rollPerBeat));
        const got = Math.min(need, s.count ?? 0);
        rect(c, n.x - 16, n.y + NR() + 9, 32, 3, '#15161a');
        rect(c, n.x - 16, n.y + NR() + 9, Math.round((32 * got) / need), 3, got >= need ? COLORS.good : col);
        tag(c, on ? 'HIT HIT HIT' : 'ROLL', n.x, Math.max(22, n.y - NR() - 19), col);
      } else {
        // a whirlpool: go round and round the fish with the mouse
        const turn = b * Math.PI;
        for (let r = 6; r <= 22; r += 8) circle(c, n.x, n.y, r, col);
        for (let k = 0; k < 3; k++) {
          const a = turn + (k * Math.PI * 2) / 3;
          rect(c, n.x + Math.cos(a) * 18, n.y + Math.sin(a) * 18, 2, 2, COLORS.text);
        }
        const need = Math.PI * 2 * (n.end - n.beat) * F.spinPerBeat;
        const got = Math.min(1, (s.spun ?? 0) / need);
        for (let k = 0; k < Math.round(got * 24); k++) {
          const a = (k / 24) * Math.PI * 2 - Math.PI / 2;
          rect(c, n.x + Math.cos(a) * 27, n.y + Math.sin(a) * 27, 2, 2, got >= 1 ? COLORS.good : col);
        }
        tag(c, on ? 'ROUND AND ROUND' : 'SPIN', n.x, Math.max(22, n.y - 43), col);
      }
      if (until > 0) circle(c, n.x, n.y, ring + 10, col);
      continue;
    }
    if (s.judged) continue;
    if (n.kind === 'jump') {
      // A jump is the orange end of the run before it, and is drawn with that run.
      const before = f.notes[i - 1];
      if (before && before.kind === 'run' && before.end === n.beat) continue;
      circle(c, n.x, n.y, NR() + 2, COLORS.jump);
      circle(c, n.x, n.y, NR() + 4, COLORS.jump);
      if (until > 0) circle(c, n.x, n.y, ring + 6, COLORS.jump);
      textC(c, 'LET GO', n.x, n.y - NR() - 13, COLORS.jump);
      continue;
    }
    if (n.net) {
      disc(c, n.x, n.y, NR() + 3, COLORS.accent);
      circle(c, n.x, n.y, NR() + 5, COLORS.text);
      textC(c, 'NET', n.x, n.y - 3, '#1b1d22');
      if (until > 0) circle(c, n.x, n.y, ring + 8, COLORS.accent);
      continue;
    }
    // In the gorge, a note fades away before its ring closes: you hit it by the music.
    if (look.fade && until < F.approach * 0.45) continue;
    disc(c, n.x, n.y, NR() - 3, COLORS.ring);
    circle(c, n.x, n.y, NR(), COLORS.text);
    textC(c, String(n.n), n.x + 1, n.y - 2, '#1b1d22');
    if (until > 0) circle(c, n.x, n.y, ring, COLORS.ring);
    // A faint link to the next note, so the player can read where the fish goes.
    const nx = f.notes[i + 1];
    if (nx && nx.kind !== 'jump' && (nx.beat - b) * spb < F.approach) dotted(c, n, noteStart(nx), COLORS.dim);
  }

  // The fish. It starts as a dark shape down in the water and comes up into full color
  // as you win it. During a jump it leaves its shadow behind and hangs in the air.
  const flat = look.flat !== false;
  let lift = 0;
  for (const n of f.notes) {
    if (n.kind !== 'jump') continue;
    const d = (b - n.beat) / 0.8; // it leaves the water on the beat and is back most of a beat later
    if (d >= 0 && d < 1) lift = Math.round(Math.sin(d * Math.PI) * 18);
  }
  const at = { x: fish.x + look.pull.x, y: fish.y + look.pull.y - lift };
  if (flat && lift > 0) disc(c, fish.x, fish.y, FISH_GIRTH[look.size], '#22465a');
  const shown = lift > 0 ? 1 : 0.15 + 0.85 * caught;
  const body = look.hitAge < 0.07 ? '#f4efe0' : mix('#234a5e', COLORS.fishBody, shown);
  if (flat) drawFish(c, at, look.heading, look.size, body, t * 22, 1.05 + 0.3 * shown, shown > 0.4 ? mix('#234a5e', '#6e7a52', shown) : undefined);

  // Hook hold.
  const bw = 150;
  const x0 = W / 2 - bw / 2;
  panel(c, x0 - 3, 3, bw + 6, 14);
  const hk = f.hold / F.hold.start;
  const missed = t - f.lastMissAt < 0.15;
  rect(c, x0, 6, bw, 8, '#15161a');
  rect(c, x0, 6, Math.round(bw * hk), 8, missed ? COLORS.miss : look.hitAge < 0.08 ? COLORS.text : hk > 0.35 ? COLORS.good : COLORS.miss);
  text(c, 'HOOK', x0 - 30, 7, COLORS.text);
  if (f.combo >= 2) {
    const pop = look.hitAge < 0.1 ? -2 : 0;
    text(c, `x${f.combo}`, x0 + bw + 8, 7 + pop, f.combo >= 10 ? COLORS.perfect : COLORS.accent);
  }

  if (!flat) return;
  // The catch: a portrait that fills in from the tail as you win the fish.
  const pw = 64;
  const px = W - pw - 5;
  panel(c, px, 3, pw, 37);
  drawTroutSide(c, px + pw / 2, 18, TROUT_LEN[look.size], caught, look.hitAge < 0.12);
  const label = caught < 0.3 ? '? ? ?' : caught < 0.75 ? (look.size === 'large' ? 'a big one' : look.size === 'medium' ? 'a good one' : 'a small one') : 'brook trout';
  textC(c, label, px + pw / 2, 31, caught < 0.3 ? COLORS.dim : COLORS.text);
}
