// Where the fishing happens: the lake (the default), or the island. The boat, the fish
// and the fishing code ask this instead of the lake directly, so the same fishing works
// on either. The island scene swaps its own answers in while it is open.

import type { P } from '../core/geom';
import { inLake, pushOut } from '../data/lake';

export interface Place {
  /** Is this point open water (with `margin` to spare)? `level` is the water's height, where heights matter. */
  inWater(p: P, margin: number, level?: number): boolean;
  /** Moves a circle out of anything solid (the same answer as the lake's pushOut). */
  collide(p: P, radius: number, height?: number): { pos: P; hit: boolean; n: P };
}

const lake: Place = {
  inWater: (p, margin) => inLake(p, margin),
  collide: (p, radius, height) => pushOut(p, radius, height),
};

/** The place in use right now. */
export const place: Place = { ...lake };

/** Switches to another place, or back to the lake with null. */
export function usePlace(p: Place | null): void {
  Object.assign(place, p ?? lake);
}
