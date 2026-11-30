// The sandbox bench, then the whole loop: a bot ties a Woolly Bugger with the same mouse
// path a player uses (drag materials on, wind, tie off, snip), the fly goes into the fly
// box, catches a fish, and both are in the saved data. A second bot lays materials on
// but never uses thread, and ends up with a bare hook.
import { check, launch, open, sleep } from './lib.mjs';

const b = await launch();

async function tie(kind) {
  const p = await open(b, '?scene=tying');
  await p.evaluate((k) => window.__game.scenes.current.startBot(k), kind);
  let d;
  for (let i = 0; i < 600; i++) {
    await sleep(200);
    d = await p.evaluate(() => window.__game.scenes.current.debug());
    if (d.done && d.age > 1.6) break;
  }
  return { p, d };
}

const untied = await tie('untied');
check(untied.d.done, 'the untied fly was finished');
check(untied.d.summary.name === 'Bare Hook', `nothing stays on without thread (${untied.d.summary.name})`);
check(untied.d.summary.dropped === 2, 'both materials fell off');
check(untied.d.summary.build < 50 && untied.d.summary.movement === 0, `and it scores nothing (build ${untied.d.summary.build})`);
await untied.p.close();

const { p, d } = await tie('bugger');
const s = d.summary;
check(d.done, 'the bugger was finished');
check(s.name === 'Woolly Bugger', `the bench recognises what was tied (${s.name})`);
check(s.dropped === 0 && s.notes.length === 0, `nothing fell off or came unwound (${s.notes.join('; ')})`);
check(s.build > 85, `build above 85 (${s.build}, ${s.stamp})`);
check(s.movement > 70 && s.profile > 70, `movement ${s.movement}, profile ${s.profile}`);
check(s.look.tail > 0.6 && s.look.body && s.look.hackle >= 2, 'it has a tail, a body and a hackle');
check(p.errors.length === 0, `no errors while tying (${p.errors.join(' | ')})`);

// Into the fly box, then to the river.
await p.keyboard.press('Enter');
await sleep(300);
check((await p.evaluate(() => window.__game.scene)) === 'flybox', 'the fly goes to the fly box');
const fly = await p.evaluate(() => window.__game.save.flies.at(-1));
check(fly && fly.grade === s.build && fly.name === 'Woolly Bugger', 'the fly box has the new fly with its name and stats');
await p.keyboard.press('Enter');
await sleep(300);
check((await p.evaluate(() => window.__game.scene)) === 'river', 'ENTER takes it to the river');
check((await p.evaluate(() => window.__game.river.debug().fly.id)) === fly.id, 'the river uses that fly');

// Catch a fish with it.
await p.evaluate(() => window.__game.river.setBot('loop'));
let r;
for (let i = 0; i < 400; i++) {
  await sleep(100);
  r = await p.evaluate(() => window.__game.river.debug());
  if (r.mode === 'card') break;
}
check(r.mode === 'card' && r.fight.state === 'landed', 'landed a fish with the tied fly');

// Reload: the save must still have both.
await p.reload();
await p.keyboard.press('Shift');
await sleep(500);
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('flyfishing.save.v1')));
check(saved.flies.some((f) => f.id === fly.id && f.look), 'the fly is in the saved data, with what it is made of');
check(saved.catches.some((c) => c.flyId === fly.id), 'the catch, with that fly, is in the saved data');
check(p.errors.length === 0, 'no errors');
await b.close();
