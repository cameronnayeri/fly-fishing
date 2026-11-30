// Pond Monsters (PLAN 1.1 to 1.8): driving, the cast, the quick yank, the swoop and the
// fight with the boat in tow, and the log. Bots use the same input path a player does.
import { check, GAME, launch, open, sleep } from './lib.mjs';

const b = await launch();
const state = (p) => p.evaluate(() => window.__game.lake.debug());

// 1.1 Driving.
{
  const p = await open(b, '?scene=pond&seed=3&bot=drive');
  const a = await state(p);
  await sleep(3000);
  const z = await state(p);
  check(Math.hypot(z.boat.x - a.boat.x, z.boat.y - a.boat.y) > 150, 'holding W moves the boat');
  check(z.boat.speed > 60, `it is up to speed (${Math.round(z.boat.speed)})`);
  await sleep(9000); // long enough to run into the far shore or a rock
  const end = await state(p);
  check(end.boat.inLake, 'it is still on the water after driving flat out for 12 seconds');
  check(end.view === 0, 'the camera stays behind the angler');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The boost: tapping SHIFT on the beat climbs the gears.
{
  const p = await open(b, '?scene=pond&seed=3&bot=boost');
  let top = 0;
  let gear = 0;
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.boat.speed);
    gear = Math.max(gear, d.boat.gear);
  }
  check(gear === 4, `tapping SHIFT on every beat reaches top gear (${gear})`);
  check(top > 300, `and the boat goes more than twice as fast (top speed ${Math.round(top)})`);
  check((await state(p)).boat.inLake, 'still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

/** Runs the scene until the catch card is up (or time runs out). Records what happened on the way. */
async function untilCard(p, secs) {
  const seen = new Set();
  let maxView = 0;
  let d = await state(p);
  for (let i = 0; i < secs * 5; i++) {
    await sleep(200);
    d = await state(p);
    seen.add(d.mode);
    maxView = Math.max(maxView, d.view);
    if (d.mode === 'card') break;
  }
  return { d, seen, maxView };
}

// 1.3 and 1.4: cast to an ordinary fish and yank it in.
{
  const p = await open(b, '?scene=pond&seed=3&near=0&species=bluegill&bot=loop');
  await p.evaluate(() => localStorage.removeItem('pondmonsters.save.v1'));
  await p.reload();
  await p.keyboard.press('Shift');
  await p.waitForFunction(() => window.__game && window.__game.audioRunning(), null, { timeout: 10000 });
  const { d, seen, maxView } = await untilCard(p, 40);
  check(seen.has('cast') && seen.has('fish'), 'the bot cast on the beat and the fly landed');
  check(seen.has('quick'), 'an ordinary fish is a quick yank');
  check(d.mode === 'card' && d.card.landed && d.card.species === 'bluegill', 'the bluegill is in the boat');
  // 2.2 The catch does not stay on the boat once the card is closed.
  await p.evaluate(() => { const g = window.__game; g.input.botDriving = false; });
  await sleep(700);
  await p.mouse.click(720, 200);
  await sleep(1500);
  const after = await state(p);
  check(after.mode !== 'card' && after.trophy === false, 'after the card is closed the catch is back in the water');
  check(maxView === 0, 'the camera never left the boat for an ordinary fish');
  // 1.8 The log survives leaving and coming back.
  await p.goto(GAME + '?scene=pondlog');
  await p.waitForFunction(() => window.__game && window.__game.scene === 'pondlog', null, { timeout: 10000 });
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('pondmonsters.save.v1') ?? '{"catches":[]}'));
  check(saved.catches.length === 1 && saved.catches[0].species === 'bluegill', 'the catch is in the saved log after a reload');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// 1.3, 1.5, 1.6: cast to a rare fish, hook it, fight it from overhead, get dragged.
{
  const p = await open(b, '?scene=pond&seed=3&near=7&species=pike&bot=loop');
  const { d, seen, maxView } = await untilCard(p, 70);
  check(seen.has('strike') && seen.has('fight'), 'a rare fish starts the fight');
  check(!seen.has('quick'), 'and is not a quick yank');
  check(maxView === 1, 'the camera went all the way overhead');
  check(d.mode === 'card' && d.card.landed && d.card.species === 'pike', `the pike was landed (accuracy ${d.card?.accuracy}%)`);
  check(d.towed > 250, `the fish dragged the boat (${Math.round(d.towed)} units)`);
  check(Math.abs(d.net.x - 240) <= 2 && d.net.y > 200 && d.net.y < 232, `the boat sits at the bottom middle of the fight screen (${d.net.x}, ${d.net.y})`);
  check(d.boat.inLake, 'and the boat is still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// 1.5 The fight on its own: a clock bot lands a monster, an idle one loses it.
for (const [bot, want] of [['fightPerfect', true], ['fightIdle', false]]) {
  const p = await open(b, `?scene=pondfight&seed=5&species=bogwump&bot=${bot}`);
  const { d } = await untilCard(p, 60);
  check(d.mode === 'card' && d.card.landed === want, want ? `clock bot lands the Bogwump (accuracy ${d.card?.accuracy}%)` : 'idle bot loses the Bogwump');
  if (want) check(d.card.accuracy >= 90, 'and plays it cleanly');
  check(d.boat.inLake, 'the boat is still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
await b.close();
