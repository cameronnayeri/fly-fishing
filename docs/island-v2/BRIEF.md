# Island v2 brief: Crescent Mountain

(Built in the eleventh pass, 2026-12-01: see PLAN.md and PROGRESS.md. This brief is kept
as the record of what was asked for.)

Handoff notes from the session of 2026-11-30 (written by Claude Fable 5.2 for the model
that builds this next). Read CLAUDE.md, SPEC.md, PLAN.md and PROGRESS.md first, as always;
this file adds what those do not have yet. Nothing here is in PLAN.md. The first job is to
turn it into a plan Cameron agrees to.

## Where things stand

- The game has `?scene=island`: the first painted island (512 by 512 squares) with the
  boat, the lake's boost, a world-size dial (- and =) and a boat-speed dial (, and .).
  All of that works and is tested (tenth pass in PLAN.md).
- Cameron drove it and decided the map itself is wrong. He does not want it patched. He
  wants a new island: slightly smaller, far more vertical, each area with its own strong
  color, built from a set of reference pictures.
- He picked a layout from sketches: **Crescent Mountain**. The sketch page is
  `docs/island-v2/layout-sketches.html` (also published as an artifact:
  https://claude.ai/artifact/QQKmrCg4JreCUTqru4R3wd). Open it before doing anything.

## What Cameron asked for, in his words

- "I want it to be smaller slightly but more vertically spread."
- "the world is very flat right now and I want it much much much more vertical."
- "I want each area to have a color theme, even if its just like preliminary. more
  exaggerated on this front."
- "a super dynamic and jam packed world."
- On the layout: "some mix between A and C (favoring A) but not as linear and not as
  stair stepping. I want the player progress vertically in a not so linear fashion. Also
  all of these wouldnt be so geometric, more natural."
- On the final sketch: "seems ok. in general i like the almost right angle forms of the
  cliffs like in the references. overall looks good."
- Earlier, still true: the world should support many hours of play; mountains should be
  seen from anywhere so you wonder "when am i gonna go there"; scenic.

## His reference pictures (described, since the files may not survive)

1. **Start area.** Painted key art of a turquoise lagoon inside tall white chalk cliffs
   with flat green tops. A sandy islet in the middle with a natural rock arch. Shallow
   clear water with round rocks showing through. A cave mouth in the cliff, a tower far off.
2. **The mountain.** A huge tilted slab of an island: sheer pale cliffs on one side, a
   green slope with a village and terraces on the other, a giant arch punched through
   the top, small sea stacks around it. "How grandiose I want a mountain to be. It needs
   a river running up it and maybe a ramp at the top to a floating island."
3. **Canyon river (sea inlet).** A narrow turquoise channel between vertical grey and
   orange rock walls, a thin waterfall, boulders under clear water, bright green trees.
4. **Canyon river (big).** A deep red-rock canyon cutting through a green plateau, a
   green river at the bottom, wide waterfalls pouring in from the rim.
5. **Valley town.** An alpine valley: deep blue lake, bright green meadows, red-roofed
   houses, sailboats, snowy peaks behind. "A quaint valley town."
6. **Dark gorge.** A shadowed jungle gorge, dark teal rock, twisted trees, a waterfall,
   glowing turquoise water.
7. **Cave.** Looking out through layered rock arches at bright jungle, blue-black rock,
   glowing motes, turquoise water. He wants 6 and 7 connected to the swamp.
8. **Swamp.** A misty teal swamp at night: hanging trees, cattails, lily pads, still water.
9. **Swamp ruins.** Giant mossy frog statues with waterfalls pouring from their mouths
   into a glowing green pool.
10. **Waterfall cliffs.** Blue-grey blocky cliffs in tiers, waterfalls between every
    tier, yellow and green trees on the ledges, bright blue water.

The cliffs in almost all of these are near vertical with flat tops. That is the look.

## The layout: Crescent Mountain

One giant mountain whose two arms wrap round a sheltered bay in the south, where you
start. The peak leans north east and has a sheer face above the bay. Heights below are on
a 0 to 140 scale (relative; see "Decisions to get from Cameron").

| # | Area | Where | Height | Color theme |
|---|------|-------|--------|-------------|
| 1 | Turquoise Cove (start) | the bay, south | 0 | turquoise water, white cliffs, sand |
| 2 | Red Canyon | west arm, running north | 10 to 35 | terracotta rock, green river |
| 3 | Glow Gorge and caves | west flank, into the mountain | 45 | navy and blue-black, glowing teal |
| 4 | Frog Swamp | north side, sunken, in the mountain's shadow | 25 | murky green, lime glow |
| 5 | Valley Town | high shelf, north east | 65 | bright green, deep blue lake, red roofs |
| 6 | Blue Falls | east arm, terraces | 10 to 60 | periwinkle rock, yellow trees |
| 7 | The Mountain | the peak | 115 | pale stone, snow |
| 8 | Sky Island | floating over the bay | 140 | pink (placeholder) |

Connections (the point is that height goes up and down and there is more than one way):

- Cove to Red Canyon (west) or Cove to Blue Falls (east).
- Red Canyon up into Glow Gorge.
- Inside the mountain the dark way splits: a **cave shaft** climbs to Valley Town; a
  **back cave** drops to Frog Swamp.
- Frog Swamp: a **frog geyser** (one way up) to the mountain's shoulder, or a river round
  the north shore to Valley Town.
- Blue Falls top to Valley Town.
- Valley Town: the river winds up the peak to the summit.
- Summit: a **ramp** launches you to the Sky Island.
- One-way drops home: the great waterfall down the mountain's face into the bay; falling
  off the Sky Island.

This is a sketch, not a spec. Cameron wants it "jam packed", so each area needs its own
smaller landmarks, side pockets and secrets when it is fleshed out. Shapes must be
natural (no rings, no rectangles) with near-vertical cliffs.

## Technical notes: what the current build cannot do

The current island (`src/data/island.ts`, `src/island/island-world.ts`) is one height per
square, drawn as a smooth height field. That is why it looks flat and soft. For v2:

1. **Right-angle cliffs.** The mesh takes each corner as the average of the squares
   round it, so a cliff becomes a ramp one square (200 units) wide. Cameron wants flat
   tops and near-vertical walls. Options: draw each land square flat at its own height
   with vertical wall quads wherever a neighbour is lower (keep averaging only where the
   step is small, so meadows still roll); or use smaller squares near cliffs. Cliff walls
   want their own color (darker than the top), since there are no textures.
2. **Arches, caves with roofs, overhangs, a floating island.** None fit one height per
   square. Cheapest routes: a second "roof" layer for cave squares (water below, a lid at
   the land height above); arches and the Sky Island as separate placed pieces with their
   own small meshes; the Sky Island needs its own collision and water.
3. **Waterfalls.** With vertical cliffs a waterfall is a wall of water, not a slope. Right
   now the boat rides any waterfall both ways for free (`surfaceAt` plus `T.climb`). The
   layout needs three kinds: climbable, one-way down, and launchers (the geyser). That
   needs a direction or kind per waterfall, and going up one is undesigned (QUESTIONS 37).
4. **Ramps and jumps are not on the island.** The lake has them (`src/lake/jump.ts`,
   fixed ramps in `src/data/lake.ts`). The Sky Island ramp, and any jump shortcut, needs
   them ported, with jumps that can land at a different height from the takeoff.
5. **Area colors.** Colors are per terrain letter for the whole map (`LAND_COLORS`). v2
   needs an area id per square (a third grid) and a palette per area: land, cliff, water,
   and ideally fog and sky that blend as you cross between areas. Exaggerate them. Solid
   colors only still holds (SPEC 7): no textures.
6. **Camera.** It sits low behind the boat at a fixed angle and only avoids the ground
   directly under it. Under tall cliffs it will clip into walls and never look up. It
   needs wall avoidance and probably a tilt up when something tall is close.
7. **Height scale.** Heights are stored 0 to 60, one character each, at 60 game units a
   step (`TUNING.island.heightStep`). The layout's 0 to 140 is relative. Decide the real
   numbers with Cameron by showing him: he has only seen the soft version.
8. **Size.** "Slightly smaller" than 512 squares at 200 units. Ask what world size and
   boat speed he settled on with the dials before choosing; those two numbers say how big
   he actually wants it. Fewer, smaller squares may suit cliffs better than 200-unit ones.

## The Map Painter

- Artifact: https://claude.ai/artifact/U7ns4exmoWwJSohXECuwBK (source saved here as
  `map-painter-page.html`). Capabilities `db` and `user`. It saves to the artifact's
  database: `maps/main` (size, legend, marks, `parts`) and `maps/main-part-N` (rows).
  Read with the ArtifactData tool using `out_dir`; write with a batch and `if_version`.
- If Cameron has the page open while you write to its database, his copy saves over
  yours on his next edit. Tell him to reload before painting.
- It paints terrain letters and heights (0 to 60) and has marks (start, fish, ramp, note,
  pond size). It has no area layer, no waterfall kinds, no roofs. If v2 keeps the painter
  as the way he edits, it needs those added. Ask whether he still wants to paint, or
  would rather react to builds.
- `old-draft-generator.js` is the generator that drew the first island (blobs, paths and
  noise) and `old-make-painter-files.cjs` turns its output into the painter's parts.
  Reuse the helpers; the layout in it is dead.
- Game data lives in `src/data/island/` (`terrain.txt`, `heights.txt`, `marks.json`).

## Suggested order

1. **Ask first** (see below), then write the plan into PLAN.md as an eleventh pass.
2. **A small test piece before the whole island.** One corner, perhaps the cove with a
   bit of canyon: right-angle cliffs, two area palettes, one arch or cave, one waterfall.
   Let Cameron drive it. The look of the cliffs and the height scale get settled here,
   cheaply. This is a gate.
3. Generate the whole Crescent Mountain in that style, show it, take notes.
4. Waterfall kinds, ramps and the Sky Island jump.
5. Fish, when he asks. He said not to worry about fish yet.

## Decisions to get from Cameron

- Which ways up are open from the start, and what unlocks the rest (a boost streak, a
  lure, a key fish)? This decides how linear it feels. He wants "not so linear" but
  earlier also asked for "moderately more linear progression" with shortcuts.
- The world size and boat speed he liked on the dials.
- Whether waterfalls stay free to climb, or going up one is a challenge.
- Whether he still wants to edit the map himself in the painter.

## Things learned the hard way this session

- Cameron is a designer, not a programmer. Plain language, no em dashes, lead with what
  he can try. He steers by playing and by pictures; show him something early.
- He changes direction quickly. Build the smallest thing that lets him judge, then stop.
- The browser tests run on a slow software renderer. Bots must stamp presses with the
  exact beat time, and anything timed must use the audio clock, or tests pass and fail
  by luck (see the log in PROGRESS.md for the two cases found).
- `tests/island.test.ts` has a "getting around" test that floods the water from the
  start and checks every area can be reached. Keep it and update the place list; it
  would have caught the boardwalk that blocked the first island's river.
- The first frame after a slow load can be long; `main.ts` now clamps the time step.
