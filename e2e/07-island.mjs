// The island, Crescent Mountain (eleventh pass): drive from the start, climb a waterfall,
// ride the summit ramp to the Sky Island and the frog geyser onto the mountain, boost
// both ways, and change the world size and boat speed.
import { readFileSync } from 'node:fs';
import { check, launch, open, sleep } from './lib.mjs';

const world = JSON.parse(readFileSync('src/data/island/world.json', 'utf8'));
const STEP = 40;
const mark = (pred) => world.marks.find(pred);
const deg = (dx, dy) => Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

const b = await launch();
const state = (p) => p.evaluate(() => window.__game.island.debug());
/** Holds W until `done(state)` or the time runs out; returns the last state and the highest it got. */
async function driveUntil(p, done, secs) {
  await p.keyboard.down('KeyW');
  let d = await state(p);
  let top = d.height;
  for (let i = 0; i < secs * 4 && !done(d); i++) {
    await sleep(250);
    d = await state(p);
    top = Math.max(top, d.height);
  }
  await p.keyboard.up('KeyW');
  return { d, top };
}

{
  const p = await open(b, '?scene=island');
  const a = await state(p);
  check(a.onWater && a.area === 'TURQUOISE COVE', `the boat starts on the water in Turquoise Cove (${a.area})`);
  // (the test browser draws this world slowly, so the game runs at about half speed here)
  await p.keyboard.down('KeyW');
  await sleep(5000);
  await p.keyboard.up('KeyW');
  const z = await state(p);
  check(Math.hypot(z.x - a.x, z.y - a.y) > 150, `holding W drives it (${Math.round(Math.hypot(z.x - a.x, z.y - a.y))} units)`);
  check(z.onWater, 'and it is still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Climbing: drive into the first waterfall of the canyon and ride up it.
{
  const m = mark((k) => k.type === 'climb' && k.text === 'first canyon falls');
  const p = await open(b, `?scene=island&at=${Math.floor(m.x)},${Math.floor(m.y)}&face=${deg(m.dx, m.dy)}`);
  const a = await state(p);
  check(Math.round(a.height / STEP) === m.from, `at the foot of the canyon falls (height ${Math.round(a.height / STEP)})`);
  const { d } = await driveUntil(p, (s) => s.height >= m.to * STEP - 1, 14);
  check(d.height >= m.to * STEP - 1, `driving into the waterfall climbs it (height ${Math.round(d.height / STEP)})`);
  await sleep(1500);
  const z = await state(p);
  check(z.onWater && z.height >= m.to * STEP - 1, 'and it stays up top, on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The summit ramp throws the boat onto the Sky Island.
{
  const r = mark((k) => k.type === 'ramp');
  const sx = Math.floor(r.x - r.dx * 4), sy = Math.floor(r.y - r.dy * 4);
  const p = await open(b, `?scene=island&at=${sx},${sy}&face=${deg(r.dx, r.dy)}`);
  const a = await state(p);
  check(a.area === 'THE MOUNTAIN' && a.height > 4000, `on the summit lake (height ${Math.round(a.height)})`);
  const { d, top } = await driveUntil(p, (s) => s.flights > 0 && !s.flying, 20);
  check(d.flights === 1, 'driving off the ramp is a launch');
  check(top > 6000, `it flies high over the bay (${Math.round(top)} up)`);
  await sleep(1000);
  const z = await state(p);
  check(z.area === 'SKY ISLAND' && z.onWater && z.height > 5000, `and lands in the lake on the Sky Island (${z.area}, ${Math.round(z.height)} up)`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The frog geyser throws the boat up onto the mountain's shoulder.
{
  const g = mark((k) => k.type === 'geyser');
  const p = await open(b, `?scene=island&at=${Math.floor(g.x)},${Math.floor(g.y) - 5}&face=90`);
  const a = await state(p);
  check(a.area === 'FROG SWAMP', `in the swamp, by the geyser (${a.area})`);
  const { d } = await driveUntil(p, (s) => s.flights > 0 && !s.flying, 20);
  await sleep(800);
  const z = await state(p);
  check(d.flights === 1 && z.area === 'THE MOUNTAIN' && z.onWater && z.height > 2500, `the geyser lands it in the Shoulder Tarn, up the mountain (${z.area}, ${Math.round(z.height)} up)`);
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

// The dials and the area keys.
{
  const p = await open(b, '?scene=island');
  for (let k = 0; k < 3; k++) {
    await p.keyboard.press('Period');
    await sleep(150);
  }
  const s = await state(p);
  check(s.pace === 3, `. three times makes the boat x3 (x${s.pace})`);
  await p.keyboard.down('KeyW');
  await sleep(5000);
  await p.keyboard.up('KeyW');
  const z = await state(p);
  check(Math.hypot(z.x - s.x, z.y - s.y) > 600 && z.onWater, `it covers more water (${Math.round(Math.hypot(z.x - s.x, z.y - s.y))} units) and stays on it`);
  await p.keyboard.press('Minus');
  await sleep(200);
  const w = await state(p);
  check(w.scale === 0.7 && Math.hypot(w.x - z.x, w.y - z.y) < 250 && w.onWater, // (it is still coasting a little)
    `- makes the world smaller around the boat, which stays put (x${w.scale})`);
  await p.keyboard.press('Digit5');
  await sleep(400);
  const t = await state(p);
  check(t.area === 'VALLEY TOWN' && t.onWater, `5 jumps to Valley Town (${t.area})`);
  await p.keyboard.press('Digit8');
  await sleep(400);
  const u = await state(p);
  check(u.area === 'SKY ISLAND' && u.onWater, `8 jumps to the Sky Island (${u.area})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

await b.close();
