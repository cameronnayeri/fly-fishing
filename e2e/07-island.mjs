// The island (tenth pass): the painted map to drive around. Drive from the start, stay on
// the water, and ride up the Great Falls into the High Country.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
const state = (p) => p.evaluate(() => window.__game.island.debug());

{
  const p = await open(b, '?scene=island');
  const a = await state(p);
  check(a.onWater, 'the boat starts on the water');
  await p.keyboard.down('KeyW');
  await sleep(3000);
  await p.keyboard.up('KeyW');
  const z = await state(p);
  check(Math.hypot(z.x - a.x, z.y - a.y) > 150, `holding W drives it (${Math.round(Math.hypot(z.x - a.x, z.y - a.y))} units)`);
  check(z.onWater, 'and it is still on the water');
  check((await p.evaluate(() => window.__game.scene)) === 'island', 'the island scene is open');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Up the Great Falls: from Pine Lake (height 8) to the top (22).
{
  const p = await open(b, '?scene=island&at=243,138');
  const a = await state(p);
  check(Math.round(a.height / 60) === 8, `it starts on Pine Lake, at height 8 (${Math.round(a.height / 60)})`);
  await p.keyboard.down('KeyW');
  await p.keyboard.down('ShiftLeft');
  let top = 0;
  for (let i = 0; i < 40 && top < 22 * 60 - 1; i++) {
    await sleep(250);
    top = Math.max(top, (await state(p)).height);
  }
  await p.keyboard.up('ShiftLeft');
  await p.keyboard.up('KeyW');
  check(top >= 22 * 60 - 1, `driving at the falls rides up them to the top (height ${Math.round(top / 60)})`);
  check((await state(p)).onWater, 'still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The world-size dial: - twice makes the world half size, the boat stays where it was on
// the map, and the same drive covers about twice as much of the map.
{
  const p = await open(b, '?scene=island');
  const a = await state(p);
  await p.keyboard.press('Minus');
  await sleep(200);
  await p.keyboard.press('Minus');
  await sleep(200);
  const s = await state(p);
  check(s.scale === 0.5, `- twice makes the world half size (x${s.scale})`);
  check(Math.hypot(s.x - a.x, s.y - a.y) < 1 && s.onWater, 'the boat is still at the same spot on the map, on the water');
  await p.keyboard.down('KeyW');
  await sleep(3000);
  await p.keyboard.up('KeyW');
  const z = await state(p);
  check(Math.hypot(z.x - s.x, z.y - s.y) > 400, `the same drive covers more of the map (${Math.round(Math.hypot(z.x - s.x, z.y - s.y))} units)`);
  check(z.onWater, 'and stays on the water');
  await p.keyboard.press('Equal');
  await sleep(200);
  check((await state(p)).scale === 0.7, '= makes it bigger again');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

await b.close();
