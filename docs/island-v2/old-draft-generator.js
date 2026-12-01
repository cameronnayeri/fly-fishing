  // ---------------------------------------------------------------- Claude's first draft of the world
  // A 512 by 512 island. The north fifth is the High Country, a mountain range three times
  // taller than anything else, reached only by climbing the Great Falls. Below it, eight regions, fjords, a delta, archipelagos, a chain of lakes that climbs the mountain by
  // waterfalls, rivers, a cave, sea stacks, a crater lagoon you can only jump into, outer
  // isles and docks. Built from a few shapes plus seeded noise, so it comes out the same
  // every time. It is a starting point to paint over, not a final layout.
  function draftWorld(I) {
    const N = 512;
    const T = new Uint8Array(N * N).fill(I['o']); // terrain (index into TERRAIN)
    const H = new Uint8Array(N * N); // height 0-9
    const L = new Int8Array(N * N).fill(-1); // water level of water squares, -1 for land
    const idx = (x, y) => y * N + x;
    const ok = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // seeded value noise
    let seed = 20261130;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const P = new Float32Array(256 * 256).map(() => rnd());
    const g = (x, y) => P[(x & 255) * 256 + (y & 255)];
    const vnoise = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < o; k++) { s += vnoise(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; };

    // ---- 1. the island and its rough height (it climbs toward the mountains in the north)
    const land = new Uint8Array(N * N), elev = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot((x - 256) / 200, (y - 245) / 190);
      const landness = 1 - d + (fbm(x / 70 + 11, y / 70 + 7, 5) - 0.5) * 0.95 + (fbm(x / 22 + 40, y / 22 + 90, 3) - 0.5) * 0.3
        + Math.max(0, (150 - y) / 150) * 0.32 * (1 - Math.abs(x - 270) / 260) // the north reaches further out to sea, to hold the mountains
        - Math.max(0, (16 - y) / 16) * 0.8; // but always leaves open sea along the top edge
      const i = idx(x, y);
      land[i] = landness > 0 ? 1 : 0;
      const north = clamp((335 - y) / 285, 0, 1);
      elev[i] = 1 + 13.5 * Math.pow(north, 1.5) + (fbm(x / 30 + 50, y / 30 + 50, 4) - 0.5) * 3.6;
    }
    // distance from the sea, in squares (for beaches and gentle coasts)
    const coast = new Int16Array(N * N).fill(-1);
    let q = [];
    for (let i = 0; i < N * N; i++) if (!land[i]) { coast[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, y = (i / N) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!ok(nx, ny)) continue;
        const j = idx(nx, ny); if (coast[j] >= 0) continue;
        coast[j] = coast[i] + 1; q.push(j);
      }
    }
    // ---- the High Country: the north of the island, walled off by one long cliff
    const MAXH = 60;
    const mount = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const edge = 140 + 12 * Math.sin((x - 90) / 38) + (fbm(x / 28, 3.3, 3) - 0.5) * 26;
      if (land[idx(x, y)] && y < edge && x < 420) mount[idx(x, y)] = 1;
    }
    // distance in from the edge of the range, for its slopes
    const inner = new Int16Array(N * N).fill(-1);
    q = [];
    for (let i = 0; i < N * N; i++) if (!mount[i]) { inner[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, y = (i / N) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!ok(nx, ny)) continue;
        const j = idx(nx, ny); if (inner[j] >= 0) continue;
        inner[j] = inner[i] + 1; q.push(j);
      }
    }
    q = null;

    // which region a square belongs to (edges wobble so they do not look ruled)
    const region = (x, y) => {
      const wx = x + (fbm(x / 50 + 900, y / 50, 3) - 0.5) * 70, wy = y + (fbm(x / 50, y / 50 + 900, 3) - 0.5) * 70;
      if (wx > 388 && wy <= 300) return 'stacks';
      if (wx < 168 && wy < 330) return 'jungle';
      if (wx < 218 && wy >= 330) return 'marsh';
      if (wx > 318 && wy > 300) return 'canyon';
      if (wy > 372 && wx >= 218 && wx <= 318) return 'harbor';
      return 'highlands';
    };
    const REG = new Array(N * N);

    // ---- 2. ground
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y);
      if (!land[i]) continue;
      const r = (REG[i] = mount[i] ? 'mount' : region(x, y));
      const c = coast[i];
      const cliffy = r === 'mount' || r === 'canyon' || r === 'stacks';
      let h = clamp(Math.floor(elev[i]), 1, 16);
      h = Math.min(h, cliffy ? 2 + c : 1 + Math.floor(c / 4)); // coasts rise gently, except cliff coasts
      let t = ',';
      const n1 = fbm(x / 14 + 300, y / 14, 3), n2 = fbm(x / 7 + 700, y / 7, 2);
      if (r === 'mount') {
        // long, gradual slopes: pine forest low down, meadows, then bare rock near the tops
        const ridge = 1 - Math.abs(fbm(x / 22 + 1200, y / 22, 4) * 2 - 1);
        const k = Math.min(inner[i], 60) / 60, rise = k * k * (3 - 2 * k);
        const foot = clamp(Math.floor(elev[i]), 6, 14); // start from the height of the land below, so there is no seam
        h = clamp(Math.round(foot + (53 - foot) * rise + (ridge - 0.5) * 9 * rise), 6, MAXH);
        t = h >= 46 ? '^' : h >= 36 ? (n1 > 0.56 ? '^' : ',') : (n2 > 0.48 ? 'T' : n1 > 0.7 ? '^' : ',');
        if (c <= 2) { T[i] = I['^']; H[i] = h; continue; } // sea cliffs all round the range
      }
      else if (r === 'jungle') { t = n1 > 0.4 ? 'T' : ','; h = Math.min(h, 8); }
      else if (r === 'highlands') { t = n1 > 0.6 ? 'T' : n2 > 0.82 ? '^' : ','; if (t === '^') h = Math.min(19, h + 2); }
      else if (r === 'harbor') { t = n1 > 0.68 ? 'T' : ','; h = Math.min(h, 2); }
      else if (r === 'canyon') { h = Math.max(h, Math.min(2 + c, 6 + Math.floor(n1 * 4))); t = n2 > 0.55 ? '^' : n1 > 0.62 ? 'T' : ','; }
      else if (r === 'marsh') {
        // a sea-level maze of shallows, lily pads and grassy hummocks edged with logs
        h = 1; t = n1 > 0.62 ? 'T' : ',';
        if (n1 < 0.5 && c > 1) { t = n2 > 0.6 ? 'p' : '-'; h = 0; L[i] = 0; }
        else if (n1 < 0.53 && c > 1) t = '=';
      } else if (r === 'stacks') {
        // the outer coast breaks into rock pillars standing in the sea
        const s = fbm(x / 9 + 500, y / 9, 3);
        if (c < 45) {
          if (s > 0.62) { t = '^'; h = clamp(3 + Math.floor((s - 0.62) * 45), 3, 10); }
          else if (s > 0.56) { t = '-'; h = 0; L[i] = 0; }
          else { t = 'o'; h = 0; L[i] = 0; }
        } else { t = n2 > 0.5 ? '^' : ','; h = Math.max(h, 6); }
      }
      if (c <= 2 && t !== 'o' && t !== '-' && t !== 'p' && r !== 'stacks' && r !== 'mount') {
        if (cliffy && r !== 'marsh') { t = '^'; h = Math.max(h, 3); }
        else { t = '.'; h = 1; }
      }
      T[i] = I[t]; H[i] = h;
    }
    for (let i = 0; i < N * N; i++) if (!land[i]) L[i] = 0;

    // ---- 3. water: lakes, rivers, the harbor
    const iceAt = (x, y) => REG[idx(x, y)] === 'mount';
    const water = (x, y, lvl, ch) => {
      if (!ok(x, y)) return;
      const i = idx(x, y);
      T[i] = I[ch || (iceAt(x, y) && lvl >= 34 ? '*' : '~')]; H[i] = lvl; L[i] = lvl;
    };
    const blob = (cx, cy, r, fn) => {
      const R = Math.ceil(r * 1.4);
      for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
        if (!ok(x, y)) continue;
        const d = Math.hypot(x - cx, y - cy) / r + (fbm(x / 9 + cx, y / 9 + cy, 3) - 0.5) * 0.55;
        if (d < 1) fn(x, y, d);
      }
    };
    /** Paints along a line of points; `fn(x, y, seg)` gets which segment the square is nearest. */
    const path = (pts, w, fn) => {
      for (let s = 0; s < pts.length - 1; s++) {
        const [ax, ay] = pts[s], [bx, by] = pts[s + 1];
        const pad = Math.ceil(w) + 3;
        for (let y = Math.min(ay, by) - pad; y <= Math.max(ay, by) + pad; y++) for (let x = Math.min(ax, bx) - pad; x <= Math.max(ax, bx) + pad; x++) {
          if (!ok(x, y)) continue;
          const vx = bx - ax, vy = by - ay;
          const t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1);
          const d = Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
          const ww = w / 2 * (0.8 + fbm(x / 11 + s * 7, y / 11, 2) * 0.45);
          if (d < ww) fn(x, y, s, d);
        }
      }
    };
    // rivers stop where they reach sea-level water (the sea, the harbor, the marsh)
    const river = (pts, w, levels, ch) => path(pts, w, (x, y, s) => { if (L[idx(x, y)] < 0) water(x, y, levels[s], ch); });
    /** A small lake sitting at whatever height the ground is there. */
    const tarn = (cx, cy, r, fn) => { const lv = clamp(Math.floor(elev[idx(cx, cy)]), 1, 16); blob(cx, cy, r, (x, y, d) => { if (land[idx(x, y)] && L[idx(x, y)] < 0) { water(x, y, lv); if (fn) fn(x, y, d); } }); };

    // ridges first, so rivers cut gorges through them
    // ---- landmarks: tall enough to be seen from most of the map
    /** A peak in tiers: sheer rock steps up to `top`, with a flat crown. */
    const peak = (cx, cy, r, top, crown) => blob(cx, cy, r, (x, y, d) => {
      const i = idx(x, y); if (!land[i] && L[i] !== 0) return;
      // mountain peaks rise smoothly; the lowland landmarks step up in sheer tiers
      const tier = top > 30 ? Math.round(top - (top - 34) * Math.pow(d, 1.25)) : d < 0.3 ? top : d < 0.5 ? top - 3 : d < 0.72 ? top - 7 : top - 11;
      if (tier <= H[i]) return;
      land[i] = 1; L[i] = -1; H[i] = clamp(tier, 1, MAXH);
      if (top > 30) { if (tier >= 44) T[i] = I['^']; return; }
      T[i] = I[d < 0.3 ? crown : ((x * 7 + y * 3) % 5 === 0 && d < 0.72) ? 'T' : '^'];
    });
    peak(330, 250, 26, 19, ',');   // THE SPIRE, the tallest thing in the lowlands
    peak(195, 246, 25, 14, 'T');   // SKY GARDEN, a forested mesa
    peak(300, 82, 30, 60, '^');    // CROWN PEAK, the top of the world
    peak(160, 78, 20, 56, '^');    // THE FANG
    peak(372, 84, 16, 52, '^');    // TWIN HORNS (one of them)
    peak(392, 70, 12, 50, '^');     // TWIN HORNS (the other)
    peak(472, 200, 6, 15, '^');    // THE NEEDLE, a lone sea pillar seen from the sea
    // the Sky Garden's crown is flat all the way across, with a lily lake on it
    blob(195, 246, 16, (x, y) => { const i = idx(x, y); if (H[i] >= 11) { H[i] = 14; if (T[i] === I['^']) T[i] = I[','] } });
    path([[60, 300], [95, 290], [118, 300]], 5, (x, y) => { const i = idx(x, y); if (L[i] < 0) { T[i] = I['^']; H[i] = Math.max(H[i], 4); } });
    // ponds in the hills
    blob(195, 246, 8, (x, y, d) => { water(x, y, 13); if (d > 0.55 && ((x + y) & 1)) T[idx(x, y)] = I['p']; }); // Sky Garden lake
    blob(330, 250, 5, (x, y) => water(x, y, 18)); // Sky Lake, on top of the Spire
    tarn(205, 345, 7);
    // fjords: long arms of the sea cutting deep into the island between cliffs
    const fjord = (pts, w) => {
      path(pts, w + 9, (x, y) => { const i = idx(x, y); if (L[i] < 0) { T[i] = I['^']; H[i] = Math.max(H[i], 9); } });
      path(pts, w, (x, y) => { const i = idx(x, y); T[i] = I['o']; H[i] = 0; L[i] = 0; });
    };
    fjord([[10, 118], [60, 132], [100, 148], [138, 150], [168, 134]], 12);
    fjord([[505, 80], [460, 100], [420, 112], [385, 116], [352, 106]], 11);
    fjord([[505, 296], [450, 300], [412, 292], [380, 296], [350, 286]], 11);
    // the harbor: a sheltered bay with a wide mouth to the open sea
    blob(256, 420, 36, (x, y, d) => water(x, y, 0, d > 0.82 ? '-' : 'o'));
    path([[256, 440], [258, 470], [262, 505]], 26, (x, y) => water(x, y, 0, 'o'));
    // the lake chain: each one higher than the last, joined by waterfalls
    blob(250, 300, 44, (x, y) => water(x, y, 1));          // Middle Lake (over 3x the test pond)
    blob(282, 205, 30, (x, y) => water(x, y, 4));          // Highland Lake
    blob(236, 154, 22, (x, y) => water(x, y, 8, '~'));     // Pine Lake, at the foot of the great cliff
    river([[256, 396], [254, 365], [250, 335]], 14, [0, 1]);
    river([[262, 262], [272, 245], [278, 226]], 12, [2, 3]);
    river([[268, 180], [250, 165], [238, 155]], 11, [5, 7]);
    // ---- up in the High Country: a staircase of lakes from 22 to 54; every way out is a waterfall down
    const pool = (cx, cy, r, lv, ch) => blob(cx, cy, r, (x, y) => { if (land[idx(x, y)]) water(x, y, lv, ch); });
    pool(244, 106, 15, 22);                             // Gate Lake, at the top of the Great Falls
    pool(262, 70, 17, 40);                                   // Summit Lake (frozen)
    pool(212, 52, 8, 48);                                    // Glacier Tarn
    pool(196, 90, 9, 27);                                    // Ice Cave Pool
    pool(345, 72, 8, 34);                                    // Horn Tarn
    river([[242, 140], [243, 128], [244, 114]], 11, [22, 22]);            // THE GREAT FALLS
    river([[250, 96], [254, 90], [258, 84], [262, 78]], 8, [26, 31, 36]);  // Gate Lake up to Summit Lake, in steps
    river([[256, 58], [236, 52], [218, 52]], 6, [44, 46]);                // Summit Lake up to Glacier Tarn
    river([[230, 100], [214, 95], [200, 91]], 8, [24, 25]);               // west, through the ice cave
    path([[226, 99], [208, 94]], 8, (x, y) => { const i = idx(x, y); if (L[i] === 24 || L[i] === 25) T[i] = I['C']; });
    river([[190, 98], [182, 114], [173, 130]], 8, [27, 27]);              // Meltwater Falls, down into the north fjord
    pool(296, 34, 10, 54);                                   // Crown Basin, the highest lake
    river([[272, 58], [279, 51], [286, 44]], 6, [46, 50]);                               // Summit Lake up to Crown Basin
    river([[278, 72], [312, 70], [338, 72]], 7, [38, 36]);                // Summit Lake east to Horn Tarn
    river([[347, 80], [350, 98]], 6, [34]);                               // Horn Falls, down into the east fjord
    // Jungle River: from Pine Lake down the west side to the sea, through a cave
    // it rises from a dead-end cave pool now, not from Pine Lake, so the jungle is a side trip
    const jungle = [[165, 172], [140, 195], [120, 225], [110, 250], [85, 262], [60, 258], [22, 266]];
    path(jungle.slice(0, 2), 16, (x, y) => { const i = idx(x, y); if (L[i] < 0) { T[i] = I['^']; H[i] = Math.max(H[i], 11); } }); // the ridge it tunnels under
    pool(170, 166, 9, 6);                                  // Grotto Pool, at the end of the cave
    river(jungle, 10, [5, 3, 2, 1, 1, 1]);
    path(jungle.slice(0, 2), 10, (x, y) => { const i = idx(x, y); if (L[i] >= 0) T[i] = I['C']; });
    blob(110, 250, 14, (x, y) => water(x, y, 1));          // Stilt Pool
    // Canyon River: Middle Lake east to the sea between tall walls
    const canyon = [[278, 308], [298, 326], [320, 318], [342, 338], [362, 330], [384, 352], [415, 360], [450, 368], [505, 372]];
    path(canyon, 22, (x, y) => { const i = idx(x, y); if (L[i] < 0 && land[i]) { T[i] = I['^']; H[i] = Math.max(H[i], 9); } });
    river(canyon, 8, [1, 1, 1, 1, 1, 1, 1, 1]);
    // Falls Creek: Highland Lake east, stepping down to the sea stacks
    river([[308, 212], [335, 220], [365, 228], [400, 234]], 8, [3, 2, 1]);
    // the Spire's cascade: Sky Lake spills down its north face in a run of waterfalls
    river([[330, 250], [331, 243], [333, 237], [335, 231], [337, 225]], 4, [18, 15, 11, 7]);
    // a shallow channel from the harbor into the marsh
    river([[226, 414], [196, 400], [168, 386]], 12, [0, 0], '-');
    // the West Branch: the one way from Middle Lake into the jungle
    river([[208, 292], [172, 282], [140, 266], [118, 255]], 10, [1, 1, 1]);
    // islands in the big lakes
    for (const [x, y, r] of [[232, 288, 8], [270, 314, 6], [244, 322, 4], [262, 282, 3]]) blob(x, y, r, (bx, by, d) => { const i = idx(bx, by); if (L[i] !== 1) return; L[i] = -1; T[i] = I[d < 0.5 ? 'T' : d < 0.8 ? ',' : '.']; H[i] = 2; });
    blob(290, 200, 7, (bx, by, d) => { const i = idx(bx, by); if (L[i] !== 3) return; L[i] = -1; T[i] = I[d < 0.6 ? '^' : '.']; H[i] = d < 0.6 ? 9 : 5; });
    // a delta where the Jungle River meets the sea: braided channels and sandbars
    blob(55, 262, 40, (x, y) => { const i = idx(x, y); if (L[i] >= 0 || !land[i]) return; if (fbm(x / 6 + 77, y / 6, 2) > 0.47) { T[i] = I['-']; H[i] = 0; L[i] = 0; } else { T[i] = I['.']; H[i] = 1; } });
    // Trick Lagoon: a crater ringed by cliffs; the only way in is a jump from the sea
    blob(405, 165, 24, (x, y, d) => { const i = idx(x, y); if (d > 0.7) { T[i] = I['^']; H[i] = 6; L[i] = -1; } else water(x, y, 0); });

    // ---- 4. outer isles
    const isles = [[40, 70, 9], [150, 28, 7], [378, 24, 8], [486, 95, 10], [497, 300, 7], [470, 470, 12], [40, 440, 9], [150, 492, 8], [18, 175, 6]];
    const boxes = [[20, 425, 175, 505], [365, 8, 505, 50], [430, 385, 505, 505], [5, 300, 35, 420]];
    for (let k = 0; k < 34; k++) { const b = boxes[k % boxes.length]; isles.push([Math.round(b[0] + rnd() * (b[2] - b[0])), Math.round(b[1] + rnd() * (b[3] - b[1])), 2 + Math.round(rnd() * 4)]); }
    for (const [cx, cy, r] of isles) blob(cx, cy, r, (x, y, d) => {
      const i = idx(x, y); if (L[i] !== 0 || land[i]) return;
      L[i] = -1; T[i] = I[d < 0.55 ? 'T' : d < 0.8 ? ',' : '.']; H[i] = d < 0.55 ? 2 : 1;
    });

    // ---- 5. banks: land beside water always stands above it
    const top = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const lv = L[idx(x, y)]; if (lv < 1) continue;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const nx = x + dx, ny = y + dy; if (!ok(nx, ny)) continue;
        const j = idx(nx, ny); if (L[j] < 0) top[j] = Math.max(top[j], lv + 1);
      }
    }
    for (let i = 0; i < N * N; i++) if (L[i] < 0 && top[i] > H[i]) H[i] = Math.min(MAXH, top[i]);
    // ---- 6. waterfalls wherever water steps down to lower water
    const falls = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y); if (L[i] < 1 || T[i] === I['C']) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!ok(nx, ny)) continue;
        const lj = L[idx(nx, ny)]; if (lj >= 0 && lj < L[i]) { falls.push(i); break; }
      }
    }
    for (const i of falls) T[i] = I['W'];
    // the Great Falls are one tall sheet of water down the whole face of the cliff
    path([[242, 140], [243, 128], [244, 114]], 11, (x, y) => { const i = idx(x, y); if (L[i] === 22 && inner[i] <= 8) T[i] = I['W']; });

    // ---- 7. docks and boardwalks (boards are painted only over water and beach)
    const board = (x0, y0, x1, y1) => {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        if (!ok(x, y)) continue; const i = idx(x, y);
        if (L[i] >= 0 || T[i] === I['.']) { T[i] = I['#']; H[i] = Math.max(H[i], L[i] >= 0 ? L[i] : 1); L[i] = -1; }
      }
    };
    const walk = (pts) => path(pts, 2, (x, y) => { if (land[idx(x, y)]) board(x, y, x, y); });
    // Dockside Harbor: piers on both shores and a boardwalk along the top
    for (const y of [402, 414, 426, 438]) { board(214, y, 236, y + 1); board(276, y, 298, y + 1); }
    board(236, 386, 245, 387); board(266, 386, 276, 387); // the boardwalk stops either side of the river mouth
    for (let y = 392; y <= 404; y++) for (let x = 296; x <= 310; x++) { const i = idx(x, y); if (land[i] && L[i] < 0) { T[i] = I['#']; H[i] = Math.max(1, H[i]); } } // town square
    board(252, 446, 260, 452); // the start pier
    // Middle Lake jetty, Pine Lake cabin dock, Stilt Pool village, canyon mouth landing
    board(218, 300, 232, 301); board(222, 168, 232, 169);
    for (const y of [244, 252]) board(96, y, 106, y); board(116, 258, 117, 266);
    board(462, 360, 470, 362);
    // Summit Lake: an ice-fishing hut beside a hole in the ice
    blob(268, 68, 3, (x, y) => water(x, y, 40, '~')); board(258, 73, 261, 76);
    // marsh boardwalks wandering between the hummocks
    walk([[160, 380], [140, 372], [122, 380], [104, 368]]); walk([[150, 410], [128, 420], [104, 412], [84, 424]]);
    // little docks on three outer isles
    board(470, 482, 471, 488); board(40, 451, 41, 456); board(486, 106, 487, 110);

    // ---- 8. marks
    const pins = [
      { type: 'start', x: 264, y: 449, text: 'Start: beside the pier, Dockside Harbor' },
      { type: 'pond', x: 318, y: 476, text: 'Test pond size' },
      { type: 'note', x: 300, y: 395, text: '1 DOCKSIDE HARBOR: town, shop, tutorial fish' },
      { type: 'note', x: 92, y: 345, text: '1 LILY MARSH: sea-level maze, boardwalks' },
      { type: 'note', x: 78, y: 205, text: '3 JUNGLE RIVER (side trip): twisty, fast, waterfalls' },
      { type: 'note', x: 150, y: 168, text: '3 GROTTO: river runs through a cave' },
      { type: 'note', x: 200, y: 318, text: '2 MIDDLE LAKE: big, islands, first waterfall' },
      { type: 'note', x: 300, y: 165, text: '4 PINE HIGHLANDS: lakes stacked up the hill' },
      { type: 'note', x: 345, y: 262, text: 'THE SPIRE: tallest in the lowlands, Sky Lake on top' },
      { type: 'note', x: 168, y: 268, text: 'SKY GARDEN: mesa with a lake on top' },
      { type: 'note', x: 300, y: 82, text: 'CROWN PEAK (60): top of the world' },
      { type: 'note', x: 222, y: 128, text: '5 THE GREAT FALLS: the only way up' },
      { type: 'note', x: 252, y: 108, text: 'GATE LAKE' },
      { type: 'note', x: 160, y: 78, text: 'THE FANG' },
      { type: 'note', x: 372, y: 82, text: 'TWIN HORNS' },
      { type: 'note', x: 182, y: 100, text: 'ICE CAVE' },
      { type: 'note', x: 300, y: 30, text: 'CROWN BASIN: highest lake' },
      { type: 'note', x: 480, y: 192, text: 'THE NEEDLE' },
      { type: 'note', x: 120, y: 50, text: '6 THE HIGH COUNTRY: gentle slopes up to 60, lakes in steps, ice up top' },
      { type: 'note', x: 360, y: 315, text: '3 CANYON RIVER (side trip): narrow, tall walls' },
      { type: 'note', x: 440, y: 255, text: 'SEA STACKS: rock pillars, jumps, tricks' },
      { type: 'note', x: 372, y: 140, text: 'TRICK LAGOON: only way in is a jump' },
      { type: 'note', x: 390, y: 480, text: 'OPEN SEA: Monster Deep out here' },
      { type: 'note', x: 60, y: 30, text: 'OUTER ISLES: hidden fish, docks' },
      { type: 'note', x: 70, y: 112, text: 'NORTH FJORD: sea arm between cliffs' },
      { type: 'note', x: 372, y: 92, text: 'EAST FJORD' },
      { type: 'note', x: 400, y: 278, text: 'SOUTH FJORD' },
      { type: 'note', x: 30, y: 240, text: 'DELTA: braided channels' },
      { type: 'note', x: 70, y: 470, text: 'ARCHIPELAGO' },
      { type: 'fish', x: 150, y: 372, text: 'Bogwump' },
      { type: 'fish', x: 395, y: 352, text: 'Snaggletusk' },
      { type: 'fish', x: 405, y: 168, text: 'Kickflipper' },
      { type: 'fish', x: 152, y: 184, text: 'Lanternjaw (night)' },
      { type: 'fish', x: 440, y: 455, text: 'Sea monster?' },
      { type: 'ramp', x: 438, y: 168, dx: -1, dy: 0, text: 'jump into the lagoon' },
      { type: 'ramp', x: 445, y: 210, dx: -0.6, dy: -0.8, text: '' },
      { type: 'ramp', x: 452, y: 280, dx: 0, dy: -1, text: '' },
      { type: 'ramp', x: 132, y: 402, dx: -1, dy: 0.2, text: '' },
      { type: 'ramp', x: 222, y: 316, dx: 0.7, dy: -0.7, text: '' },
    ];
    return { terrain: T, height: H, pins };
  }
