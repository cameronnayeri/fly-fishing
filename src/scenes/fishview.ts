// The fish viewer (?scene=fishview): one fish at a time on a turntable, to look at the
// models and try skins on them. Drag to turn it, wheel to zoom, click the arrows (or A / D)
// for the next fish, the skin buttons (or 1, 2, 3) for its skins, 0 for the old model.

import * as THREE from 'three';
import { COLORS } from '../core/colors';
import { frame, panel, rect, text, textC, textR, type Ctx } from '../core/draw';
import { input } from '../core/input';
import { scenes, type Params, type Scene } from '../core/scenes';
import { H, W } from '../core/screen';
import { POND, POND_ORDER } from '../data/pond';
import { buildCreature } from '../lake/creature';
import { MODELS, skinPicture, type FishModel } from '../collection/fish-models';
import { SKINS } from '../collection/fish-skins';

interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  go: () => void;
}

/** Every fish: the refined ones first (they have skins), then the rest with their simple models. */
const ORDER = [...MODELS.map((m) => m.key), ...POND_ORDER.filter((k) => !MODELS.some((m) => m.key === k))];
const refined = (key: string) => MODELS.find((m) => m.key === key);

export class FishViewScene implements Scene {
  name = 'fishview';
  controls = ['Drag  turn the fish', 'Mouse wheel  closer / further', 'A / D or the arrows  next fish', '1 2 3  skins, 0  the old model', 'SPACE  spin on / off', 'ESC  back to the menu'];
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, W / H, 1, 2000);
  private stand = new THREE.Group(); // the turntable the fish sits on
  private fish = 0;
  private skin = 1; // 0 is the old model, 1 to 3 the skins
  private model: FishModel | null = null;
  private old: THREE.Group | null = null;
  private yaw = -0.6;
  private pitch = 0.15;
  private zoom = 1;
  private spin = true;
  private drag: { x: number; y: number } | null = null;
  private time = 0;
  private picture: HTMLCanvasElement | null = null;
  private buttons: Button[] = [];

  constructor() {
    this.scene.background = new THREE.Color('#1b2230');
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
    key.position.set(2, 3, 2.5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc8ff, 1.2);
    rim.position.set(-3, 1, -2);
    this.scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2a3444' }));
    floor.name = 'floor';
    this.scene.add(floor);
    this.scene.add(this.stand);
  }

  enter(params: Params): void {
    input.clear();
    const i = ORDER.indexOf(params.fish);
    if (i >= 0) this.fish = i;
    if (params.skin !== undefined) this.skin = Math.max(0, Math.min(3, Number(params.skin) || 0));
    this.rebuild();
  }

  /** Builds the fish on show with the skin picked. */
  private rebuild(): void {
    this.stand.clear();
    this.model = null;
    this.old = null;
    const key = ORDER[this.fish];
    const m = refined(key);
    const look = POND[key].look;
    if (this.skin === 0 || !m) {
      this.old = buildCreature(look).group;
      this.stand.add(this.old);
      this.picture = null;
    } else {
      const skin = SKINS[key][this.skin - 1];
      this.model = m.build(skin);
      this.stand.add(this.model.group);
      this.picture = skinPicture(skin);
    }
    // Sit it on the floor, sized so every fish fills the picture about the same.
    const floor = this.scene.getObjectByName('floor')!;
    floor.scale.setScalar(look.len * 0.9);
    floor.position.y = -look.girth * 1.15;
  }

  private next(d: number): void {
    this.fish = (this.fish + d + ORDER.length) % ORDER.length;
    this.rebuild();
  }

  private pick(s: number): void {
    this.skin = s;
    this.rebuild();
  }

  update(dt: number): void {
    this.time += dt;
    for (const p of input.drain()) {
      if (p.type === 'up' && p.key === 'Mouse0') this.drag = null;
      if (p.type !== 'down') continue;
      if (p.key === 'Mouse0') {
        const b = this.buttons.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h);
        if (b) b.go();
        else this.drag = { x: p.x, y: p.y };
      }
      if (p.key === 'KeyA' || p.key === 'ArrowLeft') this.next(-1);
      if (p.key === 'KeyD' || p.key === 'ArrowRight') this.next(1);
      if (/^Digit[0-3]$/.test(p.key)) this.pick(Number(p.key.slice(5)));
      if (p.key === 'ArrowUp') this.pick((this.skin + 3) % 4);
      if (p.key === 'ArrowDown') this.pick((this.skin + 1) % 4);
      if (p.key === 'Space') this.spin = !this.spin;
      if (p.key === 'Escape') scenes.goto('menu');
    }
    if (this.drag && input.isDown('Mouse0')) {
      this.yaw += (input.x - this.drag.x) * 0.02;
      this.pitch = Math.max(-0.6, Math.min(1.2, this.pitch + (input.y - this.drag.y) * 0.012));
      this.drag = { x: input.x, y: input.y };
    } else if (this.spin) this.yaw += dt * 0.5;
    const wheel = input.drainWheel();
    if (wheel) this.zoom = Math.max(0.4, Math.min(2.5, this.zoom * Math.pow(1.12, wheel / 100)));

    this.model?.animate(this.time);
    this.stand.rotation.y = this.yaw;
    const look = POND[ORDER[this.fish]].look;
    const d = look.len * 2.4 * this.zoom;
    this.camera.position.set(0, Math.sin(this.pitch) * d, Math.cos(this.pitch) * d);
    this.camera.lookAt(0, look.girth * 0.1, 0);
  }

  view(): { scene: THREE.Scene; camera: THREE.Camera } {
    return { scene: this.scene, camera: this.camera };
  }

  draw(c: Ctx): void {
    const key = ORDER[this.fish];
    const sp = POND[key];
    const skins = SKINS[key] ?? [];
    this.buttons = [];
    const button = (x: number, y: number, w: number, h: number, label: string, on: boolean, go: () => void): void => {
      panel(c, x, y, w, h, on ? '#3d4250' : COLORS.panel);
      if (on) frame(c, x, y, w, h, COLORS.accent);
      textC(c, label, x + w / 2, y + Math.floor((h - 7) / 2), on ? COLORS.accent : COLORS.text);
      this.buttons.push({ x, y, w, h, label, go });
    };

    text(c, 'FISH MODELS', 8, 8, COLORS.dim);
    text(c, sp.name.toUpperCase(), 8, 20, COLORS.accent);
    text(c, `${sp.kind}  ${sp.cm[0]}-${sp.cm[1]} cm`, 8, 30, COLORS.dim);
    text(c, sp.blurb, 8, 40, COLORS.text);
    textR(c, `${this.fish + 1} / ${ORDER.length}`, W - 8, 8, COLORS.dim);

    // next and previous fish
    button(6, H / 2 - 12, 18, 24, '<', false, () => this.next(-1));
    button(W - 24, H / 2 - 12, 18, 24, '>', false, () => this.next(1));

    // the skins
    const bw = 104;
    const x0 = Math.round(W / 2 - (bw * 4 + 6 * 3) / 2);
    button(x0, H - 46, bw, 16, '0  OLD MODEL', this.skin === 0 || !skins.length, () => this.pick(0));
    skins.forEach((s, i) => button(x0 + (bw + 6) * (i + 1), H - 46, bw, 16, `${i + 1}  ${s.name.toUpperCase()}`, this.skin === i + 1, () => this.pick(i + 1)));
    const note = !skins.length ? 'no skins yet: the simple model the game uses now' : this.skin === 0 ? 'the solid-colour model the game uses now, to compare' : skins[this.skin - 1].note;
    textC(c, note, W / 2, H - 26, COLORS.text);
    textC(c, 'drag to turn   wheel to zoom   A / D next fish   1 2 3 skins   SPACE spin', W / 2, H - 12, COLORS.dim);

    // the skin's picture, flat, as it is painted
    if (this.picture) {
      const s = 2;
      const px = W - 8 - this.picture.width * s;
      const py = 22;
      rect(c, px - 2, py - 2, this.picture.width * s + 4, this.picture.height * s + 4, COLORS.panelEdge);
      c.imageSmoothingEnabled = false;
      c.drawImage(this.picture, px, py, this.picture.width * s, this.picture.height * s);
      textR(c, 'the skin, flat (tail left, nose right)', W - 8, py + this.picture.height * s + 6, COLORS.dim);
    }
  }

  /** What the tests read. */
  debug(): { fish: string; skin: number; skinName: string } {
    const key = ORDER[this.fish];
    const sk = SKINS[key];
    return { fish: key, skin: this.skin, skinName: this.skin && sk ? sk[this.skin - 1].name : 'old model' };
  }
}
