import { describe, expect, it } from 'vitest';
import { generatePattern, noteEnd, noteEndBeat, noteStart, type Note } from '../src/fight/patterns';
import { NET, SPOTS, WATER } from '../src/data/river';
import { dist, insideWith, pathLength, pointInPoly, rng } from '../src/core/geom';
import { TUNING } from '../src/tuning';
import type { Size } from '../src/data/fish';

const sizes: Size[] = ['small', 'medium', 'large'];
const beatsFor = { small: 16, medium: 24, large: 32 };
const jumpsFor = { small: 0, medium: 1, large: 2 };

const allPoints = (n: Note) => (n.kind === 'run' ? n.path : [{ x: n.x, y: n.y }]);

/** A random point in the water, like wherever a fish might be hooked. */
function randomStart(seed: number) {
  const r = rng(seed * 977 + 5);
  for (;;) {
    const p = { x: r() * 480, y: r() * 270 };
    if (pointInPoly(p, WATER)) return p;
  }
}

describe('fight pattern generator', () => {
  it('the first note is right where the fish was hooked, so the fight can start at once', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const start = SPOTS[seed % SPOTS.length];
      const notes = generatePattern({ species: 'brook', size: sizes[seed % 3], bpm: 110, seed, start });
      expect(notes[0].kind).toBe('tap');
      expect(notes[0].beat).toBe(0);
      expect(dist(noteStart(notes[0]), start)).toBeLessThan(0.01);
    }
  });

  for (const bpm of [110, 140]) {
    it(`500 seeds at ${bpm} bpm: inside the water, reachable, right length, ends at the net`, () => {
      const spb = 60 / bpm;
      for (let seed = 1; seed <= 500; seed++) {
        const size = sizes[seed % 3];
        const start = seed % 2 ? randomStart(seed) : SPOTS[seed % SPOTS.length];
        const pickup = seed % 4;
        const notes = generatePattern({ species: 'brook', size, bpm, seed, start, pickup });
        expect(notes.length).toBeGreaterThan(5);
        const last = notes[notes.length - 1];
        expect(last.kind === 'tap' && last.net).toBe(true);
        // The net is on the downbeat after the last bar, whatever beat the fight started on.
        expect(noteEndBeat(last)).toBe(pickup + beatsFor[size]);
        expect(notes[0].beat).toBe(0);
        expect(dist(noteStart(last), NET)).toBeLessThan(0.01);
        expect(notes.filter((n) => n.kind === 'jump').length).toBe(jumpsFor[size]);
        for (const n of notes) for (const p of allPoints(n)) expect(insideWith(p, WATER, TUNING.fight.waterMargin - 0.01)).toBe(true);
        for (let i = 1; i < notes.length; i++) {
          const gapBeats = notes[i].beat - noteEndBeat(notes[i - 1]);
          const d = dist(noteEnd(notes[i - 1]), noteStart(notes[i]));
          if (notes[i].kind === 'jump') {
            // A jump is the end of a run: same beat, same place. Nothing else may share a beat.
            expect(notes[i - 1].kind).toBe('run');
            expect(gapBeats).toBe(0);
            expect(d).toBeLessThan(0.01);
            continue;
          }
          expect(gapBeats).toBeGreaterThan(0);
          expect(d).toBeLessThanOrEqual(TUNING.fight.maxSpeed * gapBeats * spb + 1e-6);
        }
        for (const n of notes) if (n.kind === 'run') expect(pathLength(n.path)).toBeLessThanOrEqual(TUNING.fight.maxSpeed * (n.end - n.beat) * spb);
      }
    });
  }

  it('phrases sit on the bars: after the pickup, runs and jumps keep their place in the bar', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const pickup = seed % 4;
      const notes = generatePattern({ species: 'brook', size: 'large', bpm: 110, seed, start: SPOTS[seed % SPOTS.length], pickup });
      // A jump is always on beat 3 of a bar (two beats into its phrase).
      for (const n of notes) if (n.kind === 'jump') expect((((n.beat - pickup) % 4) + 4) % 4).toBe(2);
      // Only whole and half beats.
      for (const n of notes) expect(Math.abs(n.beat * 2 - Math.round(n.beat * 2))).toBeLessThan(1e-9);
      // The pickup is short: at most two notes before the first bar line.
      expect(notes.filter((n) => n.beat < pickup).length).toBeLessThanOrEqual(2);
      const net = notes[notes.length - 1];
      expect((net.beat - pickup) % 4).toBe(0);
    }
  });

  it('the same seed gives the same pattern', () => {
    const a = generatePattern({ species: 'brook', size: 'large', bpm: 110, seed: 42, start: SPOTS[1] });
    const b = generatePattern({ species: 'brook', size: 'large', bpm: 110, seed: 42, start: SPOTS[1] });
    const c = generatePattern({ species: 'brook', size: 'large', bpm: 110, seed: 43, start: SPOTS[1] });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('bigger fish are longer and busier', () => {
    const avg = (s: Size) => {
      let notes = 0;
      let eighths = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const p = generatePattern({ species: 'brook', size: s, bpm: 110, seed, start: SPOTS[1] });
        notes += p.length;
        eighths += p.filter((n) => n.beat % 1 !== 0).length;
      }
      return { notes: notes / 40, eighths: eighths / 40 };
    };
    const small = avg('small');
    const medium = avg('medium');
    const large = avg('large');
    expect(medium.notes).toBeGreaterThan(small.notes);
    expect(large.notes).toBeGreaterThan(medium.notes);
    expect(large.eighths).toBeGreaterThan(medium.eighths);
    expect(medium.eighths).toBeGreaterThan(small.eighths);
  });

  it('the fish is worked toward the net as the fight goes on', () => {
    let early = 0;
    let late = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const p = generatePattern({ species: 'brook', size: 'large', bpm: 110, seed, start: SPOTS[2] });
      early += dist(noteStart(p[1]), NET);
      late += dist(noteStart(p[p.length - 3]), NET);
    }
    expect(late).toBeLessThan(early * 0.5);
  });
});
