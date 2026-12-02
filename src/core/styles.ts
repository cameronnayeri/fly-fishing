// The music's arrangements. The built-in loop plays one of these; on the island each area
// has its own, and the music fades from one to the next as you cross between areas.
//
// They all share the four chords (Am, F, C, G), so every boost note and hit sound fits
// and two of them fading over each other never clash. Each has a 16-bar form: an A part
// (eight bars of groove), a B part (eight bars with a lead tune over it), and a fill at
// the end of every fourth bar, so it does not sound like four bars on repeat.
//
// Written without being heard (see PROGRESS.md). Short notes only: no held tones.

import { hiss, kick, tone } from './audio';

/**
 * Plays one eighth-note step. `step` counts from beat 0, `bar` is the chord (0-3),
 * `form` the bar in the 16-bar form (0-15), `spb` seconds per beat now.
 */
export type Style = (step: number, t: number, g: AudioNode, bar: number, form: number, spb: number) => void;

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

// The four chords: the bass root, the three chord tones, and two colour notes (a 7th and a 9th).
const CHORDS = [
  { root: 45, tones: [57, 60, 64], ext: [67, 71] }, // Am
  { root: 41, tones: [57, 60, 65], ext: [64, 67] }, // F
  { root: 48, tones: [55, 60, 64], ext: [59, 62] }, // C
  { root: 43, tones: [55, 59, 62], ext: [57, 65] }, // G
];
// A minor pentatonic: fits all four chords, so tunes made from it never clash.
const PENT = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];

/**
 * A tune: sixteen eighth notes (two bars) as letters, '.' a rest, 'a' the lowest note of
 * PENT, 'b' the next and so on. `up` moves it by octaves.
 */
function tune(s: string, up = 0): (step: number) => number | null {
  return (step) => {
    const ch = s[step % 16];
    if (!ch || ch === '.') return null;
    return PENT[ch.charCodeAt(0) - 97] + up * 12;
  };
}

const snare = (t: number, g: AudioNode, vol = 0.11): void => {
  hiss(t, 0.11, vol * 2.9, 1900, g);
  tone(190, t, 0.05, vol * 0.7, 'triangle', g);
};
const hat = (t: number, g: AudioNode, vol: number, freq = 7800): void => hiss(t, 0.025, vol, freq, g);
/** A fill on the last beat of every fourth bar: two or four quick hits. */
const fill = (step: number, t: number, g: AudioNode, form: number, spb: number, kind: 'snare' | 'tom' | 'click'): void => {
  if (form % 4 !== 3 || step % 8 < 6) return;
  for (let k = 0; k < 2; k++) {
    const at = t + (k * spb) / 4;
    if (kind === 'snare') snare(at, g, 0.06 + k * 0.02);
    else if (kind === 'tom') tone(150 - k * 30 - (step % 2) * 20, at, 0.12, 0.1, 'triangle', g, 70);
    else tone(2200 - k * 400, at, 0.02, 0.03, 'square', g);
  }
};

// ---------------------------------------------------------------- the lake (as it always was)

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

// ---------------------------------------------------------------- the island

// 0 The open sea: wide and sparse, waves, and a whale call sliding between notes.
const seaCall = tune('e.......d...c...');
const sea: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 0.45, g);
  if (s === 0 && bar % 2 === 0) hiss(t, spb * 2.4, 0.06, 600, g, 0.7);
  if (s === 0 || s === 4) tone(hz(c.root), t, 0.3, 0.12, 'triangle', g);
  if (s === 0 || s === 3 || s === 6) tone(hz(c.tones[(s / 3) % 3] + 12), t, 0.4, 0.03, 'sine', g);
  if (s === 5) hat(t, g, 0.03);
  const n = form >= 8 ? seaCall(step) : null;
  if (n) tone(hz(n), t, spb * 1.2, 0.03, 'sine', g, hz(n - 2)); // the call bends down
};

// 1 Turquoise Cove: sunny island drums, ukulele strums, a steel-drum tune in the B part.
const coveTune = tune('h.g.e.d.e...c.d.');
const coveTune2 = tune('e.g.h.i.h.g.e...');
const cove: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0 || s === 4) kick(t, 0.7, g);
  if (s === 2 || s === 6 || s === 7) tone(1800, t, 0.02, 0.03, 'square', g); // rim click
  hat(t, g, step % 2 ? 0.04 : 0.07, 9000); // shaker
  if (s === 0) tone(hz(c.root), t, 0.22, 0.15, 'triangle', g);
  if (s === 5) tone(hz(c.root + 7), t, 0.12, 0.09, 'triangle', g);
  // ukulele: a quick strum (the chord's notes a hair apart) on the off-beats
  if (s === 1 || s === 3 || s === 6) c.tones.forEach((n, i) => tone(hz(n + 12), t + i * 0.012, 0.1, 0.014, 'triangle', g));
  const n = form >= 8 ? (form % 4 < 2 ? coveTune : coveTune2)(step) : null;
  if (n) {
    tone(hz(n), t, 0.16, 0.04, 'triangle', g);
    tone(hz(n + 12), t, 0.08, 0.014, 'sine', g); // the steel drum's ring
  }
  fill(step, t, g, form, spb, 'click');
};

// 2 Red Canyon: a dusty gallop, a twangy pluck, and a whistled tune that bends into its notes.
const whistle = tune('e...g.h.g...e.d.');
const whistle2 = tune('h...i.h.g.e.d...');
const canyon: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s % 2 === 0) kick(t, 0.6, g);
  if (s === 2 || s === 6) snare(t, g, 0.09);
  if (s === 3 || s === 7) hat(t, g, 0.05); // the gallop: da-da-DUM
  if (s === 5) hat(t, g, 0.08);
  if (s % 2 === 0) tone(hz(c.root + (s % 4 === 2 ? 7 : 0)), t, 0.18, 0.14, 'triangle', g);
  if (s === 0 || s === 3 || s === 6) {
    const n = hz(c.tones[s === 3 ? 1 : s === 6 ? 2 : 0]);
    tone(n * 1.06, t, 0.18, 0.03, 'sawtooth', g, n); // bends down into the note
  }
  const n = form >= 8 ? (form % 4 < 2 ? whistle : whistle2)(step) : null;
  if (n) tone(hz(n + 12) * 0.97, t, spb * 0.9, 0.035, 'sine', g, hz(n + 12)); // whistled: slides up into it
  fill(step, t, g, form, spb, 'snare');
};

// 3 Glow Gorge and the caves: dark and dripping, glass notes, every note answered by an echo.
const DRIPS = [0, 3, 6, 11, 13];
const glass = tune('i.....h...f.....', 0);
const gorge: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 16;
  if (step % 8 === 0) kick(t, 0.5, g);
  if (step % 8 === 0) tone(hz(c.root), t, spb * 1.2, 0.13, 'triangle', g);
  if (step % 2 === 1) hat(t, g, 0.018, 5200);
  if (form >= 4 && step % 8 === 4) hiss(t, 0.08, 0.05, 1200, g); // a far-off knock
  const echo = (n: number, vol: number): void => {
    tone(hz(n), t, 0.12, vol, 'sine', g);
    tone(hz(n), t + (3 * spb) / 4, 0.12, vol * 0.4, 'sine', g); // three sixteenths later
    tone(hz(n), t + (6 * spb) / 4, 0.12, vol * 0.15, 'sine', g);
  };
  if (DRIPS.includes(s)) echo(c.tones[s % 3] + 24, 0.03);
  const n = form >= 8 ? glass(step) : null;
  if (n) echo(n + 12, 0.035);
};

// 4 Frog Swamp: low and murky, a slack banjo, a marimba, and the frogs.
const banjo = tune('a.c.d.c.a...e.d.');
const swamp: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0 || s === 5) kick(t, 0.6, g);
  if (s === 4) hiss(t, 0.09, 0.12, 900, g);
  if (s % 2 === 1) hat(t, g, 0.03, 4000);
  if (s === 0) tone(hz(c.root), t, 0.3, 0.15, 'triangle', g);
  if (s === 1 || s === 4 || s === 6) tone(hz(c.tones[s % 3]), t, 0.25, 0.05, 'triangle', g); // marimba
  if ((s === 3 || s === 7) && bar % 2 === 1) tone(hz(c.root + 12), t, 0.12, 0.035, 'square', g, hz(c.root + 6)); // croak
  if (form % 8 === 6 && s === 2) for (let k = 0; k < 3; k++) tone(hz(c.root + 24 - k), t + k * spb * 0.17, 0.06, 0.02, 'square', g, hz(c.root + 19)); // a chorus of little frogs
  const n = form >= 8 ? banjo(step) : null;
  if (n) tone(hz(n + 12), t, 0.09, 0.03, 'sawtooth', g);
  fill(step, t, g, form, spb, 'tom');
};

// 5 Valley Town: quaint, an oom-pah bass, an accordion and a music box.
const box = tune('h.i.h.g.e.g.h...');
const box2 = tune('i.h.g.e.d.e.g...');
const town: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 0.5, g);
  hat(t, g, step % 2 ? 0.025 : 0.04);
  if (s === 0 || s === 4) tone(hz(c.root), t, 0.18, 0.14, 'triangle', g);
  if (s === 2 || s === 6) for (const n of c.tones) {
    // accordion: two reeds a little out of tune with each other
    tone(hz(n), t, 0.14, 0.014, 'square', g);
    tone(hz(n) * 1.004, t, 0.14, 0.01, 'square', g);
  }
  const n = form >= 8 ? (form % 4 < 2 ? box : box2)(step) : form < 8 && step % 4 === 0 ? c.tones[(step / 4) % 3] + 12 : null;
  if (n) tone(hz(n + 12), t, 0.3, 0.03, 'sine', g);
  fill(step, t, g, form, spb, 'click');
};

// 6 Blue Falls: flowing, a harp that runs up at every chord, rushing water on the beat.
const RIPPLE = [0, 1, 2, 3, 2, 1, 3, 0];
const fallsTune = tune('e.g.h.i.k...i.h.');
const falls: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  const notes = [...c.tones, c.ext[0]];
  if (s === 0 || s === 4) kick(t, 0.5, g);
  if (s === 6) snare(t, g, 0.06);
  if (s % 2 === 0) hiss(t, 0.4, 0.02, 2500, g, 0.8);
  if (s === 0) tone(hz(c.root), t, 0.25, 0.14, 'triangle', g);
  if (s === 5) tone(hz(c.root + 12), t, 0.1, 0.07, 'triangle', g);
  tone(hz(notes[RIPPLE[s]] + 12), t, 0.35, 0.03, 'sine', g);
  // a harp run up the chord at the top of every other bar
  if (s === 0 && form % 2 === 0) [...c.tones, ...c.tones.map((x) => x + 12)].forEach((n, i) => tone(hz(n + 12), t + i * spb * 0.08, 0.2, 0.012, 'triangle', g));
  const n = form >= 8 ? fallsTune(step) : null;
  if (n) tone(hz(n + 12), t, 0.25, 0.03, 'triangle', g);
  fill(step, t, g, form, spb, 'snare');
};

// 7 The Mountain: big and grand, heavy drums, toms, brass stabs, a horn call in the B part.
const horn = tune('e...h...g.e.d...');
const mountain: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 1, g);
  if (s === 5 || s === 6) kick(t, 0.6, g);
  if (s === 2 || s === 6) snare(t, g, 0.14);
  if (form >= 8) hat(t, g, 0.05);
  if (s % 2 === 0) tone(hz(c.root - (s === 0 ? 12 : 0)), t, 0.3, 0.15, 'triangle', g);
  if (s === 0 || s === 5) for (const n of c.tones) tone(hz(n), t, s === 0 ? 0.35 : 0.15, 0.022, 'sawtooth', g); // brass
  const n = form >= 8 ? horn(step) : null;
  if (n) tone(hz(n), t, spb * 0.9, 0.03, 'sawtooth', g);
  fill(step, t, g, form, spb, 'tom');
};

// 7 at the top: the summit, very slow. Soft low drums, wide chords picked out one note at a time.
const summitTune = tune('h.......g.......');
const summit: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 0) kick(t, 0.4, g);
  if (s === 4 && form % 2 === 1) hiss(t, 0.2, 0.05, 1400, g);
  if (s === 0) tone(hz(c.root), t, spb * 1.5, 0.12, 'triangle', g);
  // the chord, one note at a time, slow and high
  if (s % 2 === 0) tone(hz([...c.tones, c.ext[1]][s / 2] + 12), t, spb * 0.9, 0.022, 'sine', g);
  const n = form >= 8 ? summitTune(step) : null;
  if (n) tone(hz(n + 12), t, spb * 1.4, 0.03, 'triangle', g);
};

// 8 Sky Island: dreamy and weightless, no drums but a whisper, high bells.
const bells = tune('k...i...h...i...');
const sky: Style = (step, t, g, bar, form) => {
  const c = CHORDS[bar];
  const s = step % 8;
  if (s === 2 || s === 6) hat(t, g, 0.02, 10000);
  if (s === 0) tone(hz(c.root + 12), t, 0.8, 0.08, 'sine', g);
  tone(hz(c.tones[2 - (s % 3)] + 24), t, 0.5, 0.025, 'sine', g);
  if (s === 7) tone(hz(c.ext[1] + 24), t, 0.4, 0.02, 'sine', g);
  const n = form >= 8 ? bells(step) : null;
  if (n) {
    tone(hz(n + 12), t, 0.9, 0.025, 'sine', g);
    tone(hz(n + 24), t, 0.5, 0.008, 'sine', g);
  }
};

// Omar mode: nightcore / EDM. Four on the floor, an off-beat saw bass, detuned supersaw
// stabs, a fast high arpeggio, and every 16 bars a snare roll that builds into a drop.
const ARP16 = [0, 1, 2, 3, 2, 1, 3, 2];
const omarStyle: Style = (step, t, g, bar, form, spb) => {
  const c = CHORDS[bar];
  const s = step % 8;
  const build = form >= 14; // the last two bars of the form: the build
  const drop = form === 0 || form === 8; // the first bar after it hits hardest
  if (s % 2 === 0 && !(form === 15)) kick(t, drop && s === 0 ? 1.1 : 0.9, g);
  if ((s === 2 || s === 6) && !build) snare(t, g, 0.12);
  if (build) {
    // the roll: sixteenths, then thirty-seconds, getting louder
    const n = form === 14 ? 2 : 4;
    for (let k = 0; k < n; k++) snare(t + (k * spb) / (n * 2), g, 0.05 + 0.06 * ((s * n + k) / (8 * n)));
    if (s === 0 && form === 14) hiss(t, spb * 8, 0.05, 6000, g, 0.2); // the riser
  }
  hat(t + spb / 4, g, 0.04, 9500); // the sixteenth between
  if (s % 2 === 1) hat(t, g, 0.09, 7000); // the open hat on the off-beat
  if (s % 2 === 1) tone(hz(c.root + 12), t, spb * 0.35, 0.09, 'sawtooth', g); // off-beat bass
  if (s === 0 || s === 3 || s === 6) for (const n of c.tones) for (const d of [0.994, 1, 1.006]) tone(hz(n + 12) * d, t, spb * 0.3, 0.008, 'sawtooth', g); // supersaw
  const notes = [...c.tones, c.ext[1]];
  tone(hz(notes[ARP16[s]] + 24), t, spb * 0.2, 0.022, 'square', g); // nightcore arp, high
  tone(hz(notes[ARP16[(s + 3) % 8]] + 24), t + spb / 4, spb * 0.2, 0.016, 'square', g);
};

export const STYLES: Record<string, Style> = { lake, sea, cove, canyon, gorge, swamp, town, falls, mountain, summit, sky, omar: omarStyle };

/** The arrangement for each island area (data/island AREA_NAMES order). The summit has its own. */
export const AREA_STYLES = ['sea', 'cove', 'canyon', 'gorge', 'swamp', 'town', 'falls', 'mountain', 'sky'];
