# Progress log

## For Cameron (GATE 1 again: the second Pond Monsters build is ready to play)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. **H** shows the controls, **ESC** goes back to the menu,
**M** mutes. If you have not calibrated on this computer, do "Calibrate timing" first.

**What changed since the build you played**
- **Boost:** hold **SHIFT** with W down. More than twice as fast for about three
  seconds, then the tank (bottom left) refills. Rooster tail, wider view, bow up.
- **The lake is over ten times bigger**, with rocks and fish scattered all over it and
  stranger things the farther you go from the dock.
- **The catch no longer sits on your boat.** It goes back over the side with a splash
  when you close its card.
- **The back cast goes all the way back behind the rod** and whips forward, and the
  camera backs off a little while you cast so you can see it.
- **The motor is louder.**
- **In the fight the boat sits at the bottom middle** and the fish has the rest of the
  screen.
- **The fish drags you once per note,** the way it is about to go (toward the next
  note, or along the track for a hold), and the boat stops between tugs.
- **Splashes everywhere:** real droplets and rings on the water for the wake, the fly,
  strips, hooksets, hits, jumps (up and down), tugs and bumps.

**The loop**
- **W / S** throttle and reverse, **A / D** steer, **SHIFT** boost. The boat has weight.
- Fish are the dark shadows. Bigger shadow, bigger fish. Bubbles mean a monster.
- Ease off, aim the mouse at the water near a shadow, and **CLICK on the beat**. Keep
  clicking every beat: back, forward, back, forward. The mark on the water tells you
  how many more. SPACE between clicks is a haul (optional, more line).
- Fly is down: **SPACE on the beat** strips it. A fish that is interested shows a
  little bar. Off the beat scares it.
- A ring closes on the fly: **CLICK on that beat** to set the hook.
- Ordinary fish: CLICK on the next three beats and it is in the boat.
- Rare fish and monsters: the camera goes overhead and it is the rhythm fight you know.
  The fish tows the boat while you play. Miss too much and it is gone.
- W or S while the fly is out reels in and drives off.

**Where things live**
- Around the dock (where you start): bluegill, perch, pumpkinseed, and one **bass**
  straight ahead of the dock to learn the fight on.
- A little farther out: more bass, the odd pike.
- North west, in the lily pads (a boost or two away): the **Bogwump**.
- North east, in the rock garden: pike, and **Snaggletusk**.
- Due north past the middle: a sturgeon, and beyond it **Lanternjaw** (look for the light).
- Everywhere else: scattered fish. Past the middle of the lake the scatter includes
  pike, sturgeon and the odd monster. Bubbles always mean a monster.

**What to try, in order (about 15 minutes)**
1. Drive a lap. Does the boat feel good? Too fast, too slow, too slidey?
2. Catch two or three small fish by the dock. Is the cast satisfying from behind? Is
   the three-click yank fun or a chore?
3. Hook the bass ahead of the dock. Watch the swoop. Is the fight readable from
   overhead with the creature under the notes?
4. Go and find a monster. Is being dragged around funny? Too much, too little?
5. "Test: fight a monster" on the menu skips straight to a Bogwump.

**Feel knobs** (all in `src/tuning.ts`, each with a one-line note)
- `boat.accel` (170), `boat.maxSpeed` (130), `boat.drag` (1.1), `boat.turn` (1.7).
- `boat.boostSpeed` (300), `boat.boostSeconds` (2.8), `boat.boostRefill` (3.2).
- `camera.castBack` / `castUp` (70 / 34): how far the camera backs off while you cast.
- `boat.surge` (0.45): how much the throttle pulses with the beat. 0 is steady.
- `camera.back` / `up` / `ahead` (150 / 112 / 150): the view while driving.
- `camera.fightHeight` (392) and `fightBack` (60): the overhead view. `fightBack` 0 is
  a true bird's eye. `camera.fightAhead` (80) is what puts the boat at the bottom.
- `camera.swoopBeats` (1.25): how long the move overhead takes.
- `camera.pump` (0.045): how hard the picture punches in on each beat of a fight.
- `tow.tug` (125): how hard the fish yanks the boat on each note. `tow.jump` (210) is
  the yank on a jump, `tow.run` (42) each half beat of a hold, `tow.miss` (70) the
  extra when you miss. `tow.damp` (3.2) is how soon the boat stops after each one.
- `quick.beats` (3): clicks to land an ordinary fish.
- `pond.showScale`: how much bigger than life a hooked creature is drawn.
- `fight.startDelayBeats` (2), `take.beatsAfter` (2), `cast.*`: same as before.
- `LAKE_R` in `src/data/lake.ts` (2600) is how big the lake is. What lives where is in
  the same file. The creatures are `src/data/pond.ts`.

**Known rough spots**
- Solid colors and simple shapes, on purpose. No effort has gone into the look.
- Nobody has played this by hand. Bots drove, cast, yanked and fought, and I looked at
  still frames. How the boat handles, how the cast reads from behind, and whether the
  tow is funny or annoying are yours to judge. I could not hear any of the sounds. The
  motor is about two and a half times louder than it was, and there is one new sound, a
  short rush when the boost kicks in. Both are guesses.
- On a long cast the back cast runs off the bottom of the screen and past the camera.
  The part that would pass right by the lens is not drawn.
- The lake has a shore, a long way off. It is not truly endless. Its rocks and far-off
  fish are a fixed scatter, the same every time.
- Aiming is by mouse on a slanted view of the water, so far-off spots are fiddly. The
  mark stops at the longest cast.
- In the fight the creature is under the notes, not on top of them. They are drawn big
  so you can still see them.
- The tow is now a lurch per note. A fight moves you less far than before (about 700
  units for a pike, was about 1,200). `tow.tug` turns it up.
- A fish hooked behind the boat is brought round in front of it as the camera goes up,
  because on the fight screen the fish is always above the boat.
- The music is still the placeholder loop.
- The tying bench and the river are shelved, not deleted. They still open with
  `?scene=tying` and `?scene=cast` on the end of the address, and their tests still run.

## Design notes for this build

- **One world unit is about one screen pixel in the overhead view.** That let the
  cast, fish and fight numbers from the river carry straight over.
- **The fight is played in screen space.** Notes are at fixed places on the screen
  around the boat. The 3D creature is put wherever in the world sits under the fish's
  place on the screen. The boat moves through the world and the camera follows it, so
  the lake slides past underneath while the notes hold still. This is why being towed
  cannot make a note unfair.
- **The tow.** On each note the boat is given one shove in the direction the fish goes
  next (toward the next note; along the track for a hold; straight away from the boat
  if the next note is in the same place). Harder on a jump, a little extra toward the
  fish on a miss. It stops between shoves, the bow swings to the fish, and it bounces
  off rocks and the shore.
- **Splashes are things in the world** (a pool of droplets and rings in
  `src/lake/world.ts`), not drawings on the screen, so they stay put on the water
  while the camera and the boat move.
- **The boost** is a tank: it empties in a few seconds and must be a quarter full
  again before it will fire.
- **The swoop** keeps the direction the camera was facing and only rises and tips
  down, so nothing spins. It is finished before the first note.
- **Ordinary fish skip all of that.** Hookset, three beats, in the boat.
- **Creatures are built from a few numbers** (length, girth, three colors, a list of
  extras like tusks, stalk eyes or a lantern). Adding one is a few lines in
  `src/data/pond.ts`.
- **The catch log has its own save** (`pondmonsters.save.v1`). The timing offset still
  comes from the old save, so calibration carries over.

## Blocked

Nothing.

## Log

- 2026-11-30 Cameron's new direction: a pure fishing and rhythm fusion, less real and
  more absurd. Third person on a boat you drive, fly casting kept, bird's eye osu fight
  where the fish drags the boat, tricks, "Pond Monsters". Tying shelved. Answers to my
  questions: same repo with a new spec; ordinary fish plus rare real fish plus invented
  monsters; quick yank for small fish; chunky low-res 3D; solid colors only for now.
- 2026-11-30 Archived the fly fishing SPEC, PLAN, PROGRESS and QUESTIONS in
  `archive/fly-fishing/`. Wrote the Pond Monsters SPEC and PLAN.
- 2026-11-30 Step 1 (PLAN 1.1 to 1.8). New: `src/lake/` (boat, lake fish, quick yank,
  creatures, 3D world, the scene), `src/data/lake.ts`, `src/data/pond.ts`, the monster
  log. Reused unchanged: the beat clock, the cast, the fight judge. The fight generator
  gained two options (a custom shape, and a circle to keep notes out of).
  `npm run verify` green: typecheck, 92 unit tests, single-file build, 6 browser tests.
- 2026-11-30 Cameron's notes on the first Pond Monsters build: boost with splashes, a
  bigger lake, the catch stuck on the boat (bug), back cast all the way behind the rod,
  motor louder, boat at the bottom middle in the fight, tugs per note toward the next
  note, more splashes.
- 2026-11-30 Second pass (PLAN 2.1 to 2.7). `npm run verify` green: typecheck, 95 unit
  tests, single-file build, 6 browser tests.
