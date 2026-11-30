// A bot goes from cast to landed fish with no menu in between: cast, strip, hookset, fight.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
const p = await open(b, '?scene=cast&bot=loop');
const seen = new Set();
let d;
for (let i = 0; i < 400; i++) {
  await sleep(100);
  d = await p.evaluate(() => window.__game.river.debug());
  seen.add(d.mode);
  if (d.mode === 'card') break;
}
check(seen.has('swing'), 'the fly was fished through the water');
check(seen.has('strike'), 'on-beat strips drew a strike');
check(seen.has('fight'), 'the hookset started a fight');
check(d.mode === 'card' && d.fight.state === 'landed', 'the fish was landed');
const catches = await p.evaluate(() => window.__game.save.catches.length);
check(catches === 1, 'the catch was logged');
check(p.errors.length === 0, 'no errors');
await b.close();
