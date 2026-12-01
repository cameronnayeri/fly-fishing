// The lake in three.js. Solid colors and simple shapes only (SPEC 7): this build is for
// finding out whether the game is fun, not for how it looks.
//
// World x is east, world y is south; in three.js that is (x, height, y).

import * as THREE from 'three';
import type { P } from '../core/geom';
import { H, W } from '../core/screen';
import { DOCK, LAGOON, LAKE_R, LOG_HEIGHT, PADS, RAMPS, ROCKS } from '../data/lake';
import { TUNING } from '../tuning';

// Splashes grow with the exaggeration dial (a little less than in step with it, or they hide the game).
const BIG = Math.pow(TUNING.juice.amount, 0.8);

export interface Rig {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

const C = {
  sky: '#a9d3e6',
  water: '#3f6f8a',
  glint: '#5b8ba6',
  land: '#6e8f52',
  sand: '#c9b98a',
  tree: ['#3f6b3c', '#4c7a45', '#35603a'],
  rock: '#8b8d8a',
  pad: '#5c9a55',
  flower: '#e8a3b8',
  wood: '#8a6a48',
  hull: '#b5523a',
  deck: '#d9c7a0',
  motor: '#3b3d42',
  shirt: '#e2b23a',
  legs: '#34425a',
  skin: '#e8c9a0',
  hat: '#2f3a2f',
  rod: '#2a2a2a',
  fly: '#f0823a',
  spray: '#e4f1f5',
  log: '#6e4f33',
  ramp: '#d9a64c',
};
const WATER = new THREE.Color(C.water);
const GLINT_TILE = 1500; // world units: the patch of water detail that repeats around the boat

const lambert = (color: string): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color, flatShading: true });
const flat = (color: string): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color });

export class LakeWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, W / H, 4, 16000);
  private probe = new THREE.PerspectiveCamera(55, W / H, 4, 16000);
  readonly boat = new THREE.Group();
  readonly boatShadow: THREE.Mesh; // on the water under the boat while it is in the air
  readonly angler = new THREE.Group(); // turns to face the cast
  readonly rod = new THREE.Group(); // tilts with each stroke
  readonly fly: THREE.Mesh;
  readonly water: THREE.Mesh;
  private glints: THREE.InstancedMesh;
  private glintAt: { x: number; y: number; a: number }[] = [];
  private drops: { m: THREE.Mesh; v: THREE.Vector3; live: boolean }[] = [];
  private rings: { m: THREE.Mesh; r0: number; r1: number; age: number; dur: number; live: boolean }[] = [];
  private nextDrop = 0;
  private nextRing = 0;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private v = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private sc = new THREE.Vector3();

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(C.sky);
    s.add(new THREE.AmbientLight(0xffffff, 1.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-300, 600, 200);
    s.add(sun);

    const down = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(down(new THREE.CircleGeometry(LAKE_R + 6, 64)), flat(C.water));
    s.add(this.water);
    const sand = new THREE.Mesh(down(new THREE.RingGeometry(LAKE_R - 8, LAKE_R + 14, 64)), flat(C.sand));
    sand.position.y = 0.4;
    s.add(sand);
    const land = new THREE.Mesh(down(new THREE.RingGeometry(LAKE_R + 12, LAKE_R + 9000, 64)), flat(C.land));
    land.position.y = 0.6;
    s.add(land);

    // A fixed scatter, so the lake is the same every time.
    let seed = 20261130;
    const r = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    for (let i = 0; i < 320; i++) {
      const a = r() * Math.PI * 2;
      const d = LAKE_R + 50 + r() * r() * 1100;
      const h = 70 + r() * 80;
      const tree = new THREE.Mesh(new THREE.ConeGeometry(20 + r() * 22, h, 6), lambert(C.tree[i % 3]));
      tree.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d);
      s.add(tree);
    }

    for (const k of ROCKS) {
      if (k.kind === 'island') {
        const isle = new THREE.Mesh(new THREE.CylinderGeometry(k.r * 0.92, k.r, 7, 12), lambert(C.land));
        isle.position.set(k.x, 3, k.y);
        s.add(isle);
        const beach = new THREE.Mesh(down(new THREE.CircleGeometry(k.r + 5, 14)), flat(C.sand));
        beach.position.set(k.x, 0.5, k.y);
        s.add(beach);
        for (const [dx, dz, hh] of [[8, -6, 120], [-34, 20, 90], [30, 34, 80]]) {
          const tree = new THREE.Mesh(new THREE.ConeGeometry(26, hh, 6), lambert(C.tree[0]));
          tree.position.set(k.x + dx, hh / 2 + 5, k.y + dz);
          s.add(tree);
        }
      } else if (k.kind === 'log') {
        // Lying along the lagoon wall.
        const log = new THREE.Mesh(new THREE.CylinderGeometry(LOG_HEIGHT * 0.55, LOG_HEIGHT * 0.55, 19, 6).rotateZ(Math.PI / 2), lambert(C.log));
        log.position.set(k.x, LOG_HEIGHT * 0.45, k.y);
        log.rotation.y = -Math.atan2(k.y - LAGOON.y, k.x - LAGOON.x) + Math.PI / 2;
        s.add(log);
      } else {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(k.r * 1.12).scale(1, 0.75, 1), lambert(C.rock));
        rock.position.set(k.x, k.r * 0.2, k.y);
        rock.rotation.y = r() * 6;
        s.add(rock);
      }
    }

    PADS.forEach((p, i) => {
      const pad = new THREE.Mesh(down(new THREE.CircleGeometry(6 + (i % 3) * 2, 7)), flat(C.pad));
      pad.position.set(p.x, 0.5, p.y);
      pad.rotation.y = i;
      s.add(pad);
      if (i % 6 === 0) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(2.2, 5, 4), flat(C.flower));
        fl.position.set(p.x, 1.6, p.y);
        s.add(fl);
      }
    });

    // Ramps: a wedge you drive up, and a stripe so you can see which way it points.
    for (const m of RAMPS) {
      const J = TUNING.jump;
      const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(J.rampLen, 0), new THREE.Vector2(J.rampLen, J.rampHeight)]);
      const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: J.rampWidth, bevelEnabled: false }).translate(0, 0, -J.rampWidth / 2), lambert(C.ramp));
      wedge.position.set(m.x, 0, m.y);
      wedge.rotation.y = -m.heading;
      s.add(wedge);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(J.rampLen * 1.02, 0.6, 5).rotateZ(Math.atan2(J.rampHeight, J.rampLen)), flat(C.fly));
      stripe.position.set(m.x + Math.cos(m.heading) * J.rampLen * 0.5, J.rampHeight * 0.5 + 0.6, m.y + Math.sin(m.heading) * J.rampLen * 0.5);
      stripe.rotation.y = -m.heading;
      s.add(stripe);
    }

    // The dock.
    const dock = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 130), lambert(C.wood));
    dock.position.set(DOCK.x, 5, DOCK.y + 10);
    s.add(dock);
    for (const sx of [-1, 1]) for (const dz of [-45, 0, 45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(4, 16, 4), lambert(C.wood));
      post.position.set(DOCK.x + sx * 15, 4, DOCK.y + 10 + dz);
      s.add(post);
    }

    // Streaks of light on the water. They are what makes movement readable, and they
    // stretch on the beat.
    const N = 520;
    this.glints = new THREE.InstancedMesh(down(new THREE.PlaneGeometry(1, 1)), flat(C.glint), N);
    // They are laid out on one tile that repeats around the boat, so there is water
    // detail wherever you go without drawing the whole lake's worth.
    for (let i = 0; i < N; i++) this.glintAt.push({ x: (r() - 0.5) * GLINT_TILE, y: (r() - 0.5) * GLINT_TILE, a: r() });
    this.glints.position.y = 0.2;
    this.glints.frustumCulled = false;
    s.add(this.glints);
    this.pulseWater(0, { x: 0, y: 0 });

    // Splashes: a pool of droplets that fly and fall, and rings that spread on the water.
    const dropGeo = new THREE.BoxGeometry(2.6, 2.6, 2.6);
    const dropMat = flat(C.spray);
    for (let i = 0; i < 800; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      s.add(m);
      this.drops.push({ m, v: new THREE.Vector3(), live: false });
    }
    const ringGeo = down(new THREE.RingGeometry(0.8, 1, 18));
    for (let i = 0; i < 110; i++) {
      const m = new THREE.Mesh(ringGeo, flat(C.spray));
      m.visible = false;
      m.position.y = 0.35;
      s.add(m);
      this.rings.push({ m, r0: 1, r1: 1, age: 0, dur: 1, live: false });
    }

    // The boat: hull, bow, deck, bench, motor.
    const hull = new THREE.Mesh(new THREE.BoxGeometry(40, 7, 17), lambert(C.hull));
    hull.position.y = 2.5;
    this.boat.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(8.5, 15, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 0.58, 1), lambert(C.hull));
    bow.position.set(27.4, 2.5, 0);
    this.boat.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(37, 1, 13.5), lambert(C.deck));
    deck.position.y = 5.8;
    this.boat.add(deck);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 13.5), lambert(C.wood));
    bench.position.set(-10, 7, 0);
    this.boat.add(bench);
    const motor = new THREE.Mesh(new THREE.BoxGeometry(6, 9, 6), lambert(C.motor));
    motor.position.set(-22, 7, 0);
    this.boat.add(motor);

    // The angler, standing in the middle.
    this.angler.position.set(2, 6, 0);
    this.boat.add(this.angler);
    const part = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number): void => {
      const m = new THREE.Mesh(g, lambert(color));
      m.position.set(x, y, z);
      this.angler.add(m);
    };
    part(new THREE.BoxGeometry(5, 10, 7), C.legs, 0, 5, 0);
    part(new THREE.BoxGeometry(6.5, 11, 9), C.shirt, 0, 15.5, 0);
    part(new THREE.SphereGeometry(4, 7, 6), C.skin, 0.5, 25, 0);
    part(new THREE.CylinderGeometry(6.5, 6.5, 1, 9), C.hat, 0.5, 27.6, 0);
    part(new THREE.CylinderGeometry(3.6, 4, 3.4, 8), C.hat, 0.5, 29.6, 0);
    part(new THREE.BoxGeometry(6, 2.4, 2.4), C.shirt, 3.5, 17.5, 4.4);
    this.rod.position.set(6, 18, 4.4);
    this.angler.add(this.rod);
    const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 50, 5).translate(0, 25, 0), lambert(C.rod));
    this.rod.add(rodMesh);
    s.add(this.boat);

    this.boatShadow = new THREE.Mesh(down(new THREE.CircleGeometry(1, 12)).scale(22, 1, 10), flat('#2a4d60'));
    this.boatShadow.visible = false;
    s.add(this.boatShadow);

    // The lure on the line. Its color changes with the lure picked.
    this.fly = new THREE.Mesh(new THREE.SphereGeometry(2.6, 6, 5), flat(C.fly));
    this.fly.visible = false;
    s.add(this.fly);
  }

  /** `k` is 0..1+: how hard the water is surging this instant. `around` is where the boat is. */
  pulseWater(k: number, around: P): void {
    const len = 7 + 12 * k;
    this.glintAt.forEach((g, i) => {
      this.sc.set(len * (0.6 + g.a * 0.8), 1, 1.5);
      const gx = g.x + Math.round((around.x - g.x) / GLINT_TILE) * GLINT_TILE;
      const gy = g.y + Math.round((around.y - g.y) / GLINT_TILE) * GLINT_TILE;
      this.v.set(gx, 0, gy);
      this.m4.compose(this.v, this.q, this.sc);
      this.glints.setMatrixAt(i, this.m4);
    });
    this.glints.instanceMatrix.needsUpdate = true;
  }

  private apply(cam: THREE.PerspectiveCamera, rig: Rig): void {
    cam.position.copy(rig.pos);
    cam.fov = rig.fov;
    cam.lookAt(rig.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  setCamera(rig: Rig): void {
    this.apply(this.camera, rig);
  }

  /**
   * Droplets thrown up from a point on the water. `speed` is how fast they scatter
   * sideways, `up` how high they are thrown, `dir` an optional push for all of them.
   */
  spray(p: P, n: number, speed: number, up: number, dir?: P, height = 1): void {
    n = Math.round(n * BIG);
    for (let i = 0; i < n; i++) {
      const d = this.drops[this.nextDrop];
      this.nextDrop = (this.nextDrop + 1) % this.drops.length;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.3 + Math.random() * 0.7);
      d.m.position.set(p.x + Math.cos(a) * 2, height, p.y + Math.sin(a) * 2);
      d.v.set(Math.cos(a) * sp + (dir?.x ?? 0), up * (0.45 + Math.random() * 0.55), Math.sin(a) * sp + (dir?.y ?? 0));
      d.m.visible = true;
      d.live = true;
    }
  }

  /** A ring spreading on the water from r0 to r1. */
  ripple(p: P, r0: number, r1: number, dur: number): void {
    const g = this.rings[this.nextRing];
    this.nextRing = (this.nextRing + 1) % this.rings.length;
    g.m.position.set(p.x, 0.35, p.y);
    g.r0 = r0;
    g.r1 = r1;
    g.age = 0;
    g.dur = dur;
    g.live = true;
    g.m.visible = true;
    g.m.scale.setScalar(r0);
  }

  /** A splash: a ring and a burst of droplets. `size` 1 is a fish-sized splash. */
  splash(p: P, size = 1): void {
    size *= BIG;
    this.ripple(p, 3 * size, 22 * size, 0.45 + 0.1 * size);
    if (size > 1.2) this.ripple(p, 2 * size, 34 * size, 0.7 + 0.1 * size);
    this.spray(p, Math.round(7 * size + 3), 30 + 22 * size, 70 + 45 * size);
  }

  /** Moves the droplets and rings along. */
  updateSplashes(dt: number): void {
    for (const d of this.drops) {
      if (!d.live) continue;
      d.v.y -= 330 * dt;
      d.m.position.addScaledVector(d.v, dt);
      if (d.m.position.y < 0) {
        d.live = false;
        d.m.visible = false;
      }
    }
    for (const g of this.rings) {
      if (!g.live) continue;
      g.age += dt;
      const k = g.age / g.dur;
      if (k >= 1) {
        g.live = false;
        g.m.visible = false;
        continue;
      }
      g.m.scale.setScalar(g.r0 + (g.r1 - g.r0) * (1 - (1 - k) * (1 - k)));
      // No see-through colors in this build: a ring dies away by blending into the water.
      (g.m.material as THREE.MeshBasicMaterial).color.set(C.spray).lerp(WATER, k * k);
    }
  }

  /**
   * Where a world point lands on the 480x270 screen. `ok` is false if it is behind the
   * camera; `depth` is how far in front of the camera it is.
   */
  project(p: P, height = 0, rig?: Rig): { x: number; y: number; ok: boolean; depth: number } {
    const cam = rig ? this.probe : this.camera;
    if (rig) this.apply(this.probe, rig);
    this.v.set(p.x, height, p.y).applyMatrix4(cam.matrixWorldInverse);
    const depth = -this.v.z;
    this.v.applyMatrix4(cam.projectionMatrix);
    return { x: (this.v.x * 0.5 + 0.5) * W, y: (-this.v.y * 0.5 + 0.5) * H, ok: depth > cam.near, depth };
  }

  /** The point on the water under a screen position, or null if that is sky. */
  unproject(sx: number, sy: number, rig?: Rig): P | null {
    const cam = rig ? this.probe : this.camera;
    if (rig) this.apply(this.probe, rig);
    this.ray.setFromCamera(new THREE.Vector2((sx / W) * 2 - 1, -(sy / H) * 2 + 1), cam);
    const hit = this.ray.ray.intersectPlane(this.plane, this.v);
    return hit ? { x: hit.x, y: hit.z } : null;
  }

  /** World position of the rod tip. */
  rodTip(): THREE.Vector3 {
    this.boat.updateMatrixWorld(true);
    return this.rod.localToWorld(new THREE.Vector3(0, 50, 0));
  }
}
