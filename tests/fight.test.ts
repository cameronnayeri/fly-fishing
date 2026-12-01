import { describe, expect, it } from 'vitest';
import { Fight } from '../src/fight/fight';
import { generatePattern, noteStart, type Note } from '../src/fight/patterns';
import { beatTime } from '../src/core/clock';
import { SPOTS } from '../src/data/river';
import type { Size } from '../src/data/fish';
import { TUNING } from '../src/tuning';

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
      // Hold every run to its end. If the fish jumps there, let go a quarter beat before.
      held = notes.some((n, i) => n.kind === 'run' && b >= n.beat && b <= n.end + (f.endsInJump(i) ? -0.25 : 0.1));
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

  it('a fish has to be netted: miss the net and it gets away, however much HOOK is left', () => {
    const notes: Note[] = [
      { kind: 'tap', beat: 0, x: 100, y: 100, n: 1 },
      { kind: 'tap', beat: 2, x: 200, y: 100, net: true, n: 2 },
    ];
    const play = (hitNet: boolean) => {
      const f = new Fight(notes, timing, 0, 0, 0, { x: 100, y: 100 });
      f.press(beatTime(timing, 0), { x: 100, y: 100 });
      if (hitNet) f.press(beatTime(timing, 2), { x: 200, y: 100 });
      for (let t = 0; t < beatTime(timing, 4); t += 1 / 120) f.tick(t, { x: 0, y: 0 }, false);
      return f;
    };
    expect(play(true).state).toBe('landed');
    const missed = play(false);
    expect(missed.hold).toBeGreaterThan(0);
    expect(missed.state).toBe('escaped');
  });

  it('a run into a jump: hold along it, let go as the fish leaps', () => {
    const path = [
      { x: 300, y: 200 },
      { x: 340, y: 200 },
    ];
    const notes: Note[] = [
      { kind: 'run', beat: 0, end: 2, path, n: 1 },
      { kind: 'jump', beat: 2, x: 340, y: 200, n: 2 },
    ];
    /** Presses on the head, holds until `letGo` beats, and reports how it went. */
    const ride = (letGo: number) => {
      const f = new Fight(notes, timing, 0, 0, 0, path[0]);
      f.press(beatTime(timing, 0), path[0]);
      for (let t = 1; t < beatTime(timing, 4); t += 1 / 240) f.tick(t, f.fishAt(t), f.beat(t) < letGo);
      const ev = f.drainEvents().map((e) => e.kind);
      return { f, ev };
    };
    expect(notes.length && new Fight(notes, timing, 0, 0, 0, path[0]).endsInJump(0)).toBe(true);
    // Let go a little early, right on the beat, or a hair late: all clean.
    const lateOk = (TUNING.fight.releaseLate - 0.03) / (60 / timing.bpm);
    for (const at of [1.7, 2, 2 + lateOk]) {
      const { f, ev } = ride(at);
      expect(ev).toContain('jumpOk');
      expect(ev).not.toContain('tickMiss');
      expect(f.state).toBe('landed');
      expect(f.accuracy()).toBe(100);
      expect(f.caught()).toBe(1);
    }
    // Still holding when the fish is in the air: the line comes tight.
    const tight = ride(3);
    expect(tight.ev).toContain('jumpMiss');
    expect(tight.f.hold).toBeLessThan(TUNING.fight.hold.start);
    expect(tight.f.combo).toBe(0);
    // Letting go far too early drops the hold itself.
    expect(ride(1.2).ev).toContain('tickMiss');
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

describe('the island moves', () => {
  const roll: Note[] = [
    { kind: 'roll', beat: 0, end: 2, x: 100, y: 100, n: 1 },
    { kind: 'tap', beat: 4, x: 200, y: 100, net: true, n: 2 },
  ];
  const rollWith = (hits: number) => {
    const f = new Fight(roll, timing, 0, 0, 0, { x: 100, y: 100 });
    for (let k = 0; k < hits; k++) f.press(beatTime(timing, (k * 2) / Math.max(1, hits)), { x: 0, y: 0 }); // anywhere on screen
    for (let t = 0; t < beatTime(timing, 3); t += 1 / 120) f.tick(t, { x: 0, y: 0 }, false);
    return f.states[0].result;
  };
  it('a drumroll is judged on how many hits it got while it lasted', () => {
    const need = 2 * TUNING.fight.rollPerBeat;
    expect(rollWith(need)).toBe('perfect');
    expect(rollWith(Math.ceil(need / 2))).toBe('good');
    expect(rollWith(1)).toBe('miss');
  });
  it('hits during a drumroll never count as misses of anything else', () => {
    const f = new Fight(roll, timing, 0, 0, 0, { x: 100, y: 100 });
    for (let k = 0; k < 12; k++) f.press(beatTime(timing, k / 6), { x: 0, y: 0 });
    expect(f.combo).toBe(0);
    expect(f.hold).toBe(TUNING.fight.hold.start);
  });

  const spin: Note[] = [
    { kind: 'spin', beat: 0, end: 2, x: 100, y: 100, n: 1 },
    { kind: 'tap', beat: 4, x: 200, y: 100, net: true, n: 2 },
  ];
  const spinAt = (turnsPerBeat: number) => {
    const f = new Fight(spin, timing, 0, 0, 0, { x: 100, y: 100 });
    for (let t = 0; t < beatTime(timing, 3); t += 1 / 240) {
      const a = f.beat(t) * Math.PI * 2 * turnsPerBeat;
      f.tick(t, { x: 100 + Math.cos(a) * 25, y: 100 + Math.sin(a) * 25 }, false);
    }
    return f.states[0].result;
  };
  it('a whirlpool is judged on how far round the fish the mouse went', () => {
    expect(spinAt(TUNING.fight.spinPerBeat * 1.2)).toBe('perfect');
    expect(spinAt(TUNING.fight.spinPerBeat * 0.6)).toBe('good');
    expect(spinAt(0)).toBe('miss');
  });

  it('every kind of note is reachable and in order in the island fights', async () => {
    const { POND, POND_ORDER } = await import('../src/data/pond');
    const { noteEndBeat } = await import('../src/fight/patterns');
    let rolls = 0;
    let spins = 0;
    for (const key of POND_ORDER) {
      const sp = POND[key];
      if (!sp.fight) continue;
      for (let seed = 1; seed <= 20; seed++) {
        const notes = generatePattern({ species: key, size: sp.tier, bpm: 110, seed, start: { x: 240, y: 120 }, cfg: sp.fight });
        for (let i = 1; i < notes.length; i++) expect(notes[i].beat).toBeGreaterThanOrEqual(noteEndBeat(notes[i - 1]) - 1e-9);
        rolls += notes.filter((n) => n.kind === 'roll').length;
        spins += notes.filter((n) => n.kind === 'spin').length;
      }
    }
    expect(rolls).toBeGreaterThan(20);
    expect(spins).toBeGreaterThan(20);
  });
});
