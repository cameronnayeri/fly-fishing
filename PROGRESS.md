# Progress log

## For Cameron (GATE 1 again: the second pass is ready to play)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. **H** shows the controls for the screen you are on,
**ESC** goes back to the menu, **M** mutes.

**Do this first:** Calibrate timing (menu). Tap along to 16 clicks. Headphones help.
The fight is stricter now, so this matters more than it did.

**What changed since the build you played**
- *Tying* is rebuilt. A whole fly is 16 circles of the mouse. You hold the button and
  circle the hook inside a ring: in the ring is tight, too close is slack, too far and
  the thread snaps. Each step is a different small move, and a sloppy fly looks sloppy.
- *The river* fills about two thirds of the screen. The cast is one button and you can
  see the line. After it lands you work the fly: strip on the beat and fish follow it.
- *The fight* is harder (faster music, eighth notes, tighter timing) and has an arc:
  you work the fish in toward the net.

**What to try, in order (about 15 minutes)**
1. *Tie a fly.* Follow the prompt at the top. Try one carefully and one badly on
   purpose (circle too close to the hook), and pull too far once to snap the thread.
2. *Cast.* Aim at the water near a fish shadow. The target says how many taps it needs.
   Tap SPACE or click as the ring by the angler closes, on every beat, until the line
   lays down. Then try tapping off the beat to see it collapse.
3. *Work the fly.* Land it within a couple of fish lengths of a shadow, not on its
   head. Tap on the beat to strip. The fish turns and trails; keep stripping on the beat
   and it closes in. Strip off the beat and it bolts.
4. *Hookset.* The fish charges and a ring closes on the fly, between beats. Hit then.
5. *Fight.* Mouse onto each circle, hit Z, X or click as its ring closes. HOLD notes:
   hold and stay on the fish. LET GO: release for that beat. The last note is the NET.
6. Try for the big shadow in the pool under the falls. It takes more strips and a much
   longer, busier fight.

Shortcuts: menu "Test: fight only" and "Test: river only". Links work too:
`fly-game.html?scene=fight&size=small` (or `medium`, `large`).

**The question for this gate:** after 15 minutes, do you want another fish?

**Feel knobs that matter most** (all in `src/tuning.ts`, each with a one-line note)
- `music.bpm` (110): the tempo of everything.
- `timing.perfect` / `timing.good` (40 / 85 ms): how strict the beat is.
- `fight.approach` (0.85 s): how early notes appear. Bigger is easier to read.
- `fight.hold.tapMiss` (16): what one miss costs out of 100.
- `fight.hitRadius` (13 px): how close the cursor must be to a note.
- `cast.gainPerfect` / `cast.gainGood` (40 / 28 px): line let out per stroke.
- `fishAI.gainPerfect` (0.42): interest per perfect strip. 1.0 is a strike.
- `fishAI.vision`: how close the fly must land to be noticed.
- `take.beatsAfter` (1.5): when the strike lands after the strip that triggered it.
- `tying.ringMin` / `ringMax` / `ringSnap` (0.5 / 0.9 / 1.35): the tension ring.
- `tying.turns`: circles per step.
- `tying.whipTime` (2.6 s): the clock on the whip finish.

**Known rough spots**
- Still flat placeholder shapes and plain colors, on purpose (Step 1).
- Nobody has played this pass by hand. The numbers above were set by reasoning and by
  bots, not by feel. Expect the fight difficulty, the ring size and the strip rhythm to
  need a round of tuning from your notes.
- The music is a synthesized loop (drums, bass and a quiet pluck). I could not listen
  to it or to any of the sounds. If something is harsh, tell me which moment.
- A real track still only loads through `npm run dev` (see `public/music/README.md`).
- One species, one fly. Fly family does nothing yet because there is only a streamer.
- SPEC.md does not describe this pass yet (see QUESTIONS.md, item 1).

## Second pass design (overrides SPEC.md sections 3 to 5 where they differ)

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
