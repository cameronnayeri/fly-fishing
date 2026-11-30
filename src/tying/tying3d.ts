// The tying bench in three.js, graybox. This is only the VIEW of the fly model
// (tying/model.ts): it draws whatever strands and bundles the model holds, wherever the
// model says they are. Flat shapes only.
//
// The hook lies along X. Everything tied to it lives in `rotor`, which turns with the
// vise. The camera can be orbited. Sizes are hook units: the shank is 3.2 units long.

import * as THREE from 'three';
import { H, W } from '../core/screen';
import { HOOK, sToX, STRANDS, type FlyModel, type Strand, type StrandKind } from './model';

const C = {
  backdrop: 0xcbc5b4,
  bench: 0x6b5540,
  vise: 0x70757c,
  hook: 0x3a3d42,
  steel: 0x9aa1a8,
  brass: 0xb8923a,
  card: 0xe9e2cf,
  danger: 0xc0392b,
};

export type Item = 'bobbin' | 'marabou' | 'chenille' | 'hackle' | 'wire' | 'scissors';
export type Tension = 'slack' | 'ok' | 'danger';

// Where each bench item sits (x along the bench) and how far it reaches either side.
const BENCH: Record<Item, { x: number; span: [number, number] }> = {
  bobbin: { x: -3.5, span: [-0.25, 0.25] },
  marabou: { x: -2.0, span: [-0.96, 0] },
  chenille: { x: -0.9, span: [-0.4, 0.4] },
  hackle: { x: 0.25, span: [-0.6, 0.6] },
  wire: { x: 1.3, span: [-0.3, 0.3] },
  scissors: { x: 2.35, span: [-0.7, 0.5] },
};
export const ITEMS = Object.keys(BENCH) as Item[];

const UP = new THREE.Vector3(0, 1, 0);
const BALL = new THREE.IcosahedronGeometry(1, 0);
const PLUME_LEN = 4; // marabou plume length in hook units (1.25 shanks)
export const MARABOU_LEN = PLUME_LEN;

interface StrandView {
  ver: number;
  mesh: THREE.InstancedMesh;
  cap: number;
  fibres: THREE.LineSegments | null;
  line: THREE.Line;
  thick: THREE.Mesh;
  tool: THREE.Mesh;
}

interface BundleView {
  ver: number;
  group: THREE.Group;
}

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export class Tying3D {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-3.2, 3.2, 1.8, -1.8, 0.1, 120);
  /** The part of the vise that turns: hook, jaws and everything tied on. */
  rotor = new THREE.Group();
  yaw = 0.6;
  pitch = 0.14;
  private target = new THREE.Vector3(-1.15, -0.25, 0);
  private fwd = new THREE.Vector3();
  private U = { x: 0, y: 0 }; // one unit up, on screen
  private V = { x: 0, y: 0 }; // one unit toward the viewer's side, on screen
  private strandViews = new Map<number, StrandView>();
  private bundleViews = new Map<number, BundleView>();
  private items = new Map<Item, { obj: THREE.Object3D; home: THREE.Vector3; tint: THREE.MeshLambertMaterial[] }>();
  private carryBundle = new THREE.Group();
  private carryColor = '';
  private carryDir = 0;
  private carryLine: THREE.Line;
  private carryThick: THREE.Mesh;
  private carryTool: THREE.Mesh;

  constructor() {
    this.scene.background = new THREE.Color(C.backdrop);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-2, 6, 8);
    this.scene.add(key);
    this.buildBench();
    this.scene.add(this.rotor, this.carryBundle);
    this.carryBundle.visible = false;
    this.carryLine = this.makeLine();
    this.carryThick = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), this.mat(0xffffff));
    this.carryTool = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), this.mat(C.steel));
    this.scene.add(this.carryLine, this.carryThick, this.carryTool);
    this.hideCarry();
    this.setView(this.yaw, this.pitch);
  }

  private mat(color: number | string): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color, flatShading: true });
  }

  private makeLine(): THREE.Line {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x1c1c1c }));
    l.frustumCulled = false;
    return l;
  }

  /** Points the camera. yaw swings it around the fly, pitch lifts it. */
  setView(yaw: number, pitch: number): void {
    this.yaw = Math.max(0.3, Math.min(1.25, yaw));
    this.pitch = Math.max(-0.05, Math.min(0.75, pitch));
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    this.camera.position.copy(this.target).addScaledVector(dir, 40);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    this.fwd.copy(dir).negate();
    // How one hook unit "up" and one unit "toward the viewer's side" look on screen.
    // These turn a mouse position into an angle around the shank.
    const o = this.toScreen(new THREE.Vector3(0, 0, 0));
    const u = this.toScreen(new THREE.Vector3(0, 1, 0));
    const v = this.toScreen(new THREE.Vector3(0, 0, 1));
    this.U = { x: u.x - o.x, y: u.y - o.y };
    this.V = { x: v.x - o.x, y: v.y - o.y };
  }

  private buildBench(): void {
    const s = this.scene;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(40, 0.5, 9), this.mat(C.bench));
    bench.position.set(0, -1.8, 3.4); // top at -1.55
    s.add(bench);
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
    const x0 = HOOK.x0;
    const curve = new THREE.CurvePath<THREE.Vector3>();
    curve.add(new THREE.LineCurve3(new THREE.Vector3(sToX(1), 0, 0), new THREE.Vector3(x0, 0, 0)));
    curve.add(new THREE.CubicBezierCurve3(new THREE.Vector3(x0, 0, 0), new THREE.Vector3(x0 - 0.7, 0, 0), new THREE.Vector3(x0 - 0.7, -0.95, 0), new THREE.Vector3(x0, -0.95, 0)));
    curve.add(new THREE.LineCurve3(new THREE.Vector3(x0, -0.95, 0), new THREE.Vector3(x0 + 0.55, -0.72, 0)));
    this.rotor.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, HOOK.r, 6, false), this.mat(C.hook)));
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 12), this.mat(C.hook));
    eye.position.set(sToX(1) + 0.1, 0.02, 0);
    this.rotor.add(eye);

    // Tools and materials laid out along the front of the bench.
    const place = (name: Item, obj: THREE.Object3D, tint: THREE.MeshLambertMaterial[]) => {
      const home = new THREE.Vector3(BENCH[name].x, -1.45, 1.0);
      obj.position.copy(home);
      s.add(obj);
      this.items.set(name, { obj, home, tint });
    };
    {
      const g = new THREE.Group();
      const m = this.mat(0x1c1c1c);
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 10), m);
      spool.rotation.x = Math.PI / 2;
      g.add(spool);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), this.mat(C.steel));
      tube.rotation.z = Math.PI / 2;
      tube.position.x = 0.3;
      g.add(tube);
      g.position.y = 0.1;
      const wrap = new THREE.Group();
      wrap.add(g);
      place('bobbin', wrap, [m]);
    }
    {
      const g = new THREE.Group();
      const tint = this.buildPlume(g, 0.96, '#5d6b2a', -1);
      g.rotation.z = -0.12;
      place('marabou', g, tint);
    }
    {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.5), this.mat(C.card)));
      const m = this.mat(0x7c8f3a);
      for (let i = 0; i < 4; i++) {
        const loop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.56), m);
        loop.position.set(-0.26 + i * 0.17, 0.02, 0);
        g.add(loop);
      }
      place('chenille', g, [m]);
    }
    {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.03), this.mat(C.card)));
      const m = this.mat(0x8a4a22);
      const vane = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.04, 0.3), m);
      vane.position.x = 0.1;
      g.add(vane);
      g.rotation.y = 0.5;
      place('hackle', g, [m]);
    }
    {
      const g = new THREE.Group();
      const m = this.mat(C.brass);
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 10), m);
      g.add(spool);
      for (const y of [-0.1, 0.1]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 10), this.mat(C.card));
        rim.position.y = y;
        g.add(rim);
      }
      g.position.y = 0.05;
      const wrap = new THREE.Group();
      wrap.add(g);
      place('wire', wrap, []);
    }
    {
      const g = new THREE.Group();
      for (const sgn of [-1, 1]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.08), this.mat(C.steel));
        blade.rotation.y = sgn * 0.22;
        g.add(blade);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 10), this.mat(C.brass));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(-0.58, 0, sgn * 0.17);
        g.add(ring);
      }
      place('scissors', g, []);
    }
  }

  /** A marabou plume: a fan of soft cones from its held end at the origin. Returns its materials. */
  private buildPlume(into: THREE.Group, len: number, color: string, dir: number): THREE.MeshLambertMaterial[] {
    const a = this.mat(color);
    const b = this.mat(new THREE.Color(color).multiplyScalar(0.8).getHex());
    for (let i = 0; i < 6; i++) {
      const l = len * (0.86 + (i % 3) * 0.07);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06 + (i % 2) * 0.03, l, 5), i % 2 ? a : b);
      cone.rotation.z = (dir < 0 ? Math.PI / 2 : -Math.PI / 2) + (i - 2.5) * 0.035; // tip along dir
      cone.position.set((dir * l) / 2, (i - 2.5) * 0.03, ((i % 3) - 1) * 0.04);
      into.add(cone);
    }
    return [a, b];
  }

  // ------------------------------------------------------------ projection

  toScreen(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  }

  shankScreen(s: number): { x: number; y: number } {
    return this.toScreen(new THREE.Vector3(sToX(s), 0, 0));
  }

  /** The point on the shank nearest a screen position, and how far away (px) it is. */
  shankHit(mx: number, my: number): { s: number; dist: number } {
    const a = this.shankScreen(0);
    const b = this.shankScreen(1);
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const s = ((mx - a.x) * (b.x - a.x) + (my - a.y) * (b.y - a.y)) / l2;
    const sc = Math.max(-0.02, Math.min(1.03, s));
    return { s, dist: Math.hypot(mx - (a.x + (b.x - a.x) * sc), my - (a.y + (b.y - a.y) * sc)) };
  }

  /**
   * Mouse position read as "how far along the shank, and how far above it", ignoring
   * depth. At the very top and bottom of a circle around the hook this is exact, which
   * is how the bench finds the middle of the player's circles.
   */
  flat(mx: number, my: number): { s: number; up: number } {
    const c0 = this.shankScreen(0);
    const c1 = this.shankScreen(1);
    const sx = c1.x - c0.x;
    const sy = c1.y - c0.y;
    const dx = mx - c0.x;
    const dy = my - c0.y;
    const det = sx * this.U.y - sy * this.U.x;
    return { s: (dx * this.U.y - dy * this.U.x) / det, up: (sx * dy - sy * dx) / det };
  }

  /** Mouse position -> angle around the shank (world, 0 = straight up) and distance from it, at shank position s. */
  polar(s: number, mx: number, my: number): { a: number; r: number } {
    const c = this.shankScreen(s);
    const dx = mx - c.x;
    const dy = my - c.y;
    const det = this.U.x * this.V.y - this.U.y * this.V.x;
    const up = (dx * this.V.y - dy * this.V.x) / det;
    const side = (this.U.x * dy - this.U.y * dx) / det;
    return { a: Math.atan2(side, up), r: Math.hypot(up, side) };
  }

  orbitWorld(s: number, a: number, r: number): THREE.Vector3 {
    return new THREE.Vector3(sToX(s), Math.cos(a) * r, Math.sin(a) * r);
  }

  orbitScreen(s: number, a: number, r: number): { x: number; y: number } {
    return this.toScreen(this.orbitWorld(s, a, r));
  }

  /** Mouse position -> the point under it on the flat plane the hook lies in. */
  onHookPlane(mx: number, my: number): THREE.Vector3 {
    const o = new THREE.Vector3((mx / W) * 2 - 1, -((my / H) * 2 - 1), -1).unproject(this.camera);
    return o.addScaledVector(this.fwd, -o.z / this.fwd.z);
  }

  /** A point given in the hook's own frame -> world (the vise may be turned). */
  rotorToWorld(x: number, th: number, r: number): THREE.Vector3 {
    const a = th + this.rotor.rotation.x;
    return new THREE.Vector3(x, Math.cos(a) * r, Math.sin(a) * r);
  }

  /** World -> the hook's own frame. */
  worldToRotor(v: THREE.Vector3): { x: number; y: number; z: number } {
    const c = Math.cos(-this.rotor.rotation.x);
    const s = Math.sin(-this.rotor.rotation.x);
    return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
  }

  // ------------------------------------------------------------ bench items

  itemSpan(name: Item): { a: { x: number; y: number }; b: { x: number; y: number } } {
    const home = this.items.get(name)!.home;
    const [x0, x1] = BENCH[name].span;
    return { a: this.toScreen(home.clone().add(new THREE.Vector3(x0, 0.1, 0))), b: this.toScreen(home.clone().add(new THREE.Vector3(x1, 0.1, 0))) };
  }

  itemDistance(name: Item, x: number, y: number): number {
    const { a, b } = this.itemSpan(name);
    return segDist(x, y, a, b).d;
  }

  setItem(name: Item, visible: boolean, hop = 0, color?: string): void {
    const it = this.items.get(name)!;
    it.obj.visible = visible;
    it.obj.position.copy(it.home);
    it.obj.position.y += hop;
    if (color) it.tint.forEach((m, i) => m.color.set(color).multiplyScalar(i ? 0.8 : 1));
  }

  // ------------------------------------------------------------ the fly

  /** Makes the picture match the model. Cheap when nothing changed. */
  sync(model: FlyModel): void {
    for (const s of model.strands) {
      let v = this.strandViews.get(s.id);
      if (!v) {
        v = this.makeStrandView(s, 256);
        this.strandViews.set(s.id, v);
      }
      if (v.ver !== s.ver) this.fillStrand(s, v);
    }
    for (const [id, v] of this.strandViews) {
      if (!model.strands.some((s) => s.id === id)) {
        this.rotor.remove(v.mesh);
        if (v.fibres) this.rotor.remove(v.fibres);
        this.scene.remove(v.line, v.thick, v.tool);
        this.strandViews.delete(id);
      }
    }
    for (const b of model.bundles) {
      let v = this.bundleViews.get(b.id);
      if (!v || v.ver !== b.ver) {
        if (v) this.rotor.remove(v.group);
        const group = new THREE.Group();
        const inner = new THREE.Group();
        this.buildPlume(inner, Math.abs(b.xTip - b.xHand), b.color, Math.sign(b.xTip - b.xHand));
        inner.position.set(b.xHand, 0, 0);
        group.add(inner);
        group.rotation.x = b.th;
        this.rotor.add(group);
        v = { ver: b.ver, group };
        this.bundleViews.set(b.id, v);
      }
      v.group.children[0].position.y = b.r;
    }
    for (const [id, v] of this.bundleViews) {
      if (!model.bundles.some((b) => b.id === id)) {
        this.rotor.remove(v.group);
        this.bundleViews.delete(id);
      }
    }
  }

  private makeStrandView(s: Strand, cap: number): StrandView {
    const mesh = new THREE.InstancedMesh(BALL, this.mat(0xffffff), cap);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.rotor.add(mesh);
    let fibres: THREE.LineSegments | null = null;
    if (s.kind === 'hackle') {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 12), 3));
      fibres = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: s.color }));
      fibres.frustumCulled = false;
      this.rotor.add(fibres);
    }
    const line = this.makeLine();
    const thick = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), this.mat(s.color));
    const tool =
      s.kind === 'thread'
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), this.mat(C.steel))
        : new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.1), this.mat(C.brass));
    line.visible = thick.visible = tool.visible = false;
    this.scene.add(line, thick, tool);
    return { ver: -1, mesh, cap, fibres, line, thick, tool };
  }

  private fillStrand(s: Strand, v: StrandView): void {
    const n = s.path.length;
    if (n > v.cap) {
      // Out of room: swap in a bigger one.
      this.rotor.remove(v.mesh);
      if (v.fibres) this.rotor.remove(v.fibres);
      this.scene.remove(v.line, v.thick, v.tool);
      const bigger = this.makeStrandView(s, Math.max(n + 64, v.cap * 2));
      Object.assign(v, bigger);
    }
    const m = new THREE.Matrix4();
    const tightCol = new THREE.Color(s.color);
    const looseCol = new THREE.Color(s.color).lerp(new THREE.Color(0x9a958a), 0.55);
    const fpos = v.fibres ? (v.fibres.geometry.getAttribute('position') as THREE.BufferAttribute) : null;
    for (let i = 0; i < n; i++) {
      const p = s.path[i];
      const y = Math.cos(p.th) * p.r;
      const z = Math.sin(p.th) * p.r;
      // Beads squashed along the shank: wide, not tall. Chenille gets a little fuzz.
      const k = s.radius * (s.kind === 'chenille' ? 1.0 + hash(p.seq) * 0.5 : 1.15);
      m.makeScale(Math.max(s.half * 0.9, k), k, k);
      m.setPosition(p.x, y, z);
      v.mesh.setMatrixAt(i, m);
      v.mesh.setColorAt(i, p.tight ? tightCol : looseCol);
      if (fpos) {
        // Two fibres sprout from every bit of wound stem, leaning back a little.
        for (let f = 0; f < 2; f++) {
          const a = p.th + (hash(p.seq * 2 + f) - 0.5) * 0.9;
          const len = 0.42 + hash(p.seq * 3 + f) * 0.16;
          const o = (i * 2 + f) * 2;
          fpos.setXYZ(o, p.x, y, z);
          fpos.setXYZ(o + 1, p.x - 0.14, Math.cos(a) * (p.r + len), Math.sin(a) * (p.r + len));
        }
      }
    }
    v.mesh.count = n;
    v.mesh.instanceMatrix.needsUpdate = true;
    if (v.mesh.instanceColor) v.mesh.instanceColor.needsUpdate = true;
    if (fpos && v.fibres) {
      fpos.needsUpdate = true;
      v.fibres.geometry.setDrawRange(0, n * 4);
    }
    v.ver = s.ver;
  }

  /** The free span of a strand: from where it leaves the hook to the hand (or the hanging bobbin). */
  setFree(s: Strand, from: THREE.Vector3, to: THREE.Vector3, tension: Tension): void {
    const v = this.strandViews.get(s.id);
    if (!v) return;
    this.span(v.line, v.thick, v.tool, s.kind, s.color, from, to, tension);
  }

  hideFree(s: Strand): void {
    const v = this.strandViews.get(s.id);
    if (v) v.line.visible = v.thick.visible = v.tool.visible = false;
  }

  private span(line: THREE.Line, thick: THREE.Mesh, tool: THREE.Mesh, kind: StrandKind, color: string, from: THREE.Vector3, to: THREE.Vector3, tension: Tension): void {
    const mid = from.clone().lerp(to, 0.5);
    if (tension === 'slack') mid.y -= 0.2;
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, mid.x, mid.y, mid.z);
    pos.setXYZ(2, to.x, to.y, to.z);
    pos.needsUpdate = true;
    (line.material as THREE.LineBasicMaterial).color.set(tension === 'danger' ? C.danger : color);
    line.visible = true;
    const d = to.clone().sub(from);
    const len = d.length() || 0.001;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().divideScalar(len));
    const r = kind === 'chenille' ? STRANDS.chenille.radius * 0.8 : kind === 'hackle' ? 0.035 : 0;
    thick.visible = r > 0;
    if (r > 0) {
      thick.position.copy(from.clone().lerp(to, 0.5));
      thick.quaternion.copy(q);
      thick.scale.set(r, len, r);
      (thick.material as THREE.MeshLambertMaterial).color.set(color);
    }
    tool.visible = true;
    tool.position.copy(to).addScaledVector(d, 0.13 / len);
    tool.quaternion.copy(q);
  }

  // ------------------------------------------------------------ things in the hand

  /** A plume being carried, held end at `at`, pointing along dir (-1 back, +1 forward). */
  showCarryBundle(at: THREE.Vector3, dir: number, color: string): void {
    if (this.carryColor !== color || this.carryDir !== dir) {
      this.carryBundle.clear();
      this.buildPlume(this.carryBundle, PLUME_LEN, color, dir);
      this.carryColor = color;
      this.carryDir = dir;
    }
    this.carryBundle.visible = true;
    this.carryBundle.position.copy(at);
  }

  /** A strand (or the bobbin) being carried to the hook: it dangles from the hand. */
  showCarryStrand(at: THREE.Vector3, kind: StrandKind, color: string): void {
    const end = at.clone().add(new THREE.Vector3(0, kind === 'thread' ? -0.5 : -1.1, 0));
    if (kind === 'thread') this.span(this.carryLine, this.carryThick, this.carryTool, kind, color, end, at, 'ok');
    else this.span(this.carryLine, this.carryThick, this.carryTool, kind, color, at, end, 'ok');
  }

  hideCarry(): void {
    this.carryBundle.visible = false;
    this.carryLine.visible = this.carryThick.visible = this.carryTool.visible = false;
  }

  clear(): void {
    for (const v of this.strandViews.values()) {
      this.rotor.remove(v.mesh);
      if (v.fibres) this.rotor.remove(v.fibres);
      this.scene.remove(v.line, v.thick, v.tool);
    }
    for (const v of this.bundleViews.values()) this.rotor.remove(v.group);
    this.strandViews.clear();
    this.bundleViews.clear();
    this.rotor.rotation.set(0, 0, 0);
    this.hideCarry();
  }
}

/** Distance from a point to a segment, and how far along the segment the nearest point is. */
export function segDist(x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }): { d: number; u: number } {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
  const u = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / l2));
  return { d: Math.hypot(x - (a.x + (b.x - a.x) * u), y - (a.y + (b.y - a.y) * u)), u };
}
