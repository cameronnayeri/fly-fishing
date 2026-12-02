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

**GATE 1 (first pass, 2026-11-30).** Cameron played it: "not a bad start". Notes: add a
boost with splashes; a larger or semi-infinite body of water; the catch sits on the boat
and blocks the view (bug); the back cast should go all the way behind the rod, as a
whip; motor louder; in the fight the boat should sit at the bottom middle, and the fish
should drag it on each note, in the direction of the next note, not constantly; more
splashes everywhere.

### Second pass (from Cameron's first set of notes)

- [x] 2.1 Boost. Hold SHIFT with the throttle open: much faster, for as long as a tank
      lasts, then it refills. The view widens, the bow comes up, a rooster tail off the stern.
      Done when: unit tests cover top speed, the tank emptying and refilling, and no boost
      in reverse; a bot holding SHIFT passes 200 (browser test).
- [x] 2.2 The catch goes back in the water when its card is closed (it was staying on
      the deck and blocking the view).
      Done when: after the card is closed there is no catch on the boat (browser test).
- [x] 2.3 A much bigger lake: more than ten times the area, with rocks and fish scattered
      across it, stranger the farther from the dock. Water detail follows the boat.
      Done when: every creature still has a home on open water, and a boat driven
      anywhere stays on the water (unit tests).
- [x] 2.4 The back cast goes all the way back behind the rod and whips forward again,
      and the camera backs off while you cast so it can be seen.
      Done when: frames of a bot cast show the line behind the angler (checked by eye).
- [x] 2.5 The boat sits at the bottom middle of the fight screen.
      Done when: the boat's place on the fight screen is the bottom middle (browser test);
      generated fights still stay on the screen and off the boat (unit test).
- [x] 2.6 The fish drags the boat on each note, in the direction of the next note (along
      the track for a hold), and the boat stops between tugs.
      Done when: unit test for a tug in a direction dying away; the boat is still
      dragged a good distance in a bot fight (browser test).
- [x] 2.7 Splashes that belong to the water: droplets and spreading rings for the wake,
      the boost, the fly, strips, the hookset, every heave and hit, jumps going up and
      coming down, tugs, bumps, and the catch going back in. Motor louder.
      Done when: frames show the wake, the boost and a fight splash (checked by eye).

**GATE 1 (second pass, 2026-11-30).** Cameron played it. Notes: everything about twice
as exaggerated; the boost should be a rhythm game of its own; casts about half as long;
the fight should be big jerks left, right and forward ("BOOM BOOM BOOM"), not small
moves and not toward the boat, and a move toward the boat should be a huge swing that
turns the whole boat round; lots of effects on the swings; every rare fish adds its own
instrument and harmony to the track, so you are playing the fish's melody.

### Third pass (from Cameron's second set of notes)

- [x] 3.1 One dial for how exaggerated everything is (`juice.amount`, set to 2): shake,
      splashes, the beat pump, the boat's bob and lean, jumps, callouts. Tugs, creature
      sizes and the boost were turned up alongside it.
- [x] 3.2 Boost is played. Tap SHIFT on the beat for a kick; every beat in a row is
      another gear, up to four. A skipped beat drops a gear, a tap off the beat loses it.
      Done when: unit tests cover climbing, a double tap, skipped beats and an off-beat
      tap; a bot tapping every beat reaches top gear and over 300 (browser test).
- [x] 3.3 Casts are half as long (`pond.maxLine`).
- [x] 3.4 Swings. Every on-the-beat note lands on the other side of the boat's line,
      left, right, left, level with or ahead of where it was, never back toward the
      boat. Only the net brings it in. Notes are bigger to suit. Streaks behind the
      fish, a boom and a ring where it stops, the edge of the screen it swung to lights
      up, the camera is shoved the way of each tug.
      Done when: unit tests show swings are long, mostly right across the boat's line,
      and nothing but the net comes near the boat; the fight bots still pass.
- [x] 3.5 The turn. A hold is the fish swinging right round the boat: the view and the
      boat turn half a circle over it.
      Done when: a frame mid-hold shows the world turned (checked by eye); bots still pass.
- [x] 3.6 Voices. Each rare creature has its own instrument and harmony. A hit plays
      its note over the main track: low on the left of the screen, high on the right,
      always on the bar's chord. Missed notes are silent.
      Done when: unit tests show every voice is different, and every note and its
      harmony are on the chord of the bar.

**GATE 1 (third pass, 2026-11-30).** Cameron played it. Notes: ordinary fish need to
be more engaging without the big spectacle, since most catches are those; rare fights
need to be more interesting, more over the top, and longer; the boost is cool but must
stay satisfying many times in a row (maxing it out is flat), with two solutions to
switch between.

### Fourth pass (from Cameron's third set of notes)

- [x] 4.1 Ordinary fish have a rhythm of their own (bluegill four on the floor, perch
      with a double, pumpkinseed a gallop). Its dots slide in to the fish; click each as
      it arrives. Every heave skips the fish across the water toward you. A big one
      fights for a second bar. No card: a banner, the fish goes back in, keep fishing.
      Clean catches and catches in a row are called out.
      Done when: unit tests cover each rhythm, clicking it, and plain beats losing a
      busier one; the bot lands one with no card and the catch leaves by itself
      (browser test).
- [x] 4.2 Rare fights are longer (half as long again or more) and come in three rounds:
      each round the creature is bigger, pulls harder, the picture pumps harder, the
      water turns, the jumps are higher and the phrases busier. The catch is launched
      on the last beat and comes down on the boat on the next.
      Done when: generated fights still pass every check at the new lengths (unit
      tests); the fight bots still pass (browser test); a frame of the final round
      shows the turned water (checked by eye).
- [x] 4.3 Two boosts, switched with B. PULSE: tap every beat; each tap is its own surge
      that fades before the next, the chain never tops out, every fourth is a NITRO
      that lifts the boat out of the water. SLING: hold to wind up for whole beats, let
      go on a beat to launch; back-to-back launches build a streak.
      Done when: unit tests cover both; bots reach a long chain and a streak, each
      past 300 (browser test).

**GATE 1 (fourth pass, 2026-11-30).** Cameron played it. Notes: the small-fish game
starts a little too soon after the hook; the boss fish are great; the pulse boost is good
but should be like a triple jump ("2, 3, 4, boost", the boost locking you out of the next
beat), chains of triples giving slightly more each time, the taps spelling chords note
by note up a scale, capped where the chord progression runs out; casting is close, and
with the line on the water a recast should reach farther.

### Fifth pass (from Cameron's fourth set of notes)

- [x] 5.1 The ordinary catch starts later after the hook (`quick.startBeats`, 3).
- [x] 5.2 TRIPLE boost replaces PULSE. Tap, tap, BOOST on three beats in a row; the
      boost takes the next beat, and you come back in on the one after. Triples back
      to back build a streak, each boost bigger, capped at four (once round the four
      chords). The taps play the bar's chord one note at a time going up, each triple a
      step higher, and the boost rings the whole chord. SLING is still on B.
      Done when: unit tests cover the three taps, the rest, the streak and its cap,
      every way of losing it, the speed it holds, and the notes; a bot reaches the cap
      and over 300 (browser test).
- [x] 5.3 A cast made with the line already on the water reaches farther than the line
      that is out (`pond.recastExtra`), up to `pond.maxLineFar`. Fixed on the way:
      aiming above the horizon now means the longest cast, not the shortest.
      Done when: a first cast at full reach, then a recast, lands farther (browser test).

**GATE 1 (fifth pass, 2026-11-30).** Cameron played it. Notes: still not satisfied by
the small-fish combat; ideally small fish teach the mechanics of the big fights without
stealing their spectacle (one has little triplets, another has drags); two solutions to
compare; and a menu button to fight a random small fish. He also wrote down a list of
future mechanics, which is parked in QUESTIONS.md and not built.

### Sixth pass (from Cameron's fifth set of notes)

- [x] 6.1 Each ordinary fish teaches one move: bluegill taps, perch triplets,
      pumpkinseed holds. A big one of its kind adds a jump (let go) in the miniature fight.
- [x] 6.2 Two small-fish games, switched with V.
      MINI: the real fight in miniature, from behind the angler, with no camera move,
      rounds, tow or card. Circles to mouse onto, built from that fish's one move.
      LANE: one button. The rhythm slides in to the fish; dots are clicks, bars are
      held and let go at their orange end.
      Done when: unit tests show each fish's lane rhythm and miniature fight contain
      its move, stay on the water in front of the boat, and are landed by a perfect
      player; bots land a hold fish and a triplet fish in both games with no camera
      move and no card, and doing nothing loses (browser test).
- [x] 6.3 "Test: small fish" on the menu: a random ordinary fish already on the hook,
      one after another.

**GATE 1 (sixth pass, 2026-11-30).** Cameron: keep the mini fight version of the small
fish. Then start on the parked mechanics, one at a time with a gate after each: jumps and
tricks first, then lures, then day and night.

### Seventh pass: jumps and tricks

- [x] 7.1 Small fish: the miniature fight only. The rhythm lane, its V switch, its
      rhythms and its tests are removed.
- [x] 7.2 Ramps. Hit one at speed and the boat leaves the water. Speed sets the beats in
      the air (one at cruising, up to four on a full boost), and it always comes down
      exactly on a beat. In the air it goes over anything lower than it is (rocks, logs),
      never islands or the shore. The camera rises with it; a shadow marks the water.
      Done when: unit tests cover airtime, landing on the beat, ramp detection, and
      clearing rocks; a bot boosting off a ramp leaves the water (browser test).
- [x] 7.3 Tricks. W, S, A, D on a beat in the air: front flip, backflip, spin left, spin
      right, one beat each, each a note of the bar's chord. Clean tricks are speed on
      landing; clean jumps back to back are a chain. A press off the beat, or on the
      landing beat, is a wipeout.
      Done when: unit tests cover clean tricks, the landing beat, a double press and an
      off-beat press; the bot lands a clean trick jump (browser test).
- [x] 7.4 The lagoon: a pond walled in by logs, with a ramp in and a ramp out. Inside is
      a new monster, the Kickflipper, which only takes a fly cast from inside the wall.
      Done when: unit tests show the wall has no gap, a jump with some boost off the
      outer ramp lands inside and one off the inner ramp lands outside; bots do both
      (browser test).

**GATE 1 again. Stop.** Cameron plays. The questions: are jumps and tricks fun, do they
fit the rhythm, and is the lagoon worth the effort of getting into?

Cameron: "continue". On to lures. His design: all four from the start (it is a demo),
and a lure does not change what bites; each one helps in the fight a different way
(bigger circles, less distance between circles, slow-mo).

### Eighth pass: lures

- [x] 8.1 Four lures, picked with 1 to 4 any time you are not in a fight, remembered
      between visits, shown on the line in their own color. Fly: tough hook (misses
      cost half). Popper: big circles. Spinner: tight swings (notes much closer).
      Jig: slow-mo. They apply to small fish and rare fish alike.
      Done when: unit tests show each lure helps exactly one way and the Fly, Popper and
      Spinner do what they say; 1 to 4 picks them (browser test).
- [x] 8.2 Slow-mo. With the Jig, the music drops to three quarters tempo on the first
      beat of the fight, the fight is played on that tempo, and the music goes back to
      normal on the next bar after the fight. The beat count carries straight on.
      Done when: a unit test shows the beat count is unbroken through both changes; a
      clock bot lands a Jig fight cleanly while the music is at 82.5, and the music is
      back at 110 afterwards (browser test).
- [x] 8.3 Fixed on the way: a fish could be "landed" without a single hit, as long as
      the HOOK never ran out (the Fly made that easy). Now it has to be netted: miss the
      net note and it gets away.

**GATE 1 again. Stop.** Cameron plays. The questions: does each lure feel like it helps,
and does slow-mo feel good?

Cameron: "ok day and night". The design was left open, so this pass picked one (below);
the choices are listed in QUESTIONS.md for him to change.

### Ninth pass: day and night

- [x] 9.1 A clock. A whole day and night is 112 bars of the music (about four minutes),
      carrying on where you left it. Dawn, day, dusk and night each have their own sky,
      water, land and light; at night there are stars and a moon. A clock top right.
      T skips to the next part of the day.
      Done when: unit tests cover the phase, the fades and T; the day moves on while
      playing and T goes day to dusk to night (browser test).
- [x] 9.2 Night fishing. The boat carries a lantern. At night fish shadows fade into the
      water beyond its light, so you fish near the boat or follow the lights and bubbles.
      Fish change shift at dusk and dawn wherever the night has different fish.
- [x] 9.3 Night fish. Lanternjaw only comes out at night (at its spot in the far north,
      and out in the far scatter). A new small fish, the Bullhead, only at night, near the
      dock, teaches letting go (its little fight always has a jump). The log marks night
      fish "(after dark)".
      Done when: unit tests show night-only fish never turn up by day and each has a
      night home; no Lanternjaw by day and Lanternjaw and bullheads after dark (browser
      test); the bot lands a bullhead whose fight has a jump (browser test).

**GATE 1 again. Stop.** Cameron plays. The questions: does night change how you fish,
and is four minutes a good length for a day?

Cameron drew the world in the Map Painter (an artifact; Claude drafted it, he steered:
more water, much taller middle, a High Country you climb a waterfall to reach, gradual
slopes, a more linear route), then: "as easily as possible make this into a world I can
boat around on, dont worry about fish". Then, while it was being built: "can you give me
an in game toggle to change the scale of the world?"

### Tenth pass: the island

- [x] 10.1 The map as data. The painter's 512 by 512 squares (terrain letter and height
      0-60 each) and its marks live in `src/data/island/`; `src/data/island.ts` reads
      them and answers: is this water, how high is the surface here, push the boat out
      of land, where is the start, what is this place called.
      Done when: unit tests show the start is on water, lakes are flat at their level,
      the Great Falls slope from 8 to 22, the edge of the map is solid, and a boat driven
      flat out for a minute in six directions never leaves the water.
- [x] 10.2 The world. `?scene=island` (and "The island" on the menu): the whole map as
      one solid-colour landscape (snow up high), trees on forest squares, fog, the boat
      and a camera behind it. The boat drives on any water, rides up and down waterfalls,
      and bumps off land. A corner map, the name of the place you are in, and R for the
      start. SHIFT is a plain speed-up (not the rhythm boost) for getting around.
      Done when: driving from the start moves the boat and keeps it on the water, and
      driving at the Great Falls rides up them from 8 to 22 (browser test).
- [x] 10.3 World size dial. - and = make the world smaller and bigger around the boat
      (x0.25 to x2), which is the same as a bigger, faster boat. It is remembered.
      Done when: - twice makes it x0.5 with the boat still on the same spot of the map,
      the same drive then covers more of the map, and = makes it bigger (browser test).
- [x] 10.4 Fixed on the way: the first frame after a slow load could run time backwards
      (a negative time step), which nudged things backwards on start.

Cameron, trying it: "needs the boost mechanics from the main game".

- [x] 10.5 The boost on the island: both kinds from the lake (triple and sling, B
      switches, shared with the lake's choice), with the music playing for the beat, the
      chord plucks, streaks, hops and words. SHIFT's plain speed-up is gone.
      Done when: the boost bot builds a triple streak to its cap and a sling streak of
      three or more on the island, and the boat goes more than twice as fast (browser test).
- [x] 10.6 Fixed on the way: a jump on the lake now flies on the music clock (the clock
      that times its landing), so a slow frame cannot cut it short.

Cameron: "how do i get into the main area? also can you give me a modifier for boat speed?"

- [x] 10.7 The way in. The draft map's harbor boardwalk ran straight across the mouth of
      the river up to Middle Lake. It now stops either side of the river (in the game and
      in the painter).
      Done when: a unit test shows every lake on the route (Middle, Highland, Pine, Gate,
      Summit, Crown Basin, the Stilt Pool, the canyon, the marsh, the grotto) can be
      reached by boat from the start, and the Trick Lagoon cannot.
- [x] 10.8 Boat speed. , and . make the boat cover less or more water (x0.5 to x4)
      without changing the boost or how the throttle feels. It is remembered. Fast boats
      move in short steps so they cannot skip through a thin dock.
      Done when: . twice is x2 and the same drive covers more water, and , slows it
      again (browser test).

**GATE 1 again. Stop.** Cameron drives the island. The questions: what world size feels
right, does it feel like a place, and what should come next there (fish, the waterfall
climb as a challenge, the look)?

Cameron, after driving the first island: the map is not how he wants it. Smaller, much
more vertical, a color theme per area, from ten reference pictures; picked a layout
(Crescent Mountain, a mix of sketches A and C, natural shapes, right-angle cliffs). The
brief is docs/island-v2/BRIEF.md. His answers to its questions: leave every route open
for now; he liked world size x0.25 and wants the speed dial to go faster; waterfalls free
to climb; he would rather react to builds than paint. "execute on this plan to build out
the map. dont get approval from me until you complete the entire build out."

### Eleventh pass: Crescent Mountain

- [x] 11.1 The map. `scripts/make-island.mjs` builds it (seeded, the same every run) into
      `src/data/island/world.json`: 512 x 512 squares of 50 units (the size of the first
      island at x0.25), heights up to 142 steps of 40 units (the summit is 4800 up, the
      Sky Island 5600), blocks overhead for caves, arches and the floating island, an area
      per square, and marks (start, ramp, geyser, landmarks, houses, frogs, turbines...).
      The eight areas of the layout, each with its own landmarks, plus hillside pools and
      streams everywhere, sea stacks and islets.
      Done when: unit tests show every area exists, the start is on water, every roof over
      water leaves room for the boat, the Sky Island has a lake and the ramp aims at it,
      the geyser aims at water up the mountain, and every named lake and river can be
      reached by boat from the start.
- [x] 11.2 The look. Flat tops that only blend with close neighbours, so anything taller is
      a vertical wall; the space under every block (water, roof, walls); a color palette
      per area (water, rock, cliff, grass, trees, sky, fog, light) blending as you move
      between areas and darker inside caves; snow up high; trees; houses and sailboats in
      the town; frog statues with spouts; wind turbines; a tower; the ramp; the geyser;
      waterfalls off the Sky Island; glowing specks in the dark areas.
- [x] 11.3 The boat in it. Floats on any water it can reach (under roofs if there is room,
      on top of the Sky Island), climbs any waterfall it drives into, drops off ledges,
      and is thrown by the summit ramp (to the Sky Island) and the frog geyser (to the
      Shoulder Tarn). The camera keeps out of rock and tips up at tall things ahead. V is a
      high view; 1 to 8 jump to each area. The speed dial goes to x16.
      Done when: from the start the boat drives on the water; it climbs the first canyon
      falls; the ramp lands it on the Sky Island; the geyser lands it up the mountain;
      both boosts work; the dials and area keys work (browser test).

- [x] 11.4 Asked for at the gate (Cameron, 2026-12-01): effects to see how it could look,
      a chunky pixel look (no dithering), camera controls, no vignette, and new defaults
      (world x2, boat x1.5 climbing to x2.5 at full boost). G switches effects (sun
      shadows, sky light, a gradient sky, shimmering water and streaming waterfalls, glow,
      outlines, flat colour steps, pixels); P picks the pixel size; drag the mouse or Q/E to
      swing the camera, the wheel or [ ] to zoom, C to put it back.
      Done when: G and P work with no errors; the camera keys, drag and wheel move the
      camera and C resets it; the island starts at x2 and x1.5; the boat speed setting
      climbs with the boost (browser test).

- [x] 11.5 Asked for at the gate (Cameron, 2026-12-01): "put all the fish and fishing
      mechanics and day night cycle from the go fishing mode into the island mode, or vice
      versa, whichever is easiest". Done by running the lake's fishing scene with the
      island as its world (`new LakeScene(island)`, ?scene=island); ?scene=islanddrive is
      the island alone. Fish spots all over the island, with fish by area and a night shift.
      Done when: on the island a cast hooks, fights and lands a fish; night comes with its
      own fish; all the island driving tests still pass inside it (browser test).

- [x] 11.6 Asked for at the gate (Cameron, 2026-12-01): the driving camera shows more of
      the boat, and each area has its own music that blends into the next. Camera lower and
      a little further back, and it never tips up so far that the boat leaves the lower
      part of the picture. Music: one arrangement per area on the same tempo and chords,
      faded over two bars on the same beat.
      Done when: the boat is in the picture while driving; the music follows the area
      (browser test).

- [x] 11.7 Asked for (Cameron, 2026-12-01): a fish viewer to click through refined
      models with 3 skins each, starting with the Bluegill and the Bogwump. PixelLab was
      asked for but cannot be reached from the build machine (no connector, site blocked),
      so the skins are pixel art painted in code, swappable for images later.
      Done when: ?scene=fishview shows both fish in every skin, by key and by click
      (browser test).

- [x] 11.8 Overnight list (Cameron, 2026-12-01, "flesh out as many details as you can"),
      with his answers: the tempo climbs up the mountain then drops slow at the summit and
      the Sky Island; each area's move lives in the fish fights; fish can be sold; the
      professor is an old lighthouse keeper.
      - Music: an own tempo per area (faster further in; mountain 120 to 144, summit 72,
        Sky Island 60 with no drums), a 16-bar form with a tune in the B part and fills.
      - Research: docs/research/rhythm-mechanics.md, one rhythm-game move per area.
      - Fish: 27 new species across the areas, real and monster, not all ugly.
      - Moves: echo runs, off-beats, sticky holds, streams, the slow count (phrases);
        drumrolls and whirlpools (new notes); fading notes in the gorge.
      - Fish book with pictures, the map, the tackle box (TAB); the cooler and selling;
        the lighthouse keeper (F) with book milestones and a shelf.
      - Shaders: outlines fade with distance, light rims on top edges, cool shadows and
        warm highlights, pixel clouds, calmer sparkle, darker nights with moonlight.
      Done when: verify passes with unit and browser tests for each part.

- [x] 11.9 Omar mode (Cameron, 2026-12-01): the island for a very experienced osu!
      player. Menu entry; every area's tempo x1.75 (160 to 230 beats a minute) and one
      nightcore / EDM arrangement. Done when: it plays the track at 160 or faster (browser test).

- [x] 11.10 Omar boss rush and the calm switch (Cameron, 2026-12-01). Menu: Omar boss
      rush, the hardest fish of each zone back to back, each at its zone's Omar tempo, with
      results at the end. O anywhere turns off the flashy extras. Done when: the rush runs
      two bosses in a row, faster the second time, and O switches (browser test 11).

**GATE 1 again. Stop.** Cameron drives Crescent Mountain. The questions: does it feel
vertical enough, do the areas feel distinct, and which places want more in them?

## Step 2 (outline only, do not start): the look
## Step 3 (outline only): more lake, more monsters, real music
