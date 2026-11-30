# Questions for Cameron

Open questions that came up while building. Each one has the reading I picked so the
build could keep going. Change any of them by telling the next session.

1. **Which key delivers the cast?** SPEC says "one key to deliver". I used **F**, and a
   **left click** also delivers, since you are already aiming with the mouse.
2. **Does the line stay out between casts?** After a drift ends, the reach you built
   stays, so the next cast only needs one back + forward to get going again. Real fly
   casting works roughly like that. If you want every cast to start short, that is a
   one-line change.
3. **Can SPACE set the hook?** Yes: Z, X, click and SPACE all work for the hookset,
   because your thumb is already on SPACE from casting. In the fight only Z, X and
   click count, as in osu.
4. **Does a fish that misses the hookset come back?** It ignores flies for 8 seconds
   (`take.missCooldown`), then holds in its spot again.
5. **Direct links without a tied fly.** `?scene=cast` and `?scene=fight` use a test
   Woolly Bugger at grade 60 if the fly box is empty, so they always work.
6. **Should doing nothing ever land a small fish?** No: tuned so a player who never
   presses loses fish of every size (miss penalty 20 hook hold).
7. **Spooked fish.** A slapped delivery spooks fish within 70 px for 9 seconds. They
   slide downstream a little and refuse flies, then settle back.
