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
  let top = 0;
  for (let i = 0; i < 60 && top < 22 * 60 - 1; i++) {
    await sleep(250);
    top = Math.max(top, (await state(p)).height);
  }
  await p.keyboard.up('KeyW');
  check(top >= 22 * 60 - 1, `driving at the falls rides up them to the top (height ${Math.round(top / 60)})`);
  check((await state(p)).onWater, 'still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The boost from the lake, both kinds, played by a bot on the beat.
{
  const p = await open(b, '?scene=island&bot=boost&boost=triple');
  let top = 0;
  let triples = 0;
  for (let i = 0; i < 100 && triples < 4; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.speed);
    triples = Math.max(triples, d.triples);
  }
  check(triples === 4, `TRIPLE on the island: tap, tap, boost, rest builds the streak to its cap (x${triples})`);
  check(top > 300, `and the boat goes more than twice as fast (top speed ${Math.round(top)})`);
  check((await state(p)).onWater, 'still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  const p = await open(b, '?scene=island&bot=boost&boost=sling');
  let top = 0;
  let streak = 0;
  for (let i = 0; i < 70 && streak < 3; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.speed);
    streak = Math.max(streak, d.streak);
  }
  check(streak >= 3, `SLING on the island: wind up, let go on the beat, back to back (x${streak})`);
  check(top > 300, `and it launches the boat (top speed ${Math.round(top)})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The boat speed setting: . twice is x2, and the same drive covers about twice the water.
{
  const p = await open(b, '?scene=island');
  await p.keyboard.press('Period');
  await sleep(200);
  await p.keyboard.press('Period');
  await sleep(200);
  const s = await state(p);
  check(s.pace === 2, `. twice makes the boat x2 (x${s.pace})`);
  await p.keyboard.down('KeyW');
  await sleep(3000);
  await p.keyboard.up('KeyW');
  const z = await state(p);
  check(Math.hypot(z.x - s.x, z.y - s.y) > 400, `it covers more water (${Math.round(Math.hypot(z.x - s.x, z.y - s.y))} units)`);
  check(z.onWater, 'and stays on the water');
  await p.keyboard.press('Comma');
  await sleep(200);
  check((await state(p)).pace === 1.5, ', makes it slower again');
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
