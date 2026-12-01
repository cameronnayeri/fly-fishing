// The one AudioContext. Its clock (ctx.currentTime) is the master clock for casting and
// fighting (SPEC 10). Also small synthesized sound effects, so the graybox needs no files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  return ctx;
}

export function out(): GainNode {
  audio();
  return master!;
}

/** Browsers start audio suspended until a click or key. Call from any input handler. */
export function unlockAudio(): void {
  const c = audio();
  if (c.state !== 'running') void c.resume();
}

export const audioRunning = (): boolean => !!ctx && ctx.state === 'running';

export function toggleMute(): boolean {
  muted = !muted;
  out().gain.value = muted ? 0 : 1;
  return muted;
}

/** Audio-clock time right now. */
export const now = (): number => audio().currentTime;

/**
 * Converts a DOM event timestamp to the audio clock. Events can be handled a few ms
 * after they happen; this subtracts that delay so judging uses when the key went down.
 */
export function eventToAudioTime(eventTimeStamp: number): number {
  const delay = Math.max(0, Math.min(0.1, (performance.now() - eventTimeStamp) / 1000));
  return audio().currentTime - delay;
}

// ---------- synthesized sounds ----------

function env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

let noiseBuf: AudioBuffer | null = null;
function noise(): AudioBuffer {
  const c = audio();
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

export function tone(freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'square', dest?: AudioNode, slideTo?: number): void {
  const c = audio();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env(g, t, vol, 0.004, dur);
  o.connect(g).connect(dest ?? out());
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function hiss(t: number, dur: number, vol: number, freq: number, dest?: AudioNode, q = 1.2): void {
  const c = audio();
  const s = c.createBufferSource();
  s.buffer = noise();
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  env(g, t, vol, 0.003, dur);
  s.connect(f).connect(g).connect(dest ?? out());
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}

export function kick(t: number, vol: number, dest?: AudioNode): void {
  const c = audio();
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  env(g, t, vol, 0.002, 0.2);
  o.connect(g).connect(dest ?? out());
  o.start(t);
  o.stop(t + 0.3);
}

// A minor pentatonic, two octaves. Fits every chord of the drum loop, so hits made in
// time sound like part of the music.
const PENT = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];
const pent = (i: number): number => PENT[Math.max(0, Math.min(PENT.length - 1, i))];

/** Short named effects used across scenes. */
export const sfx = {
  click: () => tone(1500, now(), 0.02, 0.06, 'square'),
  stamp: () => {
    kick(now(), 0.7);
    hiss(now(), 0.08, 0.3, 900);
  },

  // ---- tying ----
  ratchet: (p: number) => tone(700 + p * 900, now(), 0.012, 0.035, 'square'),
  wrapDone: (i: number, tight: boolean) => {
    tone(pent(i + 2), now(), 0.09, tight ? 0.11 : 0.06, tight ? 'square' : 'triangle');
    hiss(now(), 0.05, 0.1, 3000);
  },
  stepDone: (good: boolean) => {
    const seq = good ? [523.25, 659.25, 783.99, 1046.5] : [392, 440];
    seq.forEach((f, i) => tone(f, now() + i * 0.07, 0.12, 0.1, good ? 'square' : 'triangle'));
  },
  snap: () => {
    hiss(now(), 0.12, 0.5, 2600);
    tone(900, now(), 0.18, 0.14, 'sawtooth', undefined, 120);
  },
  creak: (p: number) => tone(160 + p * 120, now(), 0.03, 0.03, 'sawtooth'),
  grab: () => tone(740, now(), 0.04, 0.08, 'triangle'),
  place: () => {
    tone(330, now(), 0.06, 0.1, 'triangle');
    hiss(now(), 0.06, 0.12, 1800);
  },
  snip: () => {
    hiss(now(), 0.03, 0.35, 5000);
    hiss(now() + 0.05, 0.03, 0.3, 4200);
  },
  clatter: () => [0, 0.09, 0.16, 0.21].forEach((d, i) => tone(300 - i * 40, now() + 0.25 + d, 0.03, 0.08 - i * 0.015, 'square')),
  nope: () => tone(180, now(), 0.08, 0.07, 'triangle'),

  // ---- lake ----
  /** One beat of the outboard motor. Short and low so it sits under the music. */
  putt: () => {
    tone(72, now(), 0.06, 0.15, 'triangle');
    hiss(now(), 0.03, 0.08, 320);
  },

  /** The boost kicking in: a short rush of air and water. */
  boost: () => {
    hiss(now(), 0.28, 0.14, 900, undefined, 0.8);
    tone(110, now(), 0.16, 0.07, 'triangle', undefined, 220);
  },

  /** A beat of boost: a thump and a rush, higher with each gear. */
  pump: (level: number) => {
    kick(now(), 0.5);
    hiss(now(), 0.16, 0.12, 700 + level * 350, undefined, 0.9);
    tone(pent(level), now(), 0.08, 0.06, 'triangle');
  },
  /** Notes of a boost triple (one, or all three for the chord on the boost), at audio time `at`. */
  pluck: (freqs: number[], vol: number, at: number) => {
    const t = Math.max(now(), at);
    for (const f of freqs) tone(f, t, 0.24, vol, 'triangle');
  },
  /** Slow-mo kicking in: one quiet note falling away. */
  slowmo: () => tone(660, now(), 0.6, 0.05, 'triangle', undefined, 165),
  /** The boost going off: a thump and a rush of water. No pitch, so it sits under the chord. */
  rush: () => {
    kick(now(), 0.5);
    hiss(now(), 0.3, 0.14, 900, undefined, 0.8);
  },
  /** One note of a creature's melody and its harmony, at audio time `at`. */
  voice: (wave: OscillatorType, freq: number, harmony: number, at: number, ring: number, vol: number, slide?: number) => {
    const t = Math.max(now(), at);
    tone(freq, t, ring, vol, wave, undefined, slide ? freq * slide : undefined);
    tone(harmony, t, ring, vol * 0.5, wave, undefined, slide ? harmony * slide : undefined);
  },
  /** The thud of a big swing landing. */
  boom: () => kick(now(), 0.55),

  // ---- river ----
  stroke: (forward: boolean, quality: number) => {
    hiss(now(), 0.16, 0.16 + quality * 0.08, forward ? 1500 : 950, undefined, 2);
    if (quality > 0) tone(forward ? 660 : 440, now(), 0.05, 0.035 + quality * 0.02, 'triangle');
  },
  /** A cast stroke: line cracking through the air. Fast attack, pitch sweeping the way the line goes. */
  whip: (forward: boolean, quality: number, length: number) => {
    const c = audio();
    const t = now();
    const src = c.createBufferSource();
    src.buffer = noise();
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.4;
    const lo = 700 - length * 250;
    const hi = 2600 - length * 600;
    f.frequency.setValueAtTime(forward ? lo : hi, t);
    f.frequency.exponentialRampToValueAtTime(forward ? hi : lo, t + 0.11);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2 + quality * 0.16, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14 + length * 0.08);
    src.connect(f).connect(g).connect(out());
    src.start(t, Math.random() * 0.4);
    src.stop(t + 0.3);
    if (quality >= 1) tone(forward ? 880 : 587.33, t, 0.045, 0.045, 'triangle');
  },
  haul: (perfect: boolean) => {
    hiss(now(), 0.05, perfect ? 0.2 : 0.12, 3400, undefined, 4);
    tone(perfect ? 1318.51 : 987.77, now(), 0.03, 0.035, 'triangle');
  },
  /** The reel taking line: a short rattle of clicks. */
  reel: (n: number) => {
    for (let i = 0; i < n; i++) tone(1900 + i * 120, now() + i * 0.022, 0.012, 0.03, 'square');
  },
  tangle: () => {
    tone(150, now(), 0.14, 0.12, 'sawtooth');
    hiss(now(), 0.1, 0.2, 500);
  },
  zip: () => hiss(now(), 0.28, 0.2, 2600, undefined, 3),
  plop: (soft: boolean) => {
    tone(soft ? 520 : 380, now(), 0.07, soft ? 0.07 : 0.14, 'sine');
    hiss(now(), soft ? 0.05 : 0.12, soft ? 0.06 : 0.16, 900);
  },
  slap: () => {
    hiss(now(), 0.22, 0.45, 500);
    kick(now(), 0.35);
  },
  strip: (quality: number, n: number) => {
    hiss(now(), 0.05, 0.08, 1400);
    if (quality > 0) tone(pent(n % 5) / 2, now(), 0.07, 0.05 + quality * 0.03, 'triangle');
    else tone(140, now(), 0.06, 0.05, 'triangle');
  },
  interest: (level: number) => tone(330 + level * 330, now(), 0.1, 0.06, 'sine'),
  flee: () => hiss(now(), 0.18, 0.2, 700),
  /** A rising sweep that ends exactly at audio time `at`: the cue for the hookset. */
  strikeCue: (at: number) => {
    const t0 = Math.max(now(), at - 0.45);
    const c = audio();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(260, t0);
    o.frequency.exponentialRampToValueAtTime(1040, at);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.12, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    o.connect(g).connect(out());
    o.start(t0);
    o.stop(at + 0.1);
    hiss(at, 0.14, 0.3, 800);
  },
  hooked: () => {
    tone(659.25, now(), 0.08, 0.13, 'square');
    tone(987.77, now() + 0.08, 0.14, 0.13, 'square');
    kick(now(), 0.5);
  },

  // ---- fight ----
  hit: (perfect: boolean, combo: number) => {
    const i = combo % 8;
    tone(pent(i), now(), 0.09, perfect ? 0.11 : 0.07, perfect ? 'square' : 'triangle');
    if (perfect) tone(pent(i) * 2, now(), 0.04, 0.03, 'square');
  },
  miss: () => tone(140, now(), 0.12, 0.12, 'sawtooth'),
  tick: (combo: number) => tone(pent(combo % 8) * 2, now(), 0.02, 0.04, 'triangle'),
  splash: () => hiss(now(), 0.3, 0.35, 1100),
  net: () => {
    hiss(now(), 0.25, 0.35, 1600);
    kick(now(), 0.6);
  },
  /** The catch jingle. `step` is a sixteenth note of the music, so it rings out in time. */
  landed: (step = 0.09) => [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => tone(f, now() + (i + 2) * step, 0.16, 0.11, 'square')),
  escaped: () => [392, 329.63, 261.63].forEach((f, i) => tone(f, now() + i * 0.13, 0.18, 0.1, 'triangle')),
};
