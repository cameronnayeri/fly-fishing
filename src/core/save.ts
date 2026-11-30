// Progress saved in the browser (SPEC 12): fly box, catch log, unlocks, latency offset.
// The storage is passed in so tests can use a fake one.

export interface Fly {
  id: string;
  pattern: string; // key into data/flies.ts
  grade: number; // 0..100
  stamp: string; // one-word grade stamp
  tiedAt: number; // Date.now()
}

export interface Catch {
  species: string; // key into data/fish.ts
  size: 'small' | 'medium' | 'large';
  lengthCm: number;
  accuracy: number; // 0..100, how clean the fight was
  combo?: number; // longest run of hits
  flyId: string;
  at: number;
}

export interface SaveData {
  version: 1;
  offset: number; // calibrated latency in seconds
  calibrated: boolean;
  flies: Fly[];
  selectedFly: string | null;
  catches: Catch[];
  recipesDone: number;
}

export const SAVE_KEY = 'flyfishing.save.v1';

export const emptySave = (): SaveData => ({
  version: 1,
  offset: 0,
  calibrated: false,
  flies: [],
  selectedFly: null,
  catches: [],
  recipesDone: 0,
});

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function loadSave(kv: KV | null): SaveData {
  try {
    const raw = kv?.getItem(SAVE_KEY);
    if (!raw) return emptySave();
    return { ...emptySave(), ...(JSON.parse(raw) as Partial<SaveData>) };
  } catch {
    return emptySave();
  }
}

export function writeSave(kv: KV | null, data: SaveData): void {
  try {
    kv?.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* storage blocked (private window): the game still runs, it just won't remember */
  }
}

function browserKV(): KV | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The live save for the running game. Call persist() after changing it. */
export const save: SaveData = loadSave(typeof window === 'undefined' ? null : browserKV());
export const persist = (): void => writeSave(browserKV(), save);

export function selectedFly(): Fly | null {
  return save.flies.find((f) => f.id === save.selectedFly) ?? save.flies[save.flies.length - 1] ?? null;
}
