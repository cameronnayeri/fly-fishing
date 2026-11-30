# Questions for Cameron

Open questions, each with the reading I picked so the build could keep going.

1. **SPEC.md is out of date for sections 3 to 5.** The second pass changed how tying,
   the river and the fight work (your Gate 1 notes). The standing rule is that sessions
   never edit SPEC.md, so I left it alone and wrote the new design in PROGRESS.md under
   "Second pass design". Say the word and the next session folds it into SPEC.md.
2. **The hookset comes between beats.** Strips are on the beat, so a hookset on the beat
   would just be one more strip. I put the strike on the half beat, with a closing ring
   and a rising sound that lands with it. If it feels unfair, `take.beatsAfter` in
   `src/tuning.ts` set to `1` or `2` puts it back on the beat.
3. **One button for the river.** SPACE or click casts, strips and sets the hook. There
   is no separate deliver key any more: the cast lays down by itself once enough line is
   out. Right-click or F lifts the line to cast again.
4. **The line that is out stays out.** Lifting mid-retrieve keeps that much line, so a
   recast to the same water takes two taps instead of six.
5. **Fish show interest only by what they do** (turning, trailing closer, bolting). No
   icons over their heads, from your earlier note that "?" and "!" felt gamey. A ring
   does pulse on the fish when a strip lands well.
6. **Stripping is the streamer's move.** When the dry fly and nymph arrive in Step 3,
   I'd give each its own river move (dry fly: dead drift, stripping is the mistake).
   Not built; just where this points.
7. **Big text.** Stamps and banners use the placeholder font at double size, which
   breaks the "one pixel size" rule that starts in Step 2. Step 2 needs a display font.
8. **Tempo is now 110.** Up from 100, along with tighter timing, to answer "a little
   easy". `music.bpm` in `src/tuning.ts`.
9. **A thread that snaps undoes one turn and costs 6 grade points.** `tying.snapPenalty`.
10. **Test links without a tied fly** (`?scene=cast`, `?scene=fight`) use a test Woolly
    Bugger at grade 60.
