import { describe, expect, it } from 'vitest';
import { Fight } from '../src/fight/fight';
import { generatePattern, noteStart } from '../src/fight/patterns';
import { beatTime } from '../src/core/clock';
import type { Size } from '../src/data/fish';

const timing = { bpm: 100, beat0: 1 };
const start = { x: 300, y: 200 };

/** Plays a whole fight at 120 fps. `skill` decides what the bot does. */
function play(size: Size, seed: number, skill: 'perfect' | 'idle' | 'sloppy', offset = 0) {
  const notes = generatePattern({ species: 'brook', size, bpm: timing.bpm, seed });
  const f = new Fight(notes, timing, 4, 50, offset, start);
  const end = beatTime(timing, 4 + 40);
  const pressed = new Set<number>();
  let held = false;
  for (let t = 0.5; t < end && f.state === 'running'; t += 1 / 120) {
    const b = f.beat(t);
    const cur = f.fishAt(t);
    if (skill !== 'idle') {
      notes.forEach((n, i) => {
        if (n.kind === 'jump' || pressed.has(i)) return;
        const late = skill === 'sloppy' ? 0.25 : 0;
        if (t + offset >= f.timeOf(n.beat) + late + offset) {
          pressed.add(i);
          f.press(t + offset, skill === 'sloppy' ? { x: cur.x + 30, y: cur.y } : noteStart(n));
          held = n.kind === 'run';
        }
      });
      const inRun = notes.some((n) => n.kind === 'run' && b >= n.beat && b <= n.end + 0.1);
      if (!inRun) held = false;
    }
    f.tick(t + offset, skill === 'sloppy' ? { x: cur.x + 30, y: cur.y } : cur, held);
  }
  return f;
}

describe('fight', () => {
  it('a perfect player lands large trout across many seeds', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const f = play('large', seed, 'perfect');
      expect(f.state).toBe('landed');
      expect(f.accuracy()).toBeGreaterThanOrEqual(95);
    }
  });

  it('a player who never presses loses every size', () => {
    for (const size of ['small', 'medium', 'large'] as Size[])
      for (let seed = 1; seed <= 20; seed++) expect(play(size, seed, 'idle').state).toBe('escaped');
  });

  it('a sloppy player loses large trout', () => {
    for (let seed = 1; seed <= 20; seed++) expect(play('large', seed, 'sloppy').state).toBe('escaped');
  });

  it('the latency offset is respected', () => {
    expect(play('medium', 3, 'perfect', 0.06).state).toBe('landed');
  });

  it('holding through a jump costs hook hold', () => {
    const notes = [
      { kind: 'tap' as const, beat: 0, x: 300, y: 200 },
      { kind: 'jump' as const, beat: 2, x: 300, y: 200 },
    ];
    const held = new Fight(notes, timing, 0, 0, 0, start);
    const free = new Fight(notes, timing, 0, 0, 0, start);
    for (const f of [held, free]) f.press(beatTime(timing, 0), { x: 300, y: 200 });
    for (let t = 1; t < beatTime(timing, 3); t += 1 / 120) {
      held.tick(t, start, true);
      free.tick(t, start, false);
    }
    expect(held.hold).toBeLessThan(free.hold);
    expect(free.state).toBe('landed');
  });
});
