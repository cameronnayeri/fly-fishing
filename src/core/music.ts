// Music: the beat everything is judged against.
//
// Default is a drum loop synthesized in code at TUNING.music.bpm (SPEC 10), so the game
// plays with no audio files. To use a real track, put an audio file and a data file in
// public/music/ (see public/music/README.md). Real tracks load when the game is served
// (npm run dev); the double-click build falls back to the drum loop.
//
// Drift-free: every hit is scheduled at beat0 + index * stepLength, computed fresh each
// time from its index, never by adding lengths together.

import { TUNING } from '../tuning';
import { audio, out } from './audio';
import type { Timing } from './clock';
import { STYLES } from './styles';

export interface TrackData {
  file: string; // audio file name inside public/music/
  bpm: number;
  firstBeat: number; // seconds into the file where beat 0 is
  bars: number; // length of the loop in 4/4 bars
}

/** Which eighth-note steps fall in [from, to), as indices from beat 0. Pure. */
export function dueSteps(t: Timing, nextIndex: number, to: number, stepsPerBeat = 2): { index: number; time: number }[] {
  const out: { index: number; time: number }[] = [];
  const step = 60 / t.bpm / stepsPerBeat;
  for (let i = nextIndex; ; i++) {
    const time = t.beat0 + i * step;
    if (time >= to) break;
    out.push({ index: i, time });
  }
  return out;
}

/**
 * A new timing at `bpm` that agrees with `t` on when beat `atBeat` falls, so the beat
 * count carries straight on through a change of tempo. Pure.
 */
export function retime(t: Timing, atBeat: number, bpm: number): Timing {
  const at = t.beat0 + (atBeat * 60) / t.bpm;
  return { bpm, beat0: at - (atBeat * 60) / bpm };
}


class Music {
  timing: Timing = { bpm: TUNING.music.bpm, beat0: 0 };
  playing = false;
  source: 'drums' | 'file' = 'drums';
  private gain: GainNode | null = null;
  private nextStep = 0;
  private timer = 0;
  private fileTrack: { data: TrackData; buffer: AudioBuffer } | null = null;
  private fileNode: AudioBufferSourceNode | null = null;
  private pending: { step: number; timing: Timing } | null = null; // a change of tempo waiting for its beat
  private sched: Timing = { bpm: TUNING.music.bpm, beat0: 0 }; // what the scheduler is using (it runs a little ahead)
  private switchAt: { time: number; timing: Timing } | null = null; // when `timing` itself changes over
  private baseBpm: number = TUNING.music.bpm; // the track's own tempo
  private wantBpm: number = TUNING.music.bpm; // the tempo to start at (an area's own)
  // The arrangement (core/styles.ts). Each one plays into its own volume, so changing
  // arrangement fades one out while the next fades in, on the same beat.
  style = 'lake';
  private layers = new Map<string, GainNode>();


  /** Tries to load public/music/track.json + its audio. Silent if missing. */
  async tryLoadTrack(): Promise<void> {
    if (location.protocol === 'file:') return; // double-click build: drum loop only
    try {
      const res = await fetch('music/track.json');
      if (!res.ok) return;
      const data = (await res.json()) as TrackData;
      const buf = await (await fetch('music/' + data.file)).arrayBuffer();
      this.fileTrack = { data, buffer: await audio().decodeAudioData(buf) };
    } catch {
      /* no track: use the drum loop */
    }
  }

  start(): void {
    if (this.playing) return;
    const c = audio();
    this.gain = c.createGain();
    this.gain.gain.value = TUNING.music.volume;
    this.gain.connect(out());
    const startAt = c.currentTime + 0.15;
    this.playing = true;
    if (this.fileTrack) {
      const { data, buffer } = this.fileTrack;
      const node = c.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      node.loopStart = data.firstBeat;
      node.loopEnd = data.firstBeat + (data.bars * 4 * 60) / data.bpm;
      node.connect(this.gain);
      node.start(startAt);
      this.fileNode = node;
      this.source = 'file';
      this.baseBpm = data.bpm;
      this.pending = null;
      this.switchAt = null;
      this.timing = { bpm: data.bpm, beat0: startAt + data.firstBeat };
      this.sched = this.timing;
      return;
    }
    this.source = 'drums';
    this.layers.clear();
    this.layer(this.style).gain.value = 1;
    this.baseBpm = this.wantBpm;
    this.pending = null;
    this.switchAt = null;
    this.timing = { bpm: this.baseBpm, beat0: startAt };
    this.sched = this.timing;
    this.nextStep = 0;
    this.pump();
    // Keep scheduling even when animation frames slow down (background tab).
    this.timer = window.setInterval(() => this.pump(), 25);
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    window.clearInterval(this.timer);
    const g = this.gain;
    if (g) {
      const t = audio().currentTime;
      g.gain.setTargetAtTime(0, t, 0.05);
      setTimeout(() => g.disconnect(), 400);
    }
    this.fileNode?.stop();
    this.fileNode = null;
    this.gain = null;
    this.layers.clear();
    this.pending = null;
    this.switchAt = null;
  }

  /**
   * Plays at `factor` of the track's own tempo from beat `atBeat` on (1 is normal). The
   * beat count carries straight on. Returns the timing that will apply from that beat,
   * so things that start then (a fight) can be built on it. `atBeat` must be far enough
   * ahead that it has not been scheduled yet; if not, the next beat that is will do.
   */
  setTempo(factor: number, atBeat: number): Timing {
    const bpm = this.baseBpm * factor;
    if (!this.playing) return this.timing;
    const base = this.switchAt ? this.switchAt.timing : this.sched;
    const soonest = Math.ceil(((audio().currentTime + TUNING.music.lookahead + 0.05 - base.beat0) * base.bpm) / 60);
    const beat = Math.max(Math.ceil(atBeat), soonest, Math.ceil(this.nextStep / 2));
    if (Math.abs(bpm - base.bpm) < 1e-6 && !this.pending) return base;
    const timing = retime(base, beat, bpm);
    if (this.source === 'file' && this.fileNode) {
      // A real track can only be slowed by playing it slower, which also lowers it. A tape slow-down.
      this.fileNode.playbackRate.setValueAtTime(factor, timing.beat0 + (beat * 60) / bpm);
    }
    this.pending = { step: beat * 2, timing };
    return timing;
  }

  /** A volume for one arrangement, made silent the first time it is asked for. */
  private layer(name: string): GainNode {
    let l = this.layers.get(name);
    if (!l) {
      l = audio().createGain();
      l.gain.value = 0;
      l.connect(this.gain!);
      this.layers.set(name, l);
    }
    return l;
  }

  /**
   * Changes the arrangement (a name in core/styles.ts), fading over TUNING.music.fadeBars
   * so there is no seam. The beat carries straight on. Calling it again with the same name
   * does nothing, so it can be called every frame.
   */
  setStyle(name: string): void {
    if (name === this.style || !STYLES[name]) return;
    this.style = name;
    if (!this.playing || !this.gain || this.source !== 'drums') return;
    const t = audio().currentTime;
    const fade = (TUNING.music.fadeBars * 4 * 60) / this.timing.bpm;
    this.layer(name);
    for (const [key, l] of this.layers) {
      l.gain.cancelScheduledValues(t);
      l.gain.setValueAtTime(l.gain.value, t);
      l.gain.linearRampToValueAtTime(key === name ? 1 : 0, t + fade);
    }
  }

  /**
   * Changes the music's own tempo (an island area's), from the next bar line, so the beat
   * count carries straight on. Calling it again with the same tempo does nothing. Only
   * call it when nothing timed is under way (not in a fight).
   */
  setBaseTempo(bpm: number): void {
    this.wantBpm = bpm;
    if (!this.playing || this.source !== 'drums' || Math.abs(bpm - this.baseBpm) < 0.5) return;
    this.baseBpm = bpm;
    const base = this.switchAt ? this.switchAt.timing : this.sched;
    const beat = ((audio().currentTime - base.beat0) * base.bpm) / 60;
    this.setTempo(1, Math.ceil((beat + 1) / 4) * 4);
  }

  /** The tempo factor in force now (1 is the track's own). */
  tempoFactor(): number {
    return this.timing.bpm / this.baseBpm;
  }

  /** The track's own tempo. */
  baseTempo(): number {
    return this.baseBpm;
  }

  /** Schedules drum hits that fall inside the lookahead window, and makes a waiting tempo change when its beat comes. */
  pump(): void {
    if (!this.playing || !this.gain) return;
    const now = audio().currentTime;
    // The timing everything is judged by changes over at the moment the music does.
    if (this.switchAt && now >= this.switchAt.time) {
      this.timing = this.switchAt.timing;
      this.switchAt = null;
    }
    const until = now + TUNING.music.lookahead;
    const takePending = (): void => {
      const p = this.pending!;
      this.sched = p.timing;
      this.switchAt = { time: p.timing.beat0 + (p.step / 2) * (60 / p.timing.bpm), timing: p.timing };
      this.pending = null;
    };
    if (this.source !== 'drums') {
      if (this.pending && until >= this.pending.timing.beat0 + (this.pending.step / 2) * (60 / this.pending.timing.bpm)) takePending();
      return;
    }
    for (;;) {
      const stop = this.pending ? Math.min(until, this.sched.beat0 + (this.pending.step / 2) * (60 / this.sched.bpm)) : until;
      for (const { index, time } of dueSteps(this.sched, this.nextStep, stop)) {
        this.hit(index, time);
        this.nextStep = index + 1;
      }
      if (this.pending && this.nextStep >= this.pending.step) {
        takePending();
        continue;
      }
      break;
    }
  }

  private hit(step: number, t: number): void {
    const bar = Math.floor(step / 8) % 4;
    const form = Math.floor(step / 8) % 16;
    const spb = 60 / this.sched.bpm;
    // Every arrangement that can be heard (the one playing, and any still fading out).
    for (const [name, l] of this.layers) if (name === this.style || l.gain.value > 0.001) STYLES[name](step, t, l, bar, form, spb);
  }
}

export const music = new Music();
