# Progress log

## For Cameron (GATE 1 again: the third pass is ready to play)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. **H** shows the controls for the screen you are on,
**ESC** goes back to the menu, **M** mutes. Calibrate timing from the menu first.

**What changed since the build you played**
- *Tying is a sandbox and a simulation.* No steps. Drag things onto the hook, hold any
  loose end and circle to wind it, snip with the scissors, turn the vise, look around.
  The one rule is physical: thread is what holds things on.
- *Casting* is rod hand (click) and line hand (SPACE). It is quicker to get line out,
  the loop is a real unrolling loop, and clicking during the retrieve goes straight
  into the next back cast.
- *The fight* shows that hits are winning the fish: each one tugs it toward you, and a
  portrait of the fish fills in as you go.

**The bench, in one minute**
- Drag the **bobbin** onto the hook. That starts your thread there.
- **Hold the bobbin and circle the hook** to wrap. Wraps land where you are circling,
  so circle farther along the hook to move them. Inside the green ring is good tension.
  Let go and the bobbin hangs.
- **Drag a material** onto the hook. It is only resting there until you wrap thread
  over it (a blinking bracket shows where). Then it says TIED IN.
- Chenille, hackle and wire can be **wound**: hold their loose end and circle. Let it
  hang, wrap thread over the end to tie it off, then snip the extra. Snip before tying
  off and it unravels.
- **Scissors**: click them (or press X), then click whatever you want to cut.
- **Wheel or Q / E** turns the vise. **Right-drag** looks around. **F** flips a
  marabou you are carrying. **R** starts over. Pick a **color** on the left first.
- **FINISH** when you like it. Anything not tied on falls off.

**What to try, in order (about 15 minutes)**
1. Tie a Woolly Bugger with the RECIPE card open.
2. Tie something that is not a Woolly Bugger. Two tails. No body. All hackle. See what
   the bench calls it and how the three bars change.
3. Break the rule on purpose: lay marabou on and hit FINISH without thread over it.
   Wind chenille and snip it before tying it off.
4. Take a fly to the river. Click on the beat to cast, and try SPACE between clicks.
   After a retrieve, click on the beat to go straight into the next cast.
5. Hook the big shadow under the falls and watch the portrait in the top right.

**The question for this gate:** after 15 minutes, do you want another fish?

**Feel knobs that matter most** (all in `src/tuning.ts`, each with a one-line note)
- `tying.ringMin` / `ringMax` / `ringSnap` (0.5 / 0.9 / 1.35): the tension ring.
- `tying.hang`, `tying.swing`, `tying.damp`: how the bobbin hangs and swings.
- `tying.follow`: how fast the ring settles on where you are circling.
- In `src/tying/model.ts`: `STRANDS` (how thick each material is, so how many wraps a
  body takes) and `BIND_TURNS` (1.5: turns of thread that tie something on).
- `cast.gainPerfect` / `gainGood` (56 / 40 px) and `haulPerfect` / `haulGood` (26 / 16).
- `cast.loopTime` (0.86): how much of a beat the loop takes to unroll.
- `music.bpm` (110), `timing.perfect` / `good` (40 / 85 ms).
- `fight.hold.tapMiss` (16), `fight.hitRadius` (13 px), `fight.approach` (0.85 s).

**Known rough spots**
- Still flat placeholder shapes and plain colors, on purpose (Step 1).
- Nobody has played this pass by hand. I drove it with real mouse and keyboard events
  from a script (turns are counted to within a few hundredths, casts land), but how the
  wrapping, the cast rhythm and the hit feedback FEEL is yours to judge. I also could
  not hear any of the sounds.
- Moving wraps along the hook: the bench reads where you are circling from the top and
  bottom of each circle. A very abrupt jump along the hook takes about half a circle
  to catch up.
- A plume can only lie along the hook, pointing back or forward (F flips it). It
  cannot be tied in at an angle yet.
- No undo. R starts the whole fly over.
- Thread only snaps if you pull it straight away from the hook, well outside the ring.
- Flies tied in the earlier builds still fish, but show as a default bugger in the box.
- One species. The fish portrait mostly reveals size and color until there are more.
- SPEC.md does not describe this pass (see QUESTIONS.md, item 1).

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
