// Things you can own, what the lighthouse keeper gives you for filling the fish book,
// and what he sells. Plain data.

export interface Item {
  key: string;
  name: string;
  kind: 'lure' | 'cooler' | 'boat' | 'tool';
  what: string; // what it does, in a few words
  lure?: string; // lures: the key in data/lures.ts
  holds?: number; // coolers: how many fish
  speed?: number; // boat: times the boat's speed
  lamp?: number; // tool: times the lantern's reach
}

export const ITEMS: Record<string, Item> = {
  book: { key: 'book', name: 'Fish book', kind: 'tool', what: 'every kind you catch, with a picture' },
  chart: { key: 'chart', name: 'The keeper\'s chart', kind: 'tool', what: 'a map of the island (TAB, then MAP)' },
  fly: { key: 'fly', name: 'Fly', kind: 'lure', lure: 'fly', what: 'tough hook: misses cost half' },
  popper: { key: 'popper', name: 'Popper', kind: 'lure', lure: 'popper', what: 'big circles' },
  spinner: { key: 'spinner', name: 'Spinner', kind: 'lure', lure: 'spinner', what: 'notes closer together' },
  jig: { key: 'jig', name: 'Jig', kind: 'lure', lure: 'jig', what: 'the fight plays slower' },
  cooler1: { key: 'cooler1', name: 'Bait bucket', kind: 'cooler', holds: 4, what: 'holds 4 fish to sell' },
  cooler2: { key: 'cooler2', name: 'Ice chest', kind: 'cooler', holds: 8, what: 'holds 8 fish' },
  cooler3: { key: 'cooler3', name: 'Fish box', kind: 'cooler', holds: 14, what: 'holds 14 fish' },
  cooler4: { key: 'cooler4', name: 'The keeper\'s hold', kind: 'cooler', holds: 24, what: 'holds 24 fish' },
  engine1: { key: 'engine1', name: 'Rebuilt motor', kind: 'boat', speed: 1.15, what: 'the boat goes a little faster' },
  engine2: { key: 'engine2', name: 'Twin motor', kind: 'boat', speed: 1.3, what: 'the boat goes faster again' },
  lantern: { key: 'lantern', name: 'Storm lantern', kind: 'tool', lamp: 1.6, what: 'the lantern lights more water at night' },
  finder: { key: 'finder', name: 'List of places', kind: 'tool', what: 'fish near you show on the corner map' },
  key: { key: 'key', name: 'Lighthouse key', kind: 'tool', what: 'the door to the top of the lighthouse' },
};

/** What you start with. */
export const START_ITEMS = ['fly', 'cooler1'];

/** Gifts for filling the fish book: at `kinds` different kinds caught. */
export const MILESTONES: { kinds: number; gives: string[] }[] = [
  { kinds: 1, gives: ['book', 'chart'] },
  { kinds: 3, gives: ['popper'] },
  { kinds: 5, gives: ['cooler2'] },
  { kinds: 8, gives: ['jig'] },
  { kinds: 12, gives: ['lantern'] },
  { kinds: 16, gives: ['finder'] },
  { kinds: 21, gives: ['cooler4', 'engine2'] },
  { kinds: 28, gives: ['key'] },
];

/** On the keeper's shelf, for coins. */
export const SHOP: { item: string; price: number }[] = [
  { item: 'spinner', price: 60 },
  { item: 'engine1', price: 140 },
  { item: 'cooler3', price: 180 },
];

/** What the keeper pays for a fish. */
export function priceOf(kind: 'common' | 'rare' | 'monster', cm: number): number {
  if (kind === 'monster') return 80 + Math.round(cm / 2);
  if (kind === 'rare') return 20 + Math.round(cm / 3);
  return 3 + Math.round(cm / 6);
}
