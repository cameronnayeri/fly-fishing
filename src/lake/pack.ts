// What you carry: coins, the fish in your cooler waiting to be sold, the things you own,
// and how far the lighthouse keeper has got with your fish book. Kept in the browser,
// next to the catch log (pond-save.ts). The rules are pure functions, so they are tested.

import type { KV } from '../core/save';
import { ITEMS, MILESTONES, priceOf, SHOP, START_ITEMS } from '../data/items';
import { POND } from '../data/pond';

export interface PackSave {
  version: 1;
  coins: number;
  cooler: { species: string; cm: number }[];
  owned: string[];
  claimed: number; // the biggest milestone (in kinds) the keeper has handed over
  met: boolean; // has met the keeper
  talks: number; // how many times (picks his idle lines)
}

export const PACK_KEY = 'pondmonsters.pack.v1';

export const newPack = (): PackSave => ({ version: 1, coins: 0, cooler: [], owned: [...START_ITEMS], claimed: 0, met: false, talks: 0 });

export function loadPack(kv: KV | null): PackSave {
  try {
    const raw = kv?.getItem(PACK_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d && d.version === 1 && Array.isArray(d.owned)) return { ...newPack(), ...d };
  } catch {
    // a broken save is the same as no save
  }
  return newPack();
}

export function writePack(kv: KV | null, p: PackSave): void {
  try {
    kv?.setItem(PACK_KEY, JSON.stringify(p));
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

export const pack: PackSave = loadPack(browserKV());
export const persistPack = (): void => writePack(browserKV(), pack);

export const owns = (p: PackSave, key: string): boolean => p.owned.includes(key);

/** How many fish the biggest cooler you own holds. */
export function coolerSize(p: PackSave): number {
  return Math.max(0, ...p.owned.map((k) => ITEMS[k]?.holds ?? 0));
}

/** Puts a caught fish in the cooler, if there is room. */
export function stow(p: PackSave, species: string, cm: number): boolean {
  if (p.cooler.length >= coolerSize(p)) return false;
  p.cooler.push({ species, cm });
  return true;
}

/** What the cooler's fish are worth. */
export const coolerValue = (p: PackSave): number => p.cooler.reduce((s, f) => s + priceOf(POND[f.species]?.kind ?? 'common', f.cm), 0);

/** Sells everything in the cooler to the keeper. */
export function sellAll(p: PackSave): { n: number; coins: number } {
  const coins = coolerValue(p);
  const n = p.cooler.length;
  p.coins += coins;
  p.cooler = [];
  return { n, coins };
}

/** Buys something off the keeper's shelf. False if you cannot afford it or have it already. */
export function buy(p: PackSave, item: string): boolean {
  const s = SHOP.find((x) => x.item === item);
  if (!s || owns(p, item) || p.coins < s.price) return false;
  p.coins -= s.price;
  p.owned.push(item);
  return true;
}

/** The keeper's gifts you have earned but not been given, smallest first. */
export const due = (p: PackSave, kinds: number): { kinds: number; gives: string[] }[] => MILESTONES.filter((m) => m.kinds <= kinds && m.kinds > p.claimed);

/** Hands over one milestone's gifts. */
export function claim(p: PackSave, m: { kinds: number; gives: string[] }): void {
  for (const g of m.gives) if (!owns(p, g)) p.owned.push(g);
  p.claimed = Math.max(p.claimed, m.kinds);
  p.met = true;
}

/** The boat's speed from the motors you own. */
export const speedBonus = (p: PackSave): number => Math.max(1, ...p.owned.map((k) => ITEMS[k]?.speed ?? 1));
/** How far the lantern reaches, times the usual. */
export const lampScale = (p: PackSave): number => Math.max(1, ...p.owned.map((k) => ITEMS[k]?.lamp ?? 1));
/** The lures you own, in the lure box's order. */
export const ownedLures = (p: PackSave, all: string[]): string[] => all.filter((l) => p.owned.includes(l));
