# Pond Monsters: plan

Rules for ticking boxes are in CLAUDE.md. Work on the first unticked task. Stop at every GATE.

## Step 1: playable graybox (solid colors)

- [x] 1.1 The lake and the boat. A solid-color 3D lake with a shore, rocks, pads and a
      dock. A boat with the angler standing in the middle, seen from behind. W/S/A/D
      drives it with some weight. It cannot leave the water or pass through rocks.
      Done when: unit tests cover speeding up, coasting to a stop, turning, staying in
      the lake and bouncing off rocks; a bot holding W moves the boat (browser test).
- [x] 1.2 Fish in the lake. Shadows that cruise their own patch of water in time with
      the music, notice a fly, follow it, and take it after on-beat strips. Ordinary
      fish near the dock, rare ones in their own corners.
      Done when: unit tests cover cruising, noticing, following, taking and bolting.
- [x] 1.3 The cast, from the boat. Aim at the water with the mouse, click on the beat,
      the line whips back and forth overhead and lays down. Haul with SPACE. Strip with
      SPACE. Click on the beat to set the hook.
      Done when: an on-beat bot lays a cast on its target and hooks a fish (browser test).
- [x] 1.4 The quick yank. An ordinary fish is landed with a few on-beat clicks, no
      camera change, and goes in the log.
      Done when: unit tests cover a clean yank and a thrown hook; the bot lands one
      (browser test).
- [x] 1.5 The swoop and the fight. A rare catch sends the camera overhead. The rhythm
      fight runs in screen space around the boat, the fish is a 3D creature under the
      notes, and the net is at the boat on a downbeat.
      Done when: a clock bot lands a monster and an idle bot loses it (browser test);
      generated fights stay on the screen, off the boat, and reachable (unit test).
- [x] 1.6 The fish drags the boat. Tugs on the beat, harder on jumps and misses, bow
      toward the fish, bumping off rocks and the shore.
      Done when: unit tests cover the tug and the bump; the boat ends a bot fight a
      good distance from where it started (browser test).
- [x] 1.7 Juice. The picture pumps on the beat, hits spray and shake, combos are called
      out, jumps are named tricks, the catch is a moment.
      Done when: frames from a bot fight show each of these (checked by eye).
- [x] 1.8 The log. Every species, caught or blank, with count and best length.
      Done when: a landed fish shows in the log after a reload (browser test).

**GATE 1. Stop.** Cameron plays for 15 minutes. The questions: is driving and casting
pleasant, is the fight exciting, and is being dragged around funny?

## Step 2 (outline only, do not start): the look
## Step 3 (outline only): more lake, more monsters, real music
