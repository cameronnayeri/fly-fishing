// Juice: particles, expanding rings, floating words and screen shake.
// One shared instance. Scenes call fx.clear() on enter and fx.draw(c) where they want
// the effects layered; main.ts advances it every frame and applies the shake.

import { juice } from './juice';
import { circle, textBigC, textC, type Ctx } from './draw';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  start: number;
  dur: number;
  color: string;
}

interface Word {
  x: number;
  y: number;
  text: string;
  color: string;
  start: number;
  dur: number;
  big: boolean;
}

class Fx {
  particles: Particle[] = [];
  rings: Ring[] = [];
  words: Word[] = [];
  private t = 0;
  private shakeAmp = 0;
  private shakeLeft = 0;
  private shakeDur = 1;

  clear(): void {
    this.particles = [];
    this.rings = [];
    this.words = [];
    this.shakeLeft = 0;
  }

  update(dt: number): void {
    this.t += dt;
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.rings = this.rings.filter((r) => this.t < r.start + r.dur);
    this.words = this.words.filter((w) => this.t < w.start + w.dur);
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
  }

  /** A spray of square bits. `up` biases them upward (splashes). */
  burst(x: number, y: number, n: number, color: string, o: { speed?: number; g?: number; life?: number; size?: number; up?: number } = {}): void {
    if (!juice.on) return;
    const speed = o.speed ?? 50;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      const life = (o.life ?? 0.45) * (0.6 + Math.random() * 0.6);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - (o.up ?? 0), g: o.g ?? 0, life, max: life, color, size: o.size ?? 1 });
    }
  }

  ring(x: number, y: number, r0: number, r1: number, dur: number, color: string): void {
    if (!juice.on) return;
    this.rings.push({ x, y, r0, r1, start: this.t, dur, color });
  }

  word(x: number, y: number, text: string, color: string, o: { big?: boolean; dur?: number } = {}): void {
    this.words.push({ x, y, text, color, start: this.t, dur: o.dur ?? 0.7, big: !!o.big });
  }

  shake(amp: number, dur = 0.25): void {
    if (!juice.on) return;
    if (amp >= this.shakeAmp * (this.shakeLeft / this.shakeDur)) {
      this.shakeAmp = amp;
      this.shakeDur = dur;
      this.shakeLeft = dur;
    }
  }

  /** Current shake offset in whole art pixels. */
  offset(): { x: number; y: number } {
    if (this.shakeLeft <= 0) return { x: 0, y: 0 };
    const a = Math.round(this.shakeAmp * (this.shakeLeft / this.shakeDur));
    const r = () => Math.round((Math.random() * 2 - 1) * a);
    return { x: r(), y: r() };
  }

  draw(c: Ctx): void {
    for (const r of this.rings) {
      const k = (this.t - r.start) / r.dur;
      circle(c, r.x, r.y, r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k)), r.color);
    }
    for (const p of this.particles) {
      c.fillStyle = p.color;
      const s = p.life < p.max * 0.3 ? 1 : p.size;
      c.fillRect(Math.round(p.x), Math.round(p.y), s, s);
    }
    for (const w of this.words) {
      const k = (this.t - w.start) / w.dur;
      const y = w.y - Math.round(Math.min(1, k * 2.5) * 8);
      if (w.big) textBigC(c, w.text, w.x, y, w.color, 2);
      else textC(c, w.text, w.x, y, w.color);
    }
  }
}

export const fx = new Fx();
