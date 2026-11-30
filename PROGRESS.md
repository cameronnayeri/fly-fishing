# Progress log

## For Cameron (GATE 1 again: the fourth Pond Monsters build is ready to play)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. **H** shows the controls, **ESC** goes back to the menu,
**M** mutes. If you have not calibrated on this computer, do "Calibrate timing" first.

**What changed since the build you played**
- **Ordinary fish each have their own rhythm.** Bluegill is four on the floor, perch has
  a double in the middle, pumpkinseed gallops. The dots slide in to the fish from the
  right; click as each one gets there. Every heave skips the fish across the water at
  you. A big one of its kind fights for a second bar.
- **No card for ordinary fish.** A banner at the top, the fish goes back over the side
  by itself, and you are already fishing again. It calls out a clean catch and how
  many you have landed in a row.
- **Rare fights are longer and have three rounds.** ROUND 2 and FINAL ROUND: each time
  the creature is bigger, pulls harder, jumps higher, the picture pumps harder, the
  water turns, and the patterns get busier. On the last note it is launched and comes
  down on the boat exactly one beat later.
- **Two boosts. B switches between them while you drive.**
  - **PULSE:** hold W, tap SHIFT on every beat. Each tap is its own surge that fades
    before the next one, so you feel every one. The chain never tops out, and every
    fourth tap in a row is a NITRO that lifts the boat out of the water.
  - **SLING:** hold W, hold SHIFT to wind up (the pips fill, one per beat), let go on a
    beat to launch. Longer wind-up, bigger launch. Start winding again straight away
    and the launches build a streak.

**The loop**
- **W / S** throttle and reverse, **A / D** steer, **SHIFT** boosts (two kinds, **B** switches). The boat has weight.
- Fish are the dark shadows. Bigger shadow, bigger fish. Bubbles mean a monster.
- Ease off, aim the mouse at the water near a shadow, and **CLICK on the beat**. Keep
  clicking every beat: back, forward, back, forward. The mark on the water tells you
  how many more. SPACE between clicks is a haul (optional, more line).
- Fly is down: **SPACE on the beat** strips it. A fish that is interested shows a
  little bar. Off the beat scares it.
- A ring closes on the fly: **CLICK on that beat** to set the hook.
- Ordinary fish: click its rhythm as the dots reach it, and it is in the boat.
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
- `juice.amount` (2): how exaggerated everything is. 1 is the first build.
- `boat.boostMode` ('pulse' or 'sling'): which boost you start with.
- PULSE: `boat.boostKick` (85, each surge), `boat.pulseCoast` (1.25, how fast a surge
  fades; lower is smoother), `boat.nitroEvery` (4), `boat.nitro` (1.8).
- SLING: `boat.slingBase` (60) plus `boat.slingPer` (80) per beat wound, `boat.slingMax`
  (4 beats), `boat.slingCoast` (0.75).
- `boat.boostSpeed` (470): the fastest either can make the boat go. `boat.hop` (150).
- `quick.bigAt` (0.7): how big a fish has to be for a second bar. The rhythms
  themselves are `yank` in `src/data/pond.ts`.
- Fight lengths are `beats` in the same file (24 for the bass up to 56 for Lanternjaw).
- `pond.maxLine` (165): the longest cast.
- `pond.swingSpeed` (430): how far the fish may jump between notes. Lower is gentler.
  `pond.swingMin` (95), `pond.noteScale` (1.6, how big the notes are).
- The voices are in `src/data/pond.ts` (wave, octave, how long it rings, harmony).
- `camera.castBack` / `castUp` (70 / 34): how far the camera backs off while you cast.
- `boat.surge` (0.45): how much the throttle pulses with the beat. 0 is steady.
- `camera.back` / `up` / `ahead` (150 / 112 / 150): the view while driving.
- `camera.fightHeight` (392) and `fightBack` (60): the overhead view. `fightBack` 0 is
  a true bird's eye. `camera.fightAhead` (80) is what puts the boat at the bottom.
- `camera.swoopBeats` (1.25): how long the move overhead takes.
- `camera.pump` (0.045): how hard the picture punches in on each beat of a fight.
- `tow.tug` (230): how hard the fish yanks the boat on each note. `tow.jump` (380) is
  the yank on a jump, `tow.run` (70) each half beat of a hold, `tow.miss` (110) the
  extra when you miss. `tow.damp` (3.6) is how soon the boat stops after each one.
- `camera.kick` (9): how far each tug shoves the overhead camera.
- `quick.beats` (3): clicks to land an ordinary fish.
- `pond.showScale`: how much bigger than life a hooked creature is drawn.
- `fight.startDelayBeats` (2), `take.beatsAfter` (2), `cast.*`: same as before.
- `LAKE_R` in `src/data/lake.ts` (2600) is how big the lake is. What lives where is in
  the same file. The creatures are `src/data/pond.ts`.

**Known rough spots**
- Solid colors and simple shapes, on purpose. No effort has gone into the look.
- Nobody has played this by hand. Bots drove, cast, yanked and fought, and I looked at
  still frames. How the boat handles, how the cast reads from behind, and whether the
  tow is funny or annoying are yours to judge. I could not hear any of the sounds. New
  and unheard this pass: the six creature voices (the biggest guess in this build), a
  thump and rush on each boost tap, and a kick drum each time the fish lands a swing.
- On a long cast the back cast runs off the bottom of the screen and past the camera.
  The part that would pass right by the lens is not drawn.
- The lake has a shore, a long way off. It is not truly endless. Its rocks and far-off
  fish are a fixed scatter, the same every time.
- Aiming is by mouse on a slanted view of the water, so far-off spots are fiddly. The
  mark stops at the longest cast.
- In the fight the creature is under the notes, not on top of them. They are drawn big
  so you can still see them.
- The swings assume you can cross half the screen in a beat. If that is too fast,
  `pond.swingSpeed` brings the notes closer together.
- Every hold turns the view half a circle. A creature with a lot of holds (the
  sturgeon) spins you a lot. It could be limited to one or two per fight.
- At twice the splash, a hold leaves a lot of rings on the water. `juice.amount` is the
  one dial if it is too much.
- Missed notes are silent, so a bad fight sounds thin. That is the idea, but it may
  feel like the sound is broken rather than like a missed note.
- A long fight near the shore can swing the fish over dry land. It still plays, but
  it looks wrong. Fights started in open water do not get there.
- The three rounds change how the fight looks and pulls, and make later phrases
  busier. They do not add a new thing to do. If the rounds should each have their own
  move, that is the next step (see QUESTIONS).
- Whether PULSE or SLING is the better boost is exactly what I cannot judge without
  hands on it. Both are complete; the loser is one file to delete.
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
- **The boost** is a chain (`src/lake/boost.ts`): a tap on the beat is a gear, the next
  beat another, a skipped beat one gear down, a tap off the beat back to none.
- **Swings.** In a fight every on-the-beat note is placed across the boat's line from
  the last one and never more than 150 px out, so the next can always get back across
  in a beat. Notes squeezed onto the half beat stay where they are (a stutter).
  Nothing but the net comes below a line 50 px above the boat.
- **The turn.** The overhead camera's facing is a function of the fight beat: each
  hold adds half a turn, eased over the hold. The fish is placed in the world from
  its place on the screen, so it sweeps round the boat and the bow follows it.
- **Voices** (`src/lake/voice.ts`). A hit at screen x on beat b plays the chord tone of
  that bar (A minor, F, C, G) picked by x, plus a second tone a set number of chord
  steps away (the creature's harmony). A hit that is a hair early is scheduled for
  the exact beat.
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
- 2026-11-30 Cameron's notes on the second build: twice as exaggerated; boost as a
  rhythm game; casts half as long; the fight as big jerks left, right and forward, a
  huge swing that turns the boat when it comes round; effects on the swings; each rare
  fish adds an instrument and harmony so the player plays its melody.
- 2026-11-30 Third pass (PLAN 3.1 to 3.6). `npm run verify` green: typecheck, 102 unit
  tests, single-file build, 6 browser tests.
- 2026-11-30 Cameron's notes on the third build: ordinary fish more engaging without
  spectacle; rare fights more interesting, over the top and longer; boost should stay
  satisfying repeated, with two options to toggle.
- 2026-11-30 Fourth pass (PLAN 4.1 to 4.3). `npm run verify` green: typecheck, 105 unit
  tests, single-file build, 6 browser tests.

