// PLAN 0.2 + 0.3: every drawn pixel is the same whole-number size, and every scene link opens.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
for (const scene of ['menu', 'tying', 'cast', 'fight', 'calibrate', 'flybox', 'log']) {
  const p = await open(b, `?scene=${scene}`);
  await sleep(700);
  const name = await p.evaluate(() => window.__game.scene);
  check(name === scene, `?scene=${scene} opens the ${scene} scene`);
  check(p.errors.length === 0, `${scene}: no errors (${p.errors.join(' | ')})`);
  if (scene === 'cast' || scene === 'tying' || scene === 'menu') {
    await p.mouse.move(700, 400);
    await sleep(200);
    const png = (await p.screenshot()).toString('base64');
    // Decode in the page and check that every 3x3 block is one flat color.
    const bad = await p.evaluate(async (data) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let bad = 0;
      for (let by = 0; by < c.height; by += 3)
        for (let bx = 0; bx < c.width; bx += 3) {
          const i0 = (by * c.width + bx) * 4;
          for (let k = 0; k < 9; k++) {
            const i = ((by + Math.floor(k / 3)) * c.width + bx + (k % 3)) * 4;
            if (d[i] !== d[i0] || d[i + 1] !== d[i0 + 1] || d[i + 2] !== d[i0 + 2]) {
              bad++;
              break;
            }
          }
        }
      return bad;
    }, png);
    check(bad === 0, `${scene}: every art pixel is a clean 3x3 block (${bad} mixed blocks)`);
  }
  await p.close();
}
await b.close();
