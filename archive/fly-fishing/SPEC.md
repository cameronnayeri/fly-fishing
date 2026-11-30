# SPEC: fly fishing game (working title: Fly Game)

A fresh start. The earlier project (github.com/cameronnayeri/fishing-game) is reference
only. Its look, its variable sim and its feature sprawl are the three things this
project exists to avoid.

## 1. The game in one paragraph

You tie a fly at a bench, take it to a river, cast it in rhythm, and when a fish takes
it you fight the fish in an osu-style pattern battle set to the music. Three parts, one
loop. Nothing else exists until that loop is fun.

## 2. The loop

Tie a fly -> pick it from the fly box -> cast -> drift -> set the hook -> fight ->
catch goes in the log -> a new recipe unlocks -> tie again.

## 3. Part one: the tying studio

Reference feel: Cooking Mama and other hands-on craft games. Tactile, a bit silly,
satisfying to get right.

- View: a hook clamped in a vise, seen from the side. A few tools (bobbin with thread,
  scissors, hackle pliers) and a small drawer of materials.
- Each fly is a recipe: a short run of physical steps done with the mouse.
- The physics are faked for feel, not simulated for accuracy. The thread is a rope chain
  from the bobbin to the hook. Wraps are recorded as turns around the shank at the
  position where the player circled. Feathers and fibers splay as they are wrapped.
- Core gesture: circle the mouse around the hook to wrap. Moving sideways while circling
  moves the wraps along the shank.
- The game grades each fly 0 to 100 on proportions (for example tail length equal to
  shank length), evenness of wraps, and neatness (not crowding the hook eye, a clean
  trim). The grade is shown as a short stamp on a card, never as a wall of numbers.
- Recipes first. After the player has finished a few recipes, a free tying mode unlocks
  with the same tools and no steps. (Free tying is Step 3, not the graybox.)

### First recipe (graybox): Woolly Bugger
The classic first fly. Five steps:
1. Start the thread: wrap from behind the eye back to the bend.
2. Tail: pick marabou, drag it to the bend, set its length, wrap three turns to tie it in.
3. Body: wrap chenille forward in touching turns.
4. Hackle: wrap the feather forward in evenly spaced turns.
5. Finish: a short circular whip-finish gesture, then snip the thread with the scissors.

## 4. Part two: the river

One river, one fixed view. Layout from Cameron's sketch: a waterfall at top center
dropping into a pool, the river running from the pool down toward the lower right, the
near bank in the lower left where the angler stands, a few rocks in the water, bushes
and rocks on the far bank, sun top left.

- Fish show as shadows holding in spots: behind rocks and in the pool under the falls.
- The player does not walk. The angler stands on the near bank.

### Rhythm cast (first version, expect it to change)
Real fly casting is a back and forth rhythm, which is why it is on the beat.
- The mouse cursor marks where the fly should land. A ring on the water shows how far
  the current line reaches.
- Press the cast key on each beat. Strokes alternate back, forward, back, forward.
  Each cleanly timed back and forward pair adds line, so the ring grows.
- When the ring reaches the target, press the deliver key on a forward beat to drop the fly.
- Timing quality sets how close to the cursor the fly lands and how softly. A badly
  timed delivery slaps down and spooks nearby fish for a while. Missed strokes lose line.

### Drift and hookset
- The fly drifts with the current along flow paths.
- A fish takes the fly if the fly passes inside its take radius, the fish is not
  spooked, and the fly's family is one that fish cares about.
- The take has a clear visual and audio cue. The player sets the hook with one hit on
  the next beat. Too early or too late and the fish is gone for a while.

## 5. Part three: the fight

Reference: osu. The fight happens in the same river view, over the water.

- The fish darts between points in the water. Notes appear along its path, each on a beat
  of the music, with a shrinking approach ring.
- Note types:
  - Tap (a head shake): cursor on the note, hit on the beat.
  - Run (the fish bolts): hold and follow the fish along a path for some beats.
  - Jump (the fish leaps): let go of everything for one beat. Real anglers drop the
    rod tip when a fish jumps, so the right move is to do nothing, on time.
- Hook hold is the health bar. Misses drain it, hits restore a little. At zero the fish
  throws the hook and escapes. The player keeps the fly and casts again.
- Finish the pattern and the fish is landed.
- Difficulty: bigger fish have longer patterns, harder species have denser ones, harder
  areas have faster music.
- Patterns are generated, not charted by hand. The generator builds a pattern on the
  track's beat grid from four-beat phrases drawn from the species' move set, seeded by
  species and size. It must keep notes inside the water area and keep the travel
  distance between notes reachable at the track's tempo.
- Keys follow osu habits: move with the mouse, hit with Z, X or mouse buttons.

## 6. How the parts connect

- Fly family decides which fish care about it:
  - Dry fly: floats. Fish rise to it.
  - Nymph: sinks. Fish take it below the surface.
  - Streamer: imitates a small fish. Big fish chase it.
- The fly's grade widens the timing windows in the fight (up to a cap in tuning.ts).
- Flies are reusable, so a player who mostly wants the rhythm game is never forced back
  to the bench.

## 7. Content

Graybox (Step 1): one fly (Woolly Bugger, a streamer), one fish (brook trout) in three
sizes, one track.

Vertical slice (Step 3): three flies, one per family (Woolly Bugger, a nymph, and the
Adams dry fly), four fish, two tracks.

## 8. Look (applies from Step 2; the graybox only uses the resolution rule)

- One low internal resolution for the whole game, drawn to a render target and scaled up
  by whole numbers with hard pixels. Start at 480x270. No blur, no dithering.
- One shared palette for both modes.
- Tying studio: 3D, cel shaded. Flat color bands, an outline pass, colors snapped to the
  palette. Solid and graphic. Touchstones (a bit like all, not quite like any): Raccoin,
  Lethal League, Dead Cells, Risk of Rain 2.
- River and fight: pixel art 2.5D in the spirit of Octopath Traveler. A small 3D diorama
  with pixel textures and flat sprites, a fixed camera, and water, light and shadows
  done in shaders.
- UI and maps: flat tan and beige panels, chunky buttons, a compass-and-banner flavor,
  in a custom pixel font Cameron draws. Every UI element is drawn on the canvas.

## 9. Not looking AI-made (a goal of the game, binding from Step 2)

Final art is mostly made with PixelLab, so these rules carry the goal:
- A one-page style sheet comes before any generation: palette, one light direction, an
  outline rule, one pixel size on screen.
- Cameron approves 5 to 8 anchor assets first. Everything else is generated against
  them. An asset that drifts from the anchors is rejected and regenerated, never patched
  in code.
- Few assets, reused. Four fish, not thirty-five.
- Every shipped sprite is snapped to the palette and gets a short hand cleanup by
  Cameron (silhouette, eyes, stray pixels).
- No generated animation. Motion is keyed in code: bob, squash, rotating parts.
- Water, light, UI, type and the whole tying studio are code and shaders.
- No system or web fonts, no emoji, no icon libraries, no gradients or glow on UI, no
  mixed pixel sizes, no rotated or scaled sprites, no default HTML controls.
- No generated writing or music in the shipped game.

## 10. Audio and timing

- The Web Audio clock (`AudioContext.currentTime`) is the master clock for casting and
  fighting. Beats are computed from it, never counted from frames.
- A latency calibration screen exists from day one: the player taps along to a click,
  the game stores an offset in milliseconds, and every judgment uses it.
- A track is an audio file plus a small data file: BPM, the time of the first beat, and
  length in bars. Tracks have a steady tempo.
- The graybox ships with a synthesized drum loop made in code at a fixed BPM, so the
  game is playable with no audio files. Cameron can drop in a real track and its data file.
- Music source for the shipped game is undecided. Licensed placeholder tracks are fine
  until the fight is fun.

## 11. Controls

Mouse and keyboard only. Tying is all mouse. Casting: mouse to aim, one key to stroke,
one key to deliver. Fight: mouse to aim, Z, X or mouse buttons to hit.

## 12. Tech

- Browser first. Vite, TypeScript, three.js. One renderer serves both modes.
- A single-file build Cameron can open by double-clicking, with no install.
- Progress (fly box, catch log, unlocks, latency offset) saves in the browser.
- From the old repo you may copy only: `scripts/import_art.py` (palette snapping, for
  Step 2), `src/art/font.ts` (placeholder pixel font until Cameron draws one), the shape
  of `scripts/verify.mjs`, and the PixelLab notes in `PROGRESS.md`. Nothing else.

## 13. Out (binding until Cameron says otherwise)

Walking around. A shop or money. Weather, seasons, time of day. Missions or quests.
More than one river. More than four fish. A bite or fish-behavior simulation with many
variables. Procedural level generation. Other anglers or NPCs. Mobile or touch.
Controller support. Multiplayer.

## 14. Open questions for Cameron

- Do flies wear out after some number of fish, as a gentle reason to tie again?
- Where does the real music come from?
- The game's name.
