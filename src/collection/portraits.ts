// Pictures of every fish for the fish book, made from their 3D models: each one is drawn
// once, small, from the side and a little above, and kept. Fish you have not caught yet
// are shown as a dark shape. These will be replaced when the fish get their real art.

import * as THREE from 'three';
import { POND, POND_ORDER } from '../data/pond';
import { buildCreature } from '../lake/creature';
import { SKINS } from './fish-skins';
import { MODELS } from './fish-models';

export const PORTRAIT_W = 96;
export const PORTRAIT_H = 64;

let pictures: Map<string, { full: HTMLCanvasElement; shape: HTMLCanvasElement }> | null = null;

function makeAll(): Map<string, { full: HTMLCanvasElement; shape: HTMLCanvasElement }> {
  const out = new Map<string, { full: HTMLCanvasElement; shape: HTMLCanvasElement }>();
  // A small renderer of its own, used once and thrown away.
  const r = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(PORTRAIT_W, PORTRAIT_H, false);
  r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.3));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2);
  sun.position.set(1, 2, 2);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, PORTRAIT_W / PORTRAIT_H, 1, 4000);
  for (const key of POND_ORDER) {
    const sp = POND[key];
    const refined = MODELS.find((m) => m.key === key);
    let group: THREE.Group;
    if (refined) {
      const m = refined.build(SKINS[key][0]);
      m.animate(0.3);
      group = m.group;
    } else {
      const c = buildCreature(sp.look);
      c.reveal(1);
      group = c.group;
    }
    group.rotation.y = -0.45; // three quarters, nose to the right
    scene.add(group);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    const fit = Math.max(size.x / (PORTRAIT_W / PORTRAIT_H), size.y) * 0.62 / Math.tan((cam.fov * Math.PI) / 360);
    cam.position.set(mid.x, mid.y + fit * 0.18, mid.z + fit);
    cam.lookAt(mid);
    r.render(scene, cam);
    const full = document.createElement('canvas');
    full.width = PORTRAIT_W;
    full.height = PORTRAIT_H;
    full.getContext('2d')!.drawImage(r.domElement, 0, 0);
    const shape = document.createElement('canvas');
    shape.width = PORTRAIT_W;
    shape.height = PORTRAIT_H;
    const sc = shape.getContext('2d')!;
    sc.drawImage(full, 0, 0);
    sc.globalCompositeOperation = 'source-in';
    sc.fillStyle = '#10141c';
    sc.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);
    out.set(key, { full, shape });
    scene.remove(group);
  }
  r.dispose();
  r.forceContextLoss();
  return out;
}

/** The picture of a fish: in colour, or as a dark shape if `caught` is false. */
export function portrait(key: string, caught: boolean): HTMLCanvasElement | null {
  pictures ??= makeAll();
  const p = pictures.get(key);
  return p ? (caught ? p.full : p.shape) : null;
}
