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
import { audio, hiss, kick, out, tone } from './audio';
import type { Timing } from './clock';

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

// Four bars: Am, F, C, G. Bass roots and the three chord tones the pluck plays.
const BASS = [110, 87.31, 130.81, 98];
const ARP = [
  [440, 523.25, 659.25],
  [440, 523.25, 698.46],
  [392, 523.25, 659.25],
  [392, 493.88, 587.33],
];
const ARP_ORDER = [0, 1, 2, 1, 0, 2, 1, 2];

class Music {
  timing: Timing = { bpm: TUNING.music.bpm, beat0: 0 };
  playing = false;
  source: 'drums' | 'file' = 'drums';
  private gain: GainNode | null = null;
  private nextStep = 0;
  private timer = 0;
  private fileTrack: { data: TrackData; buffer: AudioBuffer } | null = null;
  private fileNode: AudioBufferSourceNode | null = null;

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
      this.timing = { bpm: data.bpm, beat0: startAt + data.firstBeat };
      return;
    }
    this.source = 'drums';
    this.timing = { bpm: TUNING.music.bpm, beat0: startAt };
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
  }

  /** Schedules drum hits that fall inside the lookahead window. */
  pump(): void {
    if (!this.playing || this.source !== 'drums' || !this.gain) return;
    const until = audio().currentTime + TUNING.music.lookahead;
    for (const { index, time } of dueSteps(this.timing, this.nextStep, until)) {
      this.hit(index, time);
      this.nextStep = index + 1;
    }
  }

  private hit(step: number, t: number): void {
    const g = this.gain!;
    const beat = step / 2;
    const inBar = beat % 4; // 0, 0.5, 1 ... 3.5
    const bar = Math.floor(beat / 4) % 4;
    // Drums: kick on 1 and 3 (plus a soft push before 3), snare on 2 and 4, hats on eighths.
    if (inBar === 0) kick(t, 0.9, g);
    if (inBar === 2) kick(t, 0.75, g);
    if (inBar === 1.5) kick(t, 0.35, g);
    if (inBar === 1 || inBar === 3) {
      hiss(t, 0.11, 0.32, 1900, g);
      tone(190, t, 0.05, 0.08, 'triangle', g);
    }
    hiss(t, 0.025, step % 2 ? 0.05 : 0.09, 7800, g);
    // Bass: the root on every beat, an octave up on the "and".
    if (step % 2 === 0) tone(BASS[bar], t, 0.2, 0.15, 'triangle', g);
    else tone(BASS[bar] * 2, t, 0.08, 0.05, 'triangle', g);
    // A quiet pluck walking the chord, so bars are easy to feel.
    tone(ARP[bar][ARP_ORDER[step % 8]], t, 0.1, 0.028, 'square', g);
  }
}

export const music = new Music();
