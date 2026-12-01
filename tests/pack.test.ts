// What you carry: the cooler, selling, buying, and the keeper's gifts for the fish book.
import { describe, expect, it } from 'vitest';
import { ITEMS, MILESTONES, priceOf, SHOP } from '../src/data/items';
import { GIFTS } from '../src/data/keeper';
import { LURES } from '../src/data/lures';
import { POND, POND_ORDER } from '../src/data/pond';
import { buy, claim, coolerSize, due, loadPack, newPack, ownedLures, sellAll, speedBonus, stow, writePack } from '../src/lake/pack';

describe('the pack', () => {
  it('starts with a fly and a bait bucket, and no coins', () => {
    const p = newPack();
    expect(ownedLures(p, LURES.map((l) => l.key))).toEqual(['fly']);
    expect(coolerSize(p)).toBe(4);
    expect(p.coins).toBe(0);
  });
  it('the cooler fills up, and selling empties it for coins', () => {
    const p = newPack();
    for (let i = 0; i < 4; i++) expect(stow(p, 'bluegill', 15)).toBe(true);
    expect(stow(p, 'bluegill', 15)).toBe(false);
    const s = sellAll(p);
    expect(s.n).toBe(4);
    expect(s.coins).toBe(4 * priceOf('common', 15));
    expect(p.coins).toBe(s.coins);
    expect(p.cooler.length).toBe(0);
  });
  it('monsters are worth far more than ordinary fish', () => {
    expect(priceOf('monster', 100)).toBeGreaterThan(priceOf('rare', 100) * 2);
    expect(priceOf('rare', 40)).toBeGreaterThan(priceOf('common', 20) * 3);
  });
  it('you can buy what you can afford, once', () => {
    const p = newPack();
    const s = SHOP[0];
    expect(buy(p, s.item)).toBe(false);
    p.coins = s.price;
    expect(buy(p, s.item)).toBe(true);
    expect(p.coins).toBe(0);
    p.coins = 999;
    expect(buy(p, s.item)).toBe(false);
    expect(buy(p, 'engine1')).toBe(true);
    expect(speedBonus(p)).toBeCloseTo(1.15);
  });
  it('the keeper hands over each milestone once, in order', () => {
    const p = newPack();
    expect(due(p, 0)).toEqual([]);
    expect(due(p, 4).map((m) => m.kinds)).toEqual([1, 3]);
    for (const m of due(p, 4)) claim(p, m);
    expect(p.owned).toContain('popper');
    expect(p.owned).toContain('book');
    expect(due(p, 4)).toEqual([]);
    expect(due(p, 5).map((m) => m.kinds)).toEqual([5]);
  });
  it('every gift is a real item, every milestone has his words, and the last is reachable', () => {
    for (const m of MILESTONES) {
      for (const g of m.gives) expect(ITEMS[g], g).toBeDefined();
      expect(GIFTS[m.kinds], `lines for ${m.kinds}`).toBeDefined();
    }
    expect(MILESTONES[MILESTONES.length - 1].kinds).toBeLessThanOrEqual(POND_ORDER.length);
    for (const s of SHOP) expect(ITEMS[s.item]).toBeDefined();
    for (const l of LURES) expect(ITEMS[l.key], l.key).toBeDefined();
    for (const key of POND_ORDER) expect(POND[key].kind).toBeDefined();
  });
  it('saves and loads, and a broken save is a new one', () => {
    const store: Record<string, string> = {};
    const kv = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) };
    const p = newPack();
    p.coins = 42;
    writePack(kv, p);
    expect(loadPack(kv).coins).toBe(42);
    store['pondmonsters.pack.v1'] = '{nope';
    expect(loadPack(kv).coins).toBe(0);
  });
});
