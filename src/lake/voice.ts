// Every rare creature has a voice: an instrument and a harmony of its own. In a fight
// the notes you hit are its melody, played over the main track. Pure (the sound itself
// is made in core/audio.ts).
//
// The melody follows the fish: notes on the left of the screen are low, notes on the
// right are high, always on a tone of the chord the music is on in that bar. So the big
// left-right swings of a fight come out as big leaps in the tune.

import type { Voice } from '../data/pond';

/** The loop's four bars: A minor, F, C, G. Pitch classes of each chord's three tones. */
const CHORDS = [
  [9, 0, 4],
  [5, 9, 0],
  [0, 4, 7],
  [7, 11, 2],
];

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** The chord tones of a bar, in order going up, starting an octave below `octave`. */
export function ladder(bar: number, octave: number): number[] {
  const tones = CHORDS[((bar % 4) + 4) % 4];
  const out: number[] = [];
  for (let m = 12 * octave; m < 12 * (octave + 4); m++) if (tones.includes(m % 12)) out.push(m);
  return out;
}

/**
 * The note a creature sings for a fight note at screen position `x` (0..480) on the
 * music's beat `absBeat`. Returns the melody and its harmony as MIDI notes and in hertz.
 */
export function pitchFor(x: number, absBeat: number, voice: Voice): { midi: number; harmonyMidi: number; freq: number; harmony: number } {
  const bar = Math.floor(absBeat / 4);
  const l = ladder(bar, voice.octave);
  const k = Math.max(0, Math.min(1, (x - 22) / 436));
  const i = 3 + Math.round(k * 4); // five steps across the screen, starting one octave up the ladder
  const h = Math.max(0, Math.min(l.length - 1, i + voice.harmony));
  return { midi: l[i], harmonyMidi: l[h], freq: hz(l[i]), harmony: hz(l[h]) };
}

/**
 * The three notes of a boost triple: the chord of the bar the music is on, played one
 * note at a time going up. Each triple in a streak starts one chord tone higher than
 * the last, so a streak climbs through the chords as the loop moves through them.
 * `streak` is 1 for the first triple. Returns hertz for taps one, two and three.
 */
export function tripleNotes(absBeat: number, streak: number): number[] {
  const l = ladder(Math.floor(absBeat / 4), 4);
  const base = Math.max(0, Math.min(l.length - 3, streak - 1));
  return [l[base], l[base + 1], l[base + 2]].map(hz);
}
