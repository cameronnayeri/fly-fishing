import { describe, expect, it } from 'vitest';
import { Fight } from '../src/fight/fight';
import { generatePattern, noteStart, type Note } from '../src/fight/patterns';
import { beatTime } from '../src/core/clock';
import { SPOTS } from '../src/data/river';
import type { Size } from '../src/data/fish';

const timing = { bpm: 110, beat0: 1 };
const start = SPOTS[1];

/** Plays a whole fight at 120 fps. `skill` decides what the bot does. */
function play(size: Size, seed: number, skill: 'perfect' | 'idle' | 'sloppy' | 'lazyAim', offset = 0) {
  const notes = generatePattern({ species: 'brook', size, bpm: timing.bpm, seed, start });
  const f = new Fight(notes, timing, 4, 50, offset, start);
  const end = beatTime(timing, 4 + 44);
  const pressed = new Set<number>();
  let held = false;
  for (let t = 0.5; t < end && f.state === 'running'; t += 1 / 120) {
    const b = f.beat(t);
    const fish = f.fishAt(t);
    const cur = skill === 'lazyAim' ? { x: fish.x + 22, y: fish.y } : fish;
    if (skill !== 'idle') {
      notes.forEach((n, i) => {
        if (n.kind === 'jump' || pressed.has(i)) return;
        const late = skill === 'sloppy' ? 0.25 : 0;
        if (t >= f.timeOf(n.beat) + late) {
          pressed.add(i);
          f.press(t + offset, skill === 'lazyAim' ? cur : noteStart(n));
        }
      });
      held = notes.some((n) => n.kind === 'run' && b >= n.beat && b <= n.end + 0.1);
    }
    f.tick(t + offset, cur, held);
  }
  return f;
}

describe('fight', () => {
  it('a perfect player lands every size across many seeds', () => {
    for (const size of ['small', 'medium', 'large'] as Size[]) {
      for (let seed = 1; seed <= 40; seed++) {
        const f = play(size, seed, 'perfect');
        expect(f.state).toBe('landed');
        expect(f.accuracy()).toBeGreaterThanOrEqual(95);
        expect(f.maxCombo).toBeGreaterThan(8);
      }
    }
  });

  it('a player who never presses loses every size', () => {
    for (const size of ['small', 'medium', 'large'] as Size[]) for (let seed = 1; seed <= 20; seed++) expect(play(size, seed, 'idle').state).toBe('escaped');
  });

  it('late presses, or presses away from the fish, lose a large trout', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(play('large', seed, 'sloppy').state).toBe('escaped');
      expect(play('large', seed, 'lazyAim').state).toBe('escaped');
    }
  });

  it('the latency offset is respected', () => {
    expect(play('medium', 3, 'perfect', 0.06).state).toBe('landed');
  });

  it('holding through a jump costs hook hold; letting go does not', () => {
    const notes: Note[] = [
      { kind: 'tap', beat: 0, x: 300, y: 200, n: 1 },
      { kind: 'jump', beat: 2, x: 300, y: 200, n: 2 },
    ];
    const held = new Fight(notes, timing, 0, 0, 0, start);
    const free = new Fight(notes, timing, 0, 0, 0, start);
    for (const f of [held, free]) f.press(beatTime(timing, 0), { x: 300, y: 200 });
    for (let t = 1; t < beatTime(timing, 3); t += 1 / 120) {
      held.tick(t, { x: 300, y: 200 }, true);
      free.tick(t, { x: 300, y: 200 }, false);
    }
    expect(held.hold).toBeLessThan(free.hold);
    expect(free.state).toBe('landed');
    expect(free.combo).toBe(2);
    expect(held.combo).toBe(0);
  });

  it('a miss breaks the combo', () => {
    const notes: Note[] = [0, 1, 2, 3].map((beat, i) => ({ kind: 'tap' as const, beat, x: 300, y: 200, n: i + 1 }));
    const f = new Fight(notes, timing, 0, 0, 0, start);
    f.press(beatTime(timing, 0), { x: 300, y: 200 });
    f.press(beatTime(timing, 1), { x: 300, y: 200 });
    expect(f.combo).toBe(2);
    f.press(beatTime(timing, 2), { x: 380, y: 200 }); // right time, wrong place
    expect(f.combo).toBe(0);
    expect(f.maxCombo).toBe(2);
  });
});
