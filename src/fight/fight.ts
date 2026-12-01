// The fight itself (SPEC 5): judging presses against notes, the hook-hold meter, run
// ticks, jumps, combo, landing and escaping. Pure: it never reads the clock or the
// mouse itself. The scene feeds it presses (with audio times) and calls tick() each frame.

import { TUNING, type Judgement } from '../tuning';
import { beatAt, beatTime, judge, windowScale, type Timing } from '../core/clock';
import { dist, type P } from '../core/geom';
import { fishPosAt, noteEndBeat, noteStart, type Note } from './patterns';

export interface FightEvent {
  kind: 'hit' | 'miss' | 'tick' | 'tickMiss' | 'jumpOk' | 'jumpMiss' | 'landed' | 'escaped';
  judgement?: Judgement;
  net?: boolean;
  at: P;
}

interface NoteState {
  judged: boolean; // the head (tap / run start / jump) has been decided
  result?: Judgement;
  ticksDone: number; // runs: half beats already checked
  ticksHit: number;
  pressedInWindow?: boolean; // jumps: a press landed inside the window
  count?: number; // drumrolls: hits so far
  spun?: number; // whirlpools: radians the cursor has gone round so far
  lastAng?: number;
}

const TICK = 0.5; // runs are checked every half beat

export class Fight {
  hold: number = TUNING.fight.hold.start;
  state: 'running' | 'landed' | 'escaped' = 'running';
  combo = 0;
  maxCombo = 0;
  lastMissAt = -99; // audio time of the last miss (for the slack-line wobble)
  events: FightEvent[] = [];
  readonly states: NoteState[];
  readonly lastBeat: number;
  private scale: number;
  /** How much bigger than the tuning's the notes are to hit (the lake fight uses bigger notes). */
  hitScale = 1;
  /** How much of the usual HOOK a miss costs (a lure can make misses cheaper). */
  lossScale = 1;
  private leaps: boolean[]; // per note: a run that ends with the fish jumping (let go at its end)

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
    this.leaps = notes.map((n, i) => n.kind === 'run' && notes[i + 1]?.kind === 'jump' && notes[i + 1].beat === n.end);
    this.lastBeat = notes.length ? noteEndBeat(notes[notes.length - 1]) : 0;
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

  /** 0..1: how far through the pattern the fight is. */
  progress(time: number): number {
    return Math.max(0, Math.min(1, this.beat(time) / Math.max(1, this.lastBeat)));
  }

  /** True for a run that ends in a jump: the player lets go at its end. */
  endsInJump(i: number): boolean {
    return this.leaps[i];
  }

  /** Half beats a run is checked on. A run into a jump is not checked on its last beat: that is the let-go. */
  private ticksOf(i: number): number {
    const n = this.notes[i];
    return n.kind === 'run' ? Math.round((n.end - n.beat) / TICK) - (this.leaps[i] ? 1 : 0) : 0;
  }

  private good(time: number): void {
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    void time;
  }

  private bad(time: number): void {
    this.combo = 0;
    this.lastMissAt = time;
  }

  /** A hit key went down at audio time `time` with the cursor at `cur`. */
  press(time: number, cur: P): void {
    if (this.state !== 'running') return;
    const t = time - this.offset;
    // A drumroll under way takes every hit.
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      const s = this.states[i];
      if (n.kind !== 'roll' || s.judged) continue;
      if (t >= this.timeOf(n.beat) - TUNING.timing.good * this.scale && t <= this.timeOf(n.end) + TUNING.timing.good * this.scale) {
        s.count = (s.count ?? 0) + 1;
        this.events.push({ kind: 'tick', at: { x: n.x, y: n.y } });
        return;
      }
    }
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
      if (n.kind === 'jump' || n.kind === 'roll' || n.kind === 'spin' || s.judged) continue;
      const err = t - this.timeOf(n.beat);
      if (err < -TUNING.timing.miss) return; // too early for anything: ignored
      if (err > TUNING.timing.good * this.scale) continue; // this one is already late
      const near = dist(cur, noteStart(n)) <= TUNING.fight.hitRadius * this.hitScale;
      this.decide(i, near ? judge(err, this.grade) : 'miss', noteStart(n), time);
      return;
    }
  }

  private decide(i: number, j: Judgement, at: P, time: number): void {
    const s = this.states[i];
    const n = this.notes[i];
    s.judged = true;
    s.result = j;
    const H = TUNING.fight.hold;
    const net = n.kind === 'tap' && !!n.net;
    if (j === 'miss') {
      this.hold -= H.tapMiss * this.lossScale;
      this.bad(time);
      this.events.push({ kind: 'miss', at, net });
    } else {
      this.hold = Math.min(H.start, this.hold + (j === 'perfect' ? H.perfect : H.good));
      this.good(time);
      this.events.push({ kind: 'hit', judgement: j, at, net });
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
        // The fish is in the air: the button has to be up a moment after the beat at the
        // latest. Letting go a little early is always fine.
        if (!s.judged && t > nt + TUNING.fight.releaseLate) {
          s.judged = true;
          const bad = held || !!s.pressedInWindow;
          s.result = bad ? 'miss' : 'perfect';
          if (bad) {
            this.hold -= H.jumpMiss * this.lossScale;
            this.bad(time);
          } else this.good(time);
          this.events.push({ kind: bad ? 'jumpMiss' : 'jumpOk', at: { x: n.x, y: n.y } });
        }
        continue;
      }
      if (n.kind === 'roll' || n.kind === 'spin') {
        if (s.judged) continue;
        const end = this.timeOf(n.end);
        if (n.kind === 'spin' && t >= nt && t <= end) {
          // how far round the fish the cursor has gone (either way round counts)
          const r = Math.hypot(cur.x - n.x, cur.y - n.y);
          if (r > 6) {
            const a = Math.atan2(cur.y - n.y, cur.x - n.x);
            if (s.lastAng !== undefined) {
              let d = a - s.lastAng;
              while (d > Math.PI) d -= Math.PI * 2;
              while (d < -Math.PI) d += Math.PI * 2;
              s.spun = (s.spun ?? 0) + Math.abs(d);
            }
            s.lastAng = a;
          }
        }
        if (t > end + late) {
          // Judged at the end: enough is perfect, half is good.
          const beats = n.end - n.beat;
          const done = n.kind === 'roll' ? (s.count ?? 0) / Math.max(2, Math.round(beats * TUNING.fight.rollPerBeat)) : (s.spun ?? 0) / (Math.PI * 2 * beats * TUNING.fight.spinPerBeat);
          this.decide(i, done >= 1 ? 'perfect' : done >= 0.5 ? 'good' : 'miss', noteStart(n), time);
        }
        continue;
      }
      if (!s.judged && t > nt + late) this.decide(i, 'miss', noteStart(n), time);
      if (n.kind === 'run') {
        const total = this.ticksOf(i);
        while (s.ticksDone < total && t >= this.timeOf(n.beat + (s.ticksDone + 1) * TICK)) {
          s.ticksDone++;
          const fish = fishPosAt(this.notes, n.beat + s.ticksDone * TICK, this.start);
          const ok = held && dist(cur, fish) <= TUNING.fight.followRadius * this.hitScale;
          if (ok) {
            s.ticksHit++;
            this.hold = Math.min(H.start, this.hold + H.tick);
            this.good(time);
          } else {
            this.hold -= H.tickMiss * this.lossScale;
            this.bad(time);
          }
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
      // It has to be netted: miss the net and it is gone, however much HOOK was left.
      const net = this.notes.findIndex((n) => n.kind === 'tap' && !!n.net);
      const netted = net < 0 || this.states[net].result !== 'miss';
      this.state = netted ? 'landed' : 'escaped';
      this.events.push({ kind: netted ? 'landed' : 'escaped', at: this.fishAt(time) });
    }
  }

  private done(): boolean {
    return this.notes.every((_, i) => this.states[i].judged && this.states[i].ticksDone >= this.ticksOf(i));
  }

  /**
   * 0..1: how much of the fish you have won so far. Every hit adds to it; a perfect
   * fight reaches 1 on the last note. This drives the fish coming into view.
   */
  caught(): number {
    let got = 0;
    let max = 0;
    this.notes.forEach((_, i) => {
      const st = this.states[i];
      max += 1;
      got += st.result === 'perfect' ? 1 : st.result === 'good' ? 0.7 : 0;
      const ticks = this.ticksOf(i);
      max += ticks * 0.5;
      got += st.ticksHit * 0.5;
    });
    return max ? got / max : 0;
  }

  /** 0..100: how clean the fight was. */
  accuracy(): number {
    let got = 0;
    let max = 0;
    this.notes.forEach((_, i) => {
      const s = this.states[i];
      max += 1;
      got += s.result === 'perfect' ? 1 : s.result === 'good' ? 0.6 : 0;
      const ticks = this.ticksOf(i);
      max += ticks * 0.5;
      got += s.ticksHit * 0.5;
    });
    return max ? Math.round((got / max) * 100) : 0;
  }

  drainEvents(): FightEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
