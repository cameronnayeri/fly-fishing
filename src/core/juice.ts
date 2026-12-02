// The "calm" switch (O, anywhere): turns off the flashy extras. The island's effects,
// particle bursts and rings, screen shake, the camera's pump and kicks, and the zoom out
// when boosting. The words that tell you how a hit was timed stay. Remembered.
const KEY = 'pond.juice';
let saved: string | null = null;
try {
  saved = typeof window === 'undefined' ? null : window.localStorage.getItem(KEY);
} catch {
  saved = null;
}
export const juice = { on: saved !== '0' };

export function toggleJuice(): void {
  juice.on = !juice.on;
  try {
    window.localStorage.setItem(KEY, juice.on ? '1' : '0');
  } catch {
    // no storage: it lasts until the page closes
  }
}
