// Builds a fish or a monster out of solid-color shapes. No textures. The creature faces
// +x, sits with its middle at the origin, and has a `tail` that can be wagged.

import * as THREE from 'three';
import type { Look } from '../data/pond';

export interface Creature {
  group: THREE.Group;
  tail: THREE.Group;
  /** 0 = a dark shape, 1 = full color. The fight brings it up as the fish is won. */
  reveal(k: number): void;
}

const DARK = new THREE.Color('#1d3a4a');

export function buildCreature(look: Look): Creature {
  const group = new THREE.Group();
  const tinted: { m: THREE.MeshLambertMaterial; base: THREE.Color }[] = [];
  const mat = (color: string): THREE.MeshLambertMaterial => {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: true });
    tinted.push({ m, base: new THREE.Color(color) });
    return m;
  };
  const L = look.len;
  const G = look.girth;
  const body = mat(look.body);
  const belly = mat(look.belly);
  const fin = mat(look.fin);
  const white = mat('#f4efe0');
  const black = mat('#15161a');
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const ball = (rx: number, ry: number, rz: number): THREE.BufferGeometry => new THREE.SphereGeometry(1, 8, 6).scale(rx, ry, rz);
  /** A cone lying along x, tip toward +x (or -x when flipped). */
  const spike = (r: number, h: number, flip = false): THREE.BufferGeometry => new THREE.ConeGeometry(r, h, 5).rotateZ(flip ? Math.PI / 2 : -Math.PI / 2);

  add(ball(L * 0.4, G, G * 0.78), body, 0, 0, 0);
  add(ball(L * 0.36, G * 0.8, G * 0.7), belly, L * 0.02, -G * 0.32, 0);

  // Tail: a flat fan on a pivot so it can wag.
  const tail = new THREE.Group();
  tail.position.set(-L * 0.3, 0, 0);
  group.add(tail);
  // Thicker than a real tail fin, so it still reads from straight overhead.
  add(new THREE.ConeGeometry(G * 0.95, L * 0.3, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.5), fin, -L * 0.13, 0, 0, tail);
  add(new THREE.ConeGeometry(G * 0.8, L * 0.26, 4).rotateZ(-Math.PI / 2).scale(1, 0.3, 1), fin, -L * 0.12, G * 0.1, 0, tail);

  // Fins: one on the back, one on each side.
  add(new THREE.ConeGeometry(G * 0.5, G * 0.9, 4).scale(1.6, 1, 0.2), fin, -L * 0.02, G * 1.05, 0);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(G * 0.9, G * 0.12, G * 0.7), fin, L * 0.1, -G * 0.25, s * G * 0.85).rotation.y = s * 0.5;

  const extras = look.extras ?? [];
  if (extras.includes('snout')) add(spike(G * 0.55, L * 0.22), body, L * 0.45, -G * 0.05, 0);

  // Eyes.
  const eye = (x: number, y: number, z: number, r: number): void => {
    add(ball(r, r, r), white, x, y, z);
    add(ball(r * 0.5, r * 0.5, r * 0.5), black, x + r * 0.45, y + r * 0.1, z + Math.sign(z) * r * 0.45);
  };
  const er = Math.max(1.2, G * 0.24);
  if (look.eyes === 'stalk') {
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(er * 0.3, er * 0.4, G * 0.9, 5), body, L * 0.2, G * 1.1, s * G * 0.45);
      eye(L * 0.2, G * 1.6, s * G * 0.45, er * 1.3);
    }
  } else if (look.eyes === 'one') {
    add(ball(er * 1.8, er * 1.8, er * 1.8), white, L * 0.3, G * 0.5, 0);
    add(ball(er * 0.9, er * 0.9, er * 0.9), black, L * 0.3 + er * 1.2, G * 0.6, 0);
  } else if (look.eyes !== 'none') {
    for (const s of [-1, 1]) eye(L * 0.27, G * 0.3, s * G * 0.62, er);
  }

  if (extras.includes('tusks')) for (const s of [-1, 1]) add(spike(G * 0.16, G * 1.1), white, L * 0.4, -G * 0.35, s * G * 0.35).rotation.z = 0.6;
  if (extras.includes('horn')) add(spike(G * 0.2, G * 1.2), white, L * 0.36, G * 0.7, 0).rotation.z = 0.9;
  if (extras.includes('spikes')) for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(G * 0.2, G * 0.7, 4), fin, L * (0.22 - i * 0.11), G * (0.95 - Math.abs(i - 1.5) * 0.06), 0);
  if (extras.includes('whiskers')) for (const s of [-1, 1]) add(new THREE.BoxGeometry(G * 0.9, G * 0.08, G * 0.08), black, L * 0.42, -G * 0.45, s * G * 0.4).rotation.y = s * 0.7;
  if (extras.includes('legs')) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.BoxGeometry(G * 0.35, G * 0.7, G * 0.35), fin, sx * L * 0.18, -G * 0.95, sz * G * 0.6);
  }
  if (extras.includes('lantern')) {
    add(new THREE.CylinderGeometry(G * 0.06, G * 0.06, G * 1.6, 4), black, L * 0.28, G * 1.5, 0).rotation.z = -0.5;
    // The light is never darkened: it is the first thing you see of this one.
    add(ball(G * 0.28, G * 0.28, G * 0.28), new THREE.MeshBasicMaterial({ color: '#ffe36a' }), L * 0.42, G * 2.15, 0);
  }

  // Wide flat side fins, like a ray's.
  if (extras.includes('wings')) for (const s of [-1, 1]) add(new THREE.ConeGeometry(G * 1.6, L * 0.55, 3).rotateX(Math.PI / 2).scale(1, 0.12, 1), fin, -L * 0.02, 0, s * G * 1.4);
  // Long flowing fins: a trailing veil tail and a tall sail on the back.
  if (extras.includes('veil')) {
    add(new THREE.ConeGeometry(G * 1.5, L * 0.55, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.15), fin, -L * 0.32, 0, 0, tail);
    add(new THREE.ConeGeometry(G * 0.9, G * 2.2, 4).scale(2.2, 1, 0.12), fin, -L * 0.08, G * 1.5, 0);
  }
  // A lily pad growing on its back, with a flower.
  if (extras.includes('pad')) {
    add(new THREE.CylinderGeometry(G * 1.3, G * 1.3, G * 0.12, 12), mat('#4f9a4a'), 0, G * 0.95, 0);
    add(ball(G * 0.3, G * 0.25, G * 0.3), mat('#f2a6c4'), G * 0.4, G * 1.15, G * 0.2);
  }
  // A round bell of a head.
  if (extras.includes('bell')) add(ball(L * 0.18, G * 1.2, G * 0.5), body, L * 0.26, G * 0.25, 0); // narrow, so the eyes show either side
  // A dome of stone over its back.
  if (extras.includes('shell')) add(new THREE.DodecahedronGeometry(1, 0).scale(L * 0.36, G * 0.9, G * 1.1), mat('#8b8478'), -L * 0.02, G * 0.55, 0);
  // Spots or a lamp that shine by themselves.
  if (look.glow) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) add(ball(G * 0.12, G * 0.12, G * 0.12), new THREE.MeshBasicMaterial({ color: look.glow }), L * (0.2 - i * 0.1), G * 0.15 * ((i % 2) * 2 - 1), s * G * 0.74);

  return {
    group,
    tail,
    reveal(k: number) {
      const kk = Math.max(0, Math.min(1, k));
      for (const { m, base } of tinted) m.color.copy(DARK).lerp(base, kk);
    },
  };
}

/** The flat dark shape of a fish seen through the water. */
export function buildShadow(len: number, girth: number): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: '#27495c' });
  const bodyGeo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).scale(len * 0.4, 1, girth * 0.75);
  g.add(new THREE.Mesh(bodyGeo, m));
  const tailGeo = new THREE.CircleGeometry(1, 3).rotateX(-Math.PI / 2).scale(len * 0.17, 1, girth * 0.8);
  const tail = new THREE.Mesh(tailGeo, m);
  tail.position.x = -len * 0.46;
  tail.name = 'tail';
  g.add(tail);
  return g;
}
