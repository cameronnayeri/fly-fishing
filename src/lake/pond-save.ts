// The catch log for Pond Monsters, kept in the browser. Separate from the fly fishing
// save (which still holds the timing offset from the calibration screen).

import type { KV } from '../core/save';

export interface PondCatch {
  species: string; // key into data/pond.ts
  cm: number;
  accuracy: number; // 0..100 for a fight; 100 for a quick yank
  combo: number;
  at: number;
}

export interface PondSave {
  version: 1;
  catches: PondCatch[];
}

export const POND_KEY = 'pondmonsters.save.v1';

export function loadPond(kv: KV | null): PondSave {
  try {
    const raw = kv?.getItem(POND_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d && d.version === 1 && Array.isArray(d.catches)) return { version: 1, catches: d.catches };
  } catch {
    // a broken save is the same as no save
  }
  return { version: 1, catches: [] };
}

export function writePond(kv: KV | null, data: PondSave): void {
  try {
    kv?.setItem(POND_KEY, JSON.stringify(data));
  } catch {
    // storage full or blocked: the game carries on without saving
  }
}

const browserKV = (): KV | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const pond: PondSave = loadPond(browserKV());
export const persistPond = (): void => writePond(browserKV(), pond);

/** Per species: how many, and the biggest. */
export function tally(catches: PondCatch[]): Record<string, { n: number; best: number }> {
  const out: Record<string, { n: number; best: number }> = {};
  for (const c of catches) {
    const e = (out[c.species] ??= { n: 0, best: 0 });
    e.n++;
    e.best = Math.max(e.best, c.cm);
  }
  return out;
}
