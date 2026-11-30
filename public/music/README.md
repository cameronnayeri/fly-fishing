# Dropping in a real track

The game plays a drum loop made in code. To use a real song instead, put two files here:

1. The audio file, for example `track.mp3`. It must have a steady tempo.
2. `track.json` describing it:

```json
{ "file": "track.mp3", "bpm": 100, "firstBeat": 0.42, "bars": 32 }
```

- `bpm`: the song's tempo.
- `firstBeat`: seconds into the file where the first beat lands.
- `bars`: how many 4/4 bars to loop (from the first beat).

Then run `npm run dev`. Real tracks only load when the game is served this way; the
double-click build in `play/` always uses the drum loop. Recalibrate after switching.
