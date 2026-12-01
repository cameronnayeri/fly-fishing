// The monster log: everything that lives in the lake, found or not.

import { COLORS } from '../core/colors';
import { rect, text, textC, textR } from '../core/draw';
import { input } from '../core/input';
import { scenes, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { POND, POND_ORDER } from '../data/pond';
import { pond, tally } from '../lake/pond-save';

export class PondLogScene implements Scene {
  name = 'pondlog';
  controls = ['ENTER or click  back to the menu'];

  enter(): void {
    input.clear();
  }

  update(): void {
    for (const p of input.drain()) if (p.type === 'down' && (p.key === 'Enter' || p.key === 'Mouse0')) scenes.goto('menu');
  }

  draw(c: CanvasRenderingContext2D): void {
    rect(c, 0, 0, W, H, COLORS.bg);
    textC(c, 'MONSTER LOG', W / 2, 16, COLORS.accent);
    const got = tally(pond.catches);
    text(c, 'What', 70, 36, COLORS.dim);
    textR(c, 'Caught', 300, 36, COLORS.dim);
    textR(c, 'Biggest', 370, 36, COLORS.dim);
    POND_ORDER.forEach((key, i) => {
      const sp = POND[key];
      const y = 48 + i * 18;
      const e = got[key];
      const col = sp.kind === 'monster' ? COLORS.jump : sp.kind === 'rare' ? COLORS.perfect : COLORS.text;
      rect(c, 56, y + 1, 6, 6, e ? sp.look.body : '#2a2c33');
      if (e) {
        text(c, sp.name, 70, y, col);
        text(c, sp.blurb, 70, y + 9, COLORS.dim);
        textR(c, String(e.n), 300, y);
        textR(c, `${e.best} cm`, 370, y);
      } else {
        text(c, (sp.kind === 'common' ? '? ? ?' : sp.kind === 'rare' ? '? ? ?   rare' : '? ? ?   monster') + (sp.nightOnly ? '   (after dark)' : ''), 70, y, COLORS.dim);
      }
    });
    textC(c, `${Object.keys(got).length} of ${POND_ORDER.length} found.   click to go back`, W / 2, H - 14, COLORS.text);
  }
}
