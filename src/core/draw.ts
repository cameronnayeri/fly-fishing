// Crisp 2D drawing on the 480x270 UI canvas. Everything is whole pixels via fillRect,
// so shapes never get soft anti-aliased edges.

import { drawText, drawTextScaled, textWidth } from './font';
import { COLORS } from './colors';

export type Ctx = CanvasRenderingContext2D;

export function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function frame(c: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  c.fillStyle = color;
  c.fillRect(x, y, w, 1);
  c.fillRect(x, y + h - 1, w, 1);
  c.fillRect(x, y, 1, h);
  c.fillRect(x + w - 1, y, 1, h);
}

export function px(c: Ctx, x: number, y: number, color: string): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** 1 px line (Bresenham). */
export function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string): void {
  c.fillStyle = color;
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let i = 0; i < 2000; i++) {
    c.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

export function polyline(c: Ctx, pts: { x: number; y: number }[], color: string): void {
  for (let i = 1; i < pts.length; i++) line(c, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, color);
}

/** Outline circle (midpoint algorithm). */
export function circle(c: Ctx, cx: number, cy: number, r: number, color: string): void {
  cx = Math.round(cx);
  cy = Math.round(cy);
  r = Math.round(r);
  if (r <= 0) return px(c, cx, cy, color);
  c.fillStyle = color;
  let x = r;
  let y = 0;
  let d = 1 - r;
  while (x >= y) {
    for (const [a, b] of [
      [x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y],
    ])
      c.fillRect(cx + a, cy + b, 1, 1);
    y++;
    if (d < 0) d += 2 * y + 1;
    else {
      x--;
      d += 2 * (y - x) + 1;
    }
  }
}

/** Filled ellipse by scanlines (a circle when rx = ry). */
export function ellipse(c: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  c.fillStyle = color;
  cx = Math.round(cx);
  cy = Math.round(cy);
  const ryr = Math.max(0, Math.round(ry));
  for (let y = -ryr; y <= ryr; y++) {
    const t = ryr === 0 ? 0 : y / (ry || 1);
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    c.fillRect(cx - half, cy + y, half * 2 + 1, 1);
  }
}

export const disc = (c: Ctx, cx: number, cy: number, r: number, color: string) => ellipse(c, cx, cy, r, r, color);

/** Outline ellipse (sampled). */
export function ellipseLine(c: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  c.fillStyle = color;
  const n = Math.max(16, Math.round((rx + ry) * 3));
  let lx = NaN;
  let ly = NaN;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    if (x !== lx || y !== ly) c.fillRect(x, y, 1, 1);
    lx = x;
    ly = y;
  }
}

export function text(c: Ctx, s: string, x: number, y: number, color: string = COLORS.text): void {
  drawText(c, s, x, y, color);
}

export function textC(c: Ctx, s: string, cx: number, y: number, color: string = COLORS.text): void {
  drawText(c, s, Math.round(cx - textWidth(s) / 2), y, color);
}

export function textR(c: Ctx, s: string, rx: number, y: number, color: string = COLORS.text): void {
  drawText(c, s, Math.round(rx - textWidth(s)), y, color);
}

/** Big centered text (k times the normal size). Graybox only: Step 2 gets a real display font. */
export function textBigC(c: Ctx, s: string, cx: number, y: number, color: string = COLORS.text, k = 2): void {
  drawTextScaled(c, s, Math.round(cx - (textWidth(s) * k) / 2), y, color, k);
}

/** Graybox panel: flat fill, 1 px border. */
export function panel(c: Ctx, x: number, y: number, w: number, h: number, fill: string = COLORS.panel): void {
  rect(c, x, y, w, h, fill);
  frame(c, x, y, w, h, COLORS.panelEdge);
}

/** A crisp cross-hair cursor. */
export function cursor(c: Ctx, x: number, y: number, color: string = COLORS.cursor): void {
  x = Math.round(x);
  y = Math.round(y);
  rect(c, x - 4, y, 3, 1, color);
  rect(c, x + 2, y, 3, 1, color);
  rect(c, x, y - 4, 1, 3, color);
  rect(c, x, y + 2, 1, 3, color);
}
