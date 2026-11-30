// The fly box (PLAN 1.15): every fly you tied, with its grade. Pick one to fish with.

import { COLORS } from '../core/colors';
import { cursor, frame, panel, rect, textC } from '../core/draw';
import { input } from '../core/input';
import { persist, save } from '../core/save';
import { scenes, type Params, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { sfx } from '../core/audio';
import { FLIES } from '../data/flies';

const COLS = 6;
const CELL = { w: 66, h: 46 };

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
    return { x: 42 + col * (CELL.w + 8), y: 56 + row * (CELL.h + 8) };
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
        if (p.y > H - 30 && p.x > W / 2 - 80 && p.x < W / 2 + 80) return this.choose();
      }
    }
  }

  draw(c: CanvasRenderingContext2D): void {
    rect(c, 0, 0, W, H, COLORS.bg);
    textC(c, 'FLY BOX', W / 2, 18, COLORS.accent);
    if (save.flies.length === 0) {
      textC(c, 'No flies yet.', W / 2, 110);
      textC(c, 'ENTER or click: go to the bench and tie one', W / 2, 124, COLORS.accent);
      cursor(c, input.x, input.y);
      return;
    }
    textC(c, 'Pick the fly you want on your line', W / 2, 32, COLORS.dim);
    save.flies.forEach((f, i) => {
      const { x, y } = this.cell(i);
      if (y > H - 50) return;
      panel(c, x, y, CELL.w, CELL.h, i === this.sel ? '#3a3d45' : COLORS.panel);
      if (i === this.sel) frame(c, x - 1, y - 1, CELL.w + 2, CELL.h + 2, COLORS.accent);
      // A tiny flat Woolly Bugger: tail, body, hackle.
      rect(c, x + 12, y + 10, 14, 3, '#2e3a24');
      rect(c, x + 26, y + 8, 22, 7, '#56683a');
      for (let k = 0; k < 5; k++) rect(c, x + 28 + k * 4, y + 6, 1, 11, '#7a4a2a');
      rect(c, x + 48, y + 10, 3, 3, '#141414');
      textC(c, f.stamp, x + CELL.w / 2, y + 22, f.id === this.fresh ? COLORS.accent : COLORS.text);
      textC(c, `grade ${f.grade}`, x + CELL.w / 2, y + 32, COLORS.dim);
    });
    const f = save.flies[this.sel];
    if (f) {
      panel(c, W / 2 - 100, H - 34, 200, 22);
      textC(c, `${FLIES[f.pattern].name} (${f.stamp}, ${f.grade})`, W / 2, H - 30, COLORS.text);
      textC(c, 'ENTER: go fishing with it', W / 2, H - 21, COLORS.accent);
    }
    cursor(c, input.x, input.y);
  }
}
