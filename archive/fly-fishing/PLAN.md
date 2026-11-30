# PLAN

Work on the first unticked task. Tick a box only when `npm run verify` passes and the
"Done when" line is met. Stop at every GATE.

Step 1 is ugly on purpose. Flat shapes, plain colors, the placeholder font. Its only job
is to find out whether the three parts are fun together. Do not polish visuals in Step 1.

## Step 0: setup

- [x] 0.1 Scaffold. Vite + TypeScript + three.js. Dev dependencies: typescript, vite,
      vitest, vite-plugin-singlefile, playwright. No others.
      Done when: `npm run dev` shows a blank scene and `npm run build` writes a single
      file at `play/fly-game.html` that opens from disk.
- [x] 0.2 Low-res render target. Everything draws at 480x270 and is scaled up by whole
      numbers with nearest-neighbour filtering, letterboxed.
      Done when: a screenshot test confirms every drawn pixel is the same whole-number size.
- [x] 0.3 Scene switching and direct links: `?scene=tying`, `?scene=cast`, `?scene=fight`,
      `?scene=calibrate`. A plain menu lists the scenes.
      Done when: each link opens its (empty) scene.
- [x] 0.4 `src/tuning.ts`, save module (browser storage), PROGRESS.md and QUESTIONS.md.
      Done when: a value saved in one session is read back in the next (unit test).
- [x] 0.5 Verify pipeline: `npm run verify` runs typecheck, unit tests, build, and the
      browser tests, and prints VERIFY PASSED or fails loudly.
      Done when: verify passes on the empty project.

## Step 1: graybox loop

### 1A. Beat clock and fight (first, because it is the newest and riskiest part)

- [x] 1.1 Beat clock on the Web Audio clock: current beat, time to next beat, nearest
      beat and offset for a given input time. Pure math, unit tested.
      Done when: tests cover tempo changes between tracks, the first-beat offset, and
      the stored latency offset.
- [x] 1.2 Synthesized drum loop made in code at the BPM in tuning.ts (start at 100), with
      a clear downbeat. Also load an audio file plus its data file if present in
      `public/music/`.
      Done when: the loop plays in time with the beat clock for five minutes without drift.
- [x] 1.3 Calibration scene: tap along to a click 16 times, show and store the average
      offset, allow a redo.
      Done when: the stored offset shifts every judgment (unit test).
- [x] 1.4 Judge: perfect, good and miss windows from tuning.ts, widened by fly grade up
      to the cap. Pure, unit tested.
- [x] 1.5 Pattern generator: builds a note list on the beat grid from four-beat phrases
      in a species move set, seeded by species and size. Brook trout: small 16 beats,
      medium 24, large 32. Mostly taps and short runs, one jump in medium and large.
      Done when: tests over 500 seeds show every note inside the water area, every gap
      between notes reachable at the tempo, and the same seed giving the same pattern.
- [x] 1.6 Fight scene: the fish (a simple shape) moves along its path, notes show with
      approach rings, taps, runs and jumps work, hook-hold bar drains and restores,
      escape at zero, landed at the end. Hit and miss each have a distinct sound and a
      small visual pop.
      Done when: a bot playing from the clock lands a large trout, and a bot that never
      presses anything loses it (browser tests).

### 1B. River, cast, drift, hookset

- [x] 1.7 River graybox in three.js with a fixed camera, laid out as SPEC section 4:
      falls, pool, river to the lower right, near bank, three rocks. Flat colored
      shapes. The water area and the flow paths are data.
      Done when: the scene matches the layout and the fight scene uses the same water area.
- [x] 1.8 Fish shadows holding in three spots, each with a take radius and a spooked timer.
- [x] 1.9 Rhythm cast as SPEC section 4: cursor target, reach ring, strokes on the beat,
      line gained per clean pair, line lost on a miss, deliver on a forward beat,
      landing scatter and softness from timing.
      Done when: a bot casting on the beat lands within the tight radius, a bot casting
      off the beat lands wide and spooks the nearest fish (browser tests).
- [x] 1.10 Drift along the flow paths, the take cue, the one-beat hookset, and the
      hand-off into the fight with that fish's size.
      Done when: a bot can go from cast to landed fish with no menu in between.

### 1C. Tying

- [x] 1.11 Studio graybox: a hook in a vise seen from the side, built from simple 3D
      shapes. The thread is a rope chain from the bobbin to the hook.
- [x] 1.12 The wrap gesture: circling the mouse around the hook lays a turn of thread on
      the shank where the cursor is, and moving sideways walks the wraps along. Each
      wrap gives a small sound and the thread visibly tightens.
      Done when: wrapping feels continuous at slow and fast circling, with no skipped or
      doubled turns (unit tests on the turn counter with recorded mouse paths).
- [x] 1.13 The five Woolly Bugger steps from SPEC section 3, one at a time, each with a
      one-line prompt and a ghost outline of the target.
- [x] 1.14 Grader: 0 to 100 from tail length, evenness of body turns, spacing of hackle
      turns, distance of the last wraps from the eye, and closeness of the trim. Pure,
      unit tested. Result card with a one-word stamp.
      Done when: a careful bot scores above 85 and a sloppy bot scores below 50.

### 1D. Joining the loop

- [x] 1.15 Fly box: tied flies with their grade, pick one to take to the river. Saved.
- [x] 1.16 Catch log: species, size, and how clean the fight was. Saved.
- [x] 1.17 Flow: menu -> studio -> fly box -> river -> fight -> catch card -> river.
      Done when: a browser test ties a fly, catches a fish with it and finds both in the
      saved data.
- [x] 1.18 A plain controls card on each scene (press H) and "For Cameron" notes in
      PROGRESS.md: what to try, which tuning numbers matter most, known rough spots.

**GATE 1 (first pass, 2026-11-30).** Cameron played it. Notes: tying is not fun, needs to
be clear and juicy with far fewer wraps; both halves of the fishing feel half baked; the
fight is a little easy; give the river more of the screen. Step 1 gets a second pass.

### 1E. Second pass (rebuild from Cameron's Gate 1 notes)

The design for this pass is written up in PROGRESS.md ("Second pass design"). Where it
differs from SPEC.md sections 3 to 5, the second pass design wins. SPEC.md itself has
not been edited (see QUESTIONS.md).

- [x] 2.1 Juice plumbing: particles, rings, floating words, screen shake in whole art
      pixels, big text for stamps, hit sounds that fit the music, a fuller drum loop.
      Done when: the pixel-grid test still passes with effects on screen.
- [x] 2.2 Tying rebuilt around tension. Three-quarter view so circling is a real orbit;
      hold to grip; ring = tight, inside = slack, outside = snap; material laid
      continuously; drag-and-match tail; shrinking ring for hackle; timed whip finish;
      snip; turning finale with a stamp.
      Done when: a whole fly is under 20 circles (unit test), the angle counter is exact
      from 6 to 120 mouse samples per turn and ignores jitter (unit tests), a careful
      bot scores above 85 and a sloppy bot below 50 (browser test), and a sloppy fly
      visibly looks worse than a careful one.
- [x] 2.3 River layout zoomed so water is about two thirds of the screen, with current
      streaks, falls foam and fish that face the current.
      Done when: every holding spot and every generated note is inside the water (tests).
- [x] 2.4 Cast rebuilt: one button, visible line loops, taps-needed shown at the target,
      lays down by itself, collapses after two bad strokes.
      Done when: an on-beat bot lands within the tight radius; an off-beat bot collapses
      the cast and spooks the nearest fish (browser test); mashing does not work (unit test).
- [x] 2.5 Working the fly: swing on a fixed line, strip on the beat, fish notice, trail
      closer with interest, bolt from off-beat strips, strike between beats.
      Done when: unit tests cover notice, follow closer, strike, spook and calm down, and
      a bot goes cast -> strip -> hookset -> fight -> landed with no menu (browser test).
- [x] 2.6 Fight rebuilt harder: eighth notes, half-beat run checks, two jumps for large
      fish, tighter windows, reel-in arc ending in a net note, combo.
      Done when: over 500 seeds per tempo every note is in the water and reachable and
      the last note is the net (unit test); a perfect bot lands every size; an idle bot,
      a late bot and a bot that aims wide all lose a large trout (unit + browser tests).

**GATE 1 (second pass, 2026-11-30).** Cameron played it. Notes: "not bad", but tying
should be a sandbox that can be done any way the player wants, and a real 3D sim instead
of a staged one; the fight needs more juice and clearer feedback that hits are getting
the fish (try a fish meter that reveals the fish); casting is satisfying but should be
snappier, like the real thing, so you can get into a flow.

### 1F. Third pass (from Cameron's second set of Gate 1 notes)

The design for this pass is in PROGRESS.md ("Third pass design"). It replaces the second
pass tying design entirely and adds to the river and fight. SPEC.md is still unedited.

- [x] 3.1 The fly as a simulation (`src/tying/model.ts`, pure). Strands wind around the
      shank from where their free end is, unwind when it comes back, land where the hand
      is, and build up on what is under them. Thread is what holds materials on;
      anything untied falls off or unravels. Scissors cut anywhere.
      Done when: unit tests cover winding both ways at 7 to 120 samples per turn,
      unwinding to nothing, build-up, locking under later wraps, running out, tie-in,
      tie-off, unravelling, trimming, and reading a finished fly.
- [x] 3.2 Sandbox bench. No steps. Drag materials on, hold any loose end and circle to
      wind it, snip, turn the vise (wheel, Q/E), look around (right-drag), four colors,
      four materials. One hint line that suggests and never requires. An optional
      recipe card.
      Done when: a bot ties a recognised Woolly Bugger through the same mouse path a
      player uses, and a bot that never uses thread ends with a bare hook (browser test).
- [x] 3.3 The fly is what you made. Movement, profile and build are read off the model;
      the bench names what it looks like; the fly box draws it from its own makeup;
      movement and profile change how fish respond.
      Done when: a neat bugger scores above 85 build and an untied one below 60 (unit
      test); the saved fly carries its look and stats (browser test).
- [x] 3.4 Cast, snappier. Rod hand on the mouse, line hand on SPACE. Faster line gain,
      a real unrolling loop, rod flex, a whip-crack per stroke, optional hauls between
      strokes, and a click during the retrieve goes straight into the next back cast.
      Done when: unit tests cover hauls and the sloppy start; a full-length cast is at
      most 6 strokes; the on-beat and off-beat bots still pass (browser test).
- [x] 3.5 Fight feedback. Every hit tugs the fish toward the rod, throws spray that
      way, flashes the line and the fish, rattles the reel and bumps the combo. A
      portrait fills in from the tail as the fish is won, and the fish in the water
      comes up from a dark shape into full color.
      Done when: the caught meter reaches 1 only on a clean fight (covered by the fight
      tests), and the fight bots still pass.

**GATE 1 (third pass, 2026-11-30).** Cameron played it. Notes: it is not clear when a
note has to be held; the fight should start sooner, on a parameter he can tune; the
hookset should not be off the beat; he likes the fly landing a part of a beat after the
cast; more should move to the tempo, like the fish and the current.

### 1G. Fourth pass (from Cameron's third set of Gate 1 notes)

The design for this pass is in PROGRESS.md ("Fourth pass design"). SPEC.md is still unedited.

- [x] 4.1 Hold notes that cannot be mistaken for taps. A thick track with pips on the
      half beats, an end cap, a HOLD tag, a fill behind the fish, a tone while it is
      held, and a red ring with a flashing HOLD! the moment it is not.
      Done when: a hold reads as a hold in a still frame before it starts, while it is
      held, and while it is dropped (checked in screenshots); the fight bots still pass.
- [x] 4.2 The fight starts sooner, on one number. `fight.startDelayBeats` is the beats
      from the hookset to the first note. The first note is where the fish was hooked.
      Done when: unit test for the first note; the loop bot still lands a fish.
- [x] 4.3 The hookset is on the beat and belongs to the rod hand. `take.beatsAfter` is a
      whole number of beats; a click (or Z, X) sets the hook; SPACE no longer does,
      unless `take.stripSets` is turned on.
      Done when: the loop bot hooks and lands a fish with the rod hand (browser test).
- [x] 4.4 The fly lands on the "and". `cast.shootBeats` (0.5) is how long after the last
      stroke it touches down, on the music's clock instead of a fixed time.
      Done when: the cast bots still land on target (browser test).
- [x] 4.5 The river moves to the tempo. The current, the fly's drift and the foam surge
      on each beat and ease between; fish kick on the beat and beat their tails in
      time; the angler nods. `water.pulse` sets how strong it is (0 = steady).
      Done when: unit tests show the pulse averages to 1 over a beat (things drift
      exactly as far as before) and a holding fish kicks but stays home.

**GATE 1 (fourth pass, 2026-11-30).** Cameron played it. Notes: the unclear part was
the hold and release (the LET GO note), not the drag; the drag now makes an unpleasant
noise; netting should be on the beat.

### 1H. Fifth pass (from Cameron's fourth set of Gate 1 notes)

- [x] 5.1 Hold and release as one move. The fish only jumps at the end of a hold track.
      The track ends in an orange LET GO cap with a closing ring; the button comes up
      as the fish leaves the water. `fight.releaseLate` is how late that may be.
      Done when: unit tests cover letting go early, on the beat, a hair late, and not
      at all; a generated jump is always the end of a run; the fight bots still pass.
- [x] 5.2 The drag is quiet again. The steady tone added in 4.1 is removed.
- [x] 5.3 The net is on the downbeat. Fights open with a pickup of 0 to 3 beats so
      their phrases sit on the music's bars, and the net lands on the first beat of
      the bar after the last one. The catch jingle plays in sixteenth notes.
      Done when: unit tests show the net on a bar line for every starting beat, and
      the net stays reachable (500 seeds at two tempos).

**GATE 1 again. Stop.** Cameron plays for 15 minutes. The question: does he want another
fish? His notes decide whether Step 1 gets another pass or Step 2 starts.

## Step 2: look lock (outline only, do not start, detailed after Gate 1)

- Style sheet: palette, light direction, outline rule, pixel size.
- Cel shader, outline pass and palette snap for the studio.
- River diorama with shader water and stepped light.
- UI kit and Cameron's pixel font.
- Anchor assets approved by Cameron, then PixelLab generation against them.
- One finished studio screen and one finished river screen.

**GATE 2.** Cameron shows it cold to three people and asks what it reminds them of.

## Step 3: vertical slice (outline only)

Three flies, four fish, two tracks, free tying unlock, a journal.

**GATE 3.**

## Step 4: decide what is next (outline only)

A second river with a faster tempo, real music, a desktop wrapper.
