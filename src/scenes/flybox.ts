// The fly box: every fly you tied, drawn from what it is actually made of. Pick one to
// fish with.

import { COLORS } from '../core/colors';
import { cursor, frame, panel, rect, text, textC } from '../core/draw';
import { input } from '../core/input';
import { persist, save, type Fly } from '../core/save';
import { scenes, type Params, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { sfx } from '../core/audio';
import { FLIES } from '../data/flies';

const COLS = 6;
const CELL = { w: 66, h: 46 };

/** A tiny side view of a fly: tail, body, hackle, as far as each one goes. */
export function drawFlyIcon(c: CanvasRenderingContext2D, f: Fly, x: number, y: number): void {
  const look = f.look ?? { tail: 1, tailColor: '#5d6b2a', body: [0.05, 0.85] as [number, number], bodyColor: '#7c8f3a', hackle: 4, hackleColor: '#8a4a22', rib: false };
  const L = 26; // shank length in px
  const sx = x + 22;
  rect(c, sx, y + 3, L + 2, 1, '#3a3d42'); // shank
  rect(c, sx - 3, y + 3, 3, 1, '#3a3d42'); // bend
  rect(c, sx - 3, y + 4, 1, 5, '#3a3d42');
  rect(c, sx - 2, y + 9, 5, 1, '#3a3d42');
  rect(c, sx + L + 2, y + 2, 2, 3, '#3a3d42'); // eye
  if (look.tail > 0.05) {
    const tl = Math.round(Math.min(1.3, look.tail) * 15);
    rect(c, sx - tl, y + 2, tl, 3, look.tailColor || '#5d6b2a');
    rect(c, sx - tl - 2, y + 3, 2, 1, look.tailColor || '#5d6b2a');
  }
  if (look.body) {
    const b0 = Math.round(look.body[0] * L);
    const b1 = Math.round(look.body[1] * L);
    rect(c, sx + b0, y, Math.max(1, b1 - b0), 7, look.bodyColor || '#7c8f3a');
    if (look.rib) for (let i = b0 + 2; i < b1; i += 4) rect(c, sx + i, y, 1, 7, '#c9a23a');
  }
  const turns = Math.round(look.hackle);
  for (let k = 0; k < turns; k++) {
    const hx = sx + Math.round(((k + 0.5) / Math.max(1, turns)) * (look.body ? (look.body[1] - look.body[0]) * L : L * 0.3)) + (look.body ? Math.round(look.body[0] * L) : Math.round(L * 0.7));
    rect(c, hx, y - 2, 1, 11, look.hackleColor || '#8a4a22');
  }
  rect(c, sx + L - 1, y + 1, 3, 5, '#1c1c1c'); // head
}

export const flyName = (f: Fly): string => f.name ?? FLIES[f.pattern]?.name ?? 'Fly';

export class FlyBoxScene implements Scene {
  name = 'flybox';
  controls = ['Click a fly to pick it', 'Arrows  move     ENTER  go fishing with it', 'T  tie a new fly'];
  private sel = 0;
  private then = 'river';
  private fresh = '';

  enter(p: Params): void {
    input.clear();
    this.then = p.then ?? 'river';
    this.fresh = p.fresh ?? '';
    const i = save.flies.findIndex((f) => f.id === save.selectedFly);
    this.sel = i >= 0 ? i : Math.max(0, save.flies.length - 1);
  }

  private cell(i: number) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    return { x: 22 + col * (CELL.w + 8), y: 44 + row * (CELL.h + 6) };
  }

  private choose(): void {
    const f = save.flies[this.sel];
    if (!f) return;
    save.selectedFly = f.id;
    persist();
    sfx.click();
    scenes.goto(this.then === 'menu' ? 'menu' : 'river');
  }

  update(): void {
    const n = save.flies.length;
    for (const p of input.drain()) {
      if (p.type !== 'down') continue;
      if (p.key === 'KeyT') return scenes.goto('tying');
      if (n === 0) {
        if (p.key === 'Enter' || p.key === 'Mouse0') return scenes.goto('tying');
        continue;
      }
      if (p.key === 'ArrowRight' || p.key === 'KeyD') this.sel = Math.min(n - 1, this.sel + 1);
      if (p.key === 'ArrowLeft' || p.key === 'KeyA') this.sel = Math.max(0, this.sel - 1);
      if (p.key === 'ArrowDown' || p.key === 'KeyS') this.sel = Math.min(n - 1, this.sel + COLS);
      if (p.key === 'ArrowUp' || p.key === 'KeyW') this.sel = Math.max(0, this.sel - COLS);
      if (p.key === 'Enter' || p.key === 'Space') return this.choose();
      if (p.key === 'Mouse0') {
        for (let i = 0; i < n; i++) {
          const c = this.cell(i);
          if (p.x >= c.x && p.x < c.x + CELL.w && p.y >= c.y && p.y < c.y + CELL.h) {
            if (this.sel === i) return this.choose();
            this.sel = i;
          }
        }
        if (p.y > H - 46 && p.x > W / 2 - 130 && p.x < W / 2 + 130) return this.choose();
      }
    }
  }

  draw(c: CanvasRenderingContext2D): void {
    rect(c, 0, 0, W, H, COLORS.bg);
    textC(c, 'FLY BOX', W / 2, 14, COLORS.accent);
    if (save.flies.length === 0) {
      textC(c, 'No flies yet.', W / 2, 110);
      textC(c, 'ENTER or click: go to the bench and tie one', W / 2, 124, COLORS.accent);
      cursor(c, input.x, input.y);
      return;
    }
    textC(c, 'Pick the fly you want on your line', W / 2, 26, COLORS.dim);
    // Newest last; only the most recent rows fit.
    save.flies.forEach((f, i) => {
      const { x, y } = this.cell(i);
      if (y + CELL.h > H - 50) return;
      panel(c, x, y, CELL.w, CELL.h, '#cbc5b4');
      if (i === this.sel) {
        frame(c, x - 1, y - 1, CELL.w + 2, CELL.h + 2, COLORS.accent);
        frame(c, x - 2, y - 2, CELL.w + 4, CELL.h + 4, COLORS.accent);
      }
      drawFlyIcon(c, f, x + 2, y + 12);
      textC(c, f.stamp, x + CELL.w / 2, y + 30, f.id === this.fresh ? '#8a6410' : '#22242a');
      textC(c, `${f.grade}`, x + CELL.w / 2, y + 38, '#6f6a5c');
    });
    const f = save.flies[this.sel];
    if (f) {
      panel(c, W / 2 - 130, H - 46, 260, 38);
      textC(c, `${flyName(f)}  (${f.stamp})`, W / 2, H - 42, COLORS.text);
      const stats: [string, number][] = [['MOVEMENT', f.movement ?? 70], ['PROFILE', f.profile ?? 70], ['BUILD', f.grade]];
      stats.forEach(([name, v], i) => {
        const sx = W / 2 - 120 + i * 82;
        text(c, name, sx, H - 31, COLORS.dim);
        rect(c, sx, H - 23, 60, 3, '#15161a');
        rect(c, sx, H - 23, Math.round(60 * (v / 100)), 3, v >= 70 ? COLORS.good : v >= 40 ? COLORS.accent : COLORS.miss);
      });
      textC(c, 'ENTER: go fishing with it     T: tie a new one', W / 2, H - 17, COLORS.accent);
    }
    cursor(c, input.x, input.y);
  }
}
