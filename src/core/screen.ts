// The low-res render target (PLAN 0.2). Everything draws at 480x270 into two stacked
// canvases: three.js (3D) underneath, a 2D canvas (UI, notes, line) on top. Both are
// scaled up by the same whole number with hard pixels and letterboxed, so every drawn
// pixel is the same size on screen.

import * as THREE from 'three';
import { TUNING } from '../tuning';

export const W = TUNING.screen.width;
export const H = TUNING.screen.height;

export interface Screen {
  renderer: THREE.WebGLRenderer;
  gl: HTMLCanvasElement;
  ui: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scale: number;
  /** Converts a mouse position on the page to internal pixels. */
  toInternal(clientX: number, clientY: number): { x: number; y: number };
  /** Screen shake: shifts the picture by whole art pixels. */
  nudge(dx: number, dy: number): void;
}

export function createScreen(root: HTMLElement): Screen {
  const gl = document.createElement('canvas');
  const ui = document.createElement('canvas');
  for (const c of [gl, ui]) {
    c.width = W;
    c.height = H;
    c.style.position = 'absolute';
    c.style.imageRendering = 'pixelated';
    root.appendChild(c);
  }
  ui.style.cursor = 'none';
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  const ctx = ui.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const screen: Screen = {
    renderer,
    gl,
    ui,
    ctx,
    scale: 1,
    toInternal(cx, cy) {
      const r = ui.getBoundingClientRect();
      return { x: ((cx - r.left) / r.width) * W, y: ((cy - r.top) / r.height) * H };
    },
    nudge(dx, dy) {
      const dpr = window.devicePixelRatio || 1;
      const k = screen.scale / dpr;
      const tf = dx || dy ? `translate(${dx * k}px, ${dy * k}px)` : '';
      if (gl.style.transform !== tf) {
        gl.style.transform = tf;
        ui.style.transform = tf;
      }
    },
  };

  const fit = () => {
    // Whole-number scale only. Measured in device pixels so a 2x display still gets
    // whole-number physical pixels per art pixel.
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(1, Math.floor(Math.min((innerWidth * dpr) / W, (innerHeight * dpr) / H)));
    screen.scale = k;
    const cssW = (W * k) / dpr;
    const cssH = (H * k) / dpr;
    for (const c of [gl, ui]) {
      c.style.width = cssW + 'px';
      c.style.height = cssH + 'px';
      c.style.left = Math.floor((innerWidth - cssW) / 2) + 'px';
      c.style.top = Math.floor((innerHeight - cssH) / 2) + 'px';
    }
  };
  fit();
  addEventListener('resize', fit);
  return screen;
}
