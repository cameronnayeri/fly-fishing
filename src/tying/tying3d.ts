// The tying bench in three.js, graybox (SPEC 3): a hook in a rotary vise seen at a
// three-quarter angle, so wrapping reads as going around the shank. Flat shapes only.
// Shank positions ("s") run from 0 at the bend to 1 at the eye. Sizes are hook units:
// the shank is 3.2 units long.

import * as THREE from 'three';
import { H, W } from '../core/screen';

export const SHANK_X0 = -1.6; // bend end of the straight shank
export const SHANK_LEN = 3.2;
export const shankX = (s: number): number => SHANK_X0 + SHANK_LEN * s;

const C = {
  backdrop: 0xcbc5b4,
  bench: 0x6b5540,
  vise: 0x70757c,
  hook: 0x3a3d42,
  thread: 0x1c1c1c,
  threadLoose: 0x55504a,
  marabou: 0x5d6b2a,
  marabouDark: 0x4a5622,
  chenille: 0x7c8f3a,
  chenilleLoose: 0x9aa860,
  hackle: 0x8a4a22,
  steel: 0x9aa1a8,
  brass: 0xb8923a,
  danger: 0xc0392b,
};

export type Layer = 'thread' | 'lock' | 'body' | 'hackle' | 'head';
export type Item = 'marabou' | 'chenille' | 'hackle' | 'scissors';
export type StrandKind = 'thread' | 'chenille' | 'hackle';
export type Tension = 'slack' | 'ok' | 'danger';

interface LayerSpec {
  n: number; // segments when the step is complete
  s0: number; // where wrapping starts
  s1: number; // where it ends
  r: number; // radius of a tight segment
  color: number;
  loose: number;
}

const LAYERS: Record<Layer, LayerSpec> = {
  thread: { n: 12, s0: 0.92, s1: 0.0, r: 0.07, color: C.thread, loose: C.threadLoose },
  lock: { n: 4, s0: 0.08, s1: 0.0, r: 0.1, color: C.thread, loose: C.threadLoose },
  body: { n: 12, s0: 0.05, s1: 0.84, r: 0.16, color: C.chenille, loose: C.chenilleLoose },
  hackle: { n: 32, s0: 0.07, s1: 0.84, r: 0.2, color: C.hackle, loose: C.hackle },
  head: { n: 6, s0: 0.86, s1: 0.95, r: 0.11, color: C.thread, loose: C.threadLoose },
};

export const layerS = (layer: Layer, frac: number): number => LAYERS[layer].s0 + (LAYERS[layer].s1 - LAYERS[layer].s0) * frac;

const UP = new THREE.Vector3(0, 1, 0);
// How far each bench item reaches left and right of its home point, in hook units.
const ITEM_SPAN: Record<Item, [number, number]> = { marabou: [-1.44, 0], chenille: [-0.4, 0.4], hackle: [-0.6, 0.6], scissors: [-0.7, 0.5] };

export class Tying3D {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-3.2, 3.2, 1.8, -1.8, 0.1, 80);
  /** The part of the vise that turns: hook, jaws and everything tied on. */
  rotor = new THREE.Group();
  private mats = new THREE.Group();
  private tail = new THREE.Group();
  private plume = new THREE.Group();
  private segs: Record<Layer, THREE.Object3D[]> = { thread: [], lock: [], body: [], hackle: [], head: [] };
  private pops: { m: THREE.Object3D; t: number }[] = [];
  private strandLine: THREE.Line;
  private strandThick: THREE.Mesh;
  private bobbin: THREE.Mesh;
  private tag: THREE.Line;
  private items = new Map<Item, { obj: THREE.Object3D; home: THREE.Vector3 }>();
  private seed = 7;
  private U = { x: 0, y: 0 };
  private V = { x: 0, y: 0 };
  private fwd = new THREE.Vector3();

  constructor() {
    this.scene.background = new THREE.Color(C.backdrop);
    // Three-quarter view from the eye end, looking slightly down.
    const yaw = 0.6;
    const pitch = 0.14;
    const target = new THREE.Vector3(-1.15, -0.25, 0);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.camera.position.copy(target).addScaledVector(dir, 30);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    this.fwd.copy(dir).negate();

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-2, 6, 8);
    this.scene.add(key);

    // How one hook unit "up" and one unit "toward the viewer" look on screen. Used to
    // turn the mouse position into an angle around the shank.
    const o = this.toScreen(new THREE.Vector3(0, 0, 0));
    const u = this.toScreen(new THREE.Vector3(0, 1, 0));
    const v = this.toScreen(new THREE.Vector3(0, 0, 1));
    this.U = { x: u.x - o.x, y: u.y - o.y };
    this.V = { x: v.x - o.x, y: v.y - o.y };

    this.buildBench();
    this.rotor.add(this.mats, this.tail);
    this.scene.add(this.rotor, this.plume);

    this.strandLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: C.thread }));
    this.strandLine.frustumCulled = false;
    this.strandThick = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), this.mat(C.chenille));
    this.bobbin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), this.mat(C.steel));
    this.tag = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: C.thread }));
    this.tag.visible = false;
    this.rotor.add(this.tag);
    this.scene.add(this.strandLine, this.strandThick, this.bobbin);
    this.hideStrand();
    this.buildPlume(this.plume, 1.25);
    this.plume.visible = false;
  }

  private mat(color: number): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color, flatShading: true });
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private buildBench(): void {
    const s = this.scene;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(30, 0.5, 7), this.mat(C.bench));
    bench.position.set(0, -1.8, 2.7); // top at -1.55, back edge just behind the vise
    s.add(bench);
    // Vise: a fixed stem, and jaws that turn with the hook.
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.9, 8), this.mat(C.vise));
    stem.position.set(-2.42, -1.1, 0);
    s.add(stem);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.14, 10), this.mat(C.vise));
    base.position.set(-2.42, -1.5, 0);
    s.add(base);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.22), this.mat(C.steel));
    jaw.position.set(-2.22, -0.56, 0);
    jaw.rotation.z = 0.75;
    this.rotor.add(jaw);

    // Hook: straight shank, the bend curving down and forward to the point, an eye in front.
    const curve = new THREE.CurvePath<THREE.Vector3>();
    curve.add(new THREE.LineCurve3(new THREE.Vector3(shankX(1), 0, 0), new THREE.Vector3(SHANK_X0, 0, 0)));
    curve.add(new THREE.CubicBezierCurve3(new THREE.Vector3(SHANK_X0, 0, 0), new THREE.Vector3(SHANK_X0 - 0.7, 0, 0), new THREE.Vector3(SHANK_X0 - 0.7, -0.95, 0), new THREE.Vector3(SHANK_X0, -0.95, 0)));
    curve.add(new THREE.LineCurve3(new THREE.Vector3(SHANK_X0, -0.95, 0), new THREE.Vector3(SHANK_X0 + 0.55, -0.72, 0)));
    this.rotor.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.04, 6, false), this.mat(C.hook)));
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 12), this.mat(C.hook));
    eye.position.set(shankX(1) + 0.1, 0.02, 0);
    this.rotor.add(eye);

    // Materials laid out on the bench in front of the vise.
    const place = (name: Item, obj: THREE.Object3D, x: number) => {
      const home = new THREE.Vector3(x, -1.45, 1.0);
      obj.position.copy(home);
      s.add(obj);
      this.items.set(name, { obj, home });
    };
    const marabou = new THREE.Group();
    this.buildPlume(marabou, 0.45);
    marabou.rotation.z = -0.15;
    place('marabou', marabou, -2.3);
    const card = new THREE.Group();
    card.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.5), this.mat(0xe9e2cf)));
    for (let i = 0; i < 4; i++) {
      const loop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.56), this.mat(C.chenille));
      loop.position.set(-0.26 + i * 0.17, 0.02, 0);
      card.add(loop);
    }
    place('chenille', card, -0.9);
    const feather = new THREE.Group();
    const quill = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.03), this.mat(0xe9e2cf));
    feather.add(quill);
    const vane = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.04, 0.3), this.mat(C.hackle));
    vane.position.x = 0.1;
    feather.add(vane);
    feather.rotation.y = 0.5;
    place('hackle', feather, 0.5);
    const scissors = new THREE.Group();
    for (const sgn of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.08), this.mat(C.steel));
      blade.rotation.y = sgn * 0.22;
      scissors.add(blade);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 10), this.mat(C.brass));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-0.58, 0, sgn * 0.17);
      scissors.add(ring);
    }
    place('scissors', scissors, 2.3);
  }

  /** A marabou plume: a fan of soft cones pointing back from its butt at the origin. */
  private buildPlume(into: THREE.Group, lenShanks: number): void {
    const len = SHANK_LEN * lenShanks;
    for (let i = 0; i < 6; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06 + (i % 2) * 0.03, len * (0.86 + (i % 3) * 0.07), 5), this.mat(i % 2 ? C.marabou : C.marabouDark));
      const l = len * (0.86 + (i % 3) * 0.07);
      cone.rotation.z = -Math.PI / 2 + Math.PI + (i - 2.5) * 0.035; // tip toward -x
      cone.position.set(-l / 2, (i - 2.5) * 0.03 + 0.06, ((i % 3) - 1) * 0.04);
      into.add(cone);
    }
  }

  // ------------------------------------------------------------ projection

  toScreen(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  }

  /** Screen position of a point on the shank. */
  shankScreen(s: number): { x: number; y: number } {
    return this.toScreen(new THREE.Vector3(shankX(s), 0, 0));
  }

  /** Mouse position -> angle around the shank and distance from it, at shank position s. */
  polar(s: number, mx: number, my: number): { a: number; r: number } {
    const c = this.shankScreen(s);
    const dx = mx - c.x;
    const dy = my - c.y;
    const det = this.U.x * this.V.y - this.U.y * this.V.x;
    const up = (dx * this.V.y - dy * this.V.x) / det;
    const toward = (this.U.x * dy - this.U.y * dx) / det;
    return { a: Math.atan2(toward, up), r: Math.hypot(up, toward) };
  }

  /** A point on the circle of radius r around the shank at s. */
  orbitWorld(s: number, a: number, r: number): THREE.Vector3 {
    return new THREE.Vector3(shankX(s), Math.cos(a) * r, Math.sin(a) * r);
  }

  orbitScreen(s: number, a: number, r: number): { x: number; y: number } {
    return this.toScreen(this.orbitWorld(s, a, r));
  }

  /** Mouse position -> the point under it on the flat plane the hook lies in. */
  onHookPlane(mx: number, my: number): THREE.Vector3 {
    const o = new THREE.Vector3((mx / W) * 2 - 1, -((my / H) * 2 - 1), -1).unproject(this.camera);
    const t = -o.z / this.fwd.z;
    return o.addScaledVector(this.fwd, t);
  }

  itemScreen(name: Item): { x: number; y: number } {
    return this.toScreen(this.items.get(name)!.home);
  }

  /** The two ends of an item as it lies on the bench, on screen. */
  itemSpan(name: Item): { a: { x: number; y: number }; b: { x: number; y: number } } {
    const home = this.items.get(name)!.home;
    const [x0, x1] = ITEM_SPAN[name];
    return { a: this.toScreen(home.clone().add(new THREE.Vector3(x0, 0, 0))), b: this.toScreen(home.clone().add(new THREE.Vector3(x1, 0, 0))) };
  }

  /** How far (px) a screen point is from an item lying on the bench. */
  itemDistance(name: Item, x: number, y: number): number {
    const { a, b } = this.itemSpan(name);
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const u = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / l2));
    return Math.hypot(x - (a.x + (b.x - a.x) * u), y - (a.y + (b.y - a.y) * u));
  }

  // ------------------------------------------------------------ materials

  /**
   * Sets how much of a layer is laid (0..1). New segments take on `loose`; going
   * backward removes segments. `angle` is where the hand is, for the hackle fibres.
   * Returns how many segments were added.
   */
  setProgress(layer: Layer, frac: number, loose: boolean, angle = 0): number {
    const spec = LAYERS[layer];
    const list = this.segs[layer];
    const want = Math.max(0, Math.min(spec.n, Math.floor(frac * spec.n + 1e-6)));
    let added = 0;
    while (list.length < want) {
      list.push(layer === 'hackle' ? this.addFibres(list.length, loose, angle) : this.addSegment(layer, list.length, loose));
      added++;
    }
    while (list.length > want) {
      const m = list.pop()!;
      this.mats.remove(m);
    }
    return added;
  }

  private addSegment(layer: Layer, i: number, loose: boolean): THREE.Object3D {
    const spec = LAYERS[layer];
    const sA = spec.s0 + ((spec.s1 - spec.s0) * i) / spec.n;
    const sB = spec.s0 + ((spec.s1 - spec.s0) * (i + 1)) / spec.n;
    const len = Math.abs(shankX(sB) - shankX(sA)) * 1.04;
    let r = spec.r * (layer === 'body' ? 1 + (i % 2) * 0.08 : 1);
    if (layer === 'head') r = spec.r * (1 - i * 0.06);
    if (loose) r *= 1.15 + this.rnd() * 0.25;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, layer === 'body' ? 7 : 8), this.mat(loose ? spec.loose : spec.color));
    m.rotation.z = Math.PI / 2;
    m.position.set((shankX(sA) + shankX(sB)) / 2, 0, 0);
    if (loose) {
      m.rotation.y = (this.rnd() - 0.5) * 0.7;
      m.position.y += (this.rnd() - 0.5) * 0.08;
    }
    this.mats.add(m);
    this.pops.push({ m, t: 0 });
    return m;
  }

  private addFibres(i: number, loose: boolean, angle: number): THREE.Object3D {
    const spec = LAYERS.hackle;
    const x = shankX(spec.s0 + ((spec.s1 - spec.s0) * (i + 0.5)) / spec.n);
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < 4; k++) {
      const a = angle + (k - 1.5) * 0.3 + (loose ? (this.rnd() - 0.5) * 1.4 : 0);
      const len = loose ? 0.25 + this.rnd() * 0.55 : 0.5 + this.rnd() * 0.06;
      const lean = loose ? (this.rnd() - 0.5) * 0.5 : -0.14;
      pts.push(new THREE.Vector3(x, Math.cos(a) * 0.16, Math.sin(a) * 0.16), new THREE.Vector3(x + lean, Math.cos(a) * len, Math.sin(a) * len));
    }
    const m = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.hackle }));
    this.mats.add(m);
    return m;
  }

  /** The tied-in tail. ratio = tail length / shank length. */
  setTail(ratio: number | null): void {
    this.tail.clear();
    if (ratio === null) return;
    const g = new THREE.Group();
    this.buildPlume(g, Math.max(0.1, ratio));
    g.position.set(SHANK_X0 + 0.05, 0.02, 0);
    this.tail.add(g);
    this.pops.push({ m: g, t: 0 });
  }

  /** The loose plume being carried, butt end at `at`. null hides it. */
  setPlume(at: THREE.Vector3 | null): void {
    this.plume.visible = !!at;
    if (at) this.plume.position.copy(at);
  }

  // ------------------------------------------------------------ strand and tools

  /** The thread (or chenille, or feather) from the hook to the hand. */
  setStrand(kind: StrandKind, from: THREE.Vector3, to: THREE.Vector3, tension: Tension): void {
    const mid = from.clone().lerp(to, 0.5);
    if (tension === 'slack') mid.y -= 0.22;
    const pos = this.strandLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, mid.x, mid.y, mid.z);
    pos.setXYZ(2, to.x, to.y, to.z);
    pos.needsUpdate = true;
    const color = tension === 'danger' ? C.danger : kind === 'thread' ? (tension === 'slack' ? C.threadLoose : C.thread) : kind === 'chenille' ? C.chenille : C.hackle;
    (this.strandLine.material as THREE.LineBasicMaterial).color.setHex(color);
    this.strandLine.visible = true;

    const d = to.clone().sub(from);
    const len = d.length() || 0.001;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().divideScalar(len));
    const thick = kind === 'chenille' ? 0.07 : kind === 'hackle' ? 0.035 : 0;
    this.strandThick.visible = thick > 0;
    if (thick > 0) {
      this.strandThick.position.copy(from.clone().lerp(to, 0.5));
      this.strandThick.quaternion.copy(q);
      this.strandThick.scale.set(thick, len, thick);
      (this.strandThick.material as THREE.MeshLambertMaterial).color.setHex(tension === 'danger' ? C.danger : kind === 'chenille' ? C.chenille : C.hackle);
    }
    this.bobbin.visible = true;
    this.bobbin.position.copy(to).addScaledVector(d, 0.13 / len);
    this.bobbin.quaternion.copy(q);
    (this.bobbin.material as THREE.MeshLambertMaterial).color.setHex(kind === 'thread' ? C.steel : C.brass);
  }

  hideStrand(): void {
    this.strandLine.visible = false;
    this.strandThick.visible = false;
    this.bobbin.visible = false;
  }

  /** The short end of thread left on the head after the snip. */
  setTag(from: THREE.Vector3, to: THREE.Vector3): void {
    const pos = this.tag.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    this.tag.visible = true;
  }

  /** Bench items hop when it is their turn, and vanish once used. */
  setItem(name: Item, state: 'idle' | 'hop' | 'gone', time = 0): void {
    const it = this.items.get(name)!;
    it.obj.visible = state !== 'gone';
    it.obj.position.copy(it.home);
    if (state === 'hop') it.obj.position.y += Math.abs(Math.sin(time * 6)) * 0.22;
  }

  // ------------------------------------------------------------ housekeeping

  update(dt: number): void {
    for (const p of this.pops) {
      p.t += dt;
      const k = Math.min(1, p.t / 0.16);
      const s = 1 + 0.7 * (1 - k) * (1 - k);
      if (p.m instanceof THREE.Mesh) p.m.scale.set(s, 1, s);
      else p.m.scale.setScalar(s);
    }
    this.pops = this.pops.filter((p) => p.t < 0.16);
  }

  clear(): void {
    this.mats.clear();
    this.tail.clear();
    for (const k of Object.keys(this.segs) as Layer[]) this.segs[k] = [];
    this.pops = [];
    this.tag.visible = false;
    this.rotor.rotation.set(0, 0, 0);
    this.rotor.scale.setScalar(1);
    this.plume.visible = false;
    this.hideStrand();
    for (const name of this.items.keys()) this.setItem(name, 'idle');
  }
}
