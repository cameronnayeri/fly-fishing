// Fish (SPEC 7). Graybox has one species in three sizes.
// A "phrase" is four beats of moves. The fight generator strings phrases together.
// `at` and `len` are in beats; halves are eighth notes.

import type { FlyFamily } from './flies';

export type Size = 'small' | 'medium' | 'large';

export interface PhraseEvent {
  at: number; // beat inside the phrase (0 to 3.5)
  kind: 'tap' | 'run' | 'jump' | 'roll' | 'spin'; // roll: hit as many times as you can; spin: circle the fish
  len?: number; // runs: how many beats the run lasts
  move: 'shake' | 'dart' | 'none'; // shake = small head shake, dart = a real move
  back?: boolean; // runs: out along the track and straight back down it (an echo run)
  still?: boolean; // runs: the fish holds in one place and you hold with it (a sticky hold)
}

export interface Phrase {
  name: string;
  events: PhraseEvent[];
}

export interface Species {
  key: string;
  name: string;
  likes: FlyFamily[];
  sizes: Record<Size, { beats: number; cm: [number, number]; jumps: number; phrases: Record<string, number> }>;
  sizeOdds: Record<Size, number>;
}

const tap = (at: number, move: 'shake' | 'dart' = 'dart'): PhraseEvent => ({ at, kind: 'tap', move });
const run = (at: number, len: number): PhraseEvent => ({ at, kind: 'run', len, move: 'dart' });
const echo = (at: number, len: number): PhraseEvent => ({ at, kind: 'run', len, move: 'dart', back: true });
const hold = (at: number, len: number): PhraseEvent => ({ at, kind: 'run', len, move: 'none', still: true });
const roll = (at: number, len: number): PhraseEvent => ({ at, kind: 'roll', len, move: 'dart' });
const spin = (at: number, len: number): PhraseEvent => ({ at, kind: 'spin', len, move: 'dart' });

export const PHRASES: Record<string, Phrase> = {
  // quarter notes
  q2: { name: 'q2', events: [tap(0), tap(2)] },
  q3: { name: 'q3', events: [tap(0), tap(1, 'shake'), tap(2)] },
  q4: { name: 'q4', events: [tap(0), tap(1), tap(2), tap(3)] },
  // eighth notes
  dbl: { name: 'dbl', events: [tap(0), tap(0.5, 'shake'), tap(2), tap(3)] },
  dbl2: { name: 'dbl2', events: [tap(0), tap(1), tap(1.5, 'shake'), tap(3)] },
  trip: { name: 'trip', events: [tap(0), tap(0.5, 'shake'), tap(1, 'shake'), tap(2), tap(3)] },
  gallop: { name: 'gallop', events: [tap(0), tap(1), tap(1.5, 'shake'), tap(2), tap(3), tap(3.5, 'shake')] },
  // runs
  run2: { name: 'run2', events: [run(0, 2), tap(3)] },
  run3: { name: 'run3', events: [run(0, 2.5), tap(3.5, 'shake')] },
  runrun: { name: 'runrun', events: [run(0, 1.5), tap(2), run(2.5, 1)] },
  // special
  // The fish runs, then leaps at the end of the run: hold along the track, let go as it jumps.
  jump: { name: 'jump', events: [run(0, 2), { at: 2, kind: 'jump', move: 'none' }] },
  open: { name: 'open', events: [tap(0), tap(2)] },
  // Area moves (docs/research/rhythm-mechanics.md).
  // Red Canyon: echo runs, out and back like a slider's reverse arrow.
  echo2: { name: 'echo2', events: [echo(0, 2), tap(3)] },
  echo3: { name: 'echo3', events: [echo(0, 3), tap(3.5, 'shake')] },
  // Frog Swamp: off-beat croaks, and sticky holds.
  offb: { name: 'offb', events: [tap(0.5), tap(1.5), tap(2.5), tap(3.5, 'shake')] },
  croak: { name: 'croak', events: [tap(0), tap(1.5), tap(2.5, 'shake'), tap(3.5)] },
  hold2: { name: 'hold2', events: [hold(0, 2), tap(3)] },
  // Blue Falls: streams, quick runs of eighth notes.
  stream: { name: 'stream', events: [tap(0), tap(0.5, 'shake'), tap(1, 'shake'), tap(1.5, 'shake'), tap(2), tap(3)] },
  stream2: { name: 'stream2', events: [tap(0), tap(0.5, 'shake'), tap(1, 'shake'), tap(1.5, 'shake'), tap(2, 'shake'), tap(2.5, 'shake'), tap(3)] },
  // Sky Island and the summit: the long count, sparse notes and long holds.
  lone: { name: 'lone', events: [tap(0)] },
  hold3: { name: 'hold3', events: [hold(0, 3)] },
  slow: { name: 'slow', events: [tap(0), tap(3)] },
  // Valley Town: drumrolls, as many hits as you can while it lasts.
  roll2: { name: 'roll2', events: [tap(0), roll(1, 2)] },
  roll3: { name: 'roll3', events: [roll(0, 3)] },
  // The Mountain: whirlpools, circle the fish with the mouse.
  spin2: { name: 'spin2', events: [tap(0), spin(1, 2)] },
  spin3: { name: 'spin3', events: [spin(0, 3)] },
};

export const FISH: Record<string, Species> = {
  brook: {
    key: 'brook',
    name: 'Brook trout',
    likes: ['streamer', 'nymph', 'dry'],
    sizeOdds: { small: 0.5, medium: 0.35, large: 0.15 },
    sizes: {
      small: { beats: 16, cm: [15, 22], jumps: 0, phrases: { q2: 1, q3: 3, q4: 2, run2: 2, dbl: 1 } },
      medium: { beats: 24, cm: [23, 33], jumps: 1, phrases: { q3: 1, q4: 2, dbl: 3, dbl2: 3, run2: 2, run3: 2, trip: 1 } },
      large: { beats: 32, cm: [34, 45], jumps: 2, phrases: { q4: 1, dbl: 2, dbl2: 2, trip: 3, gallop: 3, run3: 2, runrun: 2 } },
    },
  },
};
