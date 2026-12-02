// Omar boss rush (the hardest fish of each zone, back to back, fast) and the calm switch (O).
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
{
  const p = await open(b, '?scene=omarrush&bot=fightPerfect&seed=3');
  const L = () => p.evaluate(() => window.__game.lake.debug());
  const music = () => p.evaluate(() => ({ style: window.__game.music.style, bpm: Math.round(window.__game.music.timing.bpm) }));
  let d = await L();
  for (let i = 0; i < 300 && d.mode !== 'fight'; i++) {
    await sleep(100);
    d = await L();
  }
  let m = await music();
  check(d.mode === 'fight' && d.rush?.at === 0, `the rush starts with the first boss (${d.mode})`);
  check(m.style === 'omar' && m.bpm >= 160, `on the nightcore track, fast (${m.style}, ${m.bpm})`);
  for (let i = 0; i < 600 && d.mode !== 'card'; i++) {
    await sleep(200);
    d = await L();
  }
  check(d.mode === 'card' && d.card.landed, `the bot lands it (${d.card?.species})`);
  for (let i = 0; i < 300 && !(d.mode === 'fight' && d.rush?.at === 1); i++) {
    await sleep(100);
    d = await L();
  }
  m = await music();
  check(d.mode === 'fight' && d.rush.at === 1 && d.rush.done === 1, `the second boss comes on by itself (${d.mode}, boss ${d.rush?.at + 1})`);
  check(m.bpm > 176, `faster again (${m.bpm})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  // The calm switch.
  const p = await open(b, '?scene=island&fx=1');
  await sleep(800);
  await p.keyboard.press('KeyO');
  await sleep(300);
  const calm = await p.evaluate(() => ({ fx: window.__game.island.world3d.camera && document.title, juice: window.__game.juice?.on }));
  check(calm.juice === false, 'O turns the flashy extras off');
  await p.keyboard.press('KeyO');
  await sleep(300);
  check((await p.evaluate(() => window.__game.juice?.on)) === true, 'and O turns them back on');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
await b.close();
