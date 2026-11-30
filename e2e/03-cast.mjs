// Casting on the beat lays the fly down softly on target; tapping off the beat collapses
// the cast in a heap and spooks the nearest fish.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
async function cast(bot, until) {
  const p = await open(b, `?scene=cast&bot=${bot}`);
  let d;
  for (let i = 0; i < 100; i++) {
    await sleep(200);
    d = await p.evaluate(() => window.__game.river.debug());
    if (until(d)) break;
  }
  const errors = p.errors;
  await p.close();
  return { d, errors };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const on = await cast('castOnBeat', (d) => !!d.landing);
check(on.d.landing, 'on-beat bot lays the cast down');
check(on.d.landing.judgement === 'perfect', `the final stroke was on the beat (${on.d.landing.judgement})`);
check(dist(on.d.landing.point, on.d.landing.target) <= 12, `the fly lands on target (${dist(on.d.landing.point, on.d.landing.target).toFixed(1)} px off)`);
check(on.d.mode === 'swing', 'the fly is in the water');
check(!on.d.collapse, 'no collapse');
check(on.errors.length === 0, 'no errors');

const off = await cast('castOffBeat', (d) => !!d.collapse);
check(off.d.collapse, 'off-beat bot collapses the cast');
check(!off.d.landing, 'the cast never lays down properly');
const nearest = off.d.fishes.reduce((a, f) => (dist(f, off.d.collapse) < dist(a, off.d.collapse) ? f : a));
check(nearest.wary, 'the nearest fish is spooked');
check(off.d.mode === 'aim', 'back to aiming');
await b.close();
