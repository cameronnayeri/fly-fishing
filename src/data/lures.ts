// The lure box. Plain data. All four are there from the start (this is a demo).
// A lure does not change what bites; it changes how the fight plays, in your favour.

import { TUNING } from '../tuning';

export interface Lure {
  key: string;
  name: string;
  help: string; // what it does, in a few words, for the screen
  color: string; // on the line
  hookLoss: number; // misses cost this much of the usual HOOK
  noteScale: number; // notes and hold rings this many times bigger
  swing: number; // notes this much of the usual distance apart
  tempo: number; // fights play at this fraction of the music's tempo
}

const L = TUNING.lure;

export const LURES: Lure[] = [
  { key: 'fly', name: 'Fly', help: 'tough hook: misses cost half', color: '#f0823a', hookLoss: L.toughHook, noteScale: 1, swing: 1, tempo: 1 },
  { key: 'popper', name: 'Popper', help: 'big circles', color: '#f2d43a', hookLoss: 1, noteScale: L.bigCircles, swing: 1, tempo: 1 },
  { key: 'spinner', name: 'Spinner', help: 'tight swings: notes closer together', color: '#cfd6dc', hookLoss: 1, noteScale: 1, swing: L.tightSwings, tempo: 1 },
  { key: 'jig', name: 'Jig', help: 'slow-mo: the fight plays slower', color: '#a26ad9', hookLoss: 1, noteScale: 1, swing: 1, tempo: L.slowmo },
];

export const lureByKey = (key: string | null | undefined): Lure => LURES.find((l) => l.key === key) ?? LURES[0];
