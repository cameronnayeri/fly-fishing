// Skins for the fish models: small pixel-art pictures wrapped round the body and fins.
//
// Each body picture is a side view of the fish facing right: x runs tail (0) to nose
// (BODY_W), y runs back (0) to belly (BODY_H). The model maps the same picture onto both
// sides. Fins get their own little picture. Flat colours and hard edges only, no
// dithering. Painted in code for now; any of these can be swapped for a drawn or
// generated image of the same size later (see `image` on Skin).

export const BODY_W = 64;
export const BODY_H = 32;
export const FIN_W = 16;
export const FIN_H = 16;

type Paint = (c: CanvasRenderingContext2D) => void;

export interface Skin {
  name: string;
  note: string; // one line on the idea behind it
  body: Paint;
  fin: Paint;
  glow?: Paint; // what glows by itself (black = nothing)
  solid: { body: string; belly: string; fin: string; eye: string }; // colours for the untextured parts
  image?: string; // a picture file to use instead of `body`, if there is one
}

// ---------------------------------------------------------------- painting helpers

const px = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string): void => {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
/** Horizontal bands, top to bottom: [rows, colour]. */
const bands = (c: CanvasRenderingContext2D, list: [number, string][], w = BODY_W): void => {
  let y = 0;
  for (const [n, col] of list) {
    px(c, 0, y, w, n, col);
    y += n;
  }
};
/** A filled pixel ellipse. */
const blob = (c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, col: string): void => {
  c.fillStyle = col;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) c.fillRect(x, y, 1, 1);
};
/** Fin rays: a base colour with darker lines fanning from the bottom edge. */
const rays = (c: CanvasRenderingContext2D, base: string, ray: string, edge?: string, gap = 3): void => {
  px(c, 0, 0, FIN_W, FIN_H, base);
  for (let x = 1; x < FIN_W; x += gap) px(c, x, 0, 1, FIN_H, ray);
  if (edge) px(c, 0, 0, FIN_W, 2, edge);
};
const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
/** Only where the body is (a rough fish outline), so marks do not land in the corners. */
const onBody = (x: number, y: number): boolean => {
  const t = x / BODY_W;
  const half = BODY_H * 0.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.95 + 0.04))) ** 0.6;
  return Math.abs(y - BODY_H / 2) <= half;
};

// ---------------------------------------------------------------- Bluegill

const bluegillNatural: Skin = {
  name: 'Lake Natural',
  note: 'how they really look: olive back, soft bars, a yellow breast, the dark ear flap',
  solid: { body: '#5f7a5a', belly: '#e0a246', fin: '#5d6e4c', eye: '#3a2a14' },
  body: (c) => {
    bands(c, [[5, '#46603f'], [5, '#58744d'], [6, '#6c8a66'], [6, '#94a06a'], [5, '#d8b25a'], [5, '#e59a44']]);
    // the breast is orange, fading to pale toward the tail
    px(c, 0, 22, 22, 10, '#d9c48a');
    // six soft vertical bars
    for (const x of [12, 19, 26, 33, 40, 47]) for (let y = 3; y < 22; y++) if (onBody(x, y)) px(c, x, y, 3, 1, y < 10 ? '#3c5236' : '#5a7552');
    // rows of scales: a lighter tick on each
    for (let y = 6; y < 22; y += 3) for (let x = (y % 2) * 2 + 4; x < 52; x += 4) if (onBody(x, y)) px(c, x, y, 2, 1, '#8aa585');
    // blue cheek lines and the black ear flap
    px(c, 52, 17, 6, 1, '#4d86b0');
    px(c, 53, 19, 6, 1, '#4d86b0');
    blob(c, 49, 14, 2.6, 2.2, '#1c2440');
  },
  fin: (c) => rays(c, '#6b7a55', '#46533a'),
};

const bluegillSpawning: Skin = {
  name: 'Spawning Male',
  note: 'in his breeding colours: deep blue and violet, a copper breast, a bright cheek',
  solid: { body: '#36447c', belly: '#ef8a2c', fin: '#2b2f45', eye: '#1a0f08' },
  body: (c) => {
    bands(c, [[5, '#202a52'], [6, '#2f3d78'], [6, '#45559a'], [5, '#8a4a5a'], [5, '#c8612a'], [5, '#f08a2a']]);
    // thin turquoise bars that catch the light
    for (const x of [10, 17, 24, 31, 38, 45]) for (let y = 4; y < 20; y++) if (onBody(x, y) && y % 3 !== 0) px(c, x, y, 1, 1, '#4fb3c8');
    // copper fading to the tail
    px(c, 0, 22, 16, 10, '#7a4058');
    // turquoise cheek streaks and a big black ear
    for (let i = 0; i < 3; i++) px(c, 51 + i, 16 + i * 2, 8, 1, '#5fd0e0');
    blob(c, 49, 13, 3.2, 2.6, '#0c0c14');
  },
  fin: (c) => rays(c, '#2b2f45', '#191c2b', '#4f8fc8'),
};

const bluegillStorybook: Skin = {
  name: 'Storybook',
  note: 'a bold, graphic take: three clean bands, chunky bars and a cartoon ear',
  solid: { body: '#2f8c8c', belly: '#f08a3a', fin: '#f2a66a', eye: '#141414' },
  body: (c) => {
    bands(c, [[9, '#2f8c8c'], [1, '#1d4f55'], [11, '#f3e2b3'], [1, '#b5612a'], [10, '#f08a3a']]);
    // chunky teal bars across the cream band
    for (const x of [14, 24, 34, 44]) px(c, x, 10, 4, 11, '#5fb3a8');
    // scale smiles on the orange
    for (let x = 6; x < 50; x += 6) {
      px(c, x, 25, 1, 1, '#c86a2a');
      px(c, x + 1, 26, 2, 1, '#c86a2a');
      px(c, x + 3, 25, 1, 1, '#c86a2a');
    }
    // a square black ear with a shine
    px(c, 47, 11, 5, 5, '#141414');
    px(c, 48, 12, 1, 1, '#f4efe0');
  },
  fin: (c) => rays(c, '#f2a66a', '#fbe6c8', '#d8743a', 4),
};

// ---------------------------------------------------------------- Bogwump

const bogwumpMoss: Skin = {
  name: 'Bog Moss',
  note: 'hides in plain sight: mossy blotches, lichen specks, a pale frog belly',
  solid: { body: '#5f8f4a', belly: '#d9d28a', fin: '#3f6a3a', eye: '#d8c23a' },
  body: (c) => {
    bands(c, [[6, '#4a7636'], [8, '#5f8f4a'], [6, '#729e52'], [2, '#a8b86a'], [10, '#d9d28a']]);
    const r = seeded(7);
    for (let i = 0; i < 16; i++) blob(c, r() * BODY_W, 2 + r() * 16, 2 + r() * 3, 1 + r() * 2, '#2f4f28');
    for (let i = 0; i < 26; i++) px(c, r() * BODY_W, r() * 20, 1 + Math.round(r()), 1, '#c8c060');
    // a row of warts along the side, and creases on the belly
    for (let x = 4; x < 60; x += 5) px(c, x, 19, 2, 1, '#9cc76a');
    for (let y = 24; y < 32; y += 3) px(c, 6, y, 52, 1, '#c4bc78');
  },
  fin: (c) => rays(c, '#3f6a3a', '#2c4c28', '#6f9a4a'),
};

const bogwumpLantern: Skin = {
  name: 'Lantern Spots',
  note: 'for the night shift: near black, with spots that glow cyan and lime',
  solid: { body: '#1e3a3a', belly: '#2b4a40', fin: '#14262a', eye: '#b8ff6a' },
  body: (c) => {
    bands(c, [[7, '#12222a'], [9, '#1e3a3a'], [6, '#24443e'], [10, '#2b4a40']]);
    lanternSpots(c, '#5ff0e0', '#b8ff6a');
  },
  glow: (c) => {
    px(c, 0, 0, BODY_W, BODY_H, '#000000');
    lanternSpots(c, '#5ff0e0', '#b8ff6a');
  },
  fin: (c) => rays(c, '#14262a', '#0b161a', '#5ff0e0'),
};
/** Pairs of spots down the back and a line of them along the side. */
function lanternSpots(c: CanvasRenderingContext2D, cyan: string, lime: string): void {
  for (let x = 8; x < 58; x += 8) {
    blob(c, x, 5, 1.6, 1.2, cyan);
    blob(c, x + 4, 15, 1.2, 1.2, lime);
  }
  for (let x = 6; x < 60; x += 4) px(c, x, 21, 2, 1, cyan);
}

const bogwumpPoison: Skin = {
  name: 'Poison Dart',
  note: 'a warning to everything else: acid green, wavy black stripes, an orange belly',
  solid: { body: '#b6e03a', belly: '#f08a2a', fin: '#141414', eye: '#141414' },
  body: (c) => {
    bands(c, [[20, '#b6e03a'], [2, '#e8c03a'], [10, '#f08a2a']]);
    // wavy black stripes, each a column that wanders
    for (let i = 0; i < 7; i++) {
      const x0 = 5 + i * 8.5;
      for (let y = 0; y < 21; y++) px(c, x0 + Math.round(Math.sin(y * 0.5 + i) * 1.5), y, 3, 1, '#141414');
    }
    // a few blue spots between the stripes
    const r = seeded(11);
    for (let i = 0; i < 8; i++) blob(c, 9 + i * 7.5 + r() * 2, 8 + r() * 8, 1.1, 1.1, '#3a7ae0');
  },
  fin: (c) => rays(c, '#141414', '#b6e03a', undefined, 4),
};

/** Three skins for each fish in the viewer. */
export const SKINS: Record<string, Skin[]> = {
  bluegill: [bluegillNatural, bluegillSpawning, bluegillStorybook],
  bogwump: [bogwumpMoss, bogwumpLantern, bogwumpPoison],
};
