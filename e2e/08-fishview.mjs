// The fish viewer: both fish in every skin, switched by key and by clicking the buttons.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
{
  const p = await open(b, '?scene=fishview');
  const state = () => p.evaluate(() => window.__game.fishView.debug());
  /** Is there something other than the plain background in the middle of the picture? */
  const drawn = async () => {
    const shot = await p.screenshot({ clip: { x: 520, y: 300, width: 400, height: 160 } });
    return shot.length > 3000; // a flat colour compresses to almost nothing
  };
  await sleep(500);
  let s = await state();
  check(s.fish === 'bluegill' && s.skin === 1, `starts on the bluegill, first skin (${s.fish}, ${s.skinName})`);
  check(await drawn(), 'and the fish is drawn');
  for (const k of ['Digit2', 'Digit3', 'Digit0']) {
    await p.keyboard.press(k);
    await sleep(250);
    s = await state();
    check(s.skin === Number(k.slice(5)), `${k.slice(5)} picks ${s.skinName}`);
  }
  await p.keyboard.press('KeyD');
  await sleep(250);
  await p.keyboard.press('Digit2');
  await sleep(400);
  s = await state();
  check(s.fish === 'bogwump' && s.skinName === 'Lantern Spots', `D goes on to the monster (${s.fish}, ${s.skinName})`);
  check(await drawn(), 'and it is drawn');
  // clicking: the left arrow, then the third skin button
  await p.mouse.click(15 * 3, 135 * 3);
  await sleep(250);
  await p.mouse.click(405 * 3, (270 - 38) * 3); // the middle of the third skin button
  await sleep(250);
  s = await state();
  check(s.fish === 'bluegill' && s.skin === 3, `clicking the arrow and a skin button work too (${s.fish}, ${s.skinName})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
await b.close();
