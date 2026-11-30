// Shared browser helpers for the e2e tests. Opens the double-click build from disk.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const GAME = pathToFileURL(resolve('play/fly-game.html')).href;

export async function launch() {
  return chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
}

/** Opens the game at a scene, with sound unlocked. Viewport is 3x the 480x270 screen. */
export async function open(browser, query = '', opts = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (opts.save) {
    await page.addInitScript((s) => localStorage.setItem('flyfishing.save.v1', s), JSON.stringify(opts.save));
  }
  await page.goto(GAME + query);
  await page.keyboard.press('Shift'); // a key press unlocks audio without doing anything in game
  await page.waitForFunction(() => window.__game && window.__game.audioRunning(), null, { timeout: 10000 });
  page.errors = errors;
  return page;
}

export function check(cond, msg) {
  if (!cond) {
    console.error('FAIL: ' + msg);
    process.exit(1);
  }
  console.log('ok: ' + msg);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
