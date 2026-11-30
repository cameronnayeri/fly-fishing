// The fight itself (PLAN 1.6, SPEC 5): judging presses against notes, the hook-hold
// meter, run ticks, jumps, landing and escaping. Pure: it never reads the clock or the
// mouse itself. The scene feeds it presses (with audio times) and calls tick() each frame.

import { TUNING, type Judgement } from '../tuning';
import { beatAt, beatTime, judge, windowScale, type Timing } from '../core/clock';
import { dist, type P } from '../core/geom';
import { fishPosAt, noteStart, type Note } from './patterns';

export interface FightEvent {
  kind: 'hit' | 'miss' | 'tick' | 'tickMiss' | 'jumpOk' | 'jumpMiss' | 'landed' | 'escaped';
  judgement?: Judgement;
  at: P;
}

interface NoteState {
  judged: boolean; // the head (tap / run start / jump) has been decided
  result?: Judgement;
  ticksDone: number; // runs: beats already checked
  ticksHit: number;
  pressedInWindow?: boolean; // jumps: a press landed inside the window
}

export class Fight {
  hold: number = TUNING.fight.hold.start;
  state: 'running' | 'landed' | 'escaped' = 'running';
  events: FightEvent[] = [];
  readonly states: NoteState[];
  private scale: number;

  constructor(
    readonly notes: Note[],
    readonly timing: Timing,
    readonly startBeat: number, // absolute beat where pattern beat 0 falls
    readonly grade: number,
    readonly offset: number,
    readonly start: P,
  ) {
    this.states = notes.map(() => ({ judged: false, ticksDone: 0, ticksHit: 0 }));
    this.scale = windowScale(grade);
  }

  /** Pattern-relative beat at an audio time (latency removed). */
  beat(time: number): number {
    return beatAt(this.timing, time, this.offset) - this.startBeat;
  }

  /** Audio time of a pattern-relative beat. */
  timeOf(beat: number): number {
    return beatTime(this.timing, beat + this.startBeat);
  }

  fishAt(time: number): P {
    return fishPosAt(this.notes, this.beat(time), this.start);
  }

  /** A hit key went down at audio time `time` with the cursor at `cur`. */
  press(time: number, cur: P): void {
    if (this.state !== 'running') return;
    const t = time - this.offset;
    // Jumps first: pressing while the fish is in the air is the mistake.
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.kind !== 'jump' || this.states[i].judged) continue;
      if (Math.abs(t - this.timeOf(n.beat)) <= TUNING.timing.good * this.scale) this.states[i].pressedInWindow = true;
    }
    // The earliest undecided tap or run head whose window contains this press.
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      const s = this.states[i];
      if (n.kind === 'jump' || s.judged) continue;
      const err = t - this.timeOf(n.beat);
      if (err < -TUNING.timing.miss) return; // too early for anything: ignored
      if (err > TUNING.timing.good * this.scale) continue; // this one is already late
      const near = dist(cur, noteStart(n)) <= TUNING.fight.hitRadius;
      const j = near ? judge(err, this.grade) : 'miss';
      this.decide(i, j, noteStart(n));
      return;
    }
  }

  private decide(i: number, j: Judgement, at: P): void {
    const s = this.states[i];
    s.judged = true;
    s.result = j;
    const H = TUNING.fight.hold;
    if (j === 'miss') {
      this.hold -= H.tapMiss;
      this.events.push({ kind: 'miss', at });
    } else {
      this.hold = Math.min(H.start, this.hold + (j === 'perfect' ? H.perfect : H.good));
      this.events.push({ kind: 'hit', judgement: j, at });
    }
  }

  /**
   * Call every frame with the current audio time, cursor and whether any hit key is
   * held. Handles notes that passed without a press, run ticks and jumps.
   */
  tick(time: number, cur: P, held: boolean): void {
    if (this.state !== 'running') return;
    const t = time - this.offset;
    const late = TUNING.timing.good * this.scale;
    const H = TUNING.fight.hold;
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      const s = this.states[i];
      const nt = this.timeOf(n.beat);
      if (n.kind === 'jump') {
        if (!s.judged && t >= nt && s.pressedInWindow === undefined) s.pressedInWindow = held; // holding through the leap
        if (!s.judged && t > nt + late) {
          s.judged = true;
          const bad = !!s.pressedInWindow;
          s.result = bad ? 'miss' : 'perfect';
          if (bad) this.hold -= H.jumpMiss;
          this.events.push({ kind: bad ? 'jumpMiss' : 'jumpOk', at: { x: n.x, y: n.y } });
        }
        continue;
      }
      if (!s.judged && t > nt + late) this.decide(i, 'miss', noteStart(n));
      if (n.kind === 'run') {
        // One tick on every whole beat after the head, through the end.
        const total = n.end - n.beat;
        while (s.ticksDone < total && t >= this.timeOf(n.beat + s.ticksDone + 1)) {
          s.ticksDone++;
          const fish = fishPosAt(this.notes, n.beat + s.ticksDone, this.start);
          const ok = held && dist(cur, fish) <= TUNING.fight.followRadius;
          if (ok) {
            s.ticksHit++;
            this.hold = Math.min(H.start, this.hold + H.tick);
          } else this.hold -= H.tickMiss;
          this.events.push({ kind: ok ? 'tick' : 'tickMiss', at: fish });
        }
      }
    }
    if (this.hold <= 0) {
      this.hold = 0;
      this.state = 'escaped';
      this.events.push({ kind: 'escaped', at: this.fishAt(time) });
      return;
    }
    if (this.done()) {
      this.state = 'landed';
      this.events.push({ kind: 'landed', at: this.fishAt(time) });
    }
  }

  private done(): boolean {
    return this.notes.every((n, i) => this.states[i].judged && (n.kind !== 'run' || this.states[i].ticksDone >= n.end - n.beat));
  }

  /** 0..100: how clean the fight was. */
  accuracy(): number {
    let got = 0;
    let max = 0;
    this.notes.forEach((n, i) => {
      const s = this.states[i];
      max += 1;
      got += s.result === 'perfect' ? 1 : s.result === 'good' ? 0.6 : 0;
      if (n.kind === 'run') {
        max += n.end - n.beat;
        got += s.ticksHit;
      }
    });
    return max ? Math.round((got / max) * 100) : 0;
  }

  drainEvents(): FightEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
