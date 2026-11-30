// Fish (SPEC 7). Graybox has one species in three sizes.
// A "phrase" is four beats of moves. The fight generator strings phrases together.

import type { FlyFamily } from './flies';

export type Size = 'small' | 'medium' | 'large';

export interface PhraseEvent {
  at: number; // beat inside the phrase (0..3)
  kind: 'tap' | 'run' | 'jump';
  len?: number; // runs: how many beats the run lasts
  move: 'shake' | 'dart' | 'none'; // shake = small head shake, dart = a real move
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

export const PHRASES: Record<string, Phrase> = {
  rest: { name: 'rest', events: [{ at: 0, kind: 'tap', move: 'dart' }] },
  dart2: { name: 'dart2', events: [{ at: 0, kind: 'tap', move: 'dart' }, { at: 2, kind: 'tap', move: 'dart' }] },
  dart4: {
    name: 'dart4',
    events: [0, 1, 2, 3].map((at) => ({ at, kind: 'tap' as const, move: 'dart' as const })),
  },
  shake3: {
    name: 'shake3',
    events: [
      { at: 0, kind: 'tap', move: 'dart' },
      { at: 1, kind: 'tap', move: 'shake' },
      { at: 2, kind: 'tap', move: 'shake' },
    ],
  },
  run2: { name: 'run2', events: [{ at: 0, kind: 'run', len: 2, move: 'dart' }, { at: 3, kind: 'tap', move: 'dart' }] },
  run3: { name: 'run3', events: [{ at: 0, kind: 'run', len: 3, move: 'dart' }] },
  jump: { name: 'jump', events: [{ at: 0, kind: 'tap', move: 'dart' }, { at: 2, kind: 'jump', move: 'none' }] },
};

export const FISH: Record<string, Species> = {
  brook: {
    key: 'brook',
    name: 'Brook trout',
    likes: ['streamer', 'nymph', 'dry'],
    sizeOdds: { small: 0.5, medium: 0.35, large: 0.15 },
    sizes: {
      small: { beats: 16, cm: [15, 22], jumps: 0, phrases: { rest: 2, dart2: 3, shake3: 2, run2: 1 } },
      medium: { beats: 24, cm: [23, 33], jumps: 1, phrases: { rest: 1, dart2: 3, shake3: 2, run2: 2, run3: 1 } },
      large: { beats: 32, cm: [34, 45], jumps: 1, phrases: { dart2: 3, shake3: 2, run2: 2, run3: 2, dart4: 1 } },
    },
  },
};
