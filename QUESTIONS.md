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
