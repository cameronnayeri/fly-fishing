// The one river (SPEC 4), laid out in screen pixels (480x270) to match Cameron's sketch:
// falls top center dropping into a pool, a side arm coming in from the upper left, the
// river running out to the lower right, the angler on the near bank, lower left.
// The 3D graybox is built FROM these screen shapes, so this file is the layout.

export interface Pt {
  x: number;
  y: number;
}

/** The water's edge, clockwise. */
export const WATER: Pt[] = [
  { x: 0, y: 62 }, { x: 28, y: 68 }, { x: 78, y: 74 }, { x: 106, y: 79 }, { x: 147, y: 88 },
  { x: 163, y: 96 }, { x: 172, y: 118 }, { x: 178, y: 132 }, { x: 253, y: 150 }, { x: 300, y: 158 },
  { x: 350, y: 166 }, { x: 410, y: 180 }, { x: 480, y: 188 }, { x: 480, y: 270 }, { x: 368, y: 270 },
  { x: 310, y: 236 }, { x: 255, y: 223 }, { x: 167, y: 207 }, { x: 130, y: 195 }, { x: 68, y: 178 },
  { x: 55, y: 167 }, { x: 47, y: 129 }, { x: 0, y: 115 },
];

/** Where the falls meet the pool (the cliff foot), left to right. */
export const FALLS_FOOT: Pt[] = [{ x: 178, y: 132 }, { x: 253, y: 150 }];
/** Screen height of the cliff top above the falls. */
export const CLIFF_TOP_Y = 58;

export interface Rock extends Pt {
  r: number; // screen radius
}

export const ROCKS: Rock[] = [
  { x: 368, y: 214, r: 14 }, // the big midstream rock
  { x: 205, y: 168, r: 8 }, // in the pool
  { x: 92, y: 96, r: 7 }, // in the side arm
];

/** Bank rocks and bushes (scenery only). */
export const BANK_ROCKS: Rock[] = [
  { x: 82, y: 186, r: 9 }, { x: 226, y: 230, r: 8 }, { x: 384, y: 150, r: 12 }, { x: 46, y: 228, r: 6 },
];
export const BUSHES: Rock[] = [
  { x: 20, y: 160, r: 16 }, { x: 140, y: 74, r: 14 }, { x: 330, y: 120, r: 12 }, { x: 440, y: 150, r: 14 },
];

export interface FlowPath {
  pts: Pt[];
  speed: number; // px per second
}

/** The current. A drifting fly follows the nearest of these. */
export const FLOWS: FlowPath[] = [
  { pts: [{ x: 0, y: 90 }, { x: 60, y: 98 }, { x: 120, y: 112 }, { x: 165, y: 140 }, { x: 215, y: 172 }, { x: 290, y: 202 }, { x: 380, y: 234 }, { x: 480, y: 262 }], speed: 24 },
  { pts: [{ x: 215, y: 146 }, { x: 240, y: 166 }, { x: 300, y: 190 }, { x: 400, y: 216 }, { x: 480, y: 236 }], speed: 30 },
  { pts: [{ x: 255, y: 156 }, { x: 330, y: 172 }, { x: 410, y: 190 }, { x: 480, y: 202 }], speed: 34 },
];

/** Where fish hold (SPEC 4): the pool, a mid-river seam, and behind the big rock. */
export const SPOTS: Pt[] = [
  { x: 224, y: 158 },
  { x: 298, y: 199 },
  { x: 404, y: 230 },
];

/** The angler's feet, and the rod tip when the rod is held up. */
export const ANGLER: Pt = { x: 112, y: 206 };
export const ROD_TIP: Pt = { x: 140, y: 168 };
