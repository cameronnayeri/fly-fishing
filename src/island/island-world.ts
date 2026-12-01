// The island in three.js: Crescent Mountain with right-angle cliffs, caves you can drive
// through, arches, a floating island, a color theme per area, props and the boat.
// Solid colours only (SPEC 7): no textures.
//
// World x is east, world y is south; in three.js that is (x, height, y).
//
// How the ground is drawn: every square has a top (its block's top if it has one, else its
// ground or water). Each square's top is its own little flat-ish tile: its corners only
// blend with neighbours within a couple of steps of it, so meadows roll but anything taller
// becomes a wall. Walls ("skirts") are drawn down each edge to the neighbour's tile, so the
// whole thing is watertight. Squares with a block also get the space under it: the water,
// the roof's underside, and the walls of that space.

import * as THREE from 'three';
import type { P } from '../core/geom';
import { H, W } from '../core/screen';
import { AREA, BOT, HGT, isWaterCode, MARKS, SIZE, SQUARE, STEP, TERR, TOP, TOPT, WORLD } from '../data/island';
import { TUNING } from '../tuning';
import { KEEPER } from '../data/keeper';
import { fancyWater, fxTime, Post, SkyDome, waterGlow } from './island-fx';

const T = TUNING.island;

/** One area's look. Exaggerated on purpose, so each place is unmistakable. */
export interface Palette {
  sky: string;
  fog: string;
  near: number; // fog distances (units, at world size x1)
  far: number;
  light: number; // how bright the light is
  water: string;
  shallow: string;
  lily: string;
  glow: string; // water inside caves
  foam: string; // waterfalls
  sand: string;
  grass: string;
  forest: string;
  rock: string; // the tops of bare rock
  cliff: string; // the walls
  tree: string;
  tree2: string;
  pine: boolean; // pointy trees rather than round ones
}
const base: Palette = {
  sky: '#8fd3ff', fog: '#c9ecff', near: T.fogNear, far: T.fogFar, light: 1.6,
  water: '#2c6a9a', shallow: '#4f93b8', lily: '#6fbf4f', glow: '#2fe0d0', foam: '#f2fbff',
  sand: '#f3e6c0', grass: '#7cc45a', forest: '#4f9a4a', rock: '#a9a59a', cliff: '#8e8a80',
  tree: '#3f8f45', tree2: '#5fae4f', pine: false,
};
export const AREAS: Palette[] = [
  { ...base }, // 0 the open sea
  { ...base, sky: '#7fd0ff', fog: '#bff0ff', water: '#2fd3c8', shallow: '#8cf2e2', sand: '#fff4d6', grass: '#8fd65a', forest: '#5fbf5a', rock: '#f2efe4', cliff: '#ecE8da', tree: '#4fae55', tree2: '#7fd060' }, // 1 Turquoise Cove: turquoise, white chalk
  { ...base, sky: '#ffcf9a', fog: '#f7c08a', near: 4000, far: 26000, light: 1.7, water: '#2fae86', shallow: '#56c79c', sand: '#f2b27a', grass: '#a8cf4a', forest: '#6a9e3a', rock: '#e2773c', cliff: '#c24f2a', tree: '#5f9a38', tree2: '#8ab83f' }, // 2 Red Canyon: terracotta, green river
  { ...base, sky: '#0d1a3a', fog: '#10294f', near: 600, far: 7000, light: 0.75, water: '#18e8d6', shallow: '#4ff5e2', glow: '#22fff0', foam: '#bffff7', grass: '#256f62', forest: '#14524f', rock: '#2c3e78', cliff: '#1c2855', tree: '#0f5a55', tree2: '#1b7a6a' }, // 3 Glow Gorge: navy, glowing teal
  { ...base, sky: '#22403f', fog: '#3b6a5c', near: 400, far: 5200, light: 0.85, water: '#355f48', shallow: '#4a7c55', lily: '#9be04a', glow: '#7dff8a', foam: '#c9f5c0', sand: '#6b6a45', grass: '#3f6b3a', forest: '#24503a', rock: '#5f6e4c', cliff: '#4a573c', tree: '#1d4632', tree2: '#2f6b40' }, // 4 Frog Swamp: murky green, lime glow
  { ...base, sky: '#5fb8ff', fog: '#b8e2ff', near: 6000, far: 34000, light: 1.8, water: '#2458d8', shallow: '#3f7ae6', sand: '#f2e6b0', grass: '#74e04c', forest: '#36a64c', rock: '#c2bcb2', cliff: '#a39d93', tree: '#2f9a45', tree2: '#58c24c' }, // 5 Valley Town: bright green, deep blue
  { ...base, sky: '#9ec2ff', fog: '#c6d6ff', near: 5000, far: 30000, light: 1.65, water: '#2aa6ee', shallow: '#62c6f5', grass: '#79cf6a', forest: '#58b05a', rock: '#8e9ce6', cliff: '#6b7cc6', tree: '#f2d43a', tree2: '#e6b83a' }, // 6 Blue Falls: periwinkle rock, yellow trees
  { ...base, sky: '#93d4ff', fog: '#e4f3ff', near: 7000, far: 40000, light: 1.7, water: '#4fa8d8', shallow: '#7fc3e6', grass: '#a6c96a', forest: '#5a8a4f', rock: '#d8ccb0', cliff: '#b5a78a', tree: '#3f6f45', tree2: '#557f4a', pine: true }, // 7 The Mountain: pale stone, snow
  { ...base, sky: '#ffc8e6', fog: '#ffe0f0', near: 5000, far: 36000, light: 1.8, water: '#b48cff', shallow: '#cfb0ff', grass: '#ffb0d0', forest: '#ff8cbc', rock: '#f2d0e0', cliff: '#d896b8', tree: '#ff6fa8', tree2: '#ffa0c8' }, // 8 Sky Island: pink and lavender
];
const SNOWLINE = 96; // steps: land above this is snow
const SNOW = new THREE.Color('#ffffff');
const SMOOTH = 2; // steps: neighbours closer than this blend; anything more is a wall
const CHUNK = 64;
const C = (s: string): number => s.charCodeAt(0);

/** A tiny repeatable hash, for colour wobble and placing things. */
const hash = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Per square: the top surface (steps), whether it is water, its letter and its area.
const NN = SIZE * SIZE;
const topH = new Float32Array(NN);
const topWet = new Uint8Array(NN);
const topLetter = new Uint8Array(NN);
const topArea = new Uint8Array(NN);
for (let i = 0; i < NN; i++) {
  const up = TOP[i] > 0;
  topH[i] = up ? TOP[i] : HGT[i];
  topLetter[i] = up ? TOPT[i] : TERR[i];
  topWet[i] = isWaterCode(topLetter[i]) ? 1 : 0;
  topArea[i] = up && AREA[i] >= 16 ? AREA[i] >> 4 : AREA[i] & 15;
}
const lowArea = (i: number): number => AREA[i] & 15;
const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
const topAt = (x: number, y: number): number => (inMap(x, y) ? topH[y * SIZE + x] : 0);
const wetAt = (x: number, y: number): boolean => (inMap(x, y) ? topWet[y * SIZE + x] === 1 : true);

/** The four corner heights of a square's top, in steps: [NW, NE, SW, SE]. */
function corners(x: number, y: number): [number, number, number, number] {
  if (!inMap(x, y)) return [0, 0, 0, 0];
  const i = y * SIZE + x;
  const h = topH[i];
  if (topWet[i]) return [h, h, h, h];
  const out: [number, number, number, number] = [h, h, h, h];
  const offs: [number, number][][] = [
    [[-1, -1], [0, -1], [-1, 0]],
    [[1, -1], [0, -1], [1, 0]],
    [[-1, 1], [0, 1], [-1, 0]],
    [[1, 1], [0, 1], [1, 0]],
  ];
  for (let k = 0; k < 4; k++) {
    let sum = h;
    let n = 1;
    let wet = Infinity;
    for (const [dx, dy] of offs[k]) {
      const nh = topAt(x + dx, y + dy);
      if (Math.abs(nh - h) > SMOOTH) continue;
      if (wetAt(x + dx, y + dy)) wet = Math.min(wet, nh);
      else {
        sum += nh;
        n++;
      }
    }
    out[k] = wet < Infinity ? wet : sum / n;
  }
  return out;
}

/** The colour of a square's top. */
function topColor(i: number, x: number, y: number, out: THREE.Color): THREE.Color {
  const p = AREAS[topArea[i]];
  const ch = String.fromCharCode(topLetter[i]);
  const c = { o: p.water, '~': p.water, '-': p.shallow, '*': '#e2f2f7', p: p.lily, W: p.foam, C: p.glow, '.': p.sand, ',': p.grass, T: p.forest, '^': p.rock, '#': '#9a6e48', '=': '#6e4f33' }[ch] ?? p.grass;
  out.set(c);
  if (ch === 'W') out.lerp(new THREE.Color(p.water), 0.35);
  if (ch === 'o' && topArea[i] === 0) out.set(AREAS[0].water);
  if (!topWet[i] && topH[i] >= SNOWLINE && topArea[i] !== 8) out.lerp(SNOW, Math.min(0.9, (topH[i] - SNOWLINE + 3) / 10));
  out.multiplyScalar(0.95 + hash(x, y) * 0.1);
  return out;
}

class Builder {
  pos: number[] = [];
  col: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], color: THREE.Color): void {
    // a-b-c-d round the edge; two triangles
    for (const v of [a, b, c, a, c, d]) {
      this.pos.push(v[0], v[1], v[2]);
      this.col.push(color.r, color.g, color.b);
    }
  }
  mesh(mat: THREE.Material): THREE.Mesh | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  }
}

const lambert = (color: string): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color, flatShading: true });

const MOON = new THREE.Color('#7d93c8'); // moonlight

export class IslandWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TUNING.camera.fov, W / H, 8, 60000);
  readonly boat = new THREE.Group();
  /** The landscape and everything on it, scaled as one by the world-size dial. */
  readonly land = new THREE.Group();
  readonly ambient = new THREE.AmbientLight(0xffffff, 1.6);
  readonly sun = new THREE.DirectionalLight(0xffffff, 1.6);
  // Effects (G): a sky light, a sky dome, moving water, shadows and a finishing pass.
  private hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 0);
  private sunDir = new THREE.Vector3(-0.62, 0.78, 0.42).normalize();
  private dome = new SkyDome(this.sunDir);
  private post = new Post();
  private waterMeshes: THREE.Mesh[] = [];
  private plainWater = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private fxWater = fancyWater();
  private fx = false;
  private nightK = 0; // 0 day to 1 night: the sun turns to moonlight
  private pixel: number = TUNING.islandFx.pixelSize;
  private light = 1.6;
  private geysers: THREE.Mesh[] = [];
  private blades: THREE.Object3D[] = [];
  private motes: THREE.InstancedMesh | null = null;
  /** How many triangles the ground is made of (for keeping an eye on speed). */
  triangles = 0;

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(AREAS[1].sky);
    s.fog = new THREE.Fog(AREAS[1].fog, AREAS[1].near, AREAS[1].far);
    s.add(this.ambient);
    this.sun.position.copy(this.sunDir);
    s.add(this.sun);
    s.add(this.sun.target);
    s.add(this.hemi);
    this.dome.mesh.visible = false;
    s.add(this.dome.mesh);
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    const r = TUNING.islandFx.shadowSize;
    const oc = sh.camera as THREE.OrthographicCamera;
    oc.left = -r;
    oc.right = r;
    oc.top = r;
    oc.bottom = -r;
    oc.near = 10;
    oc.far = 20000;
    sh.bias = -0.0004;
    sh.normalBias = 3;
    this.buildGround();
    this.buildSea();
    this.buildTrees();
    this.buildProps();
    this.buildMotes();
    s.add(this.land);
    this.buildBoat();
  }

  // ------------------------------------------------------------------ the ground

  private buildGround(): void {
    const landMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    const waterMat = this.plainWater;
    const col = new THREE.Color();
    const cliff = new THREE.Color();
    const S = SQUARE;
    const st = STEP;
    const cornerCache = new Map<number, [number, number, number, number]>();
    const cornersOf = (x: number, y: number): [number, number, number, number] => {
      const k = y * (SIZE + 2) + x;
      let c = cornerCache.get(k);
      if (!c) {
        c = corners(x, y);
        cornerCache.set(k, c);
      }
      return c;
    };
    for (let oy = 0; oy < SIZE; oy += CHUNK) {
      for (let ox = 0; ox < SIZE; ox += CHUNK) {
        const lb = new Builder();
        const wb = new Builder();
        for (let y = oy; y < Math.min(oy + CHUNK, SIZE); y++) {
          for (let x = ox; x < Math.min(ox + CHUNK, SIZE); x++) {
            const i = y * SIZE + x;
            // open sea: the big sea plane already shows it (and it is most of the map)
            if (TERR[i] === C('o') && HGT[i] === 0 && !TOP[i] && (AREA[i] & 15) === 0) continue;
            const x0 = x * S, x1 = x0 + S, z0 = y * S, z1 = z0 + S;
            const [nw, ne, sw, se] = cornersOf(x, y);
            topColor(i, x, y, col);
            const tb = topWet[i] ? wb : lb;
            tb.quad([x0, nw * st, z0], [x1, ne * st, z0], [x1, se * st, z1], [x0, sw * st, z1], col);
            // walls down each edge to the neighbour's top (only where this square is the higher one)
            const pa = AREAS[topArea[i]];
            const wallB = topWet[i] ? wb : lb;
            cliff.set(topWet[i] ? pa.foam : pa.cliff).multiplyScalar(0.94 + hash(x + 3, y) * 0.12);
            if (!topWet[i] && topH[i] >= SNOWLINE + 6 && topArea[i] !== 8) cliff.lerp(SNOW, 0.35);
            const floor = TOP[i] ? BOT[i] : -Infinity; // under a block is open: the wall stops at its bottom
            const edges: [number, number, number[], number[], number, number][] = [
              // neighbour dx, dy, this square's two corners on that edge (as [x,z]), and which corners
              [0, -1, [x0, z0], [x1, z0], 0, 1],
              [1, 0, [x1, z0], [x1, z1], 1, 3],
              [0, 1, [x1, z1], [x0, z1], 3, 2],
              [-1, 0, [x0, z1], [x0, z0], 2, 0],
            ];
            const mine = [nw, ne, sw, se];
            for (const [dx, dy, pa0, pa1, ca, cb] of edges) {
              const nc = cornersOf(x + dx, y + dy);
              // the neighbour's corners on the shared edge (mirror of ours)
              const map: Record<number, number> = dx === 1 ? { 1: 0, 3: 2 } : dx === -1 ? { 0: 1, 2: 3 } : dy === -1 ? { 0: 2, 1: 3 } : { 2: 0, 3: 1 };
              const t0 = mine[ca], t1 = mine[cb];
              const b0 = Math.max(nc[map[ca]], floor), b1 = Math.max(nc[map[cb]], floor);
              if (t0 - b0 <= 0.01 && t1 - b1 <= 0.01) continue;
              wallB.quad([pa0[0], t0 * st, pa0[1]], [pa1[0], t1 * st, pa1[1]], [pa1[0], Math.min(t1, b1) * st, pa1[1]], [pa0[0], Math.min(t0, b0) * st, pa0[1]], cliff);
            }
            if (TOP[i]) this.gap(i, x, y, x0, x1, z0, z1, lb, wb);
          }
        }
        this.triangles += (lb.pos.length + wb.pos.length) / 9;
        const lm = lb.mesh(landMat);
        const wm = wb.mesh(waterMat);
        if (lm) {
          lm.castShadow = true;
          lm.receiveShadow = true;
          this.land.add(lm);
        }
        if (wm) {
          wm.receiveShadow = true;
          this.waterMeshes.push(wm);
          this.land.add(wm);
        }
      }
    }
  }

  /** The space under a block: its floor (water or ground), the roof's underside, and the walls round it. */
  private gap(i: number, x: number, y: number, x0: number, x1: number, z0: number, z1: number, lb: Builder, wb: Builder): void {
    const st = STEP;
    const lo = HGT[i], hi = BOT[i];
    const pa = AREAS[lowArea(i)];
    const col = new THREE.Color();
    const wet = isWaterCode(TERR[i]);
    // the floor
    col.set(wet ? (TERR[i] === C('C') ? pa.glow : pa.water) : pa.grass).multiplyScalar(0.95 + hash(x, y + 7) * 0.08);
    (wet ? wb : lb).quad([x0, lo * st, z0], [x1, lo * st, z0], [x1, lo * st, z1], [x0, lo * st, z1], col);
    // the underside of the roof
    const ua = AREAS[topArea[i]];
    col.set(ua.cliff).multiplyScalar(0.62);
    lb.quad([x0, hi * st, z0], [x0, hi * st, z1], [x1, hi * st, z1], [x1, hi * st, z0], col);
    // walls: whatever the neighbour has inside this gap faces into it
    const sides: [number, number, number[], number[]][] = [
      [0, -1, [x0, z0], [x1, z0]],
      [1, 0, [x1, z0], [x1, z1]],
      [0, 1, [x1, z1], [x0, z1]],
      [-1, 0, [x0, z1], [x0, z0]],
    ];
    for (const [dx, dy, a, b] of sides) {
      const nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny)) continue;
      const j = ny * SIZE + nx;
      const parts: [number, number, boolean][] = []; // [from, to, is water]
      if (TOP[j]) {
        parts.push([-Infinity, HGT[j], isWaterCode(TERR[j])]);
        parts.push([BOT[j], TOP[j], false]);
      } else parts.push([-Infinity, topH[j], topWet[j] === 1]);
      for (const [f, t, w] of parts) {
        const from = Math.max(f, lo);
        const to = Math.min(t, hi);
        if (to - from <= 0.01) continue;
        col.set(w ? pa.foam : pa.cliff).multiplyScalar(w ? 1 : 0.7);
        if (w && TERR[i] === C('C')) col.lerp(new THREE.Color(pa.glow), 0.55); // falls inside a cave glow too
        (w ? wb : lb).quad([a[0], to * st, a[1]], [b[0], to * st, b[1]], [b[0], from * st, b[1]], [a[0], from * st, a[1]], col);
      }
    }
  }

  /** Open sea out to the horizon, beyond the edge of the map. */
  private buildSea(): void {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 8, WORLD * 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: AREAS[0].water }));
    sea.position.set(WORLD / 2, -0.5, WORLD / 2);
    this.land.add(sea);
  }

  // ------------------------------------------------------------------ trees, props, sparkles

  private buildTrees(): void {
    const round: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const pine: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const forest = C('T');
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x;
        if (topLetter[i] !== forest || hash(x + 7, y) * T.trees >= 1) continue;
        const a = topArea[i];
        const p = AREAS[a];
        const h = topH[i] * STEP;
        const k = 0.75 + hash(x, y + 9) * 0.6;
        const px = (x + 0.2 + hash(x, y + 3) * 0.6) * SQUARE, pz = (y + 0.2 + hash(x + 5, y) * 0.6) * SQUARE;
        const tall = a === 4 || a === 3 ? 1.9 : 1; // swamp and gorge trees stand tall and dark
        const m = new THREE.Matrix4().makeScale(k, k * tall, k).setPosition(px, h - 2, pz);
        const c = new THREE.Color(hash(x + 1, y + 1) > 0.5 ? p.tree : p.tree2);
        (p.pine || topH[i] > 70 ? pine : round).push({ m, c });
      }
    }
    const add = (list: { m: THREE.Matrix4; c: THREE.Color }[], geo: THREE.BufferGeometry): void => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ flatShading: true }), list.length);
      list.forEach((t, k) => {
        mesh.setMatrixAt(k, t.m);
        mesh.setColorAt(k, t.c);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.land.add(mesh);
    };
    add(round, new THREE.DodecahedronGeometry(30, 0).scale(1, 0.9, 1).translate(0, 44, 0));
    add(pine, new THREE.ConeGeometry(24, 96, 6).translate(0, 48, 0));
  }

  private buildProps(): void {
    const at = (x: number, y: number): THREE.Vector3 => {
      const gx = Math.floor(x), gy = Math.floor(y);
      return new THREE.Vector3(x * SQUARE, topAt(gx, gy) * STEP, y * SQUARE);
    };
    const put = (g: THREE.BufferGeometry, color: string, p: THREE.Vector3, rot = 0): THREE.Mesh => {
      const m = new THREE.Mesh(g, lambert(color));
      m.position.copy(p);
      m.rotation.y = rot;
      this.land.add(m);
      return m;
    };
    // The lighthouse on the point east of the start, where the keeper lives (data/keeper.ts).
    {
      const p = at(KEEPER.gx + 0.5, KEEPER.gy + 0.5);
      put(new THREE.CylinderGeometry(26, 34, 40, 10).translate(0, 20, 0), '#d8d2c4', p); // the stone base
      for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(19 - i * 1.6, 20.5 - i * 1.6, 44, 10).translate(0, 62 + i * 44, 0), i % 2 ? '#c8402f' : '#f4efe6', p);
      put(new THREE.CylinderGeometry(24, 24, 4, 10).translate(0, 282, 0), '#2f3436', p); // the gallery
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 20, 8).translate(0, 294, 0), new THREE.MeshBasicMaterial({ color: '#ffe8a0' }));
      lamp.position.copy(p);
      this.land.add(lamp);
      put(new THREE.ConeGeometry(16, 18, 8).translate(0, 313, 0), '#2f3436', p);
      put(new THREE.BoxGeometry(70, 6, 18).translate(-40, 2, 30), '#8a6a48', p); // a jetty
    }
    // houses: white walls, red roofs (instanced: there are a lot)
    const houses = MARKS.filter((m) => m.type === 'house');
    if (houses.length) {
      const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(34, 26, 28).translate(0, 13, 0), lambert('#f4efe6'), houses.length);
      const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(28, 22, 4).rotateY(Math.PI / 4).scale(1.25, 1, 1).translate(0, 37, 0), lambert('#d0412f'), houses.length);
      const m4 = new THREE.Matrix4();
      houses.forEach((h, k) => {
        const p = at(h.x, h.y);
        m4.makeRotationY(h.rot ?? 0).setPosition(p.x, p.y - 1, p.z);
        walls.setMatrixAt(k, m4);
        roofs.setMatrixAt(k, m4);
      });
      walls.castShadow = roofs.castShadow = true;
      this.land.add(walls, roofs);
    }
    // sailboats on the town lake
    for (const b of MARKS.filter((m) => m.type === 'sail')) {
      const p = at(b.x, b.y);
      const g = new THREE.Group();
      g.position.copy(p);
      g.rotation.y = b.rot ?? 0;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(30, 6, 12), lambert('#f4efe6'));
      hull.position.y = 3;
      const sail = new THREE.Mesh(new THREE.ConeGeometry(14, 52, 3).scale(0.25, 1, 1), lambert('#ffffff'));
      sail.position.y = 32;
      g.add(hull, sail);
      this.land.add(g);
    }
    // the frog statues, each spouting a waterfall from its mouth
    for (const f of MARKS.filter((m) => m.type === 'frog')) {
      const k = (f.size ?? 1) * 110;
      const p = at(f.x, f.y);
      const g = new THREE.Group();
      g.position.copy(p);
      g.rotation.y = -(f.face ?? Math.PI / 2) + Math.PI / 2;
      const body = new THREE.Mesh(new THREE.SphereGeometry(k, 10, 8).scale(1.2, 0.8, 1), lambert('#9fb87a'));
      body.position.y = k * 0.35;
      const eyeG = new THREE.SphereGeometry(k * 0.28, 8, 6);
      const e1 = new THREE.Mesh(eyeG, lambert('#b5cc8a'));
      e1.position.set(-k * 0.5, k * 0.95, k * 0.35);
      const e2 = e1.clone();
      e2.position.x = k * 0.5;
      const mossG = new THREE.SphereGeometry(k * 0.5, 7, 5).scale(1.4, 0.4, 1);
      const moss = new THREE.Mesh(mossG, lambert('#5f8f3a'));
      moss.position.set(0, k * 0.95, -k * 0.2);
      const spout = new THREE.Mesh(new THREE.BoxGeometry(k * 0.25, k * 0.75, k * 0.12), new THREE.MeshBasicMaterial({ color: '#c9f5c0' }));
      spout.position.set(0, k * 0.2, k * 0.95);
      g.add(body, e1, e2, moss, spout);
      this.land.add(g);
    }
    // wind turbines on the mountain's west shoulder
    for (const t of MARKS.filter((m) => m.type === 'turbine')) {
      const p = at(t.x, t.y);
      put(new THREE.CylinderGeometry(3, 5, 220, 6).translate(0, 110, 0), '#f4f4f0', p);
      const hub = new THREE.Group();
      hub.position.set(p.x, p.y + 220, p.z + 6);
      for (let k = 0; k < 3; k++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(6, 90, 2).translate(0, 45, 0), lambert('#ffffff'));
        blade.rotation.z = (k * Math.PI * 2) / 3;
        hub.add(blade);
      }
      this.land.add(hub);
      this.blades.push(hub);
    }
    // the old tower on a sea stack, as in the cove picture
    for (const t of MARKS.filter((m) => m.type === 'tower')) {
      const p = at(t.x, t.y);
      put(new THREE.BoxGeometry(90, 520, 90).translate(0, 260, 0), '#7f8a94', p);
      for (let k = 0; k < 6; k++) put(new THREE.BoxGeometry(94, 16, 94).translate(0, 60 + k * 80, 0), '#2d3640', p);
    }
    // ramps: a wedge on the water pointing the way it launches
    for (const r of MARKS.filter((m) => m.type === 'ramp')) {
      const len = (r.len ?? 5) * SQUARE;
      const g = new THREE.BufferGeometry();
      const w = 70, h = 60;
      const v = [0, 0, -w / 2, len, h, -w / 2, len, 0, -w / 2, 0, 0, w / 2, len, 0, w / 2, len, h, w / 2];
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex([0, 1, 2, 3, 4, 5, 0, 3, 5, 0, 5, 1, 2, 1, 5, 2, 5, 4, 0, 2, 4, 0, 4, 3]);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#ffb02e', flatShading: true, side: THREE.DoubleSide }));
      const p = at(r.x, r.y);
      m.position.set(r.x * SQUARE, p.y, r.y * SQUARE);
      m.rotation.y = -Math.atan2(r.dy ?? 0, r.dx ?? 1);
      this.land.add(m);
    }
    // the geyser: a white column that bursts and settles
    for (const g of MARKS.filter((m) => m.type === 'geyser')) {
      const p = at(g.x, g.y);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(22, 34, 1, 8).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#e8ffe0' }));
      col.position.copy(p);
      this.land.add(col);
      this.geysers.push(col);
    }
    // the floating island: water pouring off its south edge down into the bay
    const sky = MARKS.find((m) => m.type === 'note' && m.text === 'Sky Island');
    if (sky) {
      for (const [dx, dy] of [[-12, 16], [14, 15]]) {
        const gx = Math.round(sky.x + dx), gy = Math.round(sky.y + dy);
        const i = gy * SIZE + gx;
        if (!TOP[i]) continue;
        const hgt = BOT[i] * STEP;
        const fall = new THREE.Mesh(new THREE.BoxGeometry(110, hgt, 60).translate(0, hgt / 2, 0), new THREE.MeshBasicMaterial({ color: '#f4f9ff' }));
        fall.position.set((gx + 0.5) * SQUARE, 0, (gy + 0.5) * SQUARE);
        this.land.add(fall);
      }
    }
  }

  /** Little glowing specks floating over the water in the gorge, the caves and the swamp. */
  private buildMotes(): void {
    const spots: THREE.Vector3[] = [];
    for (let y = 0; y < SIZE; y += 2) {
      for (let x = 0; x < SIZE; x += 2) {
        const i = y * SIZE + x;
        const a = lowArea(i);
        if ((a !== 3 && a !== 4) || !isWaterCode(TERR[i]) || hash(x, y + 21) > 0.18) continue;
        const room = TOP[i] ? (BOT[i] - HGT[i]) * STEP : 400;
        spots.push(new THREE.Vector3((x + hash(x, y)) * SQUARE, HGT[i] * STEP + 20 + hash(x + 2, y) * room * 0.8, (y + hash(x, y + 1)) * SQUARE));
      }
    }
    if (!spots.length) return;
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 6, 6), new THREE.MeshBasicMaterial({ color: '#9ffff2' }), spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((p, k) => m.setMatrixAt(k, m4.makeTranslation(p.x, p.y, p.z)));
    this.land.add(m);
    this.motes = m;
  }

  // ------------------------------------------------------------------ the boat

  private buildBoat(): void {
    const part = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number): void => {
      const m = new THREE.Mesh(g, lambert(color));
      m.position.set(x, y, z);
      this.boat.add(m);
    };
    part(new THREE.BoxGeometry(40, 7, 17), '#b5523a', 0, 2.5, 0);
    part(new THREE.ConeGeometry(8.5, 15, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 0.58, 1), '#b5523a', 27.4, 2.5, 0);
    part(new THREE.BoxGeometry(37, 1, 13.5), '#d9c7a0', 0, 5.8, 0);
    part(new THREE.BoxGeometry(5, 3, 13.5), '#8a6a48', -10, 7, 0);
    part(new THREE.BoxGeometry(6, 9, 6), '#3b3d42', -22, 7, 0);
    part(new THREE.BoxGeometry(5, 10, 7), '#34425a', 2, 11, 0);
    part(new THREE.BoxGeometry(6.5, 11, 9), '#e2b23a', 2, 21.5, 0);
    part(new THREE.SphereGeometry(4, 7, 6), '#e8c9a0', 2.5, 31, 0);
    part(new THREE.CylinderGeometry(6.5, 6.5, 1, 9), '#2f3a2f', 2.5, 33.6, 0);
    this.boat.traverse((o) => (o.castShadow = true));
    this.scene.add(this.boat);
  }

  // ------------------------------------------------------------------ each frame

  /** Turbines turn, the geyser bursts every couple of seconds, sparkles drift. */
  tick(t: number): void {
    fxTime.value = t;
    for (const b of this.blades) b.rotation.z = t * 1.4;
    for (const g of this.geysers) {
      const k = (t % 2.4) / 2.4;
      g.scale.y = 40 + Math.sin(Math.min(1, k * 2) * Math.PI) * 520;
    }
    if (this.motes) this.motes.position.y = Math.sin(t * 0.7) * 8;
  }

  /** Sets the sky, fog and light (the area's colours, blended by the scene). */
  setLook(sky: THREE.Color, fog: THREE.Color, near: number, far: number, light: number): void {
    (this.scene.background as THREE.Color).copy(sky);
    const f = this.scene.fog as THREE.Fog;
    f.color.copy(fog);
    f.near = near;
    f.far = far;
    this.light = light;
    this.dome.top.copy(sky);
    this.dome.horizon.copy(fog);
    this.hemi.color.copy(sky).lerp(new THREE.Color('#ffffff'), 0.5);
    this.hemi.groundColor.copy(fog).multiplyScalar(0.45);
    this.applyLights();
  }

  private applyLights(): void {
    const F = TUNING.islandFx;
    const l = this.light;
    if (this.fx) {
      this.ambient.intensity = l * F.ambient;
      this.hemi.intensity = l * F.skyLight;
      this.sun.intensity = l * F.sunIntensity;
      this.sun.color.set('#fff1d6').lerp(MOON, this.nightK);
    } else {
      this.ambient.intensity = l;
      this.hemi.intensity = 0;
      this.sun.intensity = l;
      this.sun.color.set('#ffffff').lerp(MOON, this.nightK * 0.6);
    }
  }

  /** How chunky the pixels are with effects on (P). */
  setPixel(n: number): void {
    this.pixel = n;
  }

  /** Night darkens the plain (unlit) water too; 0 day to 1 night. */
  setNight(n: number): void {
    this.nightK = n;
    this.plainWater.color.setScalar(1 - 0.6 * n);
    waterGlow.value = TUNING.islandFx.waterGlow * (1 - 0.65 * n);
  }

  /** Effects on or off (G). */
  setEffects(on: boolean): void {
    this.fx = on;
    this.sun.castShadow = on;
    this.dome.mesh.visible = on;
    for (const m of this.waterMeshes) m.material = on ? this.fxWater : this.plainWater;
    this.applyLights();
  }

  /** Draws the frame: straight, or with shadows, bloom and grading. */
  render(renderer: THREE.WebGLRenderer): void {
    renderer.shadowMap.enabled = this.fx;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (!this.fx) return renderer.render(this.scene, this.camera);
    // the sky follows the camera; the sun's shadow box follows the boat
    this.dome.mesh.position.copy(this.camera.position);
    const b = this.boat.position;
    this.sun.target.position.copy(b);
    this.sun.position.copy(b).addScaledVector(this.sunDir, 9000);
    this.sun.target.updateMatrixWorld();
    this.post.render(renderer, this.scene, this.camera, this.pixel);
  }

  /** Leaving the island: other scenes draw without shadows. */
  leave(renderer?: THREE.WebGLRenderer): void {
    if (renderer) renderer.shadowMap.enabled = false;
  }

  /** Makes the world `k` times its built size around the boat. */
  setScale(k: number): void {
    this.land.scale.setScalar(k);
  }

  /** Puts the boat at a point and height, facing `heading` (radians, 0 = east). */
  placeBoat(p: P, y: number, heading: number, tilt = 0): void {
    this.boat.position.set(p.x, y, p.y);
    this.boat.rotation.set(0, -heading, tilt);
  }

  /** Where a point (at `height`) lands on the 480x270 screen. */
  project(p: P, height: number): { x: number; y: number } {
    const v = new THREE.Vector3(p.x, height, p.y).project(this.camera);
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
  }

  /** Points the camera from `from` at `to` (world x, height, world y). */
  aim(from: THREE.Vector3, to: THREE.Vector3, fov: number): void {
    this.camera.position.copy(from);
    this.camera.lookAt(to);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}

/** The whole map as a small picture (one pixel per square), for the corner map. */
export function mapPicture(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = SIZE;
  cv.height = SIZE;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  const col = new THREE.Color();
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      topColor(i, x, y, col);
      // a little shading, so the heights read on the small map
      const d = topAt(x, y) - topAt(x - 1, y - 1);
      col.multiplyScalar(1 + Math.max(-0.3, Math.min(0.25, d * 0.04)));
      const o = i * 4;
      img.data[o] = Math.min(255, col.r * 255);
      img.data[o + 1] = Math.min(255, col.g * 255);
      img.data[o + 2] = Math.min(255, col.b * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
