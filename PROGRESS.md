# Progress log

## For Cameron (GATE 1: Step 1 is ready to play)

**How to play:** open `play/fly-game.html` in Chrome (double-click works, no install).
Click once so the sound starts. Press **H** on any screen for its controls. **ESC** goes
back to the menu, **M** mutes.

**Do this first:** Calibrate timing (menu). Tap along to 16 clicks. It measures how late
your setup plays sound and corrects every judgment for it. Headphones help.

**What to try, in order (about 15 minutes):**
1. *Tie a fly.* Five steps with a prompt at the top and a yellow ghost of the target.
   Circle the hook with the mouse to wrap (over, under, over). Move sideways while you
   circle to walk the wraps along. Pick materials from the drawer. Finish by snipping
   close to the head. You get a stamp (Messy, Fishable, Tidy, Clean, Sharp) and a grade.
2. *Fly box.* Your fly is there. ENTER takes it to the river.
3. *Cast.* Aim with the mouse. Press SPACE on every beat: back, forward, back, forward.
   Each clean pair grows the dashed reach ring. When the ring is yellow (it reaches your
   aim), press F or click on a forward beat to deliver. Off the beat it slaps and spooks
   fish.
4. *Drift.* Cast a little upstream of a dark fish shadow so the current carries the fly
   over it.
5. *Hookset.* When a fish takes, a yellow ring shrinks onto the fly. Hit on that beat.
6. *Fight.* Mouse onto each circle and hit Z, X or click as the outer ring closes, on the
   beat. Purple runs: hold and keep the cursor on the fish. Orange "LET GO": release
   everything for that beat. Don't let HOOK HOLD reach zero.
7. *Catch log* (menu) lists what you landed.

Shortcuts: menu "Test: fight only" and "Test: cast only" skip straight to one part.
Links work too: `fly-game.html?scene=fight&size=small` (or medium, large).

**The question for this gate:** after 15 minutes, do you want another fish?

**Feel knobs that matter most** (all in `src/tuning.ts`, each with a one-line note):
- `music.bpm` (100): the tempo of everything.
- `timing.perfect` / `timing.good` (45 / 100 ms): how strict the beat is.
- `fight.approach` (1.0 s): how early notes appear. Bigger is easier to read.
- `fight.hold.tapMiss` (20): how much one miss costs. Five misses in a row lose a fish.
- `fight.hitRadius` (14 px): how close the cursor must be to a note.
- `cast.gainPerfect` / `cast.gainGood` (34 / 20 px): how fast false casting builds line.
- `take.radius` (18 px): how close the drift must pass a fish.
- `tying.chenilleWidth`, `tying.hackleSpacing`: what "touching" and "even" mean.

**Known rough spots:**
- Everything is placeholder flat shapes and plain colors, on purpose (Step 1).
- The music is a synthesized drum loop. A real track can be dropped in (see
  `public/music/README.md`), but only when the game is served with `npm run dev`; the
  double-click file always uses the drum loop.
- Nothing here has been played by a person yet. Timing windows, cast speed, fight
  density and wrap feel were tuned by tests and bots, not by hands.
- Only brook trout, and only the Woolly Bugger (a streamer). Fly families do not change
  anything yet because there is only one.
- Fish in the far side arm are rare: all three holding spots are in the main river.
- The fight's fish is a beige oval. Thread in the studio is a simple rope.
- Questions I answered for myself are in `QUESTIONS.md`.

## Blocked

Nothing.

## Log

- 2026-11-30 Project started from CLAUDE.md, SPEC.md, PLAN.md (written in the planning
  session from Cameron's notes).
- 2026-11-30 Step 0 and all of Step 1 built in one session (S0.1-S1.18), stopped at GATE 1.
  `npm run verify` green: typecheck, 41 unit tests, single-file build, 5 browser tests
  (pixel grid + scene links, fight bot wins / idle bot loses, on-beat vs off-beat cast,
  cast-to-landed loop, tie -> fly box -> river -> catch -> saved).
  - Deviation: the whole step was committed together rather than one commit per task,
    because the scenes depend on each other and were built and tested as one loop.
  - Dependency note: `@types/three` was added next to three.js. It is only type
    information for TypeScript (three.js ships without it), not new code.
  - Wrap gesture counts crossings over and under the shank instead of measuring angles,
    so speed and mouse sample rate can't skip or double a turn. It only counts near the
    hook, so reaching to the drawer is not a wrap (found by the tying bot).
  - The 3D river is built from the screen-space layout in `src/data/river.ts` (traced
    from Cameron's sketch) by projecting each screen point down onto the ground, so
    the 2D gameplay layer and the 3D view always line up.
