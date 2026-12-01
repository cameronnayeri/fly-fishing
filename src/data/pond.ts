// What lives in the lake. Plain data. Ordinary fish get a little fight (fight: null; see `mini`).
// Rare fish and monsters get the full rhythm fight; `fight` is its shape.

import type { Size } from './fish';
import { TUNING } from '../tuning';

export interface PatternCfg {
  beats: number;
  jumps: number;
  phrases: Record<string, number>;
}

/** How a creature is built out of solid-color shapes (see lake/creature.ts). */
export interface Look {
  len: number; // world units, nose to tail
  girth: number; // body radius
  body: string;
  belly: string;
  fin: string;
  eyes?: 'side' | 'stalk' | 'one';
  extras?: ('lantern' | 'horn' | 'spikes' | 'whiskers' | 'legs' | 'tusks' | 'snout')[];
}

export interface PondSpecies {
  key: string;
  name: string;
  kind: 'common' | 'rare' | 'monster';
  tier: Size; // shadow size, how wary it is
  cm: [number, number];
  blurb: string;
  look: Look;
  fight: PatternCfg | null;
  voice?: Voice; // rare creatures only: what its melody sounds like
  /**
   * Ordinary fish only. Each kind teaches one move of the big fights: `mini` is the
   * phrases its miniature fight is made of (see data/fish.ts PHRASES).
   */
  mini?: Record<string, number>;
  teaches?: string;
  alwaysJumps?: boolean; // its little fight always has a jump in it (that is what it teaches)
  nightOnly?: boolean; // only about after dark
}

/** The shape of an ordinary fish's little fight. A big one, or one that teaches jumps, gets a bar more with a jump in it. */
export function miniCfg(sp: PondSpecies, big: boolean): PatternCfg {
  const long = big || !!sp.alwaysJumps;
  return { beats: TUNING.quick.miniBeats + (long ? 4 : 0), jumps: long ? 1 : 0, phrases: sp.mini ?? { q4: 1 } };
}

/** A creature's instrument. `harmony` is how many chord tones away its second note sits (negative = below). */
export interface Voice {
  wave: 'sine' | 'square' | 'sawtooth' | 'triangle';
  octave: number; // 2 is low, 5 is high
  ring: number; // seconds each note rings
  harmony: number;
  vol: number;
  slide?: number; // each note bends to this fraction of its pitch (a croak or a swoop)
}

const list: PondSpecies[] = [
  {
    key: 'bluegill', name: 'Bluegill', kind: 'common', tier: 'small', cm: [12, 20], fight: null,
    mini: { q4: 1 },
    teaches: 'taps',
    blurb: 'Round, keen, everywhere.',
    look: { len: 14, girth: 5.5, body: '#5d7fa6', belly: '#e0a246', fin: '#3d5878' },
  },
  {
    key: 'perch', name: 'Yellow Perch', kind: 'common', tier: 'small', cm: [15, 28], fight: null,
    mini: { trip: 1 },
    teaches: 'triplets',
    blurb: 'Stripes and an attitude.',
    look: { len: 17, girth: 4.5, body: '#c2a83c', belly: '#efe6b0', fin: '#d9632e' },
  },
  {
    key: 'pumpkinseed', name: 'Pumpkinseed', kind: 'common', tier: 'small', cm: [10, 18], fight: null,
    mini: { run2: 1 },
    teaches: 'holds',
    blurb: 'Small, orange, proud of it.',
    look: { len: 12, girth: 5.5, body: '#d98a3a', belly: '#f0d66a', fin: '#4f8f8a' },
  },
  {
    key: 'bullhead', name: 'Bullhead', kind: 'common', tier: 'small', cm: [20, 35], fight: null, nightOnly: true,
    blurb: 'Only comes out after dark. All whiskers, no manners.',
    look: { len: 18, girth: 5, body: '#4a3f35', belly: '#c9b48a', fin: '#2e2822', extras: ['whiskers'] },
    mini: { q4: 1 },
    teaches: 'let go',
    alwaysJumps: true,
  },
  {
    key: 'bass', name: 'Lunker Bass', kind: 'rare', tier: 'medium', cm: [38, 56],
    blurb: 'The one everybody says they caught.',
    look: { len: 30, girth: 8, body: '#58703a', belly: '#d8d7a8', fin: '#3e5230' },
    fight: { beats: 24, jumps: 1, phrases: { q3: 2, q4: 2, dbl: 2, run2: 2 } },
    voice: { wave: 'triangle', octave: 2, ring: 0.22, harmony: 2, vol: 0.2 },
  },
  {
    key: 'pike', name: 'Northern Pike', kind: 'rare', tier: 'medium', cm: [60, 105],
    blurb: 'A log with teeth.',
    look: { len: 44, girth: 6, body: '#5f7a4a', belly: '#e3dfb5', fin: '#b86a3a', extras: ['snout'] },
    fight: { beats: 32, jumps: 2, phrases: { q4: 2, dbl: 3, dbl2: 3, run2: 2, run3: 2, trip: 1 } },
    voice: { wave: 'square', octave: 3, ring: 0.12, harmony: 1, vol: 0.09 },
  },
  {
    key: 'sturgeon', name: 'Lake Sturgeon', kind: 'rare', tier: 'large', cm: [110, 180],
    blurb: 'Older than the dock. Possibly older than the lake.',
    look: { len: 58, girth: 8, body: '#6b6660', belly: '#cfc8b8', fin: '#4d4944', extras: ['snout', 'whiskers', 'spikes'] },
    fight: { beats: 40, jumps: 2, phrases: { q4: 1, dbl: 1, run2: 3, run3: 3, runrun: 1 } },
    voice: { wave: 'sine', octave: 2, ring: 0.5, harmony: 3, vol: 0.22 },
  },
  {
    key: 'bogwump', name: 'Bogwump', kind: 'monster', tier: 'large', cm: [90, 140],
    blurb: 'Mostly mouth. Lives under the pads and resents visitors.',
    look: { len: 38, girth: 15, body: '#5f8f4a', belly: '#d9d28a', fin: '#3f6a3a', eyes: 'stalk', extras: ['legs'] },
    fight: { beats: 40, jumps: 3, phrases: { q4: 1, dbl: 2, dbl2: 2, trip: 2, run2: 2 } },
    voice: { wave: 'sawtooth', octave: 2, ring: 0.2, harmony: -3, vol: 0.1, slide: 0.84 },
  },
  {
    key: 'snaggletusk', name: 'Snaggletusk', kind: 'monster', tier: 'large', cm: [150, 230],
    blurb: 'Sharpens itself on the rocks. Nobody knows why.',
    look: { len: 54, girth: 9, body: '#a2523c', belly: '#e6c9a0', fin: '#6e2f2a', extras: ['tusks', 'spikes'] },
    fight: { beats: 48, jumps: 4, phrases: { q4: 1, dbl: 2, dbl2: 2, trip: 3, gallop: 3, run3: 2, runrun: 2 } },
    voice: { wave: 'square', octave: 4, ring: 0.09, harmony: 2, vol: 0.07 },
  },
  {
    key: 'kickflipper', name: 'Kickflipper', kind: 'monster', tier: 'large', cm: [70, 110],
    blurb: 'Lives where only show-offs can get to. Lands every trick it tries.',
    look: { len: 36, girth: 8, body: '#e2503a', belly: '#f4d06a', fin: '#2b2d36', extras: ['spikes'] },
    fight: { beats: 40, jumps: 5, phrases: { q4: 1, dbl: 2, trip: 3, gallop: 2, run2: 2, runrun: 1 } },
    voice: { wave: 'sawtooth', octave: 3, ring: 0.1, harmony: 2, vol: 0.08 },
  },
  {
    key: 'lanternjaw', name: 'Lanternjaw', kind: 'monster', tier: 'large', cm: [180, 300], nightOnly: true,
    blurb: 'Should be a mile under the sea. Is in a pond. Will not explain.',
    look: { len: 50, girth: 14, body: '#4a3d6b', belly: '#7a6aa0', fin: '#2f2748', eyes: 'one', extras: ['lantern', 'tusks'] },
    fight: { beats: 56, jumps: 4, phrases: { dbl: 2, dbl2: 2, trip: 3, gallop: 3, run2: 1, run3: 2, runrun: 2 } },
    voice: { wave: 'sine', octave: 4, ring: 0.7, harmony: 4, vol: 0.14 },
  },
];

export const POND: Record<string, PondSpecies> = Object.fromEntries(list.map((s) => [s.key, s]));
export const POND_ORDER: string[] = list.map((s) => s.key);

/** What a jump is called. The sillier the creature, the sillier the trick. */
export const TRICKS = ['BACKFLIP', 'BELLY FLOP', 'CORKSCREW', 'TAIL GRAB', '720', 'KICKFLOP', 'FIN STAND', 'THE WORM', 'CANNONBALL', 'FULL SEND'];
