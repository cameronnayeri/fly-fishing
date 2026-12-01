// The music's arrangements. The built-in loop plays one of these; on the island each area
// has its own, and the music fades from one to the next as you cross between areas.
//
// They all share the tempo and the four chords (Am, F, C, G), so every boost note and
// every hit sound still fits, the beat never moves, and two of them fading over each
// other never clash. What changes is the feel: the drums, the bass line, the instrument
// and how high or low it sits.
//
// Written without being heard (see PROGRESS.md). Short notes only: no held tones.

import { TUNING } from '../tuning';
import { hiss, kick, tone } from './audio';

/** Plays one eighth-note step of an arrangement. `step` counts from beat 0, `bar` is 0-3. */
export type Style = (step: number, t: number, g: AudioNode, bar: number) => void;

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

// The four chords: the bass root, the three chord tones, and two colour notes (a 7th and a 9th).
const CHORDS = [
  { root: 45, tones: [57, 60, 64], ext: [67, 71] }, // Am
  { root: 41, tones: [57, 60, 65], ext: [64, 67] }, // F
  { root: 48, tones: [55, 60, 64], ext: [59, 62] }, // C
  { root: 43, tones: [55, 59, 62], ext: [57, 65] }, // G
];

const snare = (t: number, g: AudioNode, vol = 0.11): void => {
  hiss(t, 0.11, vol * 2.9, 1900, g);
  tone(190, t, 0.05, vol * 0.7, 'triangle', g);
};
const hat = (t: number, g: AudioNode, vol: number, freq = 7800): void => hiss(t, 0.025, vol, freq, g);

// The lake's loop, as it always was.
const ARP_ORDER = [0, 1, 2, 1, 0, 2, 1, 2];
const lake: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const inBar = (step / 2) % 4;
  if (inBar === 0) kick(t, 0.9, g);
  if (inBar === 2) kick(t, 0.75, g);
  if (inBar === 1.5) kick(t, 0.35, g);
  if (inBar === 1 || inBar === 3) snare(t, g);
  hat(t, g, step % 2 ? 0.05 : 0.09);
  if (step % 2 === 0) tone(hz(c.root), t, 0.2, 0.15, 'triangle', g);
  else tone(hz(c.root + 12), t, 0.08, 0.05, 'triangle', g);
  tone(hz(c.tones[ARP_ORDER[step % 8]] + 12), t, 0.1, 0.028, 'square', g);
};

// 0 The open sea: wide and sparse, a wave of noise every other bar.
const sea: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 0.45, g);
  if (s === 0 && bar % 2 === 0) hiss(t, 1.2, 0.06, 600, g, 0.7);
  if (s === 0 || s === 4) tone(hz(c.root), t, 0.3, 0.12, 'triangle', g);
  if (s === 0 || s === 3 || s === 6) tone(hz(c.tones[(s / 3) % 3] + 12), t, 0.4, 0.03, 'sine', g);
  if (s === 5) hat(t, g, 0.03);
};

// 1 Turquoise Cove: sunny, island drums, a steel-drum pluck.
const STEEL = [0, 1, 2, 1, 2, 0, 1, 2];
const cove: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0 || s === 4) kick(t, 0.7, g);
  if (s === 2 || s === 6 || s === 7) tone(1800, t, 0.02, 0.03, 'square', g); // rim click
  hat(t, g, step % 2 ? 0.04 : 0.07, 9000); // shaker
  if (s === 0) tone(hz(c.root), t, 0.22, 0.15, 'triangle', g);
  if (s === 5) tone(hz(c.root + 7), t, 0.12, 0.09, 'triangle', g);
  const n = c.tones[STEEL[s]] + 12;
  tone(hz(n), t, 0.14, 0.035, 'triangle', g);
  tone(hz(n + 12), t, 0.08, 0.012, 'sine', g);
};

// 2 Red Canyon: a driving, dusty gallop with a twangy pluck.
const canyon: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s % 2 === 0) kick(t, 0.6, g);
  if (s === 2 || s === 6) snare(t, g, 0.09);
  if (s % 2 === 1) hat(t, g, 0.06);
  if (s % 2 === 0) tone(hz(c.root + (s % 4 === 2 ? 7 : 0)), t, 0.18, 0.14, 'triangle', g);
  if (s === 0 || s === 3 || s === 6) {
    const n = hz(c.tones[s === 3 ? 1 : s === 6 ? 2 : 0]);
    tone(n * 1.06, t, 0.18, 0.03, 'sawtooth', g, n); // bends down into the note
  }
};

// 3 Glow Gorge and the caves: dark and dripping, every note answered by its echo.
const DRIPS = [0, 3, 6, 11, 13];
const gorge: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 16;
  if (step % 8 === 0) kick(t, 0.5, g);
  if (step % 8 === 0) tone(hz(c.root), t, 0.6, 0.13, 'triangle', g);
  if (step % 2 === 1) hat(t, g, 0.018, 5200);
  if (DRIPS.includes(s)) {
    const n = hz(c.tones[s % 3] + 24);
    tone(n, t, 0.12, 0.03, 'sine', g);
    tone(n, t + (3 * 60) / TUNING.music.bpm / 4, 0.12, 0.012, 'sine', g); // the echo, three sixteenths later
  }
};

// 4 Frog Swamp: low and murky, a marimba, and the frogs.
const swamp: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0 || s === 5) kick(t, 0.6, g);
  if (s === 4) hiss(t, 0.09, 0.12, 900, g);
  if (s % 2 === 1) hat(t, g, 0.03, 4000);
  if (s === 0) tone(hz(c.root), t, 0.3, 0.15, 'triangle', g);
  if (s === 1 || s === 4 || s === 6) tone(hz(c.tones[s % 3]), t, 0.25, 0.05, 'triangle', g); // marimba
  if ((s === 3 || s === 7) && bar % 2 === 1) tone(hz(c.root + 12), t, 0.12, 0.035, 'square', g, hz(c.root + 6)); // croak
};

// 5 Valley Town: quaint, an oom-pah bass and a music box.
const BOX = [0, -1, 1, 2, -1, 1, 0, 2];
const town: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 0.5, g);
  hat(t, g, step % 2 ? 0.025 : 0.04);
  if (s === 0 || s === 4) tone(hz(c.root), t, 0.18, 0.14, 'triangle', g);
  if (s === 2 || s === 6) for (const n of c.tones) tone(hz(n), t, 0.12, 0.022, 'triangle', g);
  if (BOX[s] >= 0) tone(hz(c.tones[BOX[s]] + 24), t, 0.3, 0.03, 'sine', g);
};

// 6 Blue Falls: flowing, a rippling arpeggio and the rush of water on the beat.
const RIPPLE = [0, 1, 2, 3, 2, 1, 3, 0];
const falls: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  const notes = [...c.tones, c.ext[0]];
  if (s === 0 || s === 4) kick(t, 0.5, g);
  if (s === 6) snare(t, g, 0.06);
  if (s % 2 === 0) hiss(t, 0.4, 0.02, 2500, g, 0.8);
  if (s === 0) tone(hz(c.root), t, 0.25, 0.14, 'triangle', g);
  if (s === 5) tone(hz(c.root + 12), t, 0.1, 0.07, 'triangle', g);
  tone(hz(notes[RIPPLE[s]] + 12), t, 0.35, 0.03, 'sine', g);
};

// 7 The Mountain: big and grand, heavy drums, toms and brass stabs.
const mountain: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 1, g);
  if (s === 5 || s === 6) kick(t, 0.6, g);
  if (s === 2 || s === 6) snare(t, g, 0.14);
  if (s === 7 && bar === 3) tone(130, t, 0.18, 0.12, 'triangle', g, 80); // tom fill
  if (s % 2 === 0) tone(hz(c.root - (s === 0 ? 12 : 0)), t, 0.3, 0.15, 'triangle', g);
  if (s === 0 || s === 5) for (const n of c.tones) tone(hz(n), t, s === 0 ? 0.35 : 0.15, 0.022, 'sawtooth', g); // brass
};

// 8 Sky Island: dreamy and weightless, no drums but a whisper, high bells.
const sky: Style = (step, t, g, bar) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 2 || s === 6) hat(t, g, 0.02, 10000);
  if (s === 0) tone(hz(c.root + 12), t, 0.8, 0.08, 'sine', g);
  tone(hz(c.tones[2 - (s % 3)] + 24), t, 0.5, 0.025, 'sine', g);
  if (s === 7) tone(hz(c.ext[1] + 24), t, 0.4, 0.02, 'sine', g);
};

export const STYLES: Record<string, Style> = { lake, sea, cove, canyon, gorge, swamp, town, falls, mountain, sky };

/** The arrangement for each island area (data/island AREA_NAMES order). */
export const AREA_STYLES = ['sea', 'cove', 'canyon', 'gorge', 'swamp', 'town', 'falls', 'mountain', 'sky'];
