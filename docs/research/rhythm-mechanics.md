# Rhythm mechanics for each area

Research notes for Pond Monsters, December 2026. The fish fights already have three moves:
taps (click as a ring closes), runs (hold and follow the fish along a track, like an osu!
slider) and jumps (let go as the fish leaps). The idea is that each area of the island
adds one move of its own, borrowed from a rhythm game that does it well, so a new area
feels new in your hands and not just in its colours. The fish of an area fight with its
move; the open sea mixes all of them.

## What the other games do

**osu!** Three objects: hit circles (click as the approach circle meets the circle),
sliders (hold and follow a ball along a path; some have reverse arrows that send you back
the way you came) and spinners (spin the cursor round the middle for the length of the
note). Fast runs of circles close together are "streams". The Hidden mod fades notes out
before you hit them, so you play from memory and the music.

**Taiko no Tatsujin.** Two drums, and drumroll notes: a long bar during which you hit as
many times as you can. Big notes want both hands at once.

**Rhythm Heaven.** Every minigame is taught by sound first: a call you learn to answer
("one, two, and..."). Off-beat games (hitting on the "and" instead of the beat) feel
completely different from on-beat ones with the same tempo. Remix stages mix the games
of a set together as a test.

**Crypt of the NecroDancer.** The designer widened the timing window a lot after finding
that players are least accurate when they are most stressed, and moved difficulty into
fast decisions instead of precision. It also calibrates itself to the player's drift.

**Rhythm Doctor.** Hit on the seventh beat of a pattern you only partly see: it is
about counting and keeping time in your head.

**Thumper.** Speed and dread: turns and slams on the beat at a very high tempo.

**Patapon and Rhythm Heaven's call and response.** The game plays a phrase; you play it
back in the next bar.

## One move per area

| Area | Tempo | Move | From |
|------|-------|------|------|
| Turquoise Cove | 100 | Taps and runs: the basics | osu! circles and sliders |
| Red Canyon | 112 | **Echo runs**: the fish bolts along a track and comes straight back down it, like a slider's reverse arrow | osu! reverse sliders |
| Glow Gorge and caves | 106 | **Fading notes**: in the dark, a note's ring fades out before it closes; you hit it by the music | osu! Hidden |
| Frog Swamp | 94 | **Off-beat croaks** (taps on the "and") and **sticky holds** (press and hold in one place) | Rhythm Heaven off-beats, Taiko and DDR holds |
| Valley Town | 118 | **Drumrolls**: a festival note you hit as many times as you can while it lasts | Taiko drumroll |
| Blue Falls | 126 | **Streams**: quick runs of eighth notes down the water | osu! streams |
| The Mountain | 132, then 72 at the summit | **Whirlpools**: circle the mouse round the fish for the length of the note | osu! spinners |
| Sky Island | 60 | **The long count**: sparse notes and long holds at a slow tempo, with nothing on screen between them; hard because you have to keep time yourself | Rhythm Doctor, the slow songs in every rhythm game |
| Open sea | 100 | A mix of everything: the remix | Rhythm Heaven remixes |

## Notes for building it

- Echo runs, off-beats, holds and streams are new phrases in `data/fish.ts` made of the
  moves the fight already has, so they cost little.
- Fading notes are a drawing change only: the judging is the same.
- Drumrolls and whirlpools are new kinds of note: they need judging, drawing and the
  test bot to learn them.
- NecroDancer's lesson applies to the slow areas: at 60 beats a minute the timing window
  in seconds should not shrink with the tempo, and the miss window should stay generous.
- Every area's tempo is a multiple-friendly number, so the music can change tempo at a bar
  line without the beat count jumping (music.ts `retime`).

## Sources

- [osu! wiki: Hit objects](https://osu.ppy.sh/help/wiki/Hit_Objects) and [osu!standard](https://osu.ppy.sh/wiki/Osu!standard)
- [osu! on Wikipedia](https://en.wikipedia.org/wiki/Osu!)
- [Rhythm Heaven on Wikipedia](https://en.wikipedia.org/wiki/Rhythm_Heaven) and [Kotaku on Rhythm Heaven's remix stages](https://kotaku.com/rhythm-heaven-s-remix-stages-are-genius-1712462339)
- [Game Developer: Finding the beat in Crypt of the NecroDancer](https://gamedeveloper.com/audio/game-design-deep-dive-finding-the-beat-in-i-crypt-of-the-necrodancer-i-)
- [Wireframe: Beyond rhythm, the new face of musical action games](https://wireframe.raspberrypi.com/articles/beyond-rhythm-the-new-face-of-musical-action-games)
