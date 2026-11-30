# Questions for Cameron

Open questions, each with the reading I picked so the build could keep going.

1. **SPEC.md is out of date for sections 3 to 6.** Three passes of your notes have
   changed tying, the river and the fight. The standing rule is that sessions never
   edit SPEC.md, so the current design is in PROGRESS.md ("Fourth pass design", "Third
   pass design" and "Second pass design"). Say the word and the next session folds it into SPEC.md.
2. **You asked for recipes first, then a sandbox; the sandbox is now the whole bench.**
   There are no steps and nothing to pass. A RECIPE button shows one way to tie a
   Woolly Bugger, as a card you can ignore. Should recipes come back later as things
   you learn or unlock, or is the bench always free?
3. **Four materials, four colors.** Marabou, chenille, hackle, wire; olive, black,
   brown, white. Thread is always black so it shows. What else belongs on the bench
   first (dubbing, bead heads, flash, hair, different hooks)?
4. **A few wraps still stand in for many.** Chenille is modelled as soft and flat, so
   about 7 wraps cover a body. Thread is thick, so 2 wraps tie something in. That is
   the one place the sim cheats on purpose, from your "no need to wrap 1000 times".
5. **What the fly does on the water.** Movement (tail and hackle) lets fish notice it
   from farther. Profile (how much body) makes each good strip count for more with
   medium and large fish. Build (tied in, tied off, trimmed, finishing wraps) widens
   the timing windows. Is that the right trio?
6. **Rod hand and line hand.** Click casts and sets the hook; SPACE hauls and strips.
   Click during the retrieve picks up straight into the next back cast. As of the
   fourth pass SPACE no longer sets the hook, because the hookset moved onto the beat
   and a strip on that same beat would set it by accident. If you would rather keep
   the strip-set, `take.stripSets` in `src/tuning.ts` turns it back on.
7. **Hauls are optional.** SPACE halfway between two clicks adds line, so long casts
   take fewer strokes. If it reads as a chore instead of a groove, it comes out cleanly.
8. **The fish meter** is a portrait that fills in from the tail. With one species it
   mostly reveals size and color. It should land harder once there are several species
   and you do not know what took the fly.
9. **The hookset is on the beat now**, two beats after the strip that drew the take
   (`take.beatsAfter` in `src/tuning.ts`). Two beats gives time to see the ring and
   switch hands. One beat is snappier but may be too quick to react to. Your call
   after playing it.
10. **Big text** breaks the "one pixel size" rule that starts in Step 2. Step 2 needs a
    display font.
11. **How much should move to the tempo?** The current, the fly's drift, the foam, the
    fish and the angler all pulse on the beat now (`water.pulse`, `fishAI.kick`). Not
    yet on the beat: the trees, the waterfall sheet itself, the fish during a fight.
    Tell me whether to go further or pull it back after you have watched it.
12. **The fly drifts in spurts too.** It follows the pulsing current. If that hurts
    reading the swing, the fly can keep a steady drift while the water around it pulses.
13. **"Hold and release": I took this to mean the orange LET GO note.** It used to
    show up after two taps, with nothing held, so there was nothing to let go of. It
    is now the end of a hold track. If you meant something else, tell me which note.
14. **"Netting on beat": the net was already on a beat, but on the "four" after a
    rest.** I read the note as "it should land on the strong beat", lined the fight up
    with the music's bars and put the net on the "one". If it still feels off, the
    next thing to check is your calibration offset.

