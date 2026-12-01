# Progress log

## For Cameron (GATE 1 again: the island is ready to drive)

**Next up (not started): a new island.** After driving this one, Cameron asked for a
smaller, much more vertical island with a color theme per area, and picked a layout
called Crescent Mountain. Everything the next session needs is in
`docs/island-v2/BRIEF.md`. Read it before planning anything.

**How to try it:** open `play/fly-game.html`, pick **The island** on the menu (or open
the file with `?scene=island` on the end).

**What is new**
- **Your map is a world.** The whole painted island, 512 by 512 squares, as solid-colour
  land with snow up high, trees in the forests and fog in the distance. No fish yet.
- **Drive anywhere there is water.** Sea, lakes, rivers, shallows, lily pads, ice and
  caves. Land and docks are solid: you bump off them.
- **Waterfalls work both ways for now.** Drive at one to ride up it, drive off one to
  drop down. The Great Falls take you from Pine Lake up into the High Country.
- **World size: - and =.** Makes the whole world smaller or bigger around the boat,
  from x0.25 to x2. Smaller feels like a bigger, faster boat. It shows top right and is
  remembered. You can also open at a size with `&scale=0.5`.
- **The boost works here, both kinds,** just like on the lake: hold W and play SHIFT on
  the beat; **B** switches triple and sling. The music plays on the island now. **R**
  goes back to the start. The corner map shows where you are; the place name is top left.
- **Boat speed: , and .** Makes the boat cover less or more water, x0.5 to x4, without
  changing the boost. Shown top right and remembered.
- **The way in:** from the start, head north up the harbor into the river; it climbs a
  waterfall into Middle Lake. (The first island build had the harbor boardwalk across
  the river mouth by mistake; fixed.)
- Open anywhere with `?scene=island&at=244,112` (a square on the map, x then y).

**What to try (about 10 minutes)**
1. Drive out of the harbor and up the river into Middle Lake. Try - and = until the
   size feels right. Which size?
2. Head north up the lake chain and climb the Great Falls into the High Country.
3. Go round the coast by sea. Does it feel like a place? What is missing first?

Sounds: the lake's motor and boost sounds. Nothing new to hear.

## Before that (GATE 1 again: day and night)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. **H** shows the controls, **ESC** goes back to the menu,
**M** mutes. If you have not calibrated on this computer, do "Calibrate timing" first.

**What changed since the build you played**
- **A day goes by.** Dawn, day, dusk and night, about four minutes for the whole round,
  counted in bars of the music (so slow-mo slows the clock too). The sky, water, land
  and light change; at night there are stars and a moon. The clock is top right.
  **T** skips to the next part of the day. The time carries on where you left it.
- **Night fishing.** Your boat has a lantern. At night fish shadows fade into the dark
  water beyond its light, so you fish close, or go after what gives itself away
  (Lanternjaw's light, monster bubbles).
- **Night fish.** Lanternjaw only comes out at night now (its spot in the far north, and
  far out in the scatter). A new small fish, the **Bullhead**, only comes out after dark,
  near the dock. It teaches letting go: its little fight always ends in a jump. The fish
  change shift at dusk and dawn. The log marks night fish "(after dark)".

**What to try (about 10 minutes)**
1. Fish the dock in the day, press T twice to get to night, and fish it again.
2. At night, go north and look for Lanternjaw's light.
3. Leave it running through a whole day. Is four minutes right?

**The loop**
- **W / S** throttle and reverse, **A / D** steer, **SHIFT** boosts (two kinds, **B** switches). The boat has weight.
- Fish are the dark shadows. Bigger shadow, bigger fish. Bubbles mean a monster.
- Ease off, aim the mouse at the water near a shadow, and **CLICK on the beat**. Keep
  clicking every beat: back, forward, back, forward. The mark on the water tells you
  how many more. SPACE between clicks is a haul (optional, more line).
- Fly is down: **SPACE on the beat** strips it. A fish that is interested shows a
  little bar. Off the beat scares it.
- A ring closes on the fly: **CLICK on that beat** to set the hook.
- Ordinary fish: a little fight of its own (same rules as the big ones), and it is in the boat.
- **Ramps**: hit one fast to jump. **W S A D on a beat** in the air for tricks.
- **1 2 3 4**: pick a lure. Each one helps in the fight a different way.
- **T**: skip to the next part of the day.
- Rare fish and monsters: the camera goes overhead and it is the rhythm fight you know.
  The fish tows the boat while you play. Miss too much and it is gone.
- W or S while the fly is out reels in and drives off.

**Where things live**
- Around the dock (where you start): bluegill, perch, pumpkinseed, and one **bass**
  straight ahead of the dock to learn the fight on.
- A little farther out: more bass, the odd pike.
- North west, in the lily pads (a boost or two away): the **Bogwump**.
- North east, in the rock garden: pike, and **Snaggletusk**.
- Due north past the middle: a sturgeon, and beyond it **Lanternjaw**, at night only (look for the light).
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
- `boat.boostMode` ('triple' or 'sling'): which boost you start with.
- TRIPLE: `boat.tripleHop` (45 and 75, the two hops), `boat.tripleBoost` (210, the
  boost), `boat.tripleGrow` (0.15, how much bigger each triple in a row is),
  `boat.tripleCap` (4), `boat.tripleCoast` (0.6, how fast speed fades between boosts).
- `quick.miniBeats` (8): how long a small fish's fight is. `quick.miniSpeed` (300): how
  far apart its notes are. What each fish teaches is `mini` in `src/data/pond.ts`.
- `jump.minSpeed` (90) and `jump.perBeat` (100): how fast you need to be for each beat
  in the air. `jump.maxBeats` (4). `jump.gravity` (500): higher is a flatter jump.
- `jump.landKick` (45 per clean trick), `jump.chainBonus` (0.25), `jump.wipeout` (0.3).
- Where the ramps and the lagoon are: `RAMPS` and `LAGOON` in `src/data/lake.ts`.
- `lure.toughHook` (0.5), `lure.bigCircles` (1.45), `lure.tightSwings` (0.55),
  `lure.slowmo` (0.75): how much each lure helps. The lures are `src/data/lures.ts`.
- `day.bars` (112): how long a whole day is, in bars. `day.start` (0.3): where the very
  first day starts. `day.nightFrom` / `day.nightTo` (0.8 / 0.2) and `day.fade` (0.05):
  when night falls and lifts, and how long dusk and dawn last. `day.lampRadius` (130).
- The colors of each part of the day are `DAY`, `GLOW` and `NIGHT` in
  `src/lake/world.ts`. What turns up at night is the `night` pool of each spot in
  `src/data/lake.ts`.
- `quick.startBeats` (3): beats from the hook to the first note of a small fish.
- `pond.recastExtra` (110) and `pond.maxLineFar` (340): how much farther a recast goes.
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
- The lantern's light is a hard-edged disc on the water (solid colors, no glow yet). It
  also shows in the overhead fight view, as a pale circle round the boat.
- The music does not change at night.
- The time is saved when you leave the lake. Use T, or `?time=day` on the address, to
  get back to the daytime quickly.
- The Jig changes the actual tempo of the drum loop. With a real music file (only when
  the game is served, not the double-click build), it would play the file slower,
  which also lowers its pitch, like a tape slowing down.
- A new sound plays when slow-mo kicks in (one quiet falling note). Unheard.
- The Popper's big circles can overlap when two notes are close (stutters).
- There is no downside to any lure. Picking one is about which help you want.
- A four-beat jump on a full boost goes very high and the camera climbs with it. It is
  meant to be silly; `jump.gravity` flattens it.
- Spins (A and D) only turn the boat round; they do not change the way it is flying.
- You cannot steer in the air.
- Trick notes and the landing chord reuse the boost's pluck. Unheard, as before.
- Too much speed into the lagoon flies over the whole thing and out the far side.
- In the small fish's fight the notes sit in a band of water in front of the boat. Seen from
  behind, that band is wide and shallow, so its swings are mostly side to side.
- The MINI fight shows the same HOOK bar as a boss. That is deliberate (it is what it
  is teaching), but it is one more thing on screen for a bluegill.
- Only three ordinary fish exist, so only taps, triplets and holds are taught, plus
  the jump on big ones. Swings across the boat are in every miniature fight.
- The triple's notes and chord are unheard guesses (a soft pluck per tap). They follow
  the music's chord, so they should not clash, but the octave and volume may be off.
- The streak tops out at four and stays there while you keep the rhythm. Nothing
  special happens at four yet beyond "MAX BOOST".
- The triple can start on any beat. If it should only work on beats two, three and
  four of the bar, that is a small change.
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

- 2026-11-30, tenth pass: the island. Cameron drew the world in the Map Painter artifact
  (Claude drafted it to his notes). The map is copied into src/data/island/ (rows of
  terrain letters and heights, plus marks). New scene `island`: the map as a chunked
  height-field mesh with per-square colours, instanced trees, fog; the boat uses the
  lake's driveBoat with the island's own shoreline (driveBoat now takes a collide
  function). Waterfalls are climbable for now. World-size dial (- / =) added mid-pass at
  his request: the boat lives in "boat space" and the landscape group is scaled. Fixed a
  negative first time step after slow loads. The pond lagoon jump browser check failed
  twice in a row under load during one verify, then passed in isolation and in two full
  reruns; it looks frame-rate sensitive under a busy machine, worth watching.
- 2026-11-30, 10.5: the lake's boost on the island (Cameron: "needs the boost mechanics
  from the main game"). Ported the press handling from lake-scene; spray is 2D bursts
  for now. SHIFT's plain speed-up and its tuning number removed. Island bot for tests.
  Also fixed: the lake's jumps moved on frame time but landed on the music clock, so a slow
  frame shortened them; the flight now moves on the audio clock. The pond lagoon check
  failing was its setup, not load: from 120 back the boat left the ramp at about 183, a
  one-beat hop whose length depended on where the beat fell (the earlier negative first
  frame had been shifting that by luck). It now starts 60 back and takes off at about 215,
  inside the 200-280 the lagoon is built for. The island bot presses with the beat's exact
  time even on a late frame, since the island draws slowly in the test browser.
- 2026-11-30, 10.7-10.8: the harbor boardwalk blocked the river to Middle Lake (my draft's
  mistake; the only way in was round by sea and up the canyon). Fixed in the map, the
  painter's draft and its saved map; a reachability unit test now guards the route.
  Boat speed setting (, and .) stretches each driving step, so the boost is unchanged.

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
- 2026-11-30 Cameron's notes on the fourth build: small-fish game starts too soon; boss
  fish are great; pulse boost should be a triple jump with chord notes and a capped
  streak; a recast from the water should reach farther.
- 2026-11-30 Fifth pass (PLAN 5.1 to 5.3). `npm run verify` green: typecheck, 108 unit
  tests, single-file build, 6 browser tests.
- 2026-11-30 Cameron's notes on the fifth build: small-fish combat still not there; it
  should teach the big-fight mechanics without the spectacle; two solutions; a menu
  button for a random small fish. Plus a list of future mechanics (parked).
- 2026-11-30 Sixth pass (PLAN 6.1 to 6.3). `npm run verify` green: typecheck, 110 unit
  tests, single-file build, 6 browser tests.
- 2026-11-30 Cameron chose the mini fight for small fish, then asked to start on the
  parked mechanics: jumps and tricks first, lures and day/night after, one per gate.
  Switched the session to Opus 5.5.
- 2026-11-30 Seventh pass (PLAN 7.1 to 7.4): lane removed; ramps, jumps that land on the
  beat, tricks, chains, wipeouts; the lagoon and the Kickflipper. `npm run verify` green:
  typecheck, 113 unit tests, single-file build, 6 browser tests.
- 2026-11-30 Cameron: continue, to lures. All four from the start; lures help in the
  fight (bigger circles, closer circles, slow-mo) and do not change what bites.
- 2026-11-30 Eighth pass (PLAN 8.1 to 8.3): four lures (Fly tough hook, Popper big
  circles, Spinner tight swings, Jig slow-mo with a real tempo change), and the net
  must be hit to land a fish. `npm run verify` green: typecheck, 119 unit tests,
  single-file build, 6 browser tests.
- 2026-11-30 Cameron: day and night next, no design given. Picked: about four minutes a
  day counted in bars, a lantern you fish by at night, Lanternjaw night-only, a new
  night small fish (Bullhead) that teaches letting go, T to skip ahead.
- 2026-11-30 Ninth pass (PLAN 9.1 to 9.3). `npm run verify` green: typecheck, 123 unit
  tests, single-file build, 6 browser tests.

