// The catch log (PLAN 1.16): every fish you landed.

import { COLORS } from '../core/colors';
import { rect, text, textC, textR } from '../core/draw';
import { input } from '../core/input';
import { save } from '../core/save';
import { scenes, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { FISH } from '../data/fish';
import { FLIES } from '../data/flies';

export class LogScene implements Scene {
  name = 'log';
  controls = ['ENTER or click  back to the menu'];

  enter(): void {
    input.clear();
  }

  update(): void {
    for (const p of input.drain()) if (p.type === 'down' && (p.key === 'Enter' || p.key === 'Mouse0')) scenes.goto('menu');
  }

  draw(c: CanvasRenderingContext2D): void {
    rect(c, 0, 0, W, H, COLORS.bg);
    textC(c, 'CATCH LOG', W / 2, 18, COLORS.accent);
    const list = [...save.catches].reverse().slice(0, 20);
    if (!list.length) textC(c, 'Nothing landed yet.', W / 2, 110, COLORS.dim);
    text(c, 'Fish', 60, 40, COLORS.dim);
    text(c, 'Size', 170, 40, COLORS.dim);
    textR(c, 'Length', 280, 40, COLORS.dim);
    textR(c, 'Clean', 330, 40, COLORS.dim);
    text(c, 'Fly', 350, 40, COLORS.dim);
    list.forEach((ct, i) => {
      const y = 54 + i * 10;
      const fly = save.flies.find((f) => f.id === ct.flyId);
      text(c, FISH[ct.species]?.name ?? ct.species, 60, y);
      text(c, ct.size, 170, y);
      textR(c, `${ct.lengthCm} cm`, 280, y);
      textR(c, `${ct.accuracy}%`, 330, y);
      text(c, fly ? `${FLIES[fly.pattern].name} ${fly.grade}` : 'test fly', 350, y, COLORS.dim);
    });
    const best = save.catches.reduce((m, ct) => Math.max(m, ct.lengthCm), 0);
    if (best) textC(c, `${save.catches.length} landed. Biggest ${best} cm.`, W / 2, H - 20, COLORS.text);
  }
}
