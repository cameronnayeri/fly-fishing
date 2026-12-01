// The island's own fight moves, played by the clock bot: drumrolls (Valley Town's koi),
// whirlpools (the Mountain's char) and fading notes (the gorge's glow eel).
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();
for (const [species, what] of [['koi', 'drumrolls'], ['char', 'whirlpools'], ['glowEel', 'fading notes']]) {
  const p = await open(b, `?scene=pondfight&seed=5&species=${species}&bot=fightPerfect`);
  let d = await p.evaluate(() => window.__game.lake.debug());
  let kinds = new Set();
  for (let i = 0; i < 400 && d.mode !== 'card'; i++) {
    await sleep(200);
    d = await p.evaluate(() => window.__game.lake.debug());
    const k = await p.evaluate(() => window.__game.lake.noteKinds?.() ?? []);
    for (const x of k) kinds.add(x);
  }
  check(d.mode === 'card' && d.card.landed, `the clock bot lands the ${species}, through its ${what} (accuracy ${d.card?.accuracy}%, notes: ${[...kinds].join(' ')})`);
  if (species === 'koi') check(kinds.has('roll'), 'the koi fight has drumrolls in it');
  if (species === 'char') check(kinds.has('spin'), 'the char fight has whirlpools in it');
  check(d.card?.accuracy >= 80, 'and plays it cleanly');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
await b.close();
