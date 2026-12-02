// A plain menu that lists the scenes (PLAN 0.3). Graybox: no art.

import { COLORS } from '../core/colors';
import { cursor, panel, text, textBigC, textC } from '../core/draw';
import { input } from '../core/input';
import { save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { sfx } from '../core/audio';
import { POND_ORDER } from '../data/pond';
import { pond, tally } from '../lake/pond-save';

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
    { label: 'Go fishing', note: () => 'take the boat out', go: () => scenes.goto('pond') },
    { label: 'The island', note: () => 'Crescent Mountain, with fishing and day and night', go: () => scenes.goto('island') },
    { label: 'Omar mode', note: () => 'the island, much faster, nightcore: for osu! players', go: () => scenes.goto('island', { omar: '1' }) },
    { label: 'Omar boss rush', note: () => 'the hardest fish of every zone, back to back', go: () => scenes.goto('omarrush') },
    { label: 'Fish models', note: () => 'click through the new fish models and skins', go: () => scenes.goto('fishview') },
    { label: 'Monster log', note: () => `${Object.keys(tally(pond.catches)).length} of ${POND_ORDER.length} found`, go: () => scenes.goto('pondlog') },
    { label: 'Calibrate timing', note: () => (save.calibrated ? `offset ${Math.round(save.offset * 1000)} ms` : 'do this first'), go: () => scenes.goto('calibrate') },
    { label: 'Test: small fish', note: () => 'a random ordinary fish, one after another', go: () => scenes.goto('pondsmall') },
    { label: 'Test: fight a bass', note: () => 'the easy fight, straight away', go: () => scenes.goto('pondfight', { species: 'bass' }) },
    { label: 'Test: fight a monster', note: () => 'the Bogwump, straight away', go: () => scenes.goto('pondfight', { species: 'bogwump' }) },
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
    textBigC(c, 'POND MONSTERS', W / 2, 30, COLORS.accent);
    textC(c, 'working title  -  solid color test build', W / 2, 56, COLORS.dim);
    this.items.forEach((it, i) => {
      const y = this.rowY(i);
      if (i === this.sel) panel(c, 100, y - 5, 290, 15);
      text(c, it.label, 110, y, i === this.sel ? COLORS.accent : COLORS.text);
      text(c, it.note(), 220, y, COLORS.dim);
    });
    cursor(c, input.x, input.y);
  }
}
