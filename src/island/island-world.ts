// The island in three.js: the painted map as one big solid-colour landscape, a few trees,
// fog and sky, and the boat. Solid colours only (SPEC 7): no textures.
//
// World x is east, world y is south; in three.js that is (x, height, y).

import * as THREE from 'three';
import type { P } from '../core/geom';
import { H, W } from '../core/screen';
import { CORNERS, HEIGHT, SIZE, SQUARE, TERRAIN, surfaceAt } from '../data/island';
import { TUNING } from '../tuning';

const T = TUNING.island;

/** The colour of each terrain letter. The same idea as the painter, toned to match the lake. */
export const LAND_COLORS: Record<string, string> = {
  o: '#2c5878', // sea
  '~': '#3f6f8a', // lake or river
  '-': '#5d93a8', // shallows
  '*': '#dcecf2', // ice
  p: '#5c9a55', // lily pads
  '.': '#c9b98a', // sand
  ',': '#6e8f52', // grass
  T: '#41693c', // forest floor
  '^': '#8b8d8a', // rock
  '=': '#6e4f33', // log wall
  W: '#e4f1f5', // waterfall
  C: '#2a2c33', // cave
  '#': '#8a6a48', // dock
};
const SNOW = new THREE.Color('#f2f5f7');
const SKY = '#a9d3e6';
const CHUNK = 64; // squares per side of one piece of the landscape (pieces off screen are skipped)

const lambert = (color: string): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color, flatShading: true });

/** A tiny repeatable hash, for per-square colour wobble and tree placement. */
const hash = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** The colour of one square: its terrain, lighter toward snow up high, with a slight wobble. */
export function squareColor(gx: number, gy: number, out: THREE.Color): THREE.Color {
  const i = gy * SIZE + gx;
  const ch = String.fromCharCode(TERRAIN[i]);
  out.set(LAND_COLORS[ch] ?? LAND_COLORS[',']);
  const h = HEIGHT[i];
  const land = !'o~-*pWC'.includes(ch);
  if (land && h >= 40) out.lerp(SNOW, Math.min(0.85, (h - 40) / 18));
  out.multiplyScalar(0.96 + hash(gx, gy) * 0.08);
  return out;
}

export class IslandWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(TUNING.camera.fov, W / H, 8, T.fogFar * 1.05);
  readonly boat = new THREE.Group();
  /** The landscape and trees, scaled as one by the world-size dial. The boat is not in it. */
  readonly land = new THREE.Group();

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(SKY);
    s.fog = new THREE.Fog(SKY, T.fogNear, T.fogFar);
    s.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-0.5, 1, 0.35);
    s.add(sun);

    // ---- the landscape, in square pieces
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const col = new THREE.Color();
    const step = T.heightStep;
    const cy = (x: number, y: number): number => CORNERS[y * (SIZE + 1) + x] * step;
    for (let oy = 0; oy < SIZE; oy += CHUNK) {
      for (let ox = 0; ox < SIZE; ox += CHUNK) {
        const n = Math.min(CHUNK, SIZE - ox) * Math.min(CHUNK, SIZE - oy);
        const pos = new Float32Array(n * 18);
        const rgb = new Float32Array(n * 18);
        let k = 0;
        for (let gy = oy; gy < Math.min(oy + CHUNK, SIZE); gy++) {
          for (let gx = ox; gx < Math.min(ox + CHUNK, SIZE); gx++) {
            const x0 = gx * SQUARE, x1 = x0 + SQUARE, z0 = gy * SQUARE, z1 = z0 + SQUARE;
            const a = cy(gx, gy), b = cy(gx + 1, gy), c = cy(gx, gy + 1), d = cy(gx + 1, gy + 1);
            // two triangles, wound so they face up
            const v = [x0, a, z0, x0, c, z1, x1, b, z0, x1, b, z0, x0, c, z1, x1, d, z1];
            squareColor(gx, gy, col);
            for (let j = 0; j < 18; j += 3) {
              pos[k + j] = v[j];
              pos[k + j + 1] = v[j + 1];
              pos[k + j + 2] = v[j + 2];
              rgb[k + j] = col.r;
              rgb[k + j + 1] = col.g;
              rgb[k + j + 2] = col.b;
            }
            k += 18;
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
        g.computeVertexNormals();
        g.computeBoundingSphere();
        this.land.add(new THREE.Mesh(g, mat));
      }
    }

    // ---- trees: a cone on some of the forest squares
    const forest = 'T'.charCodeAt(0);
    const spots: { x: number; y: number; s: number }[] = [];
    for (let gy = 0; gy < SIZE; gy++) {
      for (let gx = 0; gx < SIZE; gx++) {
        if (TERRAIN[gy * SIZE + gx] !== forest || hash(gx + 7, gy) * T.trees >= 1) continue;
        spots.push({ x: (gx + 0.2 + hash(gx, gy + 3) * 0.6) * SQUARE, y: (gy + 0.2 + hash(gx + 5, gy) * 0.6) * SQUARE, s: 0.75 + hash(gx, gy + 9) * 0.6 });
      }
    }
    const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(60, 170, 6).translate(0, 85, 0), lambert('#35603a'), spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((t, i) => {
      m4.makeScale(t.s, t.s, t.s).setPosition(t.x, surfaceAt(t) - 4, t.y);
      trees.setMatrixAt(i, m4);
    });
    this.land.add(trees);
    s.add(this.land);

    // ---- the boat (the same shapes as on the lake, without the fishing gear)
    const part = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, into: THREE.Object3D = this.boat): void => {
      const m = new THREE.Mesh(g, lambert(color));
      m.position.set(x, y, z);
      into.add(m);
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
    s.add(this.boat);
  }

  /** Makes the world `k` times its painted size around the boat. */
  setScale(k: number): void {
    this.land.scale.setScalar(k);
  }

  /** Puts the boat at a point and height, facing `heading` (radians, 0 = east). */
  placeBoat(p: P, y: number, heading: number, tilt = 0): void {
    this.boat.position.set(p.x, y, p.y);
    this.boat.rotation.set(0, -heading, tilt);
  }

  /** Where a world point (at `height`) lands on the 480x270 screen. */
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
  for (let gy = 0; gy < SIZE; gy++) {
    for (let gx = 0; gx < SIZE; gx++) {
      squareColor(gx, gy, col);
      const i = (gy * SIZE + gx) * 4;
      img.data[i] = col.r * 255;
      img.data[i + 1] = col.g * 255;
      img.data[i + 2] = col.b * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
