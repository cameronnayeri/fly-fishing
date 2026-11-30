// Drawing for the fight and for fish in general. No game logic here.

import { TUNING } from '../tuning';
import { COLORS } from '../core/colors';
import { circle, disc, panel, polyline, rect, text, textC, type Ctx } from '../core/draw';
import type { P } from '../core/geom';
import { W } from '../core/screen';
import type { Size } from '../data/fish';
import type { Fight } from './fight';
import { noteStart } from './patterns';

export const FISH_LEN: Record<Size, number> = { small: 11, medium: 15, large: 21 };
export const FISH_GIRTH: Record<Size, number> = { small: 2, medium: 3, large: 4 };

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
    if (back && k > 0.1 && k < 0.7) c.fillStyle = back, c.fillRect(Math.round(x), Math.round(y), 1, 1);
    if (i === n) {
      // tail fin
      c.fillStyle = color;
      c.fillRect(Math.round(x - dx * 2 - dy * 2), Math.round(y - dy * 2 + dx * 2), 1, 1);
      c.fillRect(Math.round(x - dx * 2 + dy * 2), Math.round(y - dy * 2 - dx * 2), 1, 1);
      c.fillRect(Math.round(x - dx), Math.round(y - dy), 1, 1);
    }
  }
}

function dotted(c: Ctx, a: P, b: P, color: string): void {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  c.fillStyle = color;
  for (let s = 0; s < d; s += 4) c.fillRect(Math.round(a.x + ((b.x - a.x) * s) / d), Math.round(a.y + ((b.y - a.y) * s) / d), 1, 1);
}

export interface FightLook {
  size: Size;
  held: boolean; // a hit key is down
  cursor: P;
  heading: number;
}

/** Notes, the fish and the meters. `t` is the audio time. */
export function drawFight(c: Ctx, f: Fight, t: number, look: FightLook): void {
  const F = TUNING.fight;
  const b = f.beat(t);
  const spb = 60 / f.timing.bpm;
  const fish = f.fishAt(t);

  // Notes, latest first so the next one is drawn on top.
  for (let i = f.notes.length - 1; i >= 0; i--) {
    const n = f.notes[i];
    const s = f.states[i];
    const until = (n.beat - b) * spb;
    if (until > F.approach) continue;
    const k = Math.max(0, until / F.approach);
    const ring = F.noteRadius + 24 * k;
    if (n.kind === 'run') {
      if (b > n.end) continue;
      polyline(c, n.path, COLORS.run);
      const endP = n.path[n.path.length - 1];
      circle(c, endP.x, endP.y, 3, COLORS.run);
      if (!s.judged) {
        const h = n.path[0];
        disc(c, h.x, h.y, F.noteRadius - 3, COLORS.run);
        circle(c, h.x, h.y, F.noteRadius, COLORS.text);
        textC(c, 'HOLD', h.x, h.y - F.noteRadius - 9, COLORS.run);
        if (until > 0) circle(c, h.x, h.y, ring, COLORS.run);
      }
      if (b >= n.beat) circle(c, fish.x, fish.y, F.followRadius, look.held ? COLORS.run : COLORS.miss);
      continue;
    }
    if (s.judged) continue;
    if (n.kind === 'jump') {
      circle(c, n.x, n.y, F.noteRadius + 2, COLORS.jump);
      circle(c, n.x, n.y, F.noteRadius + 4, COLORS.jump);
      if (until > 0) circle(c, n.x, n.y, ring + 6, COLORS.jump);
      textC(c, 'LET GO', n.x, n.y - F.noteRadius - 13, COLORS.jump);
      continue;
    }
    if (n.net) {
      disc(c, n.x, n.y, F.noteRadius + 3, COLORS.accent);
      circle(c, n.x, n.y, F.noteRadius + 5, COLORS.text);
      textC(c, 'NET', n.x, n.y - 3, '#1b1d22');
      if (until > 0) circle(c, n.x, n.y, ring + 8, COLORS.accent);
      continue;
    }
    disc(c, n.x, n.y, F.noteRadius - 3, COLORS.ring);
    circle(c, n.x, n.y, F.noteRadius, COLORS.text);
    textC(c, String(n.n), n.x + 1, n.y - 2, '#1b1d22');
    if (until > 0) circle(c, n.x, n.y, ring, COLORS.ring);
    // A faint link to the next note, so the player can read where the fish goes.
    const nx = f.notes[i + 1];
    if (nx && nx.kind !== 'jump' && (nx.beat - b) * spb < F.approach) dotted(c, n, noteStart(nx), COLORS.dim);
  }

  // The fish. During a jump it leaves its shadow behind and hangs in the air.
  let lift = 0;
  for (const n of f.notes) {
    if (n.kind !== 'jump') continue;
    const d = Math.abs(b - n.beat);
    if (d < 0.5) lift = Math.round(Math.cos(d * Math.PI) * 16);
  }
  if (lift > 0) disc(c, fish.x, fish.y, FISH_GIRTH[look.size], '#22465a');
  drawFish(c, { x: fish.x, y: fish.y - lift }, look.heading, look.size, COLORS.fishBody, t * 22, 1.25, '#6e7a52');

  // Count-in before the first note.
  if (b < 0 && b > -F.startDelayBeats) textC(c, String(Math.ceil(-b)), fish.x, fish.y - 22, COLORS.accent);

  // Hook hold, with how far the fish has been worked in underneath.
  const bw = 150;
  const x0 = W / 2 - bw / 2;
  panel(c, x0 - 3, 3, bw + 6, 19);
  const hk = f.hold / F.hold.start;
  const flash = t - f.lastMissAt < 0.15;
  rect(c, x0, 6, bw, 6, '#15161a');
  rect(c, x0, 6, Math.round(bw * hk), 6, flash ? COLORS.text : hk > 0.35 ? COLORS.good : COLORS.miss);
  rect(c, x0, 15, bw, 2, '#15161a');
  rect(c, x0, 15, Math.round(bw * f.progress(t)), 2, COLORS.accent);
  text(c, 'HOOK', x0 - 30, 6, COLORS.text);
  text(c, 'REEL', x0 - 30, 14, COLORS.dim);
  if (f.combo >= 3) text(c, `x${f.combo}`, x0 + bw + 8, 8, COLORS.accent);
}
