// Pond Monsters (PLAN 1.1 to 1.8): driving, the cast, the quick yank, the swoop and the
// fight with the boat in tow, and the log. Bots use the same input path a player does.
import { check, GAME, launch, open, sleep } from './lib.mjs';

const b = await launch();
const state = (p) => p.evaluate(() => window.__game.lake.debug());

// 1.1 Driving.
{
  const p = await open(b, '?scene=pond&seed=3&bot=drive');
  const a = await state(p);
  await sleep(3000);
  const z = await state(p);
  check(Math.hypot(z.boat.x - a.boat.x, z.boat.y - a.boat.y) > 150, 'holding W moves the boat');
  check(z.boat.speed > 60, `it is up to speed (${Math.round(z.boat.speed)})`);
  await sleep(9000); // long enough to run into the far shore or a rock
  const end = await state(p);
  check(end.boat.inLake, 'it is still on the water after driving flat out for 12 seconds');
  check(end.view === 0, 'the camera stays behind the angler');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The boost, both versions.
{
  const p = await open(b, '?scene=pond&seed=3&bot=boost&boost=triple');
  let top = 0;
  let triples = 0;
  for (let i = 0; i < 70; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.boat.speed);
    triples = Math.max(triples, d.boat.triples);
  }
  check(triples === 4, `TRIPLE: tap, tap, boost, rest, over and over, builds the streak to its cap (x${triples})`);
  check(top > 300, `and the boat goes more than twice as fast (top speed ${Math.round(top)})`);
  check((await state(p)).boat.inLake, 'still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  const p = await open(b, '?scene=pond&seed=3&bot=boost&boost=sling');
  let top = 0;
  let streak = 0;
  for (let i = 0; i < 44; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.boat.speed);
    streak = Math.max(streak, d.boat.streak);
  }
  check(streak >= 3, `SLING: winding up and letting go on the beat, back to back, builds a streak (x${streak})`);
  check(top > 300, `and launches the boat (top speed ${Math.round(top)})`);
  check((await state(p)).boat.inLake, 'still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Jumps and tricks: drive at the first ramp, boosting, and trick on every beat in the air.
{
  const p = await open(b, '?scene=pond&seed=3&ramp=0&back=420&bot=jump&boost=triple');
  let d = await state(p);
  for (let i = 0; i < 80 && !d.lastJump; i++) {
    await sleep(150);
    d = await state(p);
  }
  check(d.jumps >= 1, 'driving fast off a ramp is a jump');
  check(d.maxAir > 30, `the boat really leaves the water (${Math.round(d.maxAir)} up)`);
  check(d.lastJump && d.lastJump.clean && d.lastJump.tricks >= 1, `tricks on the beat land clean (${d.lastJump?.tricks} tricks)`);
  check(d.boat.inLake && d.mode === 'drive', 'and it carries on driving on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The lagoon: jump in over the wall from the outer ramp, and out again from the inner one.
for (const [ramp, wantIn] of [[4, true], [5, false]]) {
  // Starting 60 back at 250, the boat leaves the ramp at about 215, inside the 200-280 the
  // lagoon jumps are built for. (From 120 back it slowed to about 183, a one-beat hop whose
  // length then depended on where the beat fell, so the check passed or failed by luck.)
  const p = await open(b, `?scene=pond&seed=3&ramp=${ramp}&back=60&speed=250&bot=drive`);
  let d = await state(p);
  for (let i = 0; i < 40 && !d.lastJump; i++) {
    await sleep(150);
    d = await state(p);
  }
  check(d.lastJump && d.lastJump.inLagoon === wantIn, (wantIn ? 'a jump off the outer ramp lands inside the lagoon' : 'a jump off the inner ramp lands back out on the lake') + ` (${JSON.stringify(d.lastJump)}, boat ${Math.round(d.boat.x)},${Math.round(d.boat.y)})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Lures: 1 to 4 picks one; the Jig slows the music down for the fight and back after.
{
  const p = await open(b, '?scene=pond&seed=3');
  await p.evaluate(() => localStorage.removeItem('pond.lure'));
  await p.keyboard.press('Digit2');
  await sleep(300);
  check((await state(p)).lure === 'popper', 'pressing 2 picks the Popper');
  await p.keyboard.press('Digit4');
  await sleep(300);
  check((await state(p)).lure === 'jig', 'pressing 4 picks the Jig');
  await p.evaluate(() => localStorage.removeItem('pond.lure'));
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  const p = await open(b, '?scene=pondfight&seed=5&species=bass&lure=jig&bot=fightPerfect');
  let slowSeen = false;
  let fightBpm = null;
  let d = await state(p);
  for (let i = 0; i < 300 && d.mode !== 'card'; i++) {
    await sleep(200);
    d = await state(p);
    if (d.mode === 'fight') {
      fightBpm = d.fightBpm;
      if (Math.abs(d.bpm - 82.5) < 0.01) slowSeen = true;
    }
  }
  check(fightBpm !== null && Math.abs(fightBpm - 82.5) < 0.01 && slowSeen, `JIG: the fight and the music both run at 82.5 (fight ${fightBpm})`);
  check(d.mode === 'card' && d.card.landed && d.card.accuracy >= 90, `JIG: the clock bot still lands it cleanly (${d.card?.accuracy}%)`);
  for (let i = 0; i < 30 && d.bpm !== 110; i++) {
    await sleep(200);
    d = await state(p);
  }
  check(Math.abs(d.bpm - 110) < 0.01, 'JIG: after the fight the music is back to 110');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
for (const [lure, field, want] of [['popper', 'hitScale', 1.45 * 1.6], ['fly', 'lossScale', 0.5]]) {
  const p = await open(b, `?scene=pondfight&seed=5&species=bass&lure=${lure}&bot=fightPerfect`);
  let d = await state(p);
  for (let i = 0; i < 40 && d.mode !== 'fight'; i++) {
    await sleep(150);
    d = await state(p);
  }
  check(Math.abs(d[field] - want) < 0.01, `${lure.toUpperCase()}: the fight has ${field} ${d[field]}`);
  await p.close();
}
{
  // The Spinner in a small fish's fight, and the Jig, still land with a clock player.
  for (const lure of ['spinner', 'jig']) {
    const p = await open(b, `?scene=pondsmall&seed=4&species=perch&lure=${lure}&bot=loop`);
    let d = await state(p);
    for (let i = 0; i < 150 && d.caught < 2; i++) {
      await sleep(200);
      d = await state(p);
    }
    check(d.caught >= 2, `small fish with the ${lure}: landed one, then another`);
    check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
    await p.close();
  }
}

// Day and night.
{
  const lanternjaw = (d) => d.fish.some((f) => f.species === 'lanternjaw' && f.state !== 'gone');
  const p = await open(b, '?scene=pond&seed=3&time=day');
  let d = await state(p);
  check(d.part === 'day' && !d.night, `it starts in the day when asked (${d.part})`);
  check(!lanternjaw(d), 'no Lanternjaw anywhere in the day');
  const p0 = d.phase;
  await sleep(4000);
  d = await state(p);
  check(d.phase > p0, 'the day moves on as the music plays');
  // T skips: day to dusk to night.
  await p.keyboard.press('KeyT');
  await sleep(300);
  check((await state(p)).part === 'dusk', 'T skips to dusk');
  await p.keyboard.press('KeyT');
  await sleep(4500);
  d = await state(p);
  check(d.night && d.part === 'night', 'T again skips to night');
  check(lanternjaw(d), 'and Lanternjaw is out');
  check(d.fish.some((f) => f.species === 'bullhead' && f.state !== 'gone'), 'and so are the bullheads');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  // A bullhead at night: its little fight has a jump in it, and the bot lands it.
  const p = await open(b, '?scene=pondsmall&seed=4&species=bullhead&time=night&bot=loop');
  let d = await state(p);
  let jumps = false;
  for (let i = 0; i < 150 && d.caught < 1; i++) {
    await sleep(200);
    d = await state(p);
    jumps ||= await p.evaluate(() => !!window.__game.lake.fight && window.__game.lake.fight.notes.some((n) => n.kind === 'jump'));
  }
  check(jumps, 'the bullhead teaches letting go: its fight has a jump');
  check(d.caught >= 1 && d.last.species === 'bullhead', 'and the bot lands it');
  await p.evaluate(() => localStorage.removeItem('pond.time'));
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Casting again with the line already on the water reaches farther.
{
  const p = await open(b, '?scene=pond&seed=3&near=7&species=pike');
  /** One click stamped exactly on the next beat, through the same input path as a real one. */
  const clickOnBeat = () =>
    p.evaluate(
      () =>
        new Promise((res) => {
          const g = window.__game;
          const tm = g.music.timing;
          const spb = 60 / tm.bpm;
          const due = tm.beat0 + Math.ceil((g.now() - tm.beat0) / spb + 0.15) * spb;
          const tick = () => {
            if (g.now() < due - 0.004) return requestAnimationFrame(tick);
            g.input.press('Mouse0', due);
            setTimeout(() => {
              g.input.release('Mouse0', g.now());
              res();
            }, 40);
          };
          tick();
        }),
    );
  const reach = (d) => Math.hypot(d.target.x - d.boat.x, d.target.y - d.boat.y);
  await p.mouse.move(720, 40); // aim as far as it will let you
  await sleep(1500);
  const firstAim = reach(await state(p));
  /** Clicks on the beat until the fly is down, never clicking while the line is still in the air on its way. */
  const castOnce = async () => {
    let clicked = false;
    for (let i = 0; i < 60; i++) {
      const d = await state(p);
      if (clicked && d.mode === 'fish') return d;
      if (d.mode === 'shoot') await sleep(60);
      else {
        await clickOnBeat();
        clicked = true;
        await sleep(120);
      }
    }
    return state(p);
  };
  const one = await castOnce();
  check(one.mode === 'fish' && one.line > 120 && one.line <= 190, `the first cast goes as far as a first cast can (${Math.round(one.line)})`);
  await p.mouse.move(721, 40);
  await sleep(300);
  const secondAim = reach(await state(p));
  check(secondAim > firstAim + 60, `with the line on the water the aim reaches farther (${Math.round(firstAim)} then ${Math.round(secondAim)})`);
  const two = await castOnce();
  check(two.mode === 'fish' && two.line > one.line + 60, `and the recast lands farther out (${Math.round(two.line)})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

/** Runs the scene until the catch card is up (or time runs out). Records what happened on the way. */
async function untilCard(p, secs) {
  const seen = new Set();
  let maxView = 0;
  let d = await state(p);
  for (let i = 0; i < secs * 5; i++) {
    await sleep(200);
    d = await state(p);
    seen.add(d.mode);
    maxView = Math.max(maxView, d.view);
    if (d.mode === 'card') break;
  }
  return { d, seen, maxView };
}

// 1.3 and 1.4: cast to an ordinary fish and yank it in.
{
  const p = await open(b, '?scene=pond&seed=3&near=0&species=bluegill&bot=loop');
  await p.evaluate(() => localStorage.removeItem('pondmonsters.save.v1'));
  await p.reload();
  await p.keyboard.press('Shift');
  await p.waitForFunction(() => window.__game && window.__game.audioRunning(), null, { timeout: 10000 });
  // An ordinary fish never puts up a card: play carries straight on.
  const seen = new Set();
  let maxView = 0;
  let d = await state(p);
  for (let i = 0; i < 200 && !(d.last && d.last.landed); i++) {
    await sleep(200);
    d = await state(p);
    seen.add(d.mode);
    maxView = Math.max(maxView, d.view);
  }
  check(seen.has('cast') && seen.has('fish'), 'the bot cast on the beat and the fly landed');
  check(seen.has('mini'), 'an ordinary fish gets its little fight');
  check(d.last && d.last.landed && d.last.species === 'bluegill' && d.caught === 1, 'the bluegill is in the boat');
  check(!seen.has('card'), 'with no card to click through');
  check(maxView === 0, 'the camera never left the boat for an ordinary fish');
  await p.evaluate(() => { window.__game.input.botDriving = false; });
  await sleep(3000);
  const after = await state(p);
  check(after.mode === 'drive' && after.trophy === false, 'and the catch goes back in the water by itself');
  // 1.8 The log survives leaving and coming back.
  await p.goto(GAME + '?scene=pondlog');
  await p.waitForFunction(() => window.__game && window.__game.scene === 'pondlog', null, { timeout: 10000 });
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('pondmonsters.save.v1') ?? '{"catches":[]}'));
  check(saved.catches.length === 1 && saved.catches[0].species === 'bluegill', 'the catch is in the saved log after a reload');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// 1.3, 1.5, 1.6: cast to a rare fish, hook it, fight it from overhead, get dragged.
{
  const p = await open(b, '?scene=pond&seed=3&near=7&species=pike&bot=loop');
  const { d, seen, maxView } = await untilCard(p, 70);
  check(seen.has('strike') && seen.has('fight'), 'a rare fish starts the fight');
  check(!seen.has('quick'), 'and is not a quick yank');
  check(maxView === 1, 'the camera went all the way overhead');
  check(d.mode === 'card' && d.card.landed && d.card.species === 'pike', `the pike was landed (accuracy ${d.card?.accuracy}%)`);
  check(d.towed > 250, `the fish dragged the boat (${Math.round(d.towed)} units)`);
  check(Math.abs(d.net.x - 240) <= 2 && d.net.y > 200 && d.net.y < 232, `the boat sits at the bottom middle of the fight screen (${d.net.x}, ${d.net.y})`);
  check(d.boat.inLake, 'and the boat is still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The small-fish test from the menu, in both versions, for the fish that teaches holds
// and the one that teaches triplets.
for (const small of ['mini']) {
  for (const species of ['pumpkinseed', 'perch', 'bluegill']) {
    const p = await open(b, `?scene=pondsmall&seed=4&species=${species}&bot=loop`);
    const seen = new Set();
    let d = await state(p);
    for (let i = 0; i < 150 && d.caught < 2; i++) {
      await sleep(200);
      d = await state(p);
      seen.add(d.mode);
    }
    check(seen.has('mini'), `small fish: the ${species} gets its little fight`);
    check(d.caught >= 2 && d.last.landed && d.last.species === species, `small fish: the bot lands the ${species}, and then another`);
    check(d.view === 0 && !seen.has('card') && !seen.has('fight'), 'with no camera move and no card');
    check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
    await p.close();
  }
}
{
  const p = await open(b, '?scene=pondsmall&seed=4&bot=fightIdle&lure=fly');
  await sleep(11000);
  const d = await state(p);
  check(d.caught === 0 && d.last && d.last.landed === false, 'small fish: doing nothing loses it');
  await p.close();
}

// 1.5 The fight on its own: a clock bot lands a monster, an idle one loses it.
for (const [bot, want] of [['fightPerfect', true], ['fightIdle', false]]) {
  const p = await open(b, `?scene=pondfight&seed=5&species=bogwump&bot=${bot}`);
  const { d } = await untilCard(p, 60);
  check(d.mode === 'card' && d.card.landed === want, want ? `clock bot lands the Bogwump (accuracy ${d.card?.accuracy}%)` : 'idle bot loses the Bogwump');
  if (want) check(d.card.accuracy >= 90, 'and plays it cleanly');
  check(d.boat.inLake, 'the boat is still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
await b.close();
