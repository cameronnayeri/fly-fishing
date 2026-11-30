// PLAN 1.14 + 1.17: tie a fly (careful > 85, sloppy < 50), put it in the fly box, catch a
// fish with it, and find both in the saved data.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();

async function tie(kind) {
  const p = await open(b, '?scene=tying');
  await p.evaluate((k) => window.__game.scenes.current.startBot(k), kind);
  let d;
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    d = await p.evaluate(() => window.__game.scenes.current.debug());
    if (d.result && d.botLeft === 0) break;
  }
  return { p, d };
}

const sloppy = await tie('sloppy');
check(sloppy.d.result && sloppy.d.result.score < 50, `sloppy bot scores below 50 (${sloppy.d.result?.score})`);
await sloppy.p.close();

const { p, d } = await tie('careful');
check(d.result && d.result.score > 85, `careful bot scores above 85 (${d.result?.score}, ${d.result?.stamp})`);

// Into the fly box, then to the river.
await p.keyboard.press('Enter');
await sleep(300);
check((await p.evaluate(() => window.__game.scene)) === 'flybox', 'the fly goes to the fly box');
const fly = await p.evaluate(() => window.__game.save.flies.at(-1));
check(fly && fly.grade === d.result.score, 'the fly box has the new fly with its grade');
await p.keyboard.press('Enter');
await sleep(300);
check((await p.evaluate(() => window.__game.scene)) === 'river', 'ENTER takes it to the river');
check((await p.evaluate(() => window.__game.river.debug().fly.id)) === fly.id, 'the river uses that fly');

// Catch a fish with it.
await p.evaluate(() => window.__game.river.setBot('loop'));
let r;
for (let i = 0; i < 160; i++) {
  await sleep(250);
  r = await p.evaluate(() => window.__game.river.debug());
  if (r.mode === 'card') break;
}
check(r.mode === 'card' && r.fight.state === 'landed', 'landed a fish with the tied fly');

// Reload: the save must still have both.
await p.reload();
await p.keyboard.press('Shift');
await sleep(500);
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('flyfishing.save.v1')));
check(saved.flies.some((f) => f.id === fly.id), 'the fly is in the saved data');
check(saved.catches.some((c) => c.flyId === fly.id), 'the catch, with that fly, is in the saved data');
check(p.errors.length === 0, 'no errors');
await b.close();
