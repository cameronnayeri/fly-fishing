// The lake in three.js. Solid colors and simple shapes only (SPEC 7): this build is for
// finding out whether the game is fun, not for how it looks.
//
// World x is east, world y is south; in three.js that is (x, height, y).

import * as THREE from 'three';
import type { P } from '../core/geom';
import { H, W } from '../core/screen';
import { DOCK, LAKE_R, PADS, ROCKS } from '../data/lake';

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
};

const lambert = (color: string): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color, flatShading: true });
const flat = (color: string): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color });

export class LakeWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, W / H, 4, 9000);
  private probe = new THREE.PerspectiveCamera(55, W / H, 4, 9000);
  readonly boat = new THREE.Group();
  readonly angler = new THREE.Group(); // turns to face the cast
  readonly rod = new THREE.Group(); // tilts with each stroke
  readonly fly: THREE.Mesh;
  readonly water: THREE.Mesh;
  private glints: THREE.InstancedMesh;
  private glintAt: { x: number; y: number; a: number }[] = [];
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
    const land = new THREE.Mesh(down(new THREE.RingGeometry(LAKE_R + 12, LAKE_R + 5000, 64)), flat(C.land));
    land.position.y = 0.6;
    s.add(land);

    // A fixed scatter, so the lake is the same every time.
    let seed = 20261130;
    const r = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    for (let i = 0; i < 110; i++) {
      const a = r() * Math.PI * 2;
      const d = LAKE_R + 50 + r() * r() * 900;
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
        const tree = new THREE.Mesh(new THREE.ConeGeometry(26, 110, 6), lambert(C.tree[0]));
        tree.position.set(k.x + 8, 60, k.y - 6);
        s.add(tree);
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
    for (let i = 0; i < N; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * (LAKE_R - 12);
      this.glintAt.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, a: r() });
    }
    this.glints.position.y = 0.2;
    s.add(this.glints);
    this.pulseWater(0);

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

    this.fly = new THREE.Mesh(new THREE.SphereGeometry(2.2, 6, 5), flat(C.fly));
    this.fly.visible = false;
    s.add(this.fly);
  }

  /** `k` is 0..1+: how hard the water is surging this instant. */
  pulseWater(k: number): void {
    const len = 7 + 12 * k;
    this.glintAt.forEach((g, i) => {
      this.sc.set(len * (0.6 + g.a * 0.8), 1, 1.5);
      this.v.set(g.x, 0, g.y);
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

  /** Where a world point lands on the 480x270 screen. `ok` is false if it is behind the camera. */
  project(p: P, height = 0, rig?: Rig): { x: number; y: number; ok: boolean } {
    const cam = rig ? this.probe : this.camera;
    if (rig) this.apply(this.probe, rig);
    this.v.set(p.x, height, p.y).applyMatrix4(cam.matrixWorldInverse);
    const behind = this.v.z > -cam.near;
    this.v.applyMatrix4(cam.projectionMatrix);
    return { x: (this.v.x * 0.5 + 0.5) * W, y: (-this.v.y * 0.5 + 0.5) * H, ok: !behind };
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
