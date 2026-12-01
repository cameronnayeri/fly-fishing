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
// The look of the lake by day, at dusk and dawn, and at night.
const DAY = { sky: '#a9d3e6', water: '#3f6f8a', glint: '#5b8ba6', land: '#6e8f52', sand: '#c9b98a', pad: '#5c9a55', flower: '#e8a3b8' };
const GLOW = { sky: '#e9a77c', water: '#4a5d78', glint: '#8a7f8e', land: '#6f7548', sand: '#c99b74', pad: '#5d7d48', flower: '#e8a3b8' };
const NIGHT = { sky: '#121831', water: '#15253a', glint: '#2a4766', land: '#1c2b22', sand: '#3b3832', pad: '#1f3a26', flower: '#6a4a5a' };
const LAMP = '#4b7a96'; // the water in the lantern's light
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
  // The materials the time of day recolors. Lit (Lambert) things darken by themselves as the light goes.
  private mats = { water: flat(C.water), sand: flat(C.sand), land: flat(C.land), glint: flat(C.glint), pad: flat(C.pad), flower: flat(C.flower), pool: flat(C.water) };
  private ambient = new THREE.AmbientLight(0xffffff, 1.7);
  private sun = new THREE.DirectionalLight(0xffffff, 1.5);
  private sky = new THREE.Group(); // stars and the moon, shown at night
  private tmp = new THREE.Color();
  readonly lampPool: THREE.Mesh; // the boat's lantern light on the water at night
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

  /**
   * `overlay`: just the boat, the angler, the fish, the line and the splashes, with no lake,
   * sky or lights, to sit inside another world (the island). Its water is at height 0; the
   * other world moves this whole scene up or down to the water the boat is on.
   */
  constructor(readonly overlay = false) {
    // In an overlay the lake scenery is built (other code reads it) but never shown.
    const s = overlay ? new THREE.Group() : this.scene;
    const top = this.scene;
    if (!overlay) {
      top.background = new THREE.Color(C.sky);
      top.add(this.ambient);
      this.sun.position.set(-300, 600, 200);
      top.add(this.sun);
    }

    const down = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(down(new THREE.CircleGeometry(LAKE_R + 6, 64)), this.mats.water);
    s.add(this.water);
    const sand = new THREE.Mesh(down(new THREE.RingGeometry(LAKE_R - 8, LAKE_R + 14, 64)), this.mats.sand);
    sand.position.y = 0.4;
    s.add(sand);
    const land = new THREE.Mesh(down(new THREE.RingGeometry(LAKE_R + 12, LAKE_R + 9000, 64)), this.mats.land);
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
        const beach = new THREE.Mesh(down(new THREE.CircleGeometry(k.r + 5, 14)), this.mats.sand);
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
      const pad = new THREE.Mesh(down(new THREE.CircleGeometry(6 + (i % 3) * 2, 7)), this.mats.pad);
      pad.position.set(p.x, 0.5, p.y);
      pad.rotation.y = i;
      s.add(pad);
      if (i % 6 === 0) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(2.2, 5, 4), this.mats.flower);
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
    this.glints = new THREE.InstancedMesh(down(new THREE.PlaneGeometry(1, 1)), this.mats.glint, N);
    // They are laid out on one tile that repeats around the boat, so there is water
    // detail wherever you go without drawing the whole lake's worth.
    for (let i = 0; i < N; i++) this.glintAt.push({ x: (r() - 0.5) * GLINT_TILE, y: (r() - 0.5) * GLINT_TILE, a: r() });
    this.glints.position.y = 0.2;
    this.glints.frustumCulled = false;
    s.add(this.glints);
    this.pulseWater(0, { x: 0, y: 0 });
    // Everything from here on is shown in an overlay too.

    // Splashes: a pool of droplets that fly and fall, and rings that spread on the water.
    const dropGeo = new THREE.BoxGeometry(2.6, 2.6, 2.6);
    const dropMat = flat(C.spray);
    for (let i = 0; i < 800; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      top.add(m);
      this.drops.push({ m, v: new THREE.Vector3(), live: false });
    }
    const ringGeo = down(new THREE.RingGeometry(0.8, 1, 18));
    for (let i = 0; i < 110; i++) {
      const m = new THREE.Mesh(ringGeo, flat(C.spray));
      m.visible = false;
      m.position.y = 0.35;
      top.add(m);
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
    // A lantern on a pole at the bow. It is always lit; at night it is how you see.
    const pole = new THREE.Mesh(new THREE.BoxGeometry(1.2, 14, 1.2), lambert(C.motor));
    pole.position.set(18, 12, 0);
    this.boat.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 3.4), flat('#ffe08a'));
    lamp.position.set(18, 20, 0);
    this.boat.add(lamp);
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
    top.add(this.boat);

    this.lampPool = new THREE.Mesh(down(new THREE.CircleGeometry(TUNING.day.lampRadius, 24)), this.mats.pool);
    this.lampPool.position.y = 0.12;
    this.lampPool.visible = false;
    top.add(this.lampPool);

    // Stars and a moon on a dome that travels with the camera.
    const star = flat('#e8edf7');
    const starGeo = new THREE.BoxGeometry(26, 26, 26);
    for (let i = 0; i < 240; i++) {
      const a = r() * Math.PI * 2;
      const up = 0.08 + r() * 1.2;
      const m = new THREE.Mesh(starGeo, star);
      m.position.set(Math.cos(a) * Math.cos(up) * 11000, Math.sin(up) * 11000, Math.sin(a) * Math.cos(up) * 11000);
      this.sky.add(m);
    }
    const moon = new THREE.Mesh(new THREE.SphereGeometry(420, 12, 8), flat('#f1ecd2'));
    moon.position.set(-5200, 4200, -7600);
    this.sky.add(moon);
    this.sky.visible = false;
    top.add(this.sky);

    this.boatShadow = new THREE.Mesh(down(new THREE.CircleGeometry(1, 12)).scale(22, 1, 10), flat('#2a4d60'));
    this.boatShadow.visible = false;
    top.add(this.boatShadow);

    // The lure on the line. Its color changes with the lure picked.
    this.fly = new THREE.Mesh(new THREE.SphereGeometry(2.6, 6, 5), flat(C.fly));
    this.fly.visible = false;
    top.add(this.fly);
  }

  /**
   * The time of day. `night` is 0 (full day) to 1 (full night), `glow` 0 to 1 is the warm
   * light of dusk and dawn. `tint` pulls the water toward a color (the rounds of a fight).
   * `boat` is where the lantern is; `cam` is where the camera is (the sky goes with it).
   */
  setTime(night: number, glow: number, tint: THREE.Color | null, tintAmount: number, boat: P, cam: THREE.Vector3): void {
    const pick = (key: keyof typeof DAY, out: THREE.Color): THREE.Color => out.set(DAY[key]).lerp(this.tmp.set(GLOW[key]), glow).lerp(this.tmp.set(NIGHT[key]), night);
    if (this.scene.background) pick('sky', this.scene.background as THREE.Color);
    pick('water', this.mats.water.color);
    if (tint && tintAmount > 0) this.mats.water.color.lerp(this.tmp.copy(tint).multiplyScalar(1 - 0.6 * night), tintAmount);
    pick('sand', this.mats.sand.color);
    pick('land', this.mats.land.color);
    pick('glint', this.mats.glint.color);
    pick('pad', this.mats.pad.color);
    pick('flower', this.mats.flower.color);
    this.ambient.intensity = 1.7 - 1.25 * night;
    this.sun.intensity = 1.5 - 1.15 * night;
    this.sun.color.set('#ffffff').lerp(this.tmp.set('#ffb27a'), glow).lerp(this.tmp.set('#8fa6d8'), night);
    // The lantern's light: the water near the boat as it would be in the day, fading in with the dark.
    this.lampPool.visible = night > 0.02;
    this.lampPool.position.set(boat.x, 0.12, boat.y);
    this.mats.pool.color.copy(this.mats.water.color).lerp(this.tmp.set(LAMP), night * 0.6);
    this.sky.visible = night > 0.35;
    this.sky.position.copy(cam);
  }

  /** The lantern's pool of light in another color (the island's water, as it looks by day). */
  tintLamp(color: THREE.Color): void {
    this.mats.pool.color.copy(color);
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
      (g.m.material as THREE.MeshBasicMaterial).color.set(C.spray).lerp(this.mats.water.color, k * k);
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
    this.scene.updateMatrixWorld(true);
    // (less the overlay's own lift, so it is in the same units as everything else here)
    return this.rod.localToWorld(new THREE.Vector3(0, 50, 0)).sub(this.scene.position);
  }
}
