# Progress log

## For Cameron (GATE 1 again: the fifth pass is ready to play)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. **H** shows the controls for the screen you are on,
**ESC** goes back to the menu, **M** mutes. Calibrate timing from the menu first.

**What changed since the build you played** (all river and fight; tying is untouched)
- *Hold and release is one move now.* The fish only jumps at the end of a hold track.
  That track ends in an orange LET GO cap with a ring closing on it: hold along the
  track, and let go as the fish leaves the water. Letting go a little early is fine;
  still holding when it is in the air costs you. There is no more LET GO note on its
  own with nothing to let go of.
- *Hold tracks* are a thick purple track with a HOLD tag. Press on the round start,
  keep the button down, and ride the fish to the far end. The track fills in behind
  you. Let go or fall off and the ring goes red and flashes HOLD!. The steady tone
  from the last build is gone.
- *The net is on the downbeat.* Fights are lined up with the music's bars now, so the
  last note lands on the "one" after three lead-in taps, and the catch jingle plays
  in time.
- *The fight starts sooner.* The first note comes 2 beats after the hookset, right where
  the fish took the fly. It is one number: `fight.startDelayBeats` in `src/tuning.ts`.
- *The hookset is on the beat.* The ring closes 2 beats after the strip that got the
  take, and you set the hook with a CLICK (the rod hand). SPACE no longer sets it.
- *The fly lands on the "and"* of the last stroke, timed off the music now instead of a
  fixed delay, so it stays an eighth note behind the cast at any tempo.
- *The river moves to the tempo.* The current runs in spurts on the beat, the fly
  drifts with it, the foam under the falls comes down in gouts, fish kick on the beat
  and beat their tails in time, and the angler nods along.

**What to try, in order (about 10 minutes)**
1. "Test: fight only" from the menu, a few times (it is a large fish, so two jumps).
   Is it clear when to hold and when to let go? Does the net feel like it lands?
2. Fish the river. Strip with SPACE on the beat until a fish takes, then CLICK when the
   ring closes. Does the hookset sit on the beat now? Is the gap before the first
   fight note right?
3. Stand and watch the water for a few bars. Too much pulse, too little, or right?
4. Cast a few times and listen for the plop on the "and".

**The question for this gate:** after 15 minutes, do you want another fish?

**Feel knobs for this pass** (all in `src/tuning.ts`, each with a one-line note)
- `fight.startDelayBeats` (2): whole beats from hookset to first note. 1 is almost
  instant, 4 is a full bar.
- `fight.releaseLate` (0.12 s): how long after the jump beat you may still be letting go.
- `take.beatsAfter` (2): beats from the strip that got the take to the hookset. Keep it
  a whole number to stay on the beat. 1 is a snap reaction, 3 or 4 is a long wind-up.
- `take.stripSets` (false): set true if you want SPACE to set the hook as well.
- `cast.shootBeats` (0.5): when the fly lands after the last stroke. 0.25 is a
  sixteenth, 0.5 an eighth, 1 the next beat.
- `water.pulse` (0.8): how much the current moves in spurts. 0 is steady flow.
  `water.pulseDecay` (0.18): how quickly each spurt dies away, in beats.
- `fishAI.kick` (3 px) and `fishAI.kickDecay` (0.3): how hard fish kick on the beat.

**Older knobs that still matter**
- `tying.ringMin` / `ringMax` / `ringSnap`, `tying.hang`, `tying.swing`, `tying.damp`,
  `tying.follow`; `STRANDS` and `BIND_TURNS` in `src/tying/model.ts`.
- `cast.gainPerfect` / `gainGood` (56 / 40 px), `haulPerfect` / `haulGood` (26 / 16),
  `cast.loopTime` (0.86).
- `music.bpm` (110), `timing.perfect` / `good` (40 / 85 ms).
- `fight.hold.tapMiss` (16), `fight.hitRadius` (13 px), `fight.approach` (0.85 s).

**Known rough spots**
- Still flat placeholder shapes and plain colors, on purpose (Step 1).
- Nobody has played this pass by hand. Bots played it and I looked at still frames of
  the holds, the jump, the hookset and the water. Whether the pulse of the current and
  the let-go FEEL good in motion is yours to judge. I could not hear any of the sounds.
- The current's pulse also moves the fly, so a swinging fly now steps downstream on
  each beat. It travels the same distance as before. If that makes the fly harder to
  read, `water.pulse` turns it down for everything at once.
- If you are still stripping with SPACE when the ring closes, the game says CLICK! and
  the fish is lost with "You kept stripping". That is the cost of moving the hookset
  to the rod hand; `take.stripSets` undoes it.
- The fish in the fight does not move to the pulse (it already moves to the notes).
- Because fights line up with the bars, a fight is up to 3 beats longer than before,
  depending on which beat you set the hook on.
- A plain hold (white end) does not ask you to let go at its end. Only the orange end does.
- Tying rough spots from the third pass still stand (no undo, plumes only lie along
  the hook, abrupt jumps along the hook take half a circle to catch up).
- SPEC.md does not describe this pass (see QUESTIONS.md, item 1).

## Fourth pass design (adds to the river and the fight; tying is unchanged)

### Fight
- A hold is a track, not a line: a thick dark band with a purple edge, white pips on
  the half beats (where the hold is checked), a white-ringed end cap, and a HOLD tag
  over its round start. A tap is a white disc with a number. They never share a shape.
- While a hold is running, a double ring around the fish is the thing to stay inside.
  Held and on the fish: purple ring, the ridden part of the track fills in. Button up
  or off the fish: everything goes red and HOLD! flashes on the half beat. (A steady
  tone was tried here in the fourth pass and removed in the fifth: unpleasant.)
- Fifth pass, the jump: a jump is always the end of a two-beat run, on beat 3 of its
  bar. The run's far end is an orange cap with an up arrow, a LET GO tag and a ring
  that closes on the beat. The run is not checked on its last half beat, so letting
  go up to half a beat early is clean; the button must be up by `fight.releaseLate`
  after the beat. The fish leaves the water on the beat and is back most of a beat later.
- Fifth pass, bars: the fight starts on whatever beat `startDelayBeats` gives, opens
  with a pickup of 0 to 3 beats to the next bar line, then plays whole bars. The last
  bar is taps on 1, 2, 3 and the net on the next downbeat.
- The first few fights show a one-line prompt whenever a hold is coming.
- The first note of every fight is at the spot where the fish was hooked, and comes
  `fight.startDelayBeats` after the hookset beat. The count-in number is gone.
- Fixed while testing this: about 1 fight in 9,000 could end with the net out of reach
  (a long run in the second to last bar could leave the fish's range). Runs now stay
  in range, and a far fish is hauled toward the net in the last bar. Checked on
  48,000 generated fights.

### River
- The take: the strike lands a whole number of beats after the strip that drew it, so
  the hookset is on the beat. Only the rod hand sets the hook.
- The delivery: the fly lands `cast.shootBeats` after the last stroke, on the audio
  clock.
- The pulse: one curve (`beatPulse` in `src/river/flow.ts`) peaks on each beat and
  eases off, and averages exactly 1 over a beat. The current streaks, the fly's drift
  and the foam all use it. Streaks stretch and brighten on the surge.
- Fish: a holding fish kicks upstream a few pixels on its beat and glides back (each
  fish is offset so they do not all move as one; the big ones kick every other beat).
  A following fish closes in bursts on the beat. Tails sweep once per beat, twice when
  excited.
- The angler nods one pixel on each beat.

## Third pass design (replaces the second pass tying design; adds to river and fight)

### Tying: a sandbox on a simulation
- The fly is a model (`src/tying/model.ts`), and the bench only draws it and lets you
  put your hands on it. There are no steps and no grading of steps.
- **Strands** (thread, chenille, hackle, wire) are fixed to the hook at one end. Where
  the free end is decides how much lies on the hook: carry it around the shank and it
  winds, bring it back and it unwinds. Each wrap lands where the hand is along the
  shank and sits on top of whatever is already there, so things build up. A strand
  cannot be unwound from under something wound over it. Materials run out.
- **Bundles** (marabou) lie along the shank where you put them.
- **Thread holds things on.** A material is part of the fly only when thread has been
  wrapped over it after it was laid (1.5 turns). A wound material cut before it is
  tied off unravels back to the last thread over it. Finishing drops whatever is loose.
- **Scissors** cut any free strand, and cut a plume anywhere along it. The side thread
  holds stays.
- Let go of a strand and its bobbin (or clip) swings down and hangs, which keeps the
  wraps on. Turning the vise with something hanging winds it, like a rotary vise.
- The bench is seen at an angle, so circling the hook is a real orbit. The camera can
  be moved and the vise turned to see and reach every side.
- The finished fly is read, not graded against a recipe: **movement** (tail, hackle),
  **profile** (body), **build** (tied in, tied off, trimmed, tight thread, finishing
  wraps). The bench says what it looks like (Woolly Bugger, Woolly Worm, Marabou
  Leech, Marabou Streamer, Soft Hackle, Chenille Worm, Something New, Bare Hook).
- On the water: movement sets how far away fish notice the fly, profile how quickly
  bigger fish commit, build how forgiving the timing is.

### River: the cast
- Rod hand is the mouse click, line hand is SPACE.
- Click on a beat to start (off the beat still starts, as a sloppy stroke), then on
  every beat. Line goes out faster than before: the longest cast is 6 strokes.
- SPACE halfway between two clicks is a haul: more line for that stroke. Optional.
- The line is drawn as an unrolling loop that snaps straight just before the beat,
  with a tick of light at its end. Clean strokes in a row make tighter loops.
- With the fly in the water, SPACE strips; a click picks up straight into the next
  back cast and keeps the line that is out.

### Fight: showing that hits win the fish
- A hit tugs the fish a few pixels toward the rod, throws spray that way, flashes the
  line and the fish, rattles the reel, and bumps the combo (called out every 5).
- A miss lets the fish surge away and wobbles the line.
- Top right, a portrait of the fish fills in from the tail as it is won, with a label
  that goes from "? ? ?" to its size to its name. The fish in the water rises from a
  dark shape to full color on the same meter.
- The catch card shows the same portrait, wiped in.

## Second pass design (river and fight still stand; its tying section is replaced above)

### Tying
- A hook in a rotary vise at a three-quarter angle against a light card, so circling
  the mouse around the hook is a real orbit around the shank.
- Fewer than 20 circles for a whole fly. A few wraps stand in for dozens.
- The player controls tension. Hold the mouse button to grip and circle inside a ring:
  inside is tight, too close is slack (loose wraps that show on the fly), too far and
  the thread snaps and undoes a turn.
- Material goes on continuously as the hand moves: a ratchet tick every eighth of a
  turn, a pop and a TIGHT or LOOSE call every turn, a verdict when the step ends.
- Woolly Bugger, five steps:
  1. Thread: 3 wraps.
  2. Tail: drag the marabou on, line its tip up with a ghost outline, let go. 2 wraps
     tie it in.
  3. Body: pick up the chenille, 4 wraps.
  4. Hackle: pick up the feather, 4 wraps while the ring shrinks as the feather runs out.
  5. Finish: 3 fast wraps against a short clock, then snip the thread close to the head.
- The vise turns the finished fly once and a one-word stamp comes down, with a bar per
  step. Grade 0 to 100.

### River
- Zoomed in so water is about two thirds of the screen. Same sketch: falls top center,
  side arm from the left, river out to the lower right, angler lower left.
- Moving streaks show the current. Fish hold facing into it; their size shows.
- One visual rule everywhere on the river: a closing ring means press now.
- Cast: aim with the mouse; the target shows the taps needed. One button. Tap on a beat
  to start, then on every beat (back, forward, ...). Each clean stroke lets out line.
  The cast lays down by itself on the first forward stroke with enough line. A perfect
  last stroke lands softly; a good one plops and spooks a fish it lands close to. A
  stroke off the beat or a skipped beat loses line; two in a row and the cast collapses
  in a heap that spooks everything near it.
- Working the fly: it drifts with the current on a line of fixed length, so it swings
  toward the angler's bank. Tap on the beat to strip it in. A fish that sees it turns
  and trails it; on-beat strips build interest and it trails closer; off-beat strips
  put it off and it bolts. Bigger fish take more strips. Right-click or F lifts the
  line to cast again and keeps the line that is out.
- Hookset: at full interest the fish charges. A ring closes on the fly and a rising
  sound lands with it, between beats. Hit as it closes.

### Fight
- Across the whole water. Notes on beats and half beats.
- Tap, HOLD (follow the fish; checked every half beat), LET GO (the jump), and a final
  NET note at the angler's feet.
- An arc: the fish is worked from where it was hooked in toward the net, shown by a
  reel bar under the hook-hold bar.
- Hits play notes that fit the music and climb with the combo.
- Small fish: quarter notes and a run, 16 beats. Medium: eighth-note pairs, longer
  runs, one jump, 24 beats. Large: triplets, gallops, back-to-back runs, two jumps,
  32 beats.

## Blocked

Nothing.

## Log

- 2026-11-30 Project started from CLAUDE.md, SPEC.md, PLAN.md.
- 2026-11-30 Step 0 and Step 1 first pass built (S0.1-S1.18), stopped at GATE 1.
- 2026-11-30 Cameron's Gate 1 notes: tying not fun or exciting, needs clarity and juice
  and far fewer wraps; fishing half baked in both aspects; fight a little easy; river
  should fill more of the screen. Free to start from scratch.
- 2026-11-30 Second pass (PLAN 2.1-2.6). Kept: beat clock, audio clock input, save,
  scene switching, render target, calibration, fly box, catch log. Rebuilt: tying scene
  and bench, river layout, cast, fish behavior, hookset, pattern generator, fight view.
  New: effects module (particles, shake), working the fly (swing and strip).
  `npm run verify` green: typecheck, 58 unit tests, single-file build, 5 browser tests.
  - SPEC.md not edited (standing rule). The new design is written above instead.
  - Wraps are now counted by adding up the angle around the shank, so material can go
    on continuously and unwinding works. The old crossing counter is gone.
  - Bots stamp each press with the time they meant, like a player with perfect timing,
    so the browser tests do not depend on the test machine's frame rate.
  - Fight notes are kept out of the bottom strip of the screen (beat dots live there).
- 2026-11-30 Cameron's second set of Gate 1 notes: tying should be a sandbox and a real
  3D sim; the fight needs more juice and clearer "you are getting the fish" feedback
  (try a fish meter); casting should be snappier, like the real thing.
- 2026-11-30 Third pass (PLAN 3.1-3.5). New: `tying/model.ts` (the fly as a simulation),
  sandbox bench and view, fly stats that reach the river, hauls, the unrolling loop,
  the fish portrait. Removed: the step-based tying scene, spinner and grader.
  `npm run verify` green: typecheck, 63 unit tests, single-file build, 5 browser tests.
  - Seen at an angle, sliding the hand along the hook and swinging it around the hook
    look the same on screen except at the top and bottom of each circle. The bench reads
    the middle of the player's circles at those two moments. Checked with real mouse
    events: 5 circles count as 5.04 turns, and a spiral ends where it was aimed.
  - The frame loop now survives an exception in one frame (it logs and carries on).
- 2026-11-30 Cameron's third set of Gate 1 notes: holds are unclear; start the fight
  sooner, on a parameter; hookset should be on the beat; he likes the fly landing a
  part of a beat after the cast; tie more to the tempo (fish, the current).
- 2026-11-30 Fourth pass (PLAN 4.1-4.5). Hold tracks and hold tone, `fight.startDelayBeats`
  measured from the hookset beat, on-beat rod-hand hookset, `cast.shootBeats`, the
  beat pulse for water, fly drift, foam, fish and angler. Generator fix: runs stay in
  the fish's range so the net is always reachable.
  `npm run verify` green: typecheck, 69 unit tests, single-file build, 5 browser tests.
- 2026-11-30 Cameron's fourth set of Gate 1 notes: the unclear part was hold and release,
  not the drag; the drag tone is unpleasant; netting should be on the beat.
- 2026-11-30 Fifth pass (PLAN 5.1-5.3). Jumps are the orange end of a hold track with a
  let-go window; the hold tone is removed; fights sit on the music's bars with a
  pickup and the net on the downbeat; catch jingle in sixteenths.
  `npm run verify` green: typecheck, 71 unit tests, single-file build, 5 browser tests.
