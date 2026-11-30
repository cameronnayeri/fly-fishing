// Placeholder pixel font copied from the old fishing-game repo (SPEC 12 allows it until
// Cameron draws the real one). Custom pixel font, drawn on the same pixel grid as the art (1 font pixel = 1 art pixel).
// Capitals are 5 px tall, lowercase x-height is 4 px, descenders 2 px, 1 px letter spacing.
// Each glyph is a grid of '#' (ink) and '.' (empty). Rows: 0..4 sit on the baseline (row 4),
// rows 5..6 are the descender. Short glyphs are padded at the bottom.

export const GLYPH_H = 7; // full cell height including descender
export const CAP_H = 5;
export const LINE_H = 9; // baseline-to-baseline spacing

const G: Record<string, string[]> = {
  A: ['.##.', '#..#', '####', '#..#', '#..#'],
  B: ['###.', '#..#', '###.', '#..#', '###.'],
  C: ['.###', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '###.'],
  E: ['####', '#...', '###.', '#...', '####'],
  F: ['####', '#...', '###.', '#...', '#...'],
  G: ['.###', '#...', '#.##', '#..#', '.###'],
  H: ['#..#', '#..#', '####', '#..#', '#..#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..##', '...#', '...#', '#..#', '.##.'],
  K: ['#..#', '#.#.', '##..', '#.#.', '#..#'],
  L: ['#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
  P: ['###.', '#..#', '###.', '#...', '#...'],
  Q: ['.##.', '#..#', '#..#', '#.#.', '.#.#'],
  R: ['###.', '#..#', '###.', '#.#.', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '###.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#..#', '#..#', '#..#', '#..#', '.##.'],
  V: ['#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#..#', '#..#', '.##.', '#..#', '#..#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['####', '...#', '.##.', '#...', '####'],

  a: ['....', '.###', '#..#', '#..#', '.###'],
  b: ['#...', '###.', '#..#', '#..#', '###.'],
  c: ['...', '.##', '#..', '#..', '.##'],
  d: ['...#', '.###', '#..#', '#..#', '.###'],
  e: ['....', '.##.', '####', '#...', '.###'],
  f: ['.##', '#..', '###', '#..', '#..'],
  g: ['....', '.###', '#..#', '#..#', '.###', '...#', '.##.'],
  h: ['#...', '###.', '#..#', '#..#', '#..#'],
  i: ['#', '.', '#', '#', '#'],
  j: ['.#', '..', '.#', '.#', '.#', '.#', '#.'],
  k: ['#...', '#..#', '#.#.', '###.', '#..#'],
  l: ['#.', '#.', '#.', '#.', '.#'],
  m: ['.....', '####.', '#.#.#', '#.#.#', '#.#.#'],
  n: ['....', '###.', '#..#', '#..#', '#..#'],
  o: ['....', '.##.', '#..#', '#..#', '.##.'],
  p: ['....', '###.', '#..#', '#..#', '###.', '#...', '#...'],
  q: ['....', '.###', '#..#', '#..#', '.###', '...#', '...#'],
  r: ['...', '#.#', '##.', '#..', '#..'],
  s: ['....', '.###', '##..', '..##', '###.'],
  t: ['#..', '###', '#..', '#..', '.##'],
  u: ['....', '#..#', '#..#', '#..#', '.###'],
  v: ['...', '#.#', '#.#', '#.#', '.#.'],
  w: ['.....', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['....', '#..#', '.##.', '.##.', '#..#'],
  y: ['....', '#..#', '#..#', '#..#', '.###', '...#', '.##.'],
  z: ['....', '####', '..#.', '.#..', '####'],

  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],

  '.': ['.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '.', '#', '#'],
  ':': ['.', '#', '.', '#', '.'],
  ';': ['.', '#', '.', '#', '#'],
  '!': ['#', '#', '#', '.', '#'],
  '?': ['###', '..#', '.##', '...', '.#.'],
  "'": ['#', '#'],
  '"': ['#.#', '#.#'],
  '-': ['...', '...', '###'],
  '+': ['...', '.#.', '###', '.#.'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  '(': ['.#', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '#.'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  $: ['.###', '#.#.', '.##.', '.#.#', '###.'],
  '#': ['.#.#.', '#####', '.#.#.', '#####', '.#.#.'],
  '>': ['#..', '.#.', '..#', '.#.', '#..'],
  '<': ['..#', '.#.', '#..', '.#.', '..#'],
  '=': ['...', '###', '...', '###'],
  '*': ['...', '#.#', '.#.', '#.#'],
  ' ': ['...'],
};

/** Every character the spec requires. A unit test checks they all exist. */
export const REQUIRED_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' + `.,:;!?'"-+/()%# `;

export interface Glyph {
  w: number;
  rows: string[]; // always GLYPH_H rows
}

export const GLYPHS: Record<string, Glyph> = Object.fromEntries(
  Object.entries(G).map(([ch, rows]) => {
    const w = rows[0].length;
    const padded = [...rows];
    while (padded.length < GLYPH_H) padded.push('.'.repeat(w));
    return [ch, { w, rows: padded }];
  }),
);

// One font size again since the return to 320x180 (Cameron's reference images). The `small`
// flag is kept so callers can mark small print, but both use the same 5 px font.
export const SMALL_LINE_H = LINE_H;
export const TEXT_LINE_H = LINE_H;
const BIG: Record<string, Glyph> = GLYPHS;

/** Width in pixels of a string (no trailing spacing). Unknown chars render as '?'. */
export function textWidth(text: string, small = false): number {
  const set = small ? GLYPHS : BIG;
  const gap = 1;
  let w = 0;
  for (const ch of text) w += (set[ch] ?? set['?']).w + gap;
  return Math.max(0, w - gap);
}

/**
 * Draws text with its top-left at (x, y). Pixels are drawn as 1x1 rects so they land exactly on
 * the art grid. Caps are 5 px tall.
 */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = '#f4efe0',
  small = false,
): void {
  ctx.fillStyle = color;
  const set = small ? GLYPHS : BIG;
  const gap = 1;
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const ch of text) {
    const g = set[ch] ?? set['?'];
    for (let r = 0; r < g.rows.length; r++) {
      const row = g.rows[r];
      for (let c = 0; c < g.w; c++) if (row[c] === '#') ctx.fillRect(cx + c, cy + r, 1, 1);
    }
    cx += g.w + gap;
  }
}

/** Same font drawn with k x k blocks, for the few big moments (stamps, banners). */
export function drawTextScaled(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, k: number): void {
  ctx.fillStyle = color;
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const ch of text) {
    const g = GLYPHS[ch] ?? GLYPHS['?'];
    for (let r = 0; r < g.rows.length; r++) {
      const row = g.rows[r];
      for (let c = 0; c < g.w; c++) if (row[c] === '#') ctx.fillRect(cx + c * k, cy + r * k, k, k);
    }
    cx += (g.w + 1) * k;
  }
}

/** Word-wraps text to a max pixel width. Returns lines. */
export function wrapText(text: string, maxW: number, small = false): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (textWidth(test, small) > maxW && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}
