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

// A gentle 4-bar bass line so the loop has bars you can feel (roots of Am F C G).
const BASS = [110, 87.31, 130.81, 98];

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
    const inBar = beat % 4;
    const bar = Math.floor(beat / 4);
    if (step % 2 === 0) {
      if (inBar === 0) {
        kick(t, 0.9, g);
        tone(1568, t, 0.05, 0.05, 'square', g); // downbeat blip: you can always find "one"
      } else if (inBar === 2) kick(t, 0.7, g);
      else hiss(t, 0.12, 0.35, 1800, g); // snare on 2 and 4
      tone(BASS[bar % 4], t, 0.22, 0.12, 'triangle', g);
    }
    hiss(t, 0.03, step % 2 ? 0.06 : 0.1, 7500, g); // hats on eighths
  }
}

export const music = new Music();
