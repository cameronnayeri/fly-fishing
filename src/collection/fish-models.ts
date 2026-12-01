// Refined fish models for the collection, with a pixel-art skin wrapped round them.
//
// The body is one smooth shape swept along the fish from tail to nose: at each point
// along it, an oval as tall and as wide as the fish is there. The skin's body picture is
// wrapped so its left edge is at the tail, its right edge at the nose, its top along the
// back and its bottom along the belly, the same picture on both sides. Fins are flat
// outlines with their own small picture. Facing +x, middle at the origin, the same size
// in world units as the old models (data/pond.ts `look`).

import * as THREE from 'three';
import { BODY_H, BODY_W, FIN_H, FIN_W, type Skin } from './fish-skins';

export interface FishModel {
  group: THREE.Group;
  /** Moves the parts that move (tail, jaw, legs). `t` in seconds. */
  animate(t: number): void;
}

/** A point along the fish: `t` 0 tail to 1 nose; height, width and the middle's height, as fractions. */
type Key = [t: number, h: number, w: number, mid: number];

function sample(keys: Key[], t: number): { h: number; w: number; mid: number } {
  for (let i = 1; i < keys.length; i++) {
    const [t0, h0, w0, m0] = keys[i - 1];
    const [t1, h1, w1, m1] = keys[i];
    if (t > t1) continue;
    const k = (t - t0) / (t1 - t0 || 1);
    const s = k * k * (3 - 2 * k); // eased, so the outline is smooth
    return { h: h0 + (h1 - h0) * s, w: w0 + (w1 - w0) * s, mid: m0 + (m1 - m0) * s };
  }
  const last = keys[keys.length - 1];
  return { h: last[1], w: last[2], mid: last[3] };
}

/** The swept body: `L` long, `H` half-height, `W` half-width at their widest. */
function bodyGeometry(L: number, H: number, W: number, keys: Key[], rings = 40, around = 24): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const k = sample(keys, t);
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2; // 0 at the belly, round the side to the back and down again
      pos.push((t - 0.5) * L, k.mid * H - Math.cos(a) * k.h * H, Math.sin(a) * k.w * W);
      uv.push(t, (1 - Math.cos(a)) / 2);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A flat fin from its outline (x, y pairs), its picture stretched over it. */
function finGeometry(pts: [number, number][]): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x || 1), (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1));
  return g;
}

function texture(paint: (c: CanvasRenderingContext2D) => void, w: number, h: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  paint(c);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter; // big hard pixels
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The skin's body picture as a canvas (the viewer shows it flat, too). */
export function skinPicture(skin: Skin): HTMLCanvasElement {
  return texture(skin.body, BODY_W, BODY_H).image as HTMLCanvasElement;
}

interface Kit {
  group: THREE.Group;
  body: THREE.MeshLambertMaterial;
  fin: THREE.MeshLambertMaterial;
  solid: (col: string) => THREE.MeshLambertMaterial;
  add: (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
}

function kit(skin: Skin): Kit {
  const group = new THREE.Group();
  const map = texture(skin.body, BODY_W, BODY_H);
  const body = new THREE.MeshLambertMaterial({ map });
  if (skin.glow) {
    body.emissiveMap = texture(skin.glow, BODY_W, BODY_H);
    body.emissive = new THREE.Color('#ffffff');
  }
  const fin = new THREE.MeshLambertMaterial({ map: texture(skin.fin, FIN_W, FIN_H), side: THREE.DoubleSide });
  const solid = (col: string): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: col });
  const add: Kit['add'] = (geo, m, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  return { group, body, fin, solid, add };
}

/** An eye on the side `s` (+1 or -1): a coloured eyeball, a black pupil, a glint. */
function eye(k: Kit, x: number, y: number, z: number, r: number, s: number, iris: string): void {
  const ball = new THREE.SphereGeometry(1, 10, 8);
  k.add(ball.clone().scale(r, r, r), k.solid(iris), x, y, z);
  k.add(ball.clone().scale(r * 0.6, r * 0.6, r * 0.6), k.solid('#0a0a0c'), x + r * 0.15, y, z + s * r * 0.55);
  k.add(ball.clone().scale(r * 0.18, r * 0.18, r * 0.18), new THREE.MeshBasicMaterial({ color: '#f4efe0' }), x + r * 0.4, y + r * 0.35, z + s * r * 0.85);
}

// ---------------------------------------------------------------- Bluegill

/** A deep, flat, round sunfish: tall spiny back fin, slightly forked tail, small mouth. */
export function buildBluegill(skin: Skin, len = 14): FishModel {
  const k = kit(skin);
  const L = len;
  const H = L * 0.27; // half the body's height
  const W = H * 0.42; // half its width: much flatter than it is tall
  const keys: Key[] = [
    [0, 0, 0, 0],
    [0.03, 0.26, 0.22, 0],
    [0.1, 0.34, 0.36, 0],
    [0.27, 0.8, 0.8, 0.02],
    [0.47, 1, 1, 0.03],
    [0.66, 0.96, 0.95, 0.02],
    [0.83, 0.7, 0.76, -0.02],
    [0.94, 0.42, 0.5, -0.06],
    [1, 0, 0, -0.1],
  ];
  k.add(bodyGeometry(L, H, W, keys), k.body, 0, 0, 0);

  // Back fin: a low spiny front half, a taller rounded soft half.
  const dorsal: [number, number][] = [
    [0.24 * L, 0.6 * H], [0.2 * L, 1.18 * H], [0.14 * L, 1.24 * H], [0.08 * L, 1.2 * H], [0.03 * L, 1.27 * H], [-0.02 * L, 1.24 * H],
    [-0.08 * L, 1.45 * H], [-0.15 * L, 1.55 * H], [-0.22 * L, 1.42 * H], [-0.27 * L, 0.95 * H], [-0.24 * L, 0.55 * H],
  ];
  k.add(finGeometry(dorsal), k.fin, 0, 0, 0);
  // Belly fin behind the vent.
  k.add(finGeometry([[0.0, -0.7 * H], [-0.04 * L, -1.22 * H], [-0.16 * L, -1.3 * H], [-0.27 * L, -0.92 * H], [-0.22 * L, -0.55 * H]]), k.fin, 0, 0, 0);
  // Pelvic fins under the chest, and pectoral fins behind the gills.
  for (const s of [-1, 1]) {
    const pel = k.add(finGeometry([[0, 0], [-0.03 * L, -0.42 * H], [-0.13 * L, -0.4 * H]]), k.fin, 0.16 * L, -0.7 * H, s * W * 0.45);
    pel.rotation.x = s * 0.35;
    const pec = k.add(finGeometry([[0, 0], [-0.16 * L, 0.22 * H], [-0.21 * L, 0.02 * H], [-0.12 * L, -0.2 * H]]), k.fin, 0.2 * L, -0.12 * H, s * W * 0.75);
    pec.rotation.y = s * 0.7;
  }
  // The tail, on a pivot so it can wag.
  const tail = new THREE.Group();
  tail.position.set(-0.47 * L, 0, 0);
  k.group.add(tail);
  k.add(finGeometry([[0.02 * L, 0.24 * H], [-0.2 * L, 0.86 * H], [-0.27 * L, 0.8 * H], [-0.2 * L, 0], [-0.27 * L, -0.8 * H], [-0.2 * L, -0.86 * H], [0.02 * L, -0.24 * H]]), k.fin, 0, 0, 0, tail);

  for (const s of [-1, 1]) eye(k, 0.33 * L, 0.2 * H, s * W * 0.62, 0.15 * H, s, skin.solid.eye);
  // a small mouth
  k.add(new THREE.BoxGeometry(0.05 * L, 0.06 * H, W * 0.5), k.solid('#2a1a16'), 0.48 * L, -0.12 * H, 0);

  return {
    group: k.group,
    animate(t) {
      tail.rotation.y = Math.sin(t * 5) * 0.35;
    },
  };
}

// ---------------------------------------------------------------- Bogwump

/** "Mostly mouth": a squat frog-fish with a wide hinged jaw, eyes on stalks, four stubby legs, a paddle tail. */
export function buildBogwump(skin: Skin, len = 38): FishModel {
  const k = kit(skin);
  const L = len;
  const H = L * 0.27;
  const W = H * 1.3; // wider than it is tall: a flat, heavy head
  const keys: Key[] = [
    [0, 0, 0, 0.12],
    [0.04, 0.24, 0.2, 0.12],
    [0.25, 0.5, 0.52, 0.06],
    [0.5, 0.82, 0.86, 0.02],
    [0.7, 1, 1.04, 0.02],
    [0.86, 0.96, 1.02, 0],
    [0.96, 0.62, 0.84, -0.02],
    [0.99, 0.4, 0.6, -0.04],
    [1, 0, 0, -0.04],
  ];
  k.add(bodyGeometry(L, H, W, keys), k.body, 0, 0, 0);

  // The mouth: a dark gape, a row of teeth, and a lower jaw on a hinge.
  k.add(new THREE.SphereGeometry(1, 14, 10).scale(0.1 * L, 0.3 * H, 0.82 * W), k.solid('#3a1418'), 0.43 * L, -0.28 * H, 0);
  const tooth = new THREE.ConeGeometry(0.05 * H, 0.22 * H, 4).rotateX(Math.PI);
  for (let i = 0; i < 9; i++) {
    const a = ((i / 8) * 2 - 1) * 1.1;
    k.add(tooth, k.solid('#f4efe0'), 0.42 * L + Math.cos(a) * 0.08 * L, -0.24 * H, Math.sin(a) * 0.8 * W);
  }
  const jaw = new THREE.Group();
  jaw.position.set(0.16 * L, -0.42 * H, 0);
  k.group.add(jaw);
  k.add(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.3 * L, 0.34 * H, 0.92 * W), k.solid(skin.solid.belly), 0.12 * L, 0.06 * H, 0, jaw);
  for (let i = 0; i < 7; i++) {
    const a = ((i / 6) * 2 - 1) * 1.0;
    k.add(tooth.clone().rotateX(Math.PI), k.solid('#f4efe0'), 0.12 * L + Math.cos(a) * 0.27 * L, 0.12 * H, Math.sin(a) * 0.78 * W, jaw);
  }

  // Eyes on stalks.
  const stalks: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const st = new THREE.Group();
    st.position.set(0.26 * L, 0.8 * H, s * 0.32 * W);
    st.rotation.x = -s * 0.35;
    k.group.add(st);
    k.add(new THREE.CylinderGeometry(0.07 * H, 0.11 * H, 0.6 * H, 7), k.solid(skin.solid.body), 0, 0.3 * H, 0, st);
    eye(k, 0, 0.68 * H, 0, 0.2 * H, s, skin.solid.eye);
    // (the eye was added to the body; move it onto the stalk)
    for (const m of k.group.children.slice(-3)) {
      k.group.remove(m);
      st.add(m);
    }
    stalks.push(st);
  }

  // A low jagged crest along the back.
  const crest: [number, number][] = [[0.2 * L, 0.55 * H]];
  for (let i = 0; i <= 8; i++) crest.push([0.18 * L - i * 0.06 * L, (i % 2 ? 1.02 : 1.2) * H - i * 0.06 * H]);
  crest.push([-0.32 * L, 0.3 * H]);
  k.add(finGeometry(crest), k.fin, 0, 0, 0);

  // Four stubby legs with webbed feet.
  const legs: THREE.Group[] = [];
  for (const [lx, s] of [[0.24, -1], [0.24, 1], [-0.12, -1], [-0.12, 1]] as const) {
    const leg = new THREE.Group();
    leg.position.set(lx * L, -0.45 * H, s * 0.72 * W);
    k.group.add(leg);
    k.add(new THREE.CylinderGeometry(0.16 * H, 0.12 * H, 0.55 * H, 7), k.solid(skin.solid.body), 0, -0.25 * H, s * 0.12 * W, leg).rotation.x = s * 0.45;
    k.add(new THREE.BoxGeometry(0.42 * H, 0.08 * H, 0.32 * H), k.solid(skin.solid.belly), 0.06 * H, -0.52 * H, s * 0.26 * W, leg);
    for (let toe = -1; toe <= 1; toe++) k.add(new THREE.SphereGeometry(0.07 * H, 6, 4), k.solid(skin.solid.belly), 0.3 * H, -0.5 * H, s * 0.26 * W + toe * 0.12 * H, leg);
    legs.push(leg);
  }

  // The paddle tail.
  const tail = new THREE.Group();
  tail.position.set(-0.46 * L, 0.1 * H, 0);
  k.group.add(tail);
  k.add(finGeometry([[0.02 * L, 0.26 * H], [-0.14 * L, 0.62 * H], [-0.3 * L, 0.5 * H], [-0.35 * L, 0], [-0.3 * L, -0.42 * H], [-0.14 * L, -0.52 * H], [0.02 * L, -0.24 * H]]), k.fin, 0, 0, 0, tail);

  return {
    group: k.group,
    animate(t) {
      tail.rotation.y = Math.sin(t * 3) * 0.4;
      // the jaw gapes slowly open, then snaps shut
      const p = (t * 0.45) % 1;
      jaw.rotation.z = -(p < 0.8 ? Math.sin((p / 0.8) * Math.PI * 0.5) : 1 - (p - 0.8) / 0.2) * 0.42;
      legs.forEach((l, i) => (l.rotation.z = Math.sin(t * 3 + i * 1.6) * 0.25));
      stalks.forEach((s, i) => (s.rotation.z = Math.sin(t * 1.3 + i) * 0.15));
    },
  };
}

/** The fish the viewer can show, in order. */
export const MODELS: { key: string; build: (skin: Skin) => FishModel }[] = [
  { key: 'bluegill', build: (s) => buildBluegill(s) },
  { key: 'bogwump', build: (s) => buildBogwump(s) },
];
