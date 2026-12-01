// Scene switching. Each part of the game is a scene that can be opened directly with
// ?scene=<name> (CLAUDE.md feel rules), so Cameron can try one part on its own.

import type * as THREE from 'three';
import type { Ctx } from './draw';

export type Params = Record<string, string>;

export interface Scene {
  name: string;
  /** Lines shown on the controls card (press H). */
  controls: string[];
  enter(params: Params): void;
  exit?(): void;
  update(dt: number): void;
  draw(c: Ctx): void;
  /** The 3D view to render under the UI, if any. */
  view?(): { scene: THREE.Scene; camera: THREE.Camera } | null;
  /** Draws its own 3D view (for effects); used instead of view() when present and it returns true. */
  render?(renderer: THREE.WebGLRenderer): boolean;
  /** True while ESC means something inside the scene (closing a screen), not back to the menu. */
  wantsEscape?(): boolean;
}

class SceneManager {
  private scenes = new Map<string, Scene>();
  current: Scene | null = null;
  params: Params = {};

  add(s: Scene): void {
    this.scenes.set(s.name, s);
  }

  has(name: string): boolean {
    return this.scenes.has(name);
  }

  names(): string[] {
    return [...this.scenes.keys()];
  }

  goto(name: string, params: Params = {}): void {
    const next = this.scenes.get(name) ?? this.scenes.get('menu')!;
    this.current?.exit?.();
    this.current = next;
    this.params = params;
    next.enter(params);
  }
}

export const scenes = new SceneManager();
