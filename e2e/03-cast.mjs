// PLAN 1.9: casting on the beat lands tight; delivering off the beat lands wide and spooks the nearest fish.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
async function cast(bot) {
  const p = await open(b, `?scene=cast&bot=${bot}`);
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    const d = await p.evaluate(() => window.__game.river.debug());
    if (d.landing) {
      await p.close();
      return d;
    }
  }
  await p.close();
  return null;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const on = await cast('castOnBeat');
check(on && on.landing, 'on-beat bot delivers');
check(on.landing.judgement !== 'miss' && on.landing.soft, `on-beat delivery is soft (${on.landing.judgement})`);
check(dist(on.landing.point, on.landing.target) <= 14, `on-beat fly lands within the tight radius (${dist(on.landing.point, on.landing.target).toFixed(1)} px)`);

const off = await cast('castOffBeat');
check(off && off.landing, 'off-beat bot delivers');
check(off.landing.judgement === 'miss' && !off.landing.soft, 'off-beat delivery slaps');
check(off.mode === 'drift', 'it landed in the water');
check(dist(off.landing.point, off.landing.target) > 14, `off-beat fly lands wide (${dist(off.landing.point, off.landing.target).toFixed(1)} px)`);
const nearest = off.fishes.reduce((a, f) => (dist(f, off.landing.point) < dist(a, off.landing.point) ? f : a));
check(nearest.spooked, 'the nearest fish is spooked');
await b.close();
