// The river in three.js, graybox: flat colored shapes, a fixed camera (SPEC 4, 8).
// It is built FROM the screen-space layout in data/river.ts: every screen point is
// projected down onto the ground, so the 3D view lines up with the 2D gameplay layer.

import * as THREE from 'three';
import { ANGLER, BANK_ROCKS, BUSHES, CLIFF_TOP_Y, FALLS_FOOT, ROCKS, WATER, type Pt } from '../data/river';
import { H, W } from '../core/screen';

const GRAY = {
  sky: 0x9bb3b8,
  ground: 0x6f8a55,
  far: 0x5d7a4a,
  water: 0x3f6f86,
  cliff: 0x7c7466,
  cliffTop: 0x66804f,
  falls: 0xcfe3ea,
  rock: 0x8b8b84,
  bush: 0x4f6e3e,
  tree: 0x3f5e36,
  trunk: 0x6b4e33,
  angler: 0xc8553d,
  hat: 0x3b3b3b,
};

/** The water color, exactly, so the 2D layer can draw shadows that match. */
export const WATER_HEX = '#3f6f86';

export class River3D {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 500);
  private ray = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor() {
    this.camera.position.set(0, 9, 14);
    this.camera.lookAt(0, 0, -2);
    this.camera.updateMatrixWorld();
    this.scene.background = new THREE.Color(GRAY.sky);

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-8, 12, 4); // sun top left, as in the sketch
    this.scene.add(sun);

    this.build();
  }

  /** Screen pixel -> point on the ground (y = 0). */
  toGround(p: Pt): THREE.Vector3 {
    const ndc = new THREE.Vector2((p.x / W) * 2 - 1, -((p.y / H) * 2 - 1));
    this.ray.setFromCamera(ndc, this.camera);
    const out = new THREE.Vector3();
    this.ray.ray.intersectPlane(this.ground, out);
    return out;
  }

  /** Ground point -> screen pixel. */
  toScreen(v: THREE.Vector3): Pt {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  }

  /** World units per screen pixel at a screen point (for sizing things). */
  private unitsPerPx(p: Pt): number {
    return this.toGround(p).distanceTo(this.toGround({ x: p.x + 10, y: p.y })) / 10;
  }

  private flat(color: number): THREE.Material {
    return new THREE.MeshLambertMaterial({ color, flatShading: true });
  }

  private build(): void {
    const s = this.scene;
    // Ground: one big flat plane.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: GRAY.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    s.add(ground);

    // Water: the screen outline projected onto the ground.
    const shape = new THREE.Shape(WATER.map((p) => {
      const g = this.toGround(p);
      return new THREE.Vector2(g.x, -g.z);
    }));
    const water = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: GRAY.water, side: THREE.DoubleSide }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.005;
    s.add(water);

    // Cliff and falls behind the pool.
    const footA = this.toGround(FALLS_FOOT[0]);
    const footB = this.toGround(FALLS_FOOT[1]);
    const mid = footA.clone().add(footB).multiplyScalar(0.5);
    const h = this.heightForScreenY(mid, CLIFF_TOP_Y);
    const left = this.toGround({ x: 150, y: 96 });
    const right = this.toGround({ x: 335, y: 165 });
    for (const [a, b] of [
      [left, footA],
      [footA, footB],
      [footB, right],
    ] as const) {
      const len = a.distanceTo(b);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, h, 8), this.flat(GRAY.cliff));
      wall.position.copy(a.clone().add(b).multiplyScalar(0.5)).add(new THREE.Vector3(0, h / 2, 0));
      wall.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      wall.translateZ(-4);
      s.add(wall);
      const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, 8), this.flat(GRAY.cliffTop));
      top.position.copy(wall.position).add(new THREE.Vector3(0, h / 2 + 0.1, 0));
      top.rotation.copy(wall.rotation);
      s.add(top);
    }
    // The falls: a pale sheet down the middle of the cliff face.
    const fallsLen = footA.distanceTo(footB) * 0.55;
    const falls = new THREE.Mesh(new THREE.PlaneGeometry(fallsLen, h), new THREE.MeshBasicMaterial({ color: GRAY.falls }));
    falls.position.copy(mid).add(new THREE.Vector3(0, h / 2, 0));
    falls.rotation.y = -Math.atan2(footB.z - footA.z, footB.x - footA.x);
    falls.translateZ(0.05);
    s.add(falls);
    // Foam where it hits the pool.
    const foam = new THREE.Mesh(new THREE.CircleGeometry(fallsLen * 0.6, 12), new THREE.MeshBasicMaterial({ color: GRAY.falls, side: THREE.DoubleSide }));
    foam.rotation.x = -Math.PI / 2;
    foam.scale.set(1, 0.45, 1);
    foam.position.copy(mid).add(new THREE.Vector3(0, 0.02, 0.6));
    s.add(foam);

    // Rocks in the water and on the banks.
    for (const r of [...ROCKS, ...BANK_ROCKS]) {
      const size = r.r * this.unitsPerPx(r);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), this.flat(GRAY.rock));
      m.position.copy(this.toGround(r));
      m.scale.set(1, 0.6, 0.8);
      m.rotation.y = r.x;
      s.add(m);
    }
    for (const b of BUSHES) {
      const size = b.r * this.unitsPerPx(b);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), this.flat(GRAY.bush));
      m.position.copy(this.toGround(b)).add(new THREE.Vector3(0, size * 0.5, 0));
      s.add(m);
    }
    // A line of trees along the top.
    for (const p of [{ x: 20, y: 30 }, { x: 70, y: 36 }, { x: 120, y: 44 }, { x: 360, y: 92 }, { x: 410, y: 104 }, { x: 460, y: 112 }]) {
      const g = this.toGround(p);
      const k = this.unitsPerPx(p);
      const tree = new THREE.Mesh(new THREE.ConeGeometry(14 * k, 48 * k, 6), this.flat(GRAY.tree));
      tree.position.copy(g).add(new THREE.Vector3(0, 24 * k, 0));
      s.add(tree);
    }

    // The angler: a simple post with a hat, standing on the near bank.
    const a = this.toGround(ANGLER);
    const k = this.unitsPerPx(ANGLER);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(4 * k, 5 * k, 26 * k, 8), this.flat(GRAY.angler));
    body.position.copy(a).add(new THREE.Vector3(0, 13 * k, 0));
    s.add(body);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(6 * k, 6 * k, 1.5 * k, 10), this.flat(GRAY.hat));
    hat.position.copy(a).add(new THREE.Vector3(0, 27 * k, 0));
    s.add(hat);
  }

  /** How tall something at ground point g must be for its top to reach screen row y. */
  private heightForScreenY(g: THREE.Vector3, y: number): number {
    let lo = 0;
    let hi = 60;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (this.toScreen(g.clone().add(new THREE.Vector3(0, m, 0))).y > y) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }
}
