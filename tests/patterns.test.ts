import { describe, expect, it } from 'vitest';
import { generatePattern, noteEnd, noteEndBeat, noteStart, type Note } from '../src/fight/patterns';
import { WATER } from '../src/data/river';
import { insideWith, pathLength, dist } from '../src/core/geom';
import { TUNING } from '../src/tuning';
import type { Size } from '../src/data/fish';

const sizes: Size[] = ['small', 'medium', 'large'];
const beatsFor = { small: 16, medium: 24, large: 32 };

function allPoints(n: Note) {
  return n.kind === 'run' ? n.path : [{ x: n.x, y: n.y }];
}

describe('fight pattern generator', () => {
  for (const bpm of [100, 130]) {
    it(`500 seeds at ${bpm} bpm: inside the water, reachable, right length`, () => {
      const spb = 60 / bpm;
      for (let seed = 1; seed <= 500; seed++) {
        const size = sizes[seed % 3];
        const notes = generatePattern({ species: 'brook', size, bpm, seed });
        expect(notes.length).toBeGreaterThan(3);
        const last = notes[notes.length - 1];
        expect(noteEndBeat(last)).toBeLessThan(beatsFor[size]);
        const jumps = notes.filter((n) => n.kind === 'jump').length;
        expect(jumps).toBe(size === 'small' ? 0 : 1);
        for (const n of notes) for (const p of allPoints(n)) expect(insideWith(p, WATER, TUNING.fight.waterMargin - 0.01)).toBe(true);
        for (let i = 1; i < notes.length; i++) {
          const gapBeats = notes[i].beat - noteEndBeat(notes[i - 1]);
          expect(gapBeats).toBeGreaterThan(0);
          const d = dist(noteEnd(notes[i - 1]), noteStart(notes[i]));
          expect(d).toBeLessThanOrEqual(TUNING.fight.maxSpeed * gapBeats * spb + 1e-6);
        }
        for (const n of notes)
          if (n.kind === 'run') expect(pathLength(n.path)).toBeLessThanOrEqual(TUNING.fight.maxSpeed * (n.end - n.beat) * spb);
      }
    });
  }

  it('the same seed gives the same pattern', () => {
    const a = generatePattern({ species: 'brook', size: 'large', bpm: 100, seed: 42 });
    const b = generatePattern({ species: 'brook', size: 'large', bpm: 100, seed: 42 });
    const c = generatePattern({ species: 'brook', size: 'large', bpm: 100, seed: 43 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('bigger fish have longer patterns', () => {
    const len = (s: Size) => noteEndBeat(generatePattern({ species: 'brook', size: s, bpm: 100, seed: 7 }).at(-1)!);
    expect(len('large')).toBeGreaterThan(len('small'));
  });
});
