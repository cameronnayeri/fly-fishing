// A plain menu that lists the scenes (PLAN 0.3). Graybox: no art.

import { COLORS } from '../core/colors';
import { cursor, panel, text, textC } from '../core/draw';
import { input } from '../core/input';
import { save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { sfx } from '../core/audio';

interface Item {
  label: string;
  note: () => string;
  go: () => void;
}

export class MenuScene implements Scene {
  name = 'menu';
  controls = ['Mouse  point and click', 'Up / Down  choose', 'Enter  open'];
  private sel = 0;
  private items: Item[] = [
    { label: 'Tie a fly', note: () => 'the bench: tie anything you like', go: () => scenes.goto('tying') },
    { label: 'Fly box', note: () => `${save.flies.length} flies tied`, go: () => scenes.goto('flybox') },
    { label: 'Go fishing', note: () => 'The river', go: () => scenes.goto('flybox', { then: 'river' }) },
    { label: 'Catch log', note: () => `${save.catches.length} fish landed`, go: () => scenes.goto('log') },
    { label: 'Calibrate timing', note: () => (save.calibrated ? `offset ${Math.round(save.offset * 1000)} ms` : 'do this first'), go: () => scenes.goto('calibrate') },
    { label: 'Test: fight only', note: () => 'skip straight to a hooked fish', go: () => scenes.goto('fight', { size: 'large' }) },
    { label: 'Test: river only', note: () => 'cast and retrieve with a test fly', go: () => scenes.goto('cast') },
  ];

  enter(): void {
    input.clear();
  }

  private rowY = (i: number) => 92 + i * 18;

  update(): void {
    // Mouse hover picks a row.
    this.items.forEach((_, i) => {
      if (input.x > 100 && input.x < 390 && Math.abs(input.y - (this.rowY(i) + 3)) < 8) this.sel = i;
    });
    for (const p of input.drain()) {
      if (p.type !== 'down') continue;
      if (p.key === 'ArrowDown' || p.key === 'KeyS') this.sel = (this.sel + 1) % this.items.length;
      if (p.key === 'ArrowUp' || p.key === 'KeyW') this.sel = (this.sel + this.items.length - 1) % this.items.length;
      const onRow = p.key === 'Mouse0' && Math.abs(p.y - (this.rowY(this.sel) + 3)) < 8 && p.x > 100 && p.x < 390;
      if (p.key === 'Enter' || p.key === 'Space' || onRow) {
        sfx.click();
        this.items[this.sel].go();
        return;
      }
    }
  }

  draw(c: CanvasRenderingContext2D): void {
    c.fillStyle = COLORS.bg;
    c.fillRect(0, 0, W, H);
    textC(c, 'FLY GAME', W / 2, 40, COLORS.accent);
    textC(c, 'working title  -  graybox build', W / 2, 52, COLORS.dim);
    this.items.forEach((it, i) => {
      const y = this.rowY(i);
      if (i === this.sel) panel(c, 100, y - 5, 290, 15);
      text(c, it.label, 110, y, i === this.sel ? COLORS.accent : COLORS.text);
      text(c, it.note(), 220, y, COLORS.dim);
    });
    cursor(c, input.x, input.y);
  }
}
