// Input: mouse position in internal pixels, which buttons are down, and a queue of
// presses stamped with the AUDIO clock time they happened (SPEC 10).
//
// Real input and the test bot use the same path: DOM handlers call press()/release()/
// move(), and the bot calls them directly with the current audio time.

import { eventToAudioTime, unlockAudio } from './audio';
import type { Screen } from './screen';

export interface Press {
  type: 'down' | 'up';
  key: string; // KeyboardEvent.code, or 'Mouse0' / 'Mouse2'
  time: number; // audio-clock seconds
  x: number;
  y: number;
}

export interface MoveSample {
  x: number;
  y: number;
  t: number; // seconds (performance clock; used only for gesture shape, never for timing)
}

class Input {
  x = 240;
  y = 135;
  down = new Set<string>();
  /** Mouse wheel movement since the last drainWheel(). */
  wheel = 0;
  private queue: Press[] = [];
  private moves: MoveSample[] = [];
  /** When true the bot drives input and real mouse moves are ignored. */
  botDriving = false;

  attach(screen: Screen): void {
    const el = window;
    el.addEventListener('pointermove', (e) => {
      if (this.botDriving) return;
      const evs = (e as PointerEvent).getCoalescedEvents?.() ?? [e];
      for (const ev of evs.length ? evs : [e]) {
        const p = screen.toInternal(ev.clientX, ev.clientY);
        this.move(p.x, p.y, ev.timeStamp / 1000);
      }
    });
    el.addEventListener('pointerdown', (e) => {
      unlockAudio();
      if (this.botDriving) return;
      const p = screen.toInternal(e.clientX, e.clientY);
      this.move(p.x, p.y, e.timeStamp / 1000);
      this.press('Mouse' + e.button, eventToAudioTime(e.timeStamp));
    });
    el.addEventListener('pointerup', (e) => {
      if (this.botDriving) return;
      this.release('Mouse' + e.button, eventToAudioTime(e.timeStamp));
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!this.botDriving) this.wheel += e.deltaY;
      },
      { passive: false },
    );
    el.addEventListener('keydown', (e) => {
      unlockAudio();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat || this.botDriving) return;
      this.press(e.code, eventToAudioTime(e.timeStamp));
    });
    el.addEventListener('keyup', (e) => {
      if (this.botDriving) return;
      this.release(e.code, eventToAudioTime(e.timeStamp));
    });
    el.addEventListener('blur', () => this.down.clear());
  }

  move(x: number, y: number, t = performance.now() / 1000): void {
    this.x = x;
    this.y = y;
    this.moves.push({ x, y, t });
    if (this.moves.length > 2000) this.moves.splice(0, 1000);
  }

  press(key: string, time: number): void {
    if (this.down.has(key)) return;
    this.down.add(key);
    this.queue.push({ type: 'down', key, time, x: this.x, y: this.y });
  }

  release(key: string, time: number): void {
    if (!this.down.has(key)) return;
    this.down.delete(key);
    this.queue.push({ type: 'up', key, time, x: this.x, y: this.y });
  }

  /** All presses since the last call, oldest first. */
  drain(): Press[] {
    const q = this.queue;
    this.queue = [];
    return q;
  }

  /** Presses waiting this frame, without removing them (for global keys like H and M). */
  peekGlobal(): Press[] {
    return this.queue.filter((p) => p.type === 'down');
  }

  /** All mouse samples since the last call, oldest first. */
  drainMoves(): MoveSample[] {
    const m = this.moves;
    this.moves = [];
    return m;
  }

  drainWheel(): number {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  isDown(...keys: string[]): boolean {
    return keys.some((k) => this.down.has(k));
  }

  clear(): void {
    this.queue = [];
    this.moves = [];
    this.wheel = 0;
  }
}

export const input = new Input();

/** Keys that count as "hit" in the fight and hookset (osu habits, SPEC 11). */
export const HIT_KEYS = ['KeyZ', 'KeyX', 'Mouse0', 'Mouse2'];
