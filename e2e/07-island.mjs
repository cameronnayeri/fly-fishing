// The island, Crescent Mountain (eleventh pass): drive from the start, climb a waterfall,
// ride the summit ramp to the Sky Island and the frog geyser onto the mountain, boost
// both ways, and change the world size and boat speed.
import { readFileSync } from 'node:fs';
import { check, launch, open, sleep } from './lib.mjs';

const world = JSON.parse(readFileSync('src/data/island/world.json', 'utf8'));
const STEP = 40;
const mark = (pred) => world.marks.find(pred);
const deg = (dx, dy) => Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

const b = await launch();
const state = (p) => p.evaluate(() => window.__game.island.debug());
/** Holds W until `done(state)` or the time runs out; returns the last state and the highest it got. */
async function driveUntil(p, done, secs) {
  await p.keyboard.down('KeyW');
  let d = await state(p);
  let top = d.height;
  for (let i = 0; i < secs * 4 && !done(d); i++) {
    await sleep(250);
    d = await state(p);
    top = Math.max(top, d.height);
  }
  await p.keyboard.up('KeyW');
  return { d, top };
}

{
  const p = await open(b, '?scene=island&fx=0&scale=1&boatspeed=1');
  const a = await state(p);
  check(a.onWater && a.area === 'TURQUOISE COVE', `the boat starts on the water in Turquoise Cove (${a.area})`);
  // (the test browser draws this world slowly, so the game runs at about half speed here)
  await p.keyboard.down('KeyW');
  await sleep(5000);
  await p.keyboard.up('KeyW');
  const z = await state(p);
  check(Math.hypot(z.x - a.x, z.y - a.y) > 150, `holding W drives it (${Math.round(Math.hypot(z.x - a.x, z.y - a.y))} units)`);
  check(z.onWater, 'and it is still on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Climbing: drive into the first waterfall of the canyon and ride up it.
{
  const m = mark((k) => k.type === 'climb' && k.text === 'first canyon falls');
  const p = await open(b, `?scene=island&fx=0&scale=1&boatspeed=1&at=${Math.floor(m.x)},${Math.floor(m.y)}&face=${deg(m.dx, m.dy)}`);
  const a = await state(p);
  check(Math.round(a.height / STEP) === m.from, `at the foot of the canyon falls (height ${Math.round(a.height / STEP)})`);
  const { d } = await driveUntil(p, (s) => s.height >= m.to * STEP - 1, 14);
  check(d.height >= m.to * STEP - 1, `driving into the waterfall climbs it (height ${Math.round(d.height / STEP)})`);
  await sleep(1500);
  const z = await state(p);
  check(z.onWater && z.height >= m.to * STEP - 1, 'and it stays up top, on the water');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The summit ramp throws the boat onto the Sky Island.
{
  const r = mark((k) => k.type === 'ramp');
  const sx = Math.floor(r.x - r.dx * 4), sy = Math.floor(r.y - r.dy * 4);
  const p = await open(b, `?scene=island&fx=0&scale=1&boatspeed=1&at=${sx},${sy}&face=${deg(r.dx, r.dy)}`);
  const a = await state(p);
  check(a.area === 'THE MOUNTAIN' && a.height > 4000, `on the summit lake (height ${Math.round(a.height)})`);
  const { d, top } = await driveUntil(p, (s) => s.flights > 0 && !s.flying, 20);
  check(d.flights === 1, 'driving off the ramp is a launch');
  check(top > 6000, `it flies high over the bay (${Math.round(top)} up)`);
  await sleep(1000);
  const z = await state(p);
  check(z.area === 'SKY ISLAND' && z.onWater && z.height > 5000, `and lands in the lake on the Sky Island (${z.area}, ${Math.round(z.height)} up)`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The frog geyser throws the boat up onto the mountain's shoulder.
{
  const g = mark((k) => k.type === 'geyser');
  const p = await open(b, `?scene=island&fx=0&scale=1&boatspeed=1&at=${Math.floor(g.x)},${Math.floor(g.y) - 5}&face=90`);
  const a = await state(p);
  check(a.area === 'FROG SWAMP', `in the swamp, by the geyser (${a.area})`);
  const { d } = await driveUntil(p, (s) => s.flights > 0 && !s.flying, 20);
  await sleep(800);
  const z = await state(p);
  check(d.flights === 1 && z.area === 'THE MOUNTAIN' && z.onWater && z.height > 2500, `the geyser lands it in the Shoulder Tarn, up the mountain (${z.area}, ${Math.round(z.height)} up)`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The boost from the lake, both kinds, played by a bot on the beat.
{
  const p = await open(b, '?scene=island&fx=0&scale=1&boatspeed=1&bot=boost&boost=triple');
  let top = 0;
  let triples = 0;
  let paceTop = 0;
  for (let i = 0; i < 100 && triples < 4; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.speed);
    paceTop = Math.max(paceTop, d.paceNow);
    triples = Math.max(triples, d.triples);
  }
  check(triples === 4, `TRIPLE on the island: tap, tap, boost, rest builds the streak to its cap (x${triples})`);
  check(top > 300, `and the boat goes more than twice as fast (top speed ${Math.round(top)})`);
  check(paceTop > 1.4, `and the boat speed setting climbs with the boost (x1 to x${paceTop.toFixed(2)})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}
{
  const p = await open(b, '?scene=island&fx=0&scale=1&boatspeed=1&bot=boost&boost=sling');
  let top = 0;
  let streak = 0;
  for (let i = 0; i < 70 && streak < 3; i++) {
    await sleep(150);
    const d = await state(p);
    top = Math.max(top, d.speed);
    streak = Math.max(streak, d.streak);
  }
  check(streak >= 3, `SLING on the island: wind up, let go on the beat, back to back (x${streak})`);
  check(top > 300, `and it launches the boat (top speed ${Math.round(top)})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The dials and the area keys.
{
  const p = await open(b, '?scene=island&fx=0&scale=1&boatspeed=1');
  // The same drive from the start at x1 and then at x3, in the same page, so how fast the
  // test browser happens to draw cancels out.
  const drive = async () => {
    const a = await state(p);
    await p.keyboard.down('KeyW');
    await sleep(3000);
    await p.keyboard.up('KeyW');
    const z2 = await state(p);
    return { d: Math.hypot(z2.x - a.x, z2.y - a.y), z: z2 };
  };
  const one = await drive();
  await p.keyboard.press('KeyR'); // back to the start, standing still
  await sleep(300);
  for (let k = 0; k < 4; k++) { // x1 to x1.5, x2, x2.5, x3
    await p.keyboard.press('Period');
    await sleep(150);
  }
  const s = await state(p);
  check(s.pace === 3, `. four times makes the boat x3 (x${s.pace})`);
  const three = await drive();
  const z = three.z;
  check(three.d > one.d * 2 && z.onWater, `it covers far more water than at x1 (${Math.round(three.d)} units against ${Math.round(one.d)}) and stays on it`);
  await p.keyboard.press('Minus');
  await sleep(200);
  const w = await state(p);
  check(w.scale === 0.7 && Math.hypot(w.x - z.x, w.y - z.y) < 250 && w.onWater, // (it is still coasting a little)
    `- makes the world smaller around the boat, which stays put (x${w.scale})`);
  await p.keyboard.press('Digit5');
  await sleep(400);
  const t = await state(p);
  check(t.area === 'VALLEY TOWN' && t.onWater, `5 jumps to Valley Town (${t.area})`);
  const style = await p.evaluate(() => window.__game.music.style);
  check(style === 'town', `and the music changes to Valley Town's (${style})`);
  await sleep(3000); // the tempo changes at the next bar line
  const bpm = await p.evaluate(() => window.__game.music.timing.bpm);
  check(Math.round(bpm) === 118, `and to its tempo (${Math.round(bpm)} beats a minute)`);
  await p.keyboard.press('Digit8');
  await sleep(400);
  const u = await state(p);
  check(u.area === 'SKY ISLAND' && u.onWater, `8 jumps to the Sky Island (${u.area})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// The effects (G): shadows, sky, moving water and glow. They only change the look.
// (The other tests here run with them off, since the test browser draws slowly.)
{
  const p = await open(b, '?scene=island');
  await sleep(1500);
  const on = await p.evaluate(() => window.__game.island.debug());
  check(on.fx === true, 'effects are on to start');
  check(on.scale === 2 && on.pace === 1.5, `and the world starts at x2 with the boat at x1.5 (x${on.scale}, x${on.pace})`);
  await p.keyboard.press('KeyG');
  await sleep(300);
  const off = await p.evaluate(() => window.__game.island.debug());
  check(off.fx === false && off.onWater, 'G turns them off');
  await p.keyboard.press('KeyG');
  await sleep(300);
  check((await p.evaluate(() => window.__game.island.debug())).fx === true, 'and G turns them back on');
  const px = on.pixel;
  await p.keyboard.press('KeyP');
  await sleep(300);
  const bigger = await p.evaluate(() => window.__game.island.debug());
  check(bigger.pixel !== px, `P changes the pixel size (x${px} to x${bigger.pixel})`);
  check(p.errors.length === 0, `no errors with effects on ${p.errors.join(' | ')}`);
  await p.close();
}

// Camera controls: Q / E swing round the boat, dragging with the right button swings and tips it,
// the wheel zooms, C puts it back.
{
  const p = await open(b, '?scene=island&fx=0&scale=1&boatspeed=1');
  const cam = () => p.evaluate(() => window.__game.island.debug());
  await p.keyboard.down('KeyE');
  await sleep(600);
  await p.keyboard.up('KeyE');
  const a = await cam();
  check(a.camYaw > 0.2, `E swings the camera round (${a.camYaw.toFixed(2)})`);
  await p.mouse.move(700, 400);
  await p.mouse.down({ button: 'right' }); // (the left button casts)
  await p.mouse.move(500, 520, { steps: 8 });
  await sleep(200);
  await p.mouse.up({ button: 'right' });
  const d = await cam();
  check(d.camYaw > a.camYaw + 0.2 && d.camTilt > 0.1, `dragging the mouse swings and tips it (${d.camYaw.toFixed(2)}, ${d.camTilt.toFixed(2)})`);
  await p.mouse.wheel(0, 300);
  await sleep(300);
  const z = await cam();
  check(z.camZoom > 1.3, `the wheel pulls it further out (x${z.camZoom.toFixed(2)})`);
  await p.keyboard.press('KeyC');
  await sleep(200);
  const c = await cam();
  check(c.camYaw === 0 && c.camTilt === 0 && c.camZoom === 1 && c.onWater, 'C puts it back behind the boat');
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Fishing on the island: the lake's whole catch, from cast to card, by the fishing bot.
{
  const p = await open(b, '?scene=island&fx=0&scale=1&boatspeed=1&near=-1&species=bass&bot=loop&seed=4');
  const L = () => p.evaluate(() => window.__game.islandFish.debug());
  const a = await L();
  check(a.spots > 150 && a.mode !== undefined, `the island has fishing spots all over it (${a.spots})`);
  const modes = new Set();
  let d = a;
  for (let i = 0; i < 200 && d.mode !== 'card'; i++) {
    await sleep(250);
    d = await L();
    modes.add(d.mode);
  }
  check(modes.has('fight'), `a cast on the island hooks the bass and fights it (${[...modes].join(', ')})`);
  check(d.card && d.card.landed && d.card.species === 'bass', `and lands it (${JSON.stringify(d.card)})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Day and night on the island, with the night shift of fish.
{
  const p = await open(b, '?scene=island&fx=0&time=night');
  await sleep(1500);
  const d = await p.evaluate(() => window.__game.islandFish.debug());
  check(d.night === true && d.part === 'night', `the island has night (${d.part})`);
  const night = new Set(d.fish.filter((f) => f.state !== 'gone').map((f) => f.species));
  check(night.has('bullhead') || night.has('lanternjaw'), `and night fish come out (${[...night].join(', ')})`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

// Omar mode: much faster, nightcore.
{
  const p = await open(b, '?scene=island&fx=0&omar=1');
  await sleep(4000); // the tempo changes at the next bar line
  const m = await p.evaluate(() => ({ style: window.__game.music.style, bpm: window.__game.music.timing.bpm }));
  check(m.style === 'omar' && m.bpm >= 160, `Omar mode plays the nightcore track, fast (${m.style}, ${Math.round(m.bpm)} beats a minute)`);
  check(p.errors.length === 0, `no errors ${p.errors.join(' | ')}`);
  await p.close();
}

await b.close();
