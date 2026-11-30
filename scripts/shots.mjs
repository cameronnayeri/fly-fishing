// Takes screenshots of each scene into e2e/shots/ (for eyeballing, not a test).
import { launch, open, sleep } from '../e2e/lib.mjs';
const b = await launch();
const scenes = process.argv.slice(2).length ? process.argv.slice(2) : ['menu', 'tying', 'cast', 'fight', 'calibrate', 'flybox', 'log'];
for (const s of scenes) {
  const [name, extra = ''] = s.split('+');
  const p = await open(b, `?scene=${name}${extra ? '&' + extra : ''}`);
  await p.mouse.move(900, 500);
  await sleep(name === 'fight' ? 4200 : 1200);
  await p.screenshot({ path: `e2e/shots/${s.replace(/[^a-z0-9]/gi, '_')}.png` });
  if (p.errors.length) console.log(s, 'ERRORS', p.errors);
  await p.close();
}
await b.close();
console.log('shots in e2e/shots/');
