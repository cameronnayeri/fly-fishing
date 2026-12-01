// The fish book, the map, the tackle box, and talking to the lighthouse keeper: screens
// that open over the game (TAB, and F at the lighthouse) and pause it. Bare bones on
// purpose: these all get their real art later. Everything is drawn on the canvas.

import { COLORS } from '../core/colors';
import { frame, panel, rect, text, textC, textR, type Ctx } from '../core/draw';
import { textWidth } from '../core/font';
import type { Press } from '../core/input';
import { H, W } from '../core/screen';
import { sfx } from '../core/audio';
import { ITEMS, priceOf, SHOP } from '../data/items';
import { ALL, FIRST, GIFTS, IDLE, NOTHING_TO_SELL, SELL_LINE, SHOP_LINE, type Line } from '../data/keeper';
import { LURES } from '../data/lures';
import { POND, POND_ORDER } from '../data/pond';
import { SPOTS } from '../data/lake';
import { AREA_POOLS, AREA_TITLES, areasOf } from '../island/island-fish';
import { portrait, PORTRAIT_H, PORTRAIT_W } from '../collection/portraits';
import { buy, claim, coolerSize, coolerValue, due, owns, pack, persistPack, sellAll } from '../lake/pack';
import { pond, tally } from '../lake/pond-save';

export type Tab = 'book' | 'map' | 'tackle';

/** What the screens need from the game around them. */
export interface PackHost {
  island: boolean; // the keeper, the chart and owning lures only matter on the island
  night: () => boolean;
  lure: () => string;
  setLure: (key: string) => void;
  climb?: () => void; // the lighthouse key: up to the lamp, to look at the whole island
  chart?: () => { picture: HTMLCanvasElement; size: number; boat: { x: number; y: number }; keeper: { x: number; y: number }; areas: { name: string; x: number; y: number }[] };
}

interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  go: () => void;
}

/** Where a fish lives: the island's areas, and the lake. */
function whereOf(key: string): string {
  const places = areasOf(key).map((a) => AREA_TITLES[a]);
  if (SPOTS.some((s) => key in s.pool || (s.night && key in s.night))) places.push('the lake');
  return places.length ? places.join(', ') : 'nobody knows';
}

/** Breaks text into lines no wider than `w` px. */
function wrap(s: string, w: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next) > w && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export class PackUI {
  open: Tab | 'keeper' | null = null;
  private tab: Tab = 'book';
  private sel = 0; // the fish picked in the book
  private buttons: Button[] = [];
  // talking to the keeper
  private lines: Line[] = [];
  private at = 0;
  private talk: 'lines' | 'menu' | 'shop' = 'lines';
  private note = ''; // a line under the keeper's menu (what you sold, what you bought)

  constructor(private host: PackHost) {}

  get isOpen(): boolean {
    return this.open !== null;
  }

  /** The number of different kinds caught. */
  kinds(): number {
    return Object.keys(tally(pond.catches)).length;
  }

  openTab(t: Tab = this.tab): void {
    this.tab = t;
    this.open = t;
    sfx.click();
  }

  close(): void {
    this.open = null;
    persistPack();
  }

  /** Tie up at the lighthouse: the keeper's first words, any gifts the book has earned, or a line about the water. */
  openKeeper(): void {
    this.open = 'keeper';
    this.at = 0;
    this.note = '';
    const lines: Line[] = [];
    const kinds = this.kinds();
    if (!pack.met) {
      lines.push(...FIRST, { text: 'You get: the fish book, and the chart.' });
      claim(pack, { kinds: 1, gives: ['book', 'chart'] });
    }
    for (const m of due(pack, kinds)) {
      if (m.kinds === 1) continue;
      lines.push(...(GIFTS[m.kinds] ?? []), { text: `You get: ${m.gives.map((g) => ITEMS[g].name.toLowerCase()).join(', and ')}.` });
      claim(pack, m);
    }
    if (kinds >= POND_ORDER.length && pack.claimed < POND_ORDER.length) {
      lines.push(...ALL);
      pack.claimed = POND_ORDER.length;
    }
    if (!lines.length) {
      const list = this.host.night() ? IDLE.night : IDLE.day;
      lines.push({ who: 'KEEPER', text: list[pack.talks % list.length] });
    }
    pack.talks++;
    pack.met = true;
    persistPack();
    this.lines = lines;
    this.talk = 'lines';
  }

  update(events: Press[]): void {
    for (const p of events) {
      if (p.type !== 'down') continue;
      if (p.key === 'Mouse0') {
        const b = this.buttons.find((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h);
        if (b) {
          b.go();
          continue;
        }
      }
      if (this.open === 'keeper') {
        if (this.talk === 'lines' && ['Mouse0', 'Space', 'Enter', 'KeyF'].includes(p.key)) this.nextLine();
        else if (p.key === 'Tab' || p.key === 'Escape') this.close();
        continue;
      }
      if (p.key === 'Tab' || p.key === 'Escape') this.close();
      else if (p.key === 'Digit1') this.openTab('book');
      else if (p.key === 'Digit2') this.openTab('map');
      else if (p.key === 'Digit3') this.openTab('tackle');
      else if (this.tab === 'book') {
        const n = POND_ORDER.length;
        if (p.key === 'ArrowRight' || p.key === 'KeyD') this.sel = (this.sel + 1) % n;
        if (p.key === 'ArrowLeft' || p.key === 'KeyA') this.sel = (this.sel + n - 1) % n;
        if (p.key === 'ArrowDown' || p.key === 'KeyS') this.sel = Math.min(n - 1, this.sel + 7);
        if (p.key === 'ArrowUp' || p.key === 'KeyW') this.sel = Math.max(0, this.sel - 7);
      }
    }
  }

  private nextLine(): void {
    this.at++;
    sfx.click();
    if (this.at >= this.lines.length) this.talk = 'menu';
  }

  draw(c: Ctx): void {
    this.buttons = [];
    if (!this.open) return;
    rect(c, 0, 0, W, H, '#14161b');
    if (this.open === 'keeper') return this.drawKeeper(c);
    // tabs
    const tabs: [Tab, string][] = [['book', '1  FISH BOOK'], ['map', '2  MAP'], ['tackle', '3  TACKLE BOX']];
    tabs.forEach(([t, label], i) => this.button(c, 8 + i * 96, 6, 90, 14, label, this.tab === t, () => this.openTab(t)));
    this.button(c, W - 58, 6, 52, 14, 'TAB  close', false, () => this.close());
    if (this.tab === 'book') this.drawBook(c);
    else if (this.tab === 'map') this.drawMap(c);
    else this.drawTackle(c);
  }

  private button(c: Ctx, x: number, y: number, w: number, h: number, label: string, on: boolean, go: () => void): void {
    panel(c, x, y, w, h, on ? '#3d4250' : COLORS.panel);
    if (on) frame(c, x, y, w, h, COLORS.accent);
    textC(c, label, x + w / 2, y + Math.floor((h - 7) / 2), on ? COLORS.accent : COLORS.text);
    this.buttons.push({ x, y, w, h, go });
  }

  // ---------------------------------------------------------------- the fish book

  private drawBook(c: Ctx): void {
    const got = tally(pond.catches);
    if (this.host.island && !owns(pack, 'book')) {
      textC(c, 'You do not have a fish book yet.', W / 2, 110, COLORS.text);
      textC(c, 'There is a lighthouse on the point east of where you started.', W / 2, 124, COLORS.dim);
      return;
    }
    textR(c, `${Object.keys(got).length} of ${POND_ORDER.length} kinds`, W - 8, 26, COLORS.dim);
    // the grid: a small picture for every kind, dark if not caught yet
    const cw = 40, ch = 30, x0 = 8, y0 = 36;
    POND_ORDER.forEach((key, i) => {
      const x = x0 + (i % 7) * (cw + 2);
      const y = y0 + Math.floor(i / 7) * (ch + 2);
      const caught = !!got[key];
      rect(c, x, y, cw, ch, i === this.sel ? '#3d4250' : '#1f232b');
      if (i === this.sel) frame(c, x, y, cw, ch, COLORS.accent);
      const pic = portrait(key, caught);
      if (pic) {
        c.imageSmoothingEnabled = false;
        c.drawImage(pic, x + 1, y + 1, cw - 2, ch - 2);
      }
      this.buttons.push({ x, y, w: cw, h: ch, go: () => (this.sel = i) });
    });
    // the page for the fish picked
    const key = POND_ORDER[this.sel];
    const sp = POND[key];
    const e = got[key];
    const px = 310;
    panel(c, px - 6, 30, W - px, H - 36, '#1b1e25');
    const pic = portrait(key, !!e);
    if (pic) {
      c.imageSmoothingEnabled = false;
      c.drawImage(pic, px + 4, 36, PORTRAIT_W * 1.6, PORTRAIT_H * 1.6);
    }
    let y = 36 + PORTRAIT_H * 1.6 + 4;
    const kindCol = sp.kind === 'monster' ? COLORS.jump : sp.kind === 'rare' ? COLORS.perfect : COLORS.text;
    text(c, e ? sp.name.toUpperCase() : '? ? ?', px, y, e ? kindCol : COLORS.dim);
    y += 11;
    text(c, `${sp.kind}${sp.nightOnly ? ', night only' : ''}`, px, y, COLORS.dim);
    y += 10;
    for (const l of wrap(`Lives in: ${whereOf(key)}`, W - px - 10)) {
      text(c, l, px, y, COLORS.dim);
      y += 9;
    }
    y += 2;
    if (e) {
      text(c, `caught ${e.n}   biggest ${e.best} cm`, px, y, COLORS.text);
      y += 10;
      text(c, `worth about ${priceOf(sp.kind, e.best)} coins`, px, y, COLORS.dim);
      y += 12;
      for (const l of wrap(sp.blurb, W - px - 10)) {
        text(c, l, px, y, COLORS.text);
        y += 9;
      }
    } else text(c, 'Not caught yet.', px, y, COLORS.dim);
    textC(c, 'arrows or click to look through it', 150, H - 12, COLORS.dim);
  }

  // ---------------------------------------------------------------- the map

  private drawMap(c: Ctx): void {
    const ch = this.host.chart?.();
    if (!ch) {
      textC(c, 'The lake is small enough to keep in your head.', W / 2, 120, COLORS.dim);
      return;
    }
    if (!owns(pack, 'chart')) {
      textC(c, 'You do not have a chart of the island yet.', W / 2, 110, COLORS.text);
      textC(c, 'The lighthouse keeper keeps one. The lighthouse is east of where you started.', W / 2, 124, COLORS.dim);
      return;
    }
    const m = 222;
    const x0 = 10, y0 = 28;
    rect(c, x0 - 2, y0 - 2, m + 4, m + 4, COLORS.panelEdge);
    c.imageSmoothingEnabled = false;
    c.drawImage(ch.picture, x0, y0, m, m);
    const k = m / ch.size;
    for (const a of ch.areas) textC(c, a.name, x0 + a.x * k, y0 + a.y * k - 3, COLORS.text);
    rect(c, Math.round(x0 + ch.keeper.x * k) - 2, Math.round(y0 + ch.keeper.y * k) - 2, 4, 4, COLORS.accent);
    frame(c, Math.round(x0 + ch.boat.x * k) - 3, Math.round(y0 + ch.boat.y * k) - 3, 7, 7, COLORS.miss);
    // how much of each area's book is filled
    const got = tally(pond.catches);
    let y = 32;
    text(c, 'FOUND IN EACH AREA', 250, y, COLORS.accent);
    y += 14;
    for (let a = 1; a <= 9; a++) {
      const area = a % 9; // the sea last
      const pool = AREA_POOLS[area];
      const keys = [...new Set([...Object.keys(pool.day), ...Object.keys(pool.night)])];
      const n = keys.filter((k2) => got[k2]).length;
      text(c, AREA_TITLES[area], 250, y, n === keys.length ? COLORS.good : COLORS.text);
      textR(c, `${n} / ${keys.length}`, W - 10, y, COLORS.dim);
      y += 11;
    }
    y += 4;
    rect(c, 250, y + 1, 4, 4, COLORS.accent);
    text(c, 'the lighthouse', 258, y, COLORS.dim);
    frame(c, 336, y, 6, 6, COLORS.miss);
    text(c, 'you', 346, y, COLORS.dim);
  }

  // ---------------------------------------------------------------- the tackle box

  private drawTackle(c: Ctx): void {
    let y = 30;
    text(c, `COINS  ${pack.coins}`, 10, y, COLORS.accent);
    y += 16;
    text(c, 'LURES', 10, y, COLORS.dim);
    y += 11;
    for (const l of LURES) {
      const have = !this.host.island || owns(pack, l.key);
      const on = this.host.lure() === l.key;
      if (have) this.button(c, 10, y, 120, 13, l.name.toUpperCase(), on, () => this.host.setLure(l.key));
      else {
        panel(c, 10, y, 120, 13, '#1f232b');
        textC(c, 'not found yet', 70, y + 3, COLORS.dim);
      }
      text(c, have ? l.help : '', 138, y + 3, have ? COLORS.text : COLORS.dim);
      y += 16;
    }
    y += 6;
    const size = coolerSize(pack);
    text(c, `COOLER  ${pack.cooler.length} / ${size}`, 10, y, COLORS.dim);
    textR(c, pack.cooler.length ? `worth ${coolerValue(pack)} coins to the keeper` : 'empty', 300, y, COLORS.dim);
    y += 11;
    for (let i = 0; i < size; i++) {
      const f = pack.cooler[i];
      rect(c, 10 + (i % 12) * 24, y + Math.floor(i / 12) * 20, 22, 18, '#1f232b');
      const pic = f ? portrait(f.species, true) : null;
      if (pic) c.drawImage(pic, 11 + (i % 12) * 24, y + 1 + Math.floor(i / 12) * 20, 20, 14);
    }
    // what else you own
    let ry = 30;
    text(c, 'BOAT AND TOOLS', 320, ry, COLORS.dim);
    ry += 12;
    const things = pack.owned.filter((k) => ITEMS[k] && ITEMS[k].kind !== 'lure');
    for (const k of things) {
      text(c, ITEMS[k].name, 320, ry, COLORS.text);
      ry += 9;
      for (const l of wrap(ITEMS[k].what, W - 330)) {
        text(c, l, 326, ry, COLORS.dim);
        ry += 9;
      }
      ry += 3;
    }
  }

  // ---------------------------------------------------------------- the keeper

  private drawKeeper(c: Ctx): void {
    // the room: a window with the sea, the lamp turning above
    rect(c, 0, 0, W, H, '#1c1a18');
    rect(c, 300, 24, 120, 90, '#2a4a5a');
    rect(c, 300, 84, 120, 30, '#1f3a48');
    frame(c, 300, 24, 120, 90, '#4a3f35');
    rect(c, 359, 24, 2, 90, '#4a3f35');
    const sweep = (performance.now() / 1000) % 6;
    if (sweep < 0.4) rect(c, 300, 24, 120, 60, '#5a7a8a');
    // the keeper at his table, and the oil lamp on it
    rect(c, 120, 96, 130, 6, '#4a3f35');
    rect(c, 128, 102, 4, 30, '#3a3128');
    rect(c, 238, 102, 4, 30, '#3a3128');
    rect(c, 160, 58, 26, 38, '#3c4a5a'); // jumper
    rect(c, 166, 40, 14, 16, '#d8b89a'); // face
    rect(c, 164, 37, 18, 5, '#c8c4bc'); // grey hair
    rect(c, 214, 84, 8, 12, '#ffe08a');
    rect(c, 212, 82, 12, 3, '#5a4a32');
    text(c, 'THE LIGHTHOUSE', 10, 10, COLORS.dim);
    textR(c, `coins ${pack.coins}`, W - 10, 10, COLORS.dim);
    if (this.talk === 'lines') {
      const l = this.lines[this.at];
      if (!l) return;
      panel(c, 10, 140, W - 20, 100, '#22201d');
      let y = 150;
      if (l.who) {
        text(c, l.who, 20, y, COLORS.accent);
        y += 13;
      }
      for (const w of wrap(l.text, W - 50)) {
        text(c, w, 20, y, l.who ? COLORS.text : '#c8c0aa');
        y += 11;
      }
      textR(c, `${this.at + 1} / ${this.lines.length}   click to go on`, W - 20, 228, COLORS.dim);
      this.buttons.push({ x: 0, y: 0, w: W, h: H, go: () => this.nextLine() });
      return;
    }
    if (this.talk === 'shop') {
      text(c, SHOP_LINE, 14, 130, '#c8c0aa');
      let y = 148;
      for (const s of SHOP) {
        const have = owns(pack, s.item);
        const it = ITEMS[s.item];
        this.button(c, 14, y, 150, 14, have ? `${it.name.toUpperCase()}  (yours)` : `${it.name.toUpperCase()}  ${s.price}c`, false, () => {
          if (have) return;
          if (buy(pack, s.item)) {
            sfx.click();
            this.note = `You buy the ${it.name.toLowerCase()}.`;
            persistPack();
          } else this.note = `It is ${s.price} coins. You have ${pack.coins}.`;
        });
        text(c, it.what, 172, y + 3, COLORS.dim);
        y += 18;
      }
      this.button(c, 14, y + 6, 80, 14, 'BACK', false, () => (this.talk = 'menu'));
      if (this.note) text(c, this.note, 110, y + 9, COLORS.text);
      return;
    }
    // the menu
    const n = pack.cooler.length;
    let y = 140;
    this.button(c, 14, y, 200, 15, n ? `SELL ${n} FISH (${coolerValue(pack)} coins)` : 'SELL FISH', false, () => {
      if (!n) {
        this.note = NOTHING_TO_SELL;
        return;
      }
      const s = sellAll(pack);
      sfx.click();
      this.note = `${SELL_LINE} ${s.coins} coins.`;
      persistPack();
    });
    y += 20;
    this.button(c, 14, y, 200, 15, 'LOOK AT THE SHELF', false, () => {
      this.talk = 'shop';
      this.note = '';
    });
    y += 20;
    this.button(c, 14, y, 200, 15, 'SHOW HIM THE BOOK', false, () => this.openKeeper());
    y += 20;
    if (owns(pack, 'key') && this.host.climb) {
      this.button(c, 14, y, 200, 15, 'CLIMB TO THE LAMP', false, () => {
        this.close();
        this.host.climb!();
      });
      y += 20;
    }
    this.button(c, 14, y, 200, 15, 'LEAVE', false, () => this.close());
    if (this.note) {
      let ny = 140;
      for (const l of wrap(this.note, 230)) {
        text(c, l, 230, ny, '#c8c0aa');
        ny += 11;
      }
    }
  }
}
