// PLAN 1.6: a bot playing from the clock lands a large trout; a bot that never presses loses it.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
async function fight(bot) {
  const p = await open(b, `?scene=fight&size=large&bot=${bot}`);
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const d = await p.evaluate(() => window.__game.river.debug());
    if (d.mode === 'card') {
      await p.close();
      return d;
    }
  }
  const d = await p.evaluate(() => window.__game.river.debug());
  await p.close();
  return d;
}
const won = await fight('fightPerfect');
check(won.mode === 'card' && won.fight.state === 'landed', `clock bot lands a large trout (accuracy ${won.fight?.accuracy}%)`);
check(won.fight.accuracy >= 90, 'clock bot plays it cleanly');
const lost = await fight('fightIdle');
check(lost.mode === 'card' && lost.fight.state === 'escaped', 'idle bot loses the large trout');
await b.close();
