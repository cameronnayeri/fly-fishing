# Questions for Cameron

Open questions, each with the reading I picked so the build could keep going.

1. **The name.** "Pond Monsters" is on the title screen as a working title. It is a
   parody name only; nothing in the game copies a Pokemon creature, name or screen.
   Worth a trademark search before anything public.
2. **How rare is rare?** Right now each rare creature has a fixed home and is always
   there (it comes back about ten seconds after you leave). That makes this build easy
   to test. Real rarity (time of day, weather, a chance per visit) is a later decision.
3. **The bass is called a "Lunker Bass" and counts as rare** so there is an easy fight
   near the dock. If a bass should be ordinary, the first fight moves farther out.
4. **Should small fish ever fight?** You suggested maybe not, so they do not. The
   three-click yank is `quick.beats`; set it to 1 for an instant catch.
5. **How far should a fish be able to tow you?** A long fight can cross most of the
   lake. That felt right for "absurd", but it also moves you away from where you were
   fishing. `tow.tug` turns it down.
6. **The creature sits under the notes.** Notes are drawn on a flat layer above the 3D
   picture. Putting the fish on top of the notes during the fight needs the notes
   drawn in 3D or the fish drawn flat. Tell me if it bothers you.
7. **Driving has no goal yet** beyond finding shadows. No fuel, no map, no reason to
   hurry. Is that enough for now?
8. **Fly casting from behind.** The stroke leans to the side and the back cast goes up
   the screen, so it can be seen at all. If it does not read as a whip, the other
   option is a camera that slides round to the side while you cast.
9. **Tricks are names and a flip for now.** "Tricks on rocks" is only a different name
   ("ROCK GRIND") when a jump happens beside a rock. Real stunts (riding the shore,
   bouncing off the boat) would be their own task.
10. **Still open from before:** the hookset is two beats after the strip that got the
    take, and SPACE does not set the hook (`take.beatsAfter`, `take.stripSets`).
11. **"Larger or semi infinite": I made it much larger, with a far shore.** Truly
    endless water needs fish and rocks made up as you go, which is its own task. Say
    if you want that instead.
12. **Boost is a tank on SHIFT.** It could instead be free, or earned (a clean cast or
    a catch refills it), or fired on the beat. Tank was the simplest thing to feel.
13. **"The direction of the next note": I took this as the way the fish is about to
    travel,** from the note it is on to the next one. The other reading is from the
    boat toward the next note. They differ most when the fish crosses in front of you.
14. **SPEC.md does not mention the boost or the size of the lake.** Sessions do not
    edit it; say the word and the next one folds these in.
15. **"Every rare fish adds an instrument onto the main track": I made that true
    during its fight** (your hits play it). The other reading is that each rare fish
    you have caught adds its instrument to the music for good, so the track fills out
    as the log does. I like that, but did not want to stack six unheard layers blind.
16. **Missed notes are silent.** A dull thud in the creature's voice instead would
    keep the tune going. Your call after hearing it.
17. **"Turning the whole boat around 180" is tied to holds,** since a hold is the one
    long move in a fight. If you meant it for any note that happens to head back
    toward the boat, there are none now: nothing but the net comes toward you.
18. **Casting "half the length": I halved how far a cast reaches** (and so how many
    strokes it takes). If you meant the line as drawn, or the time a cast takes, say so.
19. **Boost needs W held.** Tapping SHIFT without the throttle only shows a hint.
20. **Which boost?** PULSE and SLING are both in, B switches. When you have a
    favorite, say so and the other goes. A blend is possible too (tap for surges,
    hold for a launch).
21. **Rounds in a rare fight only turn things up.** A real second mechanic per round
    would make them more interesting still. Candidates: a round where the creature
    tows you through a slalom of rocks, a round played on double time, a tug of war
    you win by mashing on the beat. Pick one and it becomes a task.
22. **Ordinary fish have no card any more.** You only see the full card for rare
    catches. The log still records everything.
23. **The triple starts on any beat** ("the theoretical two"). The other way is to
    tie it to the bar, so the boost always lands on beat four and the rest on the one.
24. **The streak caps at four,** once round the four chords. Twelve would be three
    times round, climbing an octave; say if four runs out too soon.
25. **Recasting: "a further distance" is 110 past the line that is out,** up to about
    twice a first cast. A first cast is still capped where it was.
26. ~~Which small-fish game?~~ Decided: the mini fight. The lane is removed.

## Parked ideas (Cameron's list, 2026-11-30)

Built: jumps and tricks (seventh pass), lures (eighth pass), day and night (ninth pass).
Still parked: unlockable zones, the frozen zone, the open world.

Written down so they are not lost. Each needs a decision and a plan task before any
session builds it.

- Lures that change the rhythm mechanics.
- A day and night cycle.
- Zones you unlock by catching a certain number of fish.
- A frozen zone where everything is really slow, but hard somehow.
- A semi open world to drive around and explore: up a waterfall (maybe you can go
  fully horizontal and catch a fish there), a cave, a mountain top, and so on.
- Jumping and tricking over rocks and terrain.
- An area you have to trick your way into.

Notes for whoever plans these: the boat already hops (the boost) and bounces off
rocks, which is the start of jumping. Tying, shelved, is the natural home for lures.
The lake is one flat disc; zones, a waterfall and a cave all need the world to stop
being that, which is the big piece of work in this list.
27. **"An area you have to trick to get into": the lagoon needs a jump, not a trick.**
    Requiring a trick on the way in (say, it only lets you in if you land clean) is a
    small change if you want it stricter.
28. **SPEC.md section 10 lists "gear" as out.** Lures are next in the plan because you
    asked for them. Sessions do not edit SPEC.md; say the word and the next one updates it.
29. **Jumps are fixed ramps for now.** Jumping off any rock, or off waves, would let you
    trick anywhere. That is a bigger change to how the lake works.
30. **The Fly's help, "tough hook", is mine.** You named three helps for four lures.
    If the Fly should be the plain one with no help, or help some other way, say so.
31. **Lures have no downside.** A trade-off (the Popper's big circles but a weaker
    hook, say) would make choosing one a decision. Not added.
32. **SPEC.md section 10 lists "gear" as out,** and lures are now in. Sessions do not
    edit SPEC.md; say the word and the next one updates it.
33. **Day and night was built from my own design,** since none was given. Each of these
    is a choice to change: a whole day is about four minutes; night is about a third of
    it; at night you fish by your lantern; Lanternjaw is night-only; the new Bullhead is
    night-only; the time carries on between visits; T skips ahead.
34. **Should the music change at night?** A slower, sparser loop after dark would make
    night feel different without looking at the sky. Not done.
35. **The lantern could be a thing you aim** (a spotlight you swing with the mouse)
    instead of a pool round the boat. More to do at night, more to explain.
36. **The island and the lake are separate for now.** "Go fishing" is still the test lake
    with all the fish; "The island" is the painted world with no fish. Moving the fish,
    spots and ramps onto the island is its own pass when you want it.
37. **Waterfalls are free to climb on the island,** so you can explore all of it. The
    Great Falls being "the only way up" needs a real waterfall climb (a rhythm challenge?)
    and that is not designed yet.
38. **How tall is one height step?** It is 60 game units (`TUNING.island.heightStep`), so
    the mountain tops are 3600 up and the Spire about 1100. The world-size dial scales
    heights with everything else.
39. **The start mark moved** a few squares, from in front of the start pier to beside it,
    so the boat does not start facing a wall of boards. The painter has the new spot too.
40. **The boost is on the island now; ramps and jumps are not.** The painter's ramp marks
    are not built yet. Bringing ramps over is part of moving the lake's game onto the island.
41. **Crescent Mountain is a first build of your sketch, not yet tuned.** Every route is
    open; nothing is locked behind fish, lures or streaks (you said leave it open).
42. **Waterfall climbing is instant and free.** Climbing at 1500 units a second, as long
    as you drive into the falls. A real climb (on the beat, say) is still undesigned.
43. **The Sky Island is reached only by the summit ramp.** Its lake has no way off but
    over the edge. If it should hold something (a monster, a view, a secret), say what.
44. **Heights:** one step is 40 units (`TUNING.island.heightStep`); the summit is 120 steps,
    the Sky Island 138. Taller or shorter is one number in scripts/make-island.mjs per area.
45. **Area colors are first guesses** at your pictures, exaggerated on purpose. They live in
    `AREAS` in src/island/island-world.ts, one line per area, easy to change by name.
46. **The old first island is gone** from the game. Its generator is kept in
    docs/island-v2/ if you ever want it back.
47. **Effects and SPEC 7 (solid colors until the look is next).** You asked to see effects,
    so they are in as a switch (G), on by default for the island only. If you want the
    plain look back as the default, it is one line (or just press G once; it remembers).
48. **The boost and the boat speed now stack.** The boost already makes the boat about
    twice as fast; at full boost the boat speed setting also goes from x1.5 to x2.5, so
    full boost covers about 3.3 times the water it does at plain throttle. Say if that is
    too much and I can make it one or the other.
49. **Lures on the island are on L, not 1 to 4,** because 1 to 8 already jump to an area
    there. Say if you would rather have it the other way round.
50. **Night on the island is not as dark as the lake's** with effects on, because the
    water glows a little by itself (so caves read). Easy to darken if you want the lantern
    to matter more.
51. **Fish are placed by area, not by distance.** The lake puts the big ones far from the
    dock; the island puts each kind where it fits the area. The fishing spots are not
    shown on the map; say if you want them marked.
52. **PixelLab.** It could not be used: there is no PixelLab connector, and the build
    machine cannot reach its website. CLAUDE.md also rules out keeping an API key in any
    file. The six skins in the fish viewer are pixel art painted in code instead, 64 x 32
    each. If you make skins in PixelLab, export them at that size (or a multiple), facing
    right, tail on the left, and attach them: each Skin has an `image` slot for a file.
53. **The keeper's milestones** are at 1, 3, 5, 8, 12, 16, 21 and 28 kinds (of 38). Easy
    to move in `src/data/items.ts`. For now the lighthouse key lets you climb to the lamp
    (the high view of the whole island). Should the top be more: an ending, a secret?
54. **Selling prices** are rough (an everyday fish a few coins, a monster over a
    hundred). The shelf has only three things. What else should money buy? Boat paint,
    a bigger boost, fishing spots, decorations for the lighthouse?
55. **The lake still has all four lures** from the start and no keeper; only the island
    uses the pack's lures. Should the lake become part of the island (a pond somewhere on
    it), or stay a separate practice mode?
56. **Fish fights on the island use the lake's fight screen.** The new moves are drawn
    plainly (a drum, a whirlpool). They will want real art with the rest.
57. **Summit camera.** Pressing 7 can drop you right beside the orange ramp, and the
    camera ends up inside it. Driving away fixes it. Worth a proper fix with the props.
