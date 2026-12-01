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
  eyes?: 'side' | 'stalk' | 'one' | 'none';
  extras?: ('lantern' | 'horn' | 'spikes' | 'whiskers' | 'legs' | 'tusks' | 'snout' | 'wings' | 'veil' | 'pad' | 'bell' | 'shell')[];
  glow?: string; // a colour that shines by itself (spots, a lamp), if any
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

/** Where each fish lives, for the fish book (lake fish live in the lake). */
export const WHERE: Record<string, string> = {
  sergeant: 'Turquoise Cove', bonefish: 'Turquoise Cove', glassray: 'Turquoise Cove',
  chub: 'Red Canyon', rainbow: 'Red Canyon', boulderback: 'Red Canyon', emberfin: 'Red Canyon',
  cavefish: 'Glow Gorge and the caves', glowEel: 'Glow Gorge and the caves', lumenmoth: 'Glow Gorge and the caves',
  mudminnow: 'Frog Swamp', gar: 'Frog Swamp', lilyback: 'Frog Swamp', bogwump: 'Frog Swamp, and the lake',
  goldfish: 'Valley Town', koi: 'Valley Town', bellringer: 'Valley Town',
  dace: 'Blue Falls', steelhead: 'Blue Falls', spraywing: 'Blue Falls',
  sculpin: 'The Mountain', char: 'The Mountain', frostjaw: 'The summit lake',
  cloudfin: 'Sky Island', skykoi: 'Sky Island', halcyon: 'Sky Island',
  mackerel: 'The open sea', bluefin: 'The open sea',
};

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

  // ---------------------------------------------------------------- the island
  // Each area's fish fight with that area's move (docs/research/rhythm-mechanics.md).
  // Turquoise Cove: taps and runs.
  {
    key: 'sergeant', name: 'Sergeant Major', kind: 'common', tier: 'small', cm: [10, 18], fight: null,
    mini: { dbl: 1 }, teaches: 'eighth notes',
    blurb: 'Five black bars and a habit of following the boat.',
    look: { len: 13, girth: 5, body: '#e3d24a', belly: '#f4f0c8', fin: '#2b2d36' },
  },
  {
    key: 'bonefish', name: 'Bonefish', kind: 'rare', tier: 'medium', cm: [40, 70],
    blurb: 'Silver on silver sand. You see the shadow before the fish.',
    look: { len: 32, girth: 6, body: '#c9d3d6', belly: '#f2f5f4', fin: '#8ea2a8', extras: ['snout'] },
    fight: { beats: 28, jumps: 1, phrases: { q4: 2, run2: 3, runrun: 2, dbl: 1 } },
    voice: { wave: 'triangle', octave: 3, ring: 0.16, harmony: 2, vol: 0.14 },
  },
  {
    key: 'glassray', name: 'Glass Ray', kind: 'monster', tier: 'large', cm: [120, 200],
    blurb: 'You can read the sand through it. It glides over the cove like a slow thought.',
    look: { len: 40, girth: 7, body: '#bfe8e6', belly: '#e8f7f4', fin: '#f2b6c8', extras: ['wings'] },
    fight: { beats: 40, jumps: 2, phrases: { q4: 2, run2: 3, run3: 2, dbl: 1 } },
    voice: { wave: 'sine', octave: 4, ring: 0.45, harmony: 2, vol: 0.13 },
  },
  // Red Canyon: echo runs.
  {
    key: 'chub', name: 'Creek Chub', kind: 'common', tier: 'small', cm: [12, 24], fight: null,
    mini: { echo2: 1 }, teaches: 'echo runs',
    blurb: 'Swims up the current, thinks better of it, swims back.',
    look: { len: 15, girth: 4.5, body: '#8a7a5a', belly: '#e6d8b8', fin: '#b0563a' },
  },
  {
    key: 'rainbow', name: 'Rainbow Trout', kind: 'rare', tier: 'medium', cm: [30, 60],
    blurb: 'A pink stripe down a speckled side. Leaps at the end of every run.',
    look: { len: 28, girth: 6, body: '#8a9a6a', belly: '#f0e6d0', fin: '#d77a8a' },
    fight: { beats: 28, jumps: 2, phrases: { echo2: 3, echo3: 1, q4: 1, gallop: 2 } },
    voice: { wave: 'triangle', octave: 3, ring: 0.2, harmony: 3, vol: 0.15 },
  },
  {
    key: 'boulderback', name: 'Boulderback', kind: 'monster', tier: 'large', cm: [100, 160],
    blurb: 'Sleeps in the riverbed looking exactly like a rock. Wakes up cross.',
    look: { len: 40, girth: 12, body: '#7a5a48', belly: '#c9a88a', fin: '#5a3c30', extras: ['shell', 'legs'] },
    fight: { beats: 44, jumps: 2, phrases: { echo2: 3, echo3: 2, q4: 1, dbl2: 2 } },
    voice: { wave: 'square', octave: 2, ring: 0.18, harmony: -2, vol: 0.09 },
  },
  {
    key: 'emberfin', name: 'Emberfin', kind: 'monster', tier: 'large', cm: [80, 130],
    blurb: 'Red-gold fins that trail behind it like smoke. When it turns, it glows like a coal.',
    look: { len: 34, girth: 8, body: '#e0662a', belly: '#f6c45a', fin: '#f08a3a', extras: ['veil'], glow: '#ffd27a' },
    fight: { beats: 44, jumps: 3, phrases: { echo2: 2, echo3: 3, gallop: 2, trip: 1 } },
    voice: { wave: 'sawtooth', octave: 3, ring: 0.14, harmony: 4, vol: 0.08 },
  },
  // Glow Gorge and the caves: fading notes (for now, the darker phrases).
  {
    key: 'cavefish', name: 'Blind Cavefish', kind: 'common', tier: 'small', cm: [6, 12], fight: null,
    mini: { trip: 1, q3: 1 }, teaches: 'playing by ear',
    blurb: 'No eyes, pink as a thumb, never once lost.',
    look: { len: 11, girth: 3.5, body: '#e8b8b0', belly: '#f6dcd4', fin: '#d89a92', eyes: 'none' },
  },
  {
    key: 'glowEel', name: 'Glow Eel', kind: 'rare', tier: 'medium', cm: [60, 120],
    blurb: 'A line of green lights moving through the dark, and then not.',
    look: { len: 48, girth: 3.5, body: '#1e3a3a', belly: '#2f5a4a', fin: '#14262a', glow: '#8cf2b0' },
    fight: { beats: 32, jumps: 1, phrases: { run2: 2, run3: 3, runrun: 2, trip: 1 } },
    voice: { wave: 'sine', octave: 3, ring: 0.35, harmony: -2, vol: 0.14 },
  },
  {
    key: 'lumenmoth', name: 'Lumen Moth', kind: 'monster', tier: 'large', cm: [90, 150],
    blurb: 'Soft wide fins dusted with light. It circles your lantern the way moths do.',
    look: { len: 32, girth: 9, body: '#3a3f6b', belly: '#8a90c8', fin: '#c8d0ff', extras: ['wings'], glow: '#bfe4ff' },
    fight: { beats: 44, jumps: 2, phrases: { trip: 2, dbl2: 2, run3: 2, runrun: 2, q4: 1 } },
    voice: { wave: 'sine', octave: 5, ring: 0.5, harmony: 4, vol: 0.11 },
  },
  // Frog Swamp: off-beat croaks and sticky holds.
  {
    key: 'mudminnow', name: 'Mudminnow', kind: 'common', tier: 'small', cm: [6, 12], fight: null,
    mini: { offb: 1 }, teaches: 'off-beats',
    blurb: 'Lives in the mud, breathes the air, keeps its own time.',
    look: { len: 10, girth: 3, body: '#5a5a38', belly: '#b8b48a', fin: '#3e3e28' },
  },
  {
    key: 'gar', name: 'Longnose Gar', kind: 'rare', tier: 'medium', cm: [60, 110],
    blurb: 'All snout. Hangs just under the surface like a stick until it does not.',
    look: { len: 46, girth: 4.5, body: '#6a7a4a', belly: '#d8d4a8', fin: '#4a5a32', extras: ['snout'] },
    fight: { beats: 32, jumps: 2, phrases: { croak: 3, offb: 2, hold2: 2, q4: 1 } },
    voice: { wave: 'square', octave: 2, ring: 0.14, harmony: -3, vol: 0.08, slide: 0.9 },
  },
  {
    key: 'lilyback', name: 'Lilyback', kind: 'monster', tier: 'large', cm: [70, 110],
    blurb: 'A pad grows on its back with a flower on it. Frogs sit on it. It lets them.',
    look: { len: 30, girth: 11, body: '#6a8f5a', belly: '#e0d8a8', fin: '#4a7040', extras: ['pad'] },
    fight: { beats: 40, jumps: 2, phrases: { hold2: 3, croak: 2, offb: 2, q4: 1 } },
    voice: { wave: 'triangle', octave: 2, ring: 0.3, harmony: -2, vol: 0.15 },
  },
  // Valley Town: drumrolls (for now, the busy festival phrases).
  {
    key: 'goldfish', name: 'Town Goldfish', kind: 'common', tier: 'small', cm: [8, 20], fight: null,
    mini: { dbl2: 1 }, teaches: 'a skip in the beat',
    blurb: 'Somebody let it go years ago. It has done well for itself.',
    look: { len: 12, girth: 5, body: '#f08a2a', belly: '#f6c45a', fin: '#f4a65a', extras: ['veil'] },
  },
  {
    key: 'koi', name: 'Koi', kind: 'rare', tier: 'medium', cm: [40, 80],
    blurb: 'White, red and black. Every one in the town lake has a name, and the town will tell you it.',
    look: { len: 30, girth: 7, body: '#f4efe0', belly: '#f4efe0', fin: '#e0442a', extras: ['whiskers'] },
    fight: { beats: 28, jumps: 1, phrases: { dbl: 2, dbl2: 2, gallop: 2, q4: 1 } },
    voice: { wave: 'triangle', octave: 4, ring: 0.18, harmony: 2, vol: 0.13 },
  },
  {
    key: 'bellringer', name: 'Bellringer', kind: 'monster', tier: 'large', cm: [80, 120],
    blurb: 'Its head is a bell and it rings it on the hour. Not quite on the hour.',
    look: { len: 32, girth: 11, body: '#d8a83a', belly: '#f2dc8a', fin: '#8a5a2a', extras: ['bell'] },
    fight: { beats: 44, jumps: 3, phrases: { dbl: 2, dbl2: 2, trip: 2, gallop: 3 } },
    voice: { wave: 'sine', octave: 4, ring: 0.6, harmony: -3, vol: 0.13 },
  },
  // Blue Falls: streams.
  {
    key: 'dace', name: 'Longnose Dace', kind: 'common', tier: 'small', cm: [6, 12], fight: null,
    mini: { stream: 1 }, teaches: 'streams',
    blurb: 'Holds in the fastest water there is, nose down, perfectly still.',
    look: { len: 11, girth: 3, body: '#7a8a9a', belly: '#d8e0e6', fin: '#5a6a7a' },
  },
  {
    key: 'steelhead', name: 'Steelhead', kind: 'rare', tier: 'medium', cm: [50, 90],
    blurb: 'Climbed every terrace of the falls to get here. You can tell.',
    look: { len: 36, girth: 7, body: '#8a9ab0', belly: '#eef0f2', fin: '#c87a8a' },
    fight: { beats: 32, jumps: 3, phrases: { stream: 3, stream2: 1, run2: 2, q4: 1 } },
    voice: { wave: 'triangle', octave: 3, ring: 0.16, harmony: -2, vol: 0.14 },
  },
  {
    key: 'spraywing', name: 'Spraywing', kind: 'monster', tier: 'large', cm: [100, 170],
    blurb: 'Its fins are so long and white that it looks like the waterfall has come loose.',
    look: { len: 42, girth: 8, body: '#e8f0f8', belly: '#ffffff', fin: '#bcd8f0', extras: ['veil', 'wings'] },
    fight: { beats: 48, jumps: 4, phrases: { stream: 3, stream2: 2, run3: 2, runrun: 1 } },
    voice: { wave: 'sine', octave: 5, ring: 0.3, harmony: 3, vol: 0.1 },
  },
  // The Mountain: whirlpools (for now, long runs), and the slow summit.
  {
    key: 'sculpin', name: 'Mottled Sculpin', kind: 'common', tier: 'small', cm: [6, 14], fight: null,
    mini: { run3: 1 }, teaches: 'long runs',
    blurb: 'Big head, big fins, lives under one stone its whole life.',
    look: { len: 11, girth: 4.5, body: '#7a6a4a', belly: '#c8b88a', fin: '#5a4a32', extras: ['wings'] },
  },
  {
    key: 'char', name: 'Arctic Char', kind: 'rare', tier: 'medium', cm: [35, 70],
    blurb: 'Cold water, red belly, white edges on every fin. Only lives where it snows.',
    look: { len: 30, girth: 6.5, body: '#4a5a6a', belly: '#e0442a', fin: '#f4efe0' },
    fight: { beats: 32, jumps: 2, phrases: { run3: 3, runrun: 2, q4: 1, slow: 1 } },
    voice: { wave: 'triangle', octave: 2, ring: 0.3, harmony: 3, vol: 0.15 },
  },
  {
    key: 'frostjaw', name: 'Frostjaw', kind: 'monster', tier: 'large', cm: [160, 240],
    blurb: 'Ice-blue, with a crest of something like glass. It has been in the summit lake since the summit was made.',
    look: { len: 52, girth: 9, body: '#8ab8d8', belly: '#e8f4fa', fin: '#d8f0ff', extras: ['snout', 'spikes'], glow: '#e8faff' },
    fight: { beats: 40, jumps: 2, phrases: { slow: 3, hold3: 2, run3: 2, lone: 1 } },
    voice: { wave: 'sine', octave: 4, ring: 0.8, harmony: 3, vol: 0.13 },
  },
  // Sky Island: the long count.
  {
    key: 'cloudfin', name: 'Cloudfin', kind: 'common', tier: 'small', cm: [8, 16], fight: null,
    mini: { slow: 1, lone: 1 }, teaches: 'keeping time',
    blurb: 'White and soft-edged. Swims as if the water were optional.',
    look: { len: 12, girth: 5, body: '#f4f0f6', belly: '#ffffff', fin: '#e6d8f0', extras: ['veil'] },
  },
  {
    key: 'skykoi', name: 'Sky Koi', kind: 'rare', tier: 'medium', cm: [40, 70],
    blurb: 'Pink and white, the colour of the clouds at the end of the day.',
    look: { len: 28, girth: 7, body: '#f2b6c8', belly: '#fbe8ee', fin: '#f4efe0', extras: ['veil', 'whiskers'] },
    fight: { beats: 24, jumps: 1, phrases: { slow: 3, hold3: 1, lone: 1, q2: 1 } },
    voice: { wave: 'sine', octave: 4, ring: 0.7, harmony: -2, vol: 0.13 },
  },
  {
    key: 'halcyon', name: 'The Halcyon', kind: 'monster', tier: 'large', cm: [220, 340],
    blurb: 'Pale gold and very slow. Nobody has seen it eat. It seems to be listening to something.',
    look: { len: 60, girth: 14, body: '#e8d8a0', belly: '#fbf4dc', fin: '#f4e4b0', extras: ['veil', 'wings'], glow: '#fff2c0' },
    fight: { beats: 40, jumps: 1, phrases: { lone: 2, slow: 3, hold3: 3 } },
    voice: { wave: 'sine', octave: 3, ring: 1.2, harmony: 4, vol: 0.15 },
  },
  // The open sea: a bit of everything.
  {
    key: 'mackerel', name: 'Mackerel', kind: 'common', tier: 'small', cm: [20, 35], fight: null,
    mini: { stream: 1, echo2: 1 }, teaches: 'a bit of everything',
    blurb: 'Comes past in thousands. Wavy stripes like the water it lives in.',
    look: { len: 18, girth: 4, body: '#3a7a8a', belly: '#e8eef0', fin: '#2a4a5a' },
  },
  {
    key: 'bluefin', name: 'Bluefin Tuna', kind: 'rare', tier: 'large', cm: [150, 260],
    blurb: 'Built like a torpedo and about as interested in being caught.',
    look: { len: 56, girth: 11, body: '#2a3a6a', belly: '#dfe6ea', fin: '#e8c43a', extras: ['spikes'] },
    fight: { beats: 48, jumps: 2, phrases: { stream: 2, echo2: 2, croak: 1, run3: 2, gallop: 2, trip: 1 } },
    voice: { wave: 'square', octave: 2, ring: 0.12, harmony: 2, vol: 0.08 },
  },
];

export const POND: Record<string, PondSpecies> = Object.fromEntries(list.map((s) => [s.key, s]));
export const POND_ORDER: string[] = list.map((s) => s.key);

/** What a jump is called. The sillier the creature, the sillier the trick. */
export const TRICKS = ['BACKFLIP', 'BELLY FLOP', 'CORKSCREW', 'TAIL GRAB', '720', 'KICKFLOP', 'FIN STAND', 'THE WORM', 'CANNONBALL', 'FULL SEND'];
