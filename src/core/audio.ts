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

export function tone(freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'square', dest?: AudioNode): void {
  const c = audio();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  env(g, t, vol, 0.004, dur);
  o.connect(g).connect(dest ?? out());
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function hiss(t: number, dur: number, vol: number, freq: number, dest?: AudioNode): void {
  const c = audio();
  const s = c.createBufferSource();
  s.buffer = noise();
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 1.2;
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

/** Short named effects used across scenes. */
export const sfx = {
  hitPerfect: () => tone(1320, now(), 0.06, 0.12, 'square'),
  hitGood: () => tone(990, now(), 0.06, 0.09, 'square'),
  miss: () => {
    tone(140, now(), 0.12, 0.12, 'sawtooth');
  },
  tick: () => tone(1760, now(), 0.025, 0.05, 'triangle'),
  wrap: (pitch = 1) => {
    hiss(now(), 0.05, 0.12, 2400 * pitch);
    tone(600 * pitch, now(), 0.03, 0.04, 'triangle');
  },
  snip: () => {
    hiss(now(), 0.03, 0.3, 5000);
    hiss(now() + 0.05, 0.03, 0.25, 4200);
  },
  whoosh: (forward: boolean) => hiss(now(), 0.14, 0.18, forward ? 1400 : 900),
  plop: () => {
    tone(420, now(), 0.08, 0.15, 'sine');
    hiss(now(), 0.1, 0.12, 800);
  },
  slap: () => {
    hiss(now(), 0.18, 0.4, 500);
    kick(now(), 0.3);
  },
  take: () => {
    hiss(now(), 0.12, 0.3, 700);
    tone(880, now() + 0.02, 0.1, 0.1, 'triangle');
    tone(1175, now() + 0.1, 0.12, 0.1, 'triangle');
  },
  hooked: () => {
    tone(660, now(), 0.08, 0.12, 'square');
    tone(990, now() + 0.08, 0.12, 0.12, 'square');
  },
  splash: () => hiss(now(), 0.3, 0.35, 1100),
  landed: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, now() + i * 0.09, 0.14, 0.1, 'square')),
  escaped: () => [392, 330, 262].forEach((f, i) => tone(f, now() + i * 0.12, 0.16, 0.1, 'triangle')),
  click: () => tone(1500, now(), 0.02, 0.06, 'square'),
  stamp: () => kick(now(), 0.5),
};
