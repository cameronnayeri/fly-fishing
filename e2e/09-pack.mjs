// The lighthouse keeper, selling fish, and the fish book, map and tackle box.
import { check, GAME, launch, sleep } from './lib.mjs';

const b = await launch();
const page = async (q, catches, packSave) => {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
  await p.addInitScript(([c, k]) => {
    localStorage.setItem('pondmonsters.save.v1', JSON.stringify({ version: 1, catches: c }));
    if (k) localStorage.setItem('pondmonsters.pack.v1', JSON.stringify(k));
  }, [catches, packSave]);
  await p.goto(GAME + q);
  await p.keyboard.press('Shift');
  await p.waitForFunction(() => window.__game && window.__game.audioRunning(), null, { timeout: 10000 });
  return p;
};
const got = (species, cm = 20) => ({ species, cm, accuracy: 90, combo: 4, at: 1 });

{
  const catches = [got('bluegill'), got('sergeant'), got('glassray', 150), got('bogwump', 120)];
  const p = await page('?scene=island&fx=0&at=253,448&face=0', catches, { version: 1, coins: 0, cooler: [{ species: 'glassray', cm: 150 }, { species: 'sergeant', cm: 14 }], owned: ['fly', 'cooler1'], claimed: 0, met: false, talks: 0 });
  const L = () => p.evaluate(() => window.__game.islandFish.debug());
  await sleep(1500);
  let d = await L();
  check(d.nearKeeper, 'by the lighthouse, you can tie up');
  check(!d.owned.includes('book') && !d.owned.includes('popper'), 'and you have no book yet');
  await p.keyboard.press('KeyF');
  await sleep(300);
  d = await L();
  check(d.ui === 'keeper', `F opens the keeper (${d.ui})`);
  check(d.owned.includes('book') && d.owned.includes('chart') && d.owned.includes('popper'), `he gives you the book, the chart, and (4 kinds) the popper (${d.owned.join(', ')})`);
  for (let i = 0; i < 20; i++) {
    await p.keyboard.press('Space');
    await sleep(40);
  }
  await p.mouse.click(114 * 3, 147 * 3); // SELL
  await sleep(200);
  d = await L();
  check(d.coins === 160 && d.cooler === 0, `selling the cooler pays (${d.coins} coins, ${d.cooler} left)`);
  await p.keyboard.press('Escape');
  await sleep(300);
  d = await L();
  check(d.ui === null && (await p.evaluate(() => window.__game.scene)) === 'island', 'ESC closes the keeper, and you are still on the island');
  await p.keyboard.press('Tab');
  await sleep(1500); // the book draws its pictures the first time
  d = await L();
  check(d.ui === 'book', `TAB opens the fish book (${d.ui})`);
  const shot = await p.screenshot({ clip: { x: 20, y: 100, width: 120, height: 90 } });
  check(shot.length > 1200, `with pictures in it (${shot.length} bytes of picture)`);
  await p.keyboard.press('Digit2');
  await sleep(200);
  check((await L()).ui === 'map', 'the map');
  await p.keyboard.press('Digit3');
  await sleep(200);
  check((await L()).ui === 'tackle', 'and the tackle box');
  await p.keyboard.press('Tab');
  await sleep(200);
  check((await L()).ui === null, 'TAB closes it');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  // on the lake the book works too
  const p = await page('?scene=pond', [got('bluegill')], null);
  await sleep(800);
  await p.keyboard.press('Tab');
  await sleep(1200);
  check((await p.evaluate(() => window.__game.lake.debug())).ui === 'book', 'TAB opens the fish book on the lake too');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
await b.close();
