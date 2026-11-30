// The tying bench in three.js, graybox (PLAN 1.11): a hook in a vise, seen from the
// side, built from simple shapes. Wraps are rings added around the shank.
// Shank positions ("s") run from 0 at the bend to 1 at the eye.

import * as THREE from 'three';
import { H, W } from '../core/screen';

const SHANK_X0 = -1.6; // bend end of the straight shank
const SHANK_X1 = 1.6; // eye end
const C = {
  bg: 0x2b2d33,
  bench: 0x5a4a3a,
  vise: 0x7d8186,
  hook: 0xc9ccd1,
  thread: 0x1c1c1c,
  marabou: 0x2e3a24,
  chenille: 0x56683a,
  hackle: 0x7a4a2a,
  ghost: 0xf2c14e,
};

export type Layer = 'thread' | 'body' | 'hackle' | 'head';

export class Tying3D {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-4, 4, 2.25, -2.25, 0.1, 50);
  private wraps = new THREE.Group();
  private tail = new THREE.Group();
  private rand = 1;

  constructor() {
    this.scene.background = new THREE.Color(C.bg);
    // Looking from the side and a little above, so wraps read as rings.
    // Shifted left so a full-length tail fits on screen.
    this.camera.position.set(-1.3, 2.2, 10);
    this.camera.lookAt(-1.3, -0.25, 0);
    this.camera.updateMatrixWorld();
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-3, 6, 6);
    this.scene.add(key);
    this.buildBench();
    this.scene.add(this.wraps, this.tail);
  }

  private mat(color: number): THREE.Material {
    return new THREE.MeshLambertMaterial({ color, flatShading: true });
  }

  private buildBench(): void {
    const s = this.scene;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 4), this.mat(C.bench));
    bench.position.set(0, -2.4, -1);
    s.add(bench);
    // Vise: a stem and jaws gripping the hook bend from below.
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 8), this.mat(C.vise));
    stem.position.set(-2.55, -1.55, 0);
    s.add(stem);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.35), this.mat(C.vise));
    jaw.position.set(-2.25, -0.8, 0);
    jaw.rotation.z = 0.6;
    s.add(jaw);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.2, 10), this.mat(C.vise));
    base.position.set(-2.55, -2.25, 0);
    s.add(base);

    // Hook: straight shank, a bend at the back curving down and forward to the point,
    // an eye at the front.
    const curve = new THREE.CurvePath<THREE.Vector3>();
    curve.add(new THREE.LineCurve3(new THREE.Vector3(SHANK_X1, 0, 0), new THREE.Vector3(SHANK_X0, 0, 0)));
    curve.add(
      new THREE.CubicBezierCurve3(
        new THREE.Vector3(SHANK_X0, 0, 0),
        new THREE.Vector3(SHANK_X0 - 0.7, 0, 0),
        new THREE.Vector3(SHANK_X0 - 0.7, -0.95, 0),
        new THREE.Vector3(SHANK_X0, -0.95, 0),
      ),
    );
    curve.add(new THREE.LineCurve3(new THREE.Vector3(SHANK_X0, -0.95, 0), new THREE.Vector3(SHANK_X0 + 0.55, -0.7, 0)));
    const hook = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.04, 6, false), this.mat(C.hook));
    s.add(hook);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), this.mat(C.hook));
    eye.position.set(SHANK_X1 + 0.1, 0.02, 0);
    s.add(eye);
  }

  /** Shank fraction -> world x. */
  static shankX(s: number): number {
    return SHANK_X0 + (SHANK_X1 - SHANK_X0) * s;
  }

  /** World point -> screen pixel. */
  toScreen(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  }

  /** Screen positions of the shank ends and the eye. */
  shankScreen(): { x0: number; x1: number; y: number; eye: { x: number; y: number } } {
    const a = this.toScreen(new THREE.Vector3(SHANK_X0, 0, 0));
    const b = this.toScreen(new THREE.Vector3(SHANK_X1, 0, 0));
    const e = this.toScreen(new THREE.Vector3(SHANK_X1 + 0.1, 0, 0));
    return { x0: a.x, x1: b.x, y: (a.y + b.y) / 2, eye: e };
  }

  addWrap(layer: Layer, s: number): void {
    const x = Tying3D.shankX(Math.max(-0.02, Math.min(1.04, s)));
    const spec = {
      thread: { r: 0.05, t: 0.025, c: C.thread },
      head: { r: 0.075, t: 0.035, c: C.thread },
      body: { r: 0.14, t: 0.11, c: C.chenille },
      hackle: { r: 0.15, t: 0.02, c: C.hackle },
    }[layer];
    const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.t, 6, 14), this.mat(spec.c));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(x, 0, 0);
    this.wraps.add(ring);
    if (layer === 'hackle') {
      // Fibers splay out from each hackle turn.
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + this.next() * 0.3;
        const len = 0.32 + this.next() * 0.12;
        pts.push(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x - 0.08, Math.sin(a) * len, Math.cos(a) * len));
      }
      const fibers = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.hackle }));
      this.wraps.add(fibers);
    }
  }

  /** The marabou tail behind the bend. ratio = tail length / shank length. */
  setTail(ratio: number | null): void {
    this.tail.clear();
    if (ratio === null) return;
    const len = (SHANK_X1 - SHANK_X0) * ratio;
    for (let i = 0; i < 7; i++) {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, len, 5), this.mat(C.marabou));
      plume.rotation.z = Math.PI / 2 + (i - 3) * 0.04;
      plume.position.set(SHANK_X0 - len / 2, (i - 3) * 0.03 - 0.02, (i % 3) * 0.04);
      this.tail.add(plume);
    }
  }

  clear(): void {
    this.wraps.clear();
    this.tail.clear();
  }

  private next(): number {
    this.rand = (this.rand * 16807) % 2147483647;
    return this.rand / 2147483647;
  }
}
