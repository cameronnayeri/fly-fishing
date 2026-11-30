// The one river (SPEC 4), laid out in screen pixels (480x270). Second pass: zoomed in so
// the water fills about two thirds of the screen. Still Cameron's sketch: falls top
// center dropping into a pool, a side arm coming in from the left, the river running
// out to the lower right, the angler on the near bank at the lower left.
// The 3D graybox is built FROM these screen shapes, so this file is the layout.

export interface Pt {
  x: number;
  y: number;
}

/** The water's edge, clockwise: far bank, right edge, bottom edge, near bank. */
export const WATER: Pt[] = [
  { x: 0, y: 72 }, { x: 45, y: 66 }, { x: 100, y: 60 }, { x: 150, y: 57 }, { x: 190, y: 60 },
  { x: 290, y: 62 }, { x: 335, y: 64 }, { x: 400, y: 74 }, { x: 445, y: 84 }, { x: 480, y: 92 },
  { x: 480, y: 270 }, { x: 214, y: 270 }, { x: 178, y: 246 }, { x: 142, y: 222 }, { x: 106, y: 197 },
  { x: 70, y: 172 }, { x: 38, y: 150 }, { x: 0, y: 138 },
];

/** The cliff foot, left to right. The falls pour over the middle two points. */
export const CLIFF_FOOT: Pt[] = [{ x: 150, y: 57 }, { x: 190, y: 60 }, { x: 290, y: 62 }, { x: 335, y: 64 }];
/** Screen row of the cliff top above the falls. */
export const CLIFF_TOP_Y = 12;

export interface Rock extends Pt {
  r: number; // screen radius
}

/** Rocks standing in the water. */
export const ROCKS: Rock[] = [
  { x: 332, y: 146, r: 13 },
  { x: 158, y: 116, r: 8 },
  { x: 298, y: 230, r: 9 },
  { x: 430, y: 150, r: 7 },
];

/** Bank scenery only. */
export const BANK_ROCKS: Rock[] = [
  { x: 36, y: 238, r: 9 }, { x: 128, y: 252, r: 7 }, { x: 20, y: 176, r: 6 }, { x: 62, y: 46, r: 8 }, { x: 424, y: 60, r: 9 },
];
export const BUSHES: Rock[] = [
  { x: 12, y: 208, r: 10 }, { x: 78, y: 262, r: 12 }, { x: 96, y: 40, r: 11 }, { x: 384, y: 48, r: 11 }, { x: 462, y: 64, r: 12 },
];
export const TREES: Pt[] = [{ x: 22, y: 38 }, { x: 128, y: 30 }, { x: 362, y: 34 }, { x: 440, y: 40 }];

export interface FlowPath {
  pts: Pt[];
  speed: number; // px per second
}

/** The current. A drifting fly follows a blend of these. */
export const FLOWS: FlowPath[] = [
  { pts: [{ x: 238, y: 66 }, { x: 242, y: 110 }, { x: 272, y: 150 }, { x: 332, y: 186 }, { x: 410, y: 216 }, { x: 480, y: 236 }], speed: 20 },
  { pts: [{ x: 0, y: 104 }, { x: 70, y: 112 }, { x: 140, y: 130 }, { x: 220, y: 160 }, { x: 300, y: 200 }, { x: 380, y: 240 }, { x: 440, y: 270 }], speed: 15 },
  { pts: [{ x: 286, y: 70 }, { x: 322, y: 100 }, { x: 380, y: 126 }, { x: 440, y: 146 }, { x: 480, y: 156 }], speed: 22 },
  { pts: [{ x: 132, y: 188 }, { x: 190, y: 224 }, { x: 250, y: 256 }, { x: 300, y: 270 }], speed: 9 },
];

export interface Spot extends Pt {
  /** Chance of each size here. Missing = the species' usual odds. */
  odds?: { small: number; medium: number; large: number };
}

/** Where fish hold: the pool under the falls, behind rocks, along seams. */
export const SPOTS: Spot[] = [
  { x: 238, y: 100, odds: { small: 0.15, medium: 0.45, large: 0.4 } },
  { x: 354, y: 160 },
  { x: 414, y: 198 },
  { x: 94, y: 112, odds: { small: 0.7, medium: 0.3, large: 0 } },
  { x: 236, y: 212 },
  { x: 436, y: 122, odds: { small: 0.3, medium: 0.4, large: 0.3 } },
];

/** The angler's feet (on the near bank) and where a landed fish is scooped up. */
export const ANGLER: Pt = { x: 84, y: 214 };
export const NET: Pt = { x: 146, y: 192 };
