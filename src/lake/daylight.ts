// The time of day. Pure.
//
// A day is counted in bars of the music, so it runs at the tempo of the game (and slows
// down with it in slow-mo). The phase goes 0 to 1: 0 is midnight, 0.25 dawn, 0.5 noon,
// 0.75 dusk. Night is from day.nightFrom round to day.nightTo, with a short fade either side.

import { TUNING } from '../tuning';

const D = TUNING.day;

export type Part = 'dawn' | 'day' | 'dusk' | 'night';

/** Where in the day it is, given where it started and how many beats have gone by. */
export function dayPhase(start: number, beats: number): number {
  const p = start + beats / (D.bars * 4);
  return ((p % 1) + 1) % 1;
}

const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};

/** 0 in full day, 1 in full night, in between at dusk and dawn. */
export function nightness(phase: number): number {
  if (phase >= D.nightFrom || phase <= D.nightTo) return 1;
  // Dusk: fading in over the stretch before night falls. Dawn: fading out after it lifts.
  const dusk = smooth((phase - (D.nightFrom - D.fade)) / D.fade);
  const dawn = 1 - smooth((phase - D.nightTo) / D.fade);
  return Math.max(dusk, dawn);
}

/** How much of the warm dusk or dawn glow there is (0 to 1): highest right as night falls or lifts. */
export function glow(phase: number): number {
  const near = (at: number) => Math.max(0, 1 - Math.abs(phase - at) / (D.fade * 1.6));
  return Math.max(near(D.nightFrom - D.fade * 0.5), near(D.nightTo + D.fade * 0.5));
}

export function partOf(phase: number): Part {
  const n = nightness(phase);
  if (n >= 1) return 'night';
  if (n <= 0) return 'day';
  return phase > 0.5 ? 'dusk' : 'dawn';
}

/** It counts as night for the fish once it is more than half dark. */
export const isNight = (phase: number): boolean => nightness(phase) > 0.5;

/** A clock face for the screen: "7:12". */
export function clockText(phase: number): string {
  const mins = Math.floor(phase * 24 * 60 + 1e-6) % (24 * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}:${m < 10 ? '0' : ''}${m}`;
}

/** The phase where the next part of the day begins (for the T key that skips ahead). */
export function nextPart(phase: number): number {
  const marks = [D.nightTo, D.nightTo + D.fade, D.nightFrom - D.fade, D.nightFrom].map((m) => ((m % 1) + 1) % 1).sort((a, b) => a - b);
  for (const m of marks) if (m > phase + 1e-6) return m;
  return marks[0] + 1;
}
