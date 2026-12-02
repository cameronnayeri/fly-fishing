// Entry point: sets up the screen, input and scenes, then runs the frame loop.

import { juice, toggleJuice } from './core/juice';
import { audio, audioRunning, now, toggleMute } from './core/audio';
import { COLORS } from './core/colors';
import { panel, rect, text, textC } from './core/draw';
import { fx } from './core/fx';
import { input } from './core/input';
import { music } from './core/music';
import { persist, save } from './core/save';
import { scenes } from './core/scenes';
import { createScreen, H, W } from './core/screen';
import { MenuScene } from './scenes/menu';
import { CalibrateScene } from './scenes/calibrate';
import { RiverScene } from './river/river-scene';
import { TyingScene } from './tying/tying-scene';
import { FlyBoxScene } from './scenes/flybox';
import { LogScene } from './scenes/log';
import { LakeScene } from './lake/lake-scene';
import { PondLogScene } from './scenes/pondlog';
import { FishViewScene } from './scenes/fishview';
import { IslandScene } from './island/island-scene';

const screen = createScreen(document.getElementById('game')!);
input.attach(screen);
audio();
void music.tryLoadTrack();

const river = new RiverScene();
scenes.add(new MenuScene());
scenes.add(new CalibrateScene());
scenes.add(new TyingScene());
scenes.add(new FlyBoxScene());
scenes.add(new LogScene());
scenes.add(river);
// ?scene=cast and ?scene=fight both open the river; fight skips straight to a hooked fish.
scenes.add(river.alias('cast'));
scenes.add(river.alias('fight'));
// Pond Monsters. ?scene=pond is the lake; ?scene=pondfight drops straight into a fight.
const lake = new LakeScene();
scenes.add(lake);
scenes.add(lake.alias('pondfight'));
scenes.add(lake.aliasRush('omarrush'));
scenes.add(lake.aliasSmall('pondsmall'));
scenes.add(new PondLogScene());
const fishView = new FishViewScene();
scenes.add(fishView);
// The island, Crescent Mountain (?scene=island), with all the lake's fishing and its day
// and night on it. ?scene=islanddrive is the island on its own: just the driving.
const island = new IslandScene();
island.name = 'islanddrive';
scenes.add(island);
const islandFish = new LakeScene(island);
scenes.add(islandFish);

let showControls = false;

const params = Object.fromEntries(new URLSearchParams(location.search));
scenes.goto(params.scene ?? 'menu', params);

// Test and debug hooks. Harmless in normal play.
(window as unknown as { __game: unknown }).__game = {
  scenes,
  input,
  music,
  save,
  persist,
  now,
  audioRunning,
  river,
  lake,
  island,
  islandFish,
  fishView,
  juice,
  get scene() {
    return scenes.current?.name;
  },
};

let last = performance.now();
function frame(t: number): void {
  // One bad frame must never stop the game: log it and keep going.
  try {
    step(t);
  } catch (e) {
    console.error(e);
  }
  requestAnimationFrame(frame);
}

function step(t: number): void {
  // Never negative: the first frame after a slow load can carry a time from before it finished.
  const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
  last = t;
  music.pump();

  // Global keys that work everywhere.
  for (const p of input.peekGlobal()) {
    if (p.key === 'KeyH') showControls = !showControls;
    if (p.key === 'KeyM') toggleMute();
    if (p.key === 'KeyO') toggleJuice(); // the calm switch: no flashy extras
    if (p.key === 'Escape' && scenes.current?.name !== 'menu' && !scenes.current?.wantsEscape?.()) {
      fx.clear();
      scenes.goto('menu');
    }
  }

  const s = scenes.current!;
  fx.update(dt);
  s.update(dt);
  const shake = fx.offset();
  screen.nudge(shake.x, shake.y);

  const view = s.view?.() ?? null;
  if (s.render?.(screen.renderer)) {
    // the scene drew itself (with effects)
  } else if (view) screen.renderer.render(view.scene, view.camera);
  else {
    screen.renderer.setClearColor(COLORS.bg);
    screen.renderer.clear();
  }

  const c = screen.ctx;
  c.clearRect(0, 0, W, H);
  s.draw(c);

  if (showControls) {
    const lines = ['CONTROLS', '', ...s.controls, '', 'H  hide this card', 'M  mute', 'O  calm: no flashy extras (on / off)', 'ESC  back to menu'];
    const h = lines.length * 9 + 12;
    panel(c, 120, (H - h) / 2, 240, h);
    lines.forEach((l, i) => text(c, l, 130, (H - h) / 2 + 8 + i * 9, i === 0 ? COLORS.accent : COLORS.text));
  } else {
    text(c, 'H controls', W - 50, H - 9, COLORS.dim);
  }

  if (!audioRunning()) {
    rect(c, 0, H / 2 - 10, W, 20, '#000000');
    textC(c, 'Click or press any key to start the sound', W / 2, H / 2 - 3, COLORS.accent);
  }
}
requestAnimationFrame(frame);

// Keep the save current if the tab closes mid-way.
addEventListener('beforeunload', () => persist());
