// The fly as a physical thing (third pass: tying is a sandbox). Pure: no three.js, no DOM.
//
// Nothing here knows about steps or recipes. There is a hook, strands that can be wound
// around it (thread, chenille, hackle, wire), bundles that can be laid along it
// (marabou), and one rule that makes it tying: THREAD HOLDS THINGS ON.
//
//  - A strand is wound by moving its free end around the shank. The model works out how
//    much of it lies on the hook from where the free end is: go around and it winds, come
//    back and it unwinds. Each wrap lands where the hand is along the shank and sits on
//    top of whatever is already there, so material builds up.
//  - A material is only part of the fly once thread has been wrapped over it. Cut a
//    wound material that was not tied off and it unravels back to the last thread wrap.
//  - You cannot unwind something that has something else wrapped over it.
//
// All positions are in the hook's own frame (it turns with the vise). x runs along the
// shank, `th` is the angle around it. Sizes are hook units: the shank is 3.2 long.

export const HOOK = { x0: -1.6, len: 3.2, r: 0.04 };
export const X_MIN = HOOK.x0 - 0.04;
export const X_MAX = HOOK.x0 + HOOK.len + 0.1;
export const sToX = (s: number): number => HOOK.x0 + HOOK.len * s;
export const xToS = (x: number): number => (x - HOOK.x0) / HOOK.len;

const TAU = Math.PI * 2;
const BINS = 76;
const BX0 = -1.9;
const BIN_W = 0.05;
const STEP = 0.2; // radians of wrap per path point
const TURN_PTS = Math.round(TAU / STEP);
const SLIDE = 0.12; // how far along the shank a wrap can shift per step to land under the hand
/** Turns of thread over a material before it counts as tied on. */
export const BIND_TURNS = 1.5;

export type StrandKind = 'thread' | 'chenille' | 'hackle' | 'wire';

// radius: how thick a wrap stands off the hook (half its height).
// half: how much shank a wrap covers either side of its middle (half its width).
// Chenille is soft and squashes flat, so one wrap covers a lot of hook without getting
// very tall. That is what lets a few wraps stand in for a couple of dozen.
export const STRANDS: Record<StrandKind, { radius: number; half: number; length: number; pack: number }> = {
  thread: { radius: 0.022, half: 0.03, length: Infinity, pack: 0.6 },
  chenille: { radius: 0.085, half: 0.17, length: 26, pack: 0.8 },
  hackle: { radius: 0.02, half: 0.03, length: 30, pack: 0.5 },
  wire: { radius: 0.018, half: 0.02, length: 30, pack: 0.9 },
};

export interface PathPt {
  x: number;
  th: number;
  r: number; // distance from the shank axis
  seq: number; // order laid, across the whole fly
  step: number; // radians this point covers
  len: number; // material used
  tight: boolean;
  bin: number;
  b0: number; // bins it adds thickness to
  b1: number;
  dh: number;
  committed: boolean;
}

export interface Strand {
  id: number;
  kind: StrandKind;
  color: string;
  radius: number;
  half: number;
  anchorX: number;
  anchorTh: number;
  anchorSeq: number;
  path: PathPt[];
  alphaU: number | null; // the free end's angle around the shank, counted through full turns
  lastA: number;
  lengthLeft: number;
  cut: boolean; // the free end has been snipped off
  ver: number; // bumps whenever the path changes (the view watches this)
}

export interface Bundle {
  id: number;
  color: string;
  xHand: number; // the end it was held by
  xTip: number;
  th: number; // where around the shank it sits
  r: number; // how far out from the shank axis it lies
  seq: number;
  ver: number;
}

export interface Vec {
  x: number;
  y: number;
  z: number;
}

export interface FlyLook {
  tail: number; // length behind the bend, in shank lengths
  tailColor: string;
  body: [number, number] | null; // shank fractions covered
  bodyColor: string;
  hackle: number; // turns
  hackleColor: string;
  rib: boolean;
}

export interface FlySummary {
  name: string;
  movement: number; // 0..100: soft, moving material. Fish notice it from farther.
  profile: number; // 0..100: how much of a mouthful it is. Convinces bigger fish.
  build: number; // 0..100: how well it is tied. Widens timing windows.
  stamp: string;
  notes: string[];
  look: FlyLook;
  dropped: number; // things that were never tied on
}

const BUNDLE_THICK = 0.06;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const wrapPi = (a: number): number => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

export class FlyModel {
  height = new Float32Array(BINS); // build-up over the bare hook, per slice of shank
  private stacks: number[][] = Array.from({ length: BINS }, () => []);
  strands: Strand[] = [];
  bundles: Bundle[] = [];
  snaps = 0;
  private seq = 1;
  private nextId = 1;

  binOf(x: number): number {
    return clamp(Math.floor((x - BX0) / BIN_W), 0, BINS - 1);
  }

  /** Distance from the shank axis to the top of whatever is at x. */
  surfaceR(x: number): number {
    return HOOK.r + this.height[this.binOf(x)];
  }

  // ------------------------------------------------------------ strands

  /** Fixes the end of a new strand to the hook at (x, th). */
  addStrand(kind: StrandKind, color: string, x: number, th: number): Strand {
    const spec = STRANDS[kind];
    const s: Strand = {
      id: this.nextId++,
      kind,
      color,
      radius: spec.radius,
      half: spec.half,
      anchorX: clamp(x, X_MIN, X_MAX),
      anchorTh: th,
      anchorSeq: this.seq++,
      path: [],
      alphaU: null,
      lastA: 0,
      lengthLeft: spec.length,
      cut: false,
      ver: 0,
    };
    this.stacks[this.binOf(s.anchorX)].push(s.anchorSeq);
    this.strands.push(s);
    return s;
  }

  /** Takes a strand off the hook entirely (it was never tied on, or it was picked back up). */
  removeStrand(s: Strand): void {
    while (s.path.length) this.pop(s, true);
    this.dropSeq(this.binOf(s.anchorX), s.anchorSeq);
    this.strands = this.strands.filter((o) => o !== s);
  }

  /** Where the strand leaves the hook: its last wrap, or its anchor. */
  end(s: Strand): { x: number; th: number; r: number } {
    const p = s.path[s.path.length - 1];
    return p ?? { x: s.anchorX, th: s.anchorTh, r: this.surfaceR(s.anchorX) + s.radius };
  }

  /** Total turns wound. */
  turns(s: Strand): number {
    const e = s.path[s.path.length - 1];
    return e ? Math.abs(e.th - s.anchorTh) / TAU : 0;
  }

  /**
   * Tells the model where the strand's free end is (in the hook's frame). Winds or
   * unwinds to match. Returns radians wound (+) or unwound (-).
   */
  wind(s: Strand, free: Vec, tight = true): number {
    if (s.cut) return 0;
    const e = this.end(s);
    const d = Math.hypot(free.y, free.z);
    if (d < e.r + 0.03) return 0; // hand is inside the fly: no meaningful angle
    const a = Math.atan2(free.z, free.y);
    if (s.alphaU === null) s.alphaU = s.anchorTh + wrapPi(a - s.anchorTh);
    else s.alphaU += wrapPi(a - s.lastA);
    s.lastA = a;
    // The strand leaves the hook along a tangent, so the last bit of the way round is
    // free span, not wrap.
    const beta = Math.acos(Math.min(1, e.r / d));
    const rel = s.alphaU - s.anchorTh;
    const want = Math.sign(rel) * Math.max(0, Math.abs(rel) - beta);
    const cur = e.th - s.anchorTh;
    let done = 0;
    if (cur !== 0 && (Math.sign(want) !== Math.sign(cur) || Math.abs(want) < Math.abs(cur))) {
      // Coming back: unwind.
      let back = Math.sign(want) === Math.sign(cur) ? Math.abs(cur) - Math.abs(want) : Math.abs(cur);
      while (back > STEP * 0.5 && s.path.length) {
        const top = s.path[s.path.length - 1];
        if (!this.pop(s, false)) break; // something is wrapped over it
        back -= top.step;
        done -= top.step;
      }
      return done;
    }
    let ahead = Math.min(2.5, Math.abs(want) - Math.abs(cur));
    const dir = Math.sign(want);
    while (ahead > STEP * 0.5 && s.lengthLeft > 0) {
      const step = Math.min(STEP, ahead);
      this.push(s, dir, step, free.x, tight);
      ahead -= step;
      done += step;
    }
    return done;
  }

  private push(s: Strand, dir: number, step: number, handX: number, tight: boolean): void {
    const e = this.end(s);
    const x = clamp(e.x + clamp(handX - e.x, -SLIDE, SLIDE), X_MIN, X_MAX);
    const bin = this.binOf(x);
    const b0 = this.binOf(x - s.half);
    const b1 = this.binOf(x + s.half);
    const r = this.surfaceR(x) + s.radius + (tight ? 0 : 0.025);
    const len = Math.hypot(r * step, x - e.x);
    const seq = this.seq++;
    s.path.push({ x, th: e.th + dir * step, r, seq, step, len, tight, bin, b0, b1, dh: 2 * s.radius * STRANDS[s.kind].pack * (step / TAU), committed: false });
    s.lengthLeft -= len;
    this.stacks[bin].push(seq);
    // A wrap only becomes something to sit on once the strand has gone a full turn
    // past it. Otherwise a strand would climb onto the wrap it is still laying.
    const old = s.path[s.path.length - 1 - TURN_PTS];
    if (old && !old.committed) {
      old.committed = true;
      for (let b = old.b0; b <= old.b1; b++) this.height[b] += old.dh;
    }
    s.ver++;
  }

  /** Takes the last wrap off. Fails if something else is wrapped over it, unless forced. */
  private pop(s: Strand, force: boolean): boolean {
    const top = s.path[s.path.length - 1];
    const stack = this.stacks[top.bin];
    if (stack[stack.length - 1] !== top.seq) {
      if (!force) return false;
      this.dropSeq(top.bin, top.seq);
    } else stack.pop();
    if (top.committed) for (let b = top.b0; b <= top.b1; b++) this.height[b] = Math.max(0, this.height[b] - top.dh);
    s.path.pop();
    s.lengthLeft += top.len;
    s.ver++;
    return true;
  }

  private dropSeq(bin: number, seq: number): void {
    const st = this.stacks[bin];
    const i = st.lastIndexOf(seq);
    if (i >= 0) st.splice(i, 1);
  }

  /** Thread pulled too hard: it breaks at the bobbin and the last turn comes loose. */
  snap(s: Strand): void {
    let back = TAU;
    while (back > 0 && s.path.length) {
      const top = s.path[s.path.length - 1];
      if (!this.pop(s, false)) break;
      back -= top.step;
    }
    s.cut = true;
    this.snaps++;
  }

  // ------------------------------------------------------------ bundles

  /** Lays a bundle (marabou) along the shank at angle th, held at xHand, tip at xTip. */
  addBundle(color: string, xHand: number, xTip: number, th: number): Bundle {
    const on = clamp(xHand, HOOK.x0, HOOK.x0 + HOOK.len);
    const b: Bundle = { id: this.nextId++, color, xHand, xTip, th, r: this.surfaceR(on) + BUNDLE_THICK / 2, seq: this.seq++, ver: 0 };
    this.bundles.push(b);
    this.depositBundle(b, +1);
    return b;
  }

  removeBundle(b: Bundle): void {
    this.depositBundle(b, -1);
    this.bundles = this.bundles.filter((o) => o !== b);
  }

  /** The stretch of a bundle that lies on the shank (the part thread can bind), or null. */
  onShank(b: Bundle): [number, number] | null {
    const lo = Math.max(Math.min(b.xHand, b.xTip), HOOK.x0);
    const hi = Math.min(Math.max(b.xHand, b.xTip), HOOK.x0 + HOOK.len);
    return hi - lo > 0.05 ? [lo, hi] : null;
  }

  private depositBundle(b: Bundle, sign: number): void {
    const span = this.onShank(b);
    if (!span) return;
    for (let i = this.binOf(span[0]); i <= this.binOf(span[1]); i++) {
      this.height[i] = Math.max(0, this.height[i] + sign * BUNDLE_THICK);
      if (sign > 0) this.stacks[i].push(b.seq);
      else this.dropSeq(i, b.seq);
    }
  }

  // ------------------------------------------------------------ what holds what

  /** Turns of thread laid over [x0, x1] after `afterSeq`, and where they fall. */
  threadOver(x0: number, x1: number, afterSeq: number): { turns: number; lo: number; hi: number } {
    let rad = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of this.strands) {
      if (s.kind !== 'thread') continue;
      for (const p of s.path) {
        if (p.seq > afterSeq && p.x >= x0 && p.x <= x1) {
          rad += p.step;
          lo = Math.min(lo, p.x);
          hi = Math.max(hi, p.x);
        }
      }
    }
    return { turns: rad / TAU, lo, hi };
  }

  bundleTurns(b: Bundle): number {
    const span = this.onShank(b);
    return span ? this.threadOver(span[0], span[1], b.seq).turns : 0;
  }

  bundleBound(b: Bundle): boolean {
    return this.bundleTurns(b) >= BIND_TURNS;
  }

  /** Is the fixed end of this strand tied on? Thread always is. */
  anchorBound(s: Strand): boolean {
    return s.kind === 'thread' || this.threadOver(s.anchorX - 0.14, s.anchorX + 0.14, s.anchorSeq).turns >= BIND_TURNS;
  }

  /** Index of the last wrap of a material that thread has tied down (-1: none). */
  boundIndex(s: Strand): number {
    if (s.kind === 'thread') return s.path.length - 1;
    for (let i = s.path.length - 1; i >= 0; i--) {
      const p = s.path[i];
      if (this.threadOver(p.x - 0.12, p.x + 0.12, p.seq).turns >= BIND_TURNS) return i;
    }
    return -1;
  }

  /** True when the wound end of a material is tied down and ready to trim. */
  tiedOff(s: Strand): boolean {
    return s.kind !== 'thread' && s.path.length > 4 && this.boundIndex(s) >= s.path.length - 1 - TURN_PTS / 2;
  }

  // ------------------------------------------------------------ scissors

  /** Snips a strand's free end. Wraps that nothing ties down unravel. */
  cutStrand(s: Strand): { gone: boolean; unraveled: number } {
    if (s.kind === 'thread') {
      s.cut = true;
      return { gone: false, unraveled: 0 };
    }
    if (!this.anchorBound(s)) {
      this.removeStrand(s);
      return { gone: true, unraveled: 0 };
    }
    const keep = this.boundIndex(s);
    let rad = 0;
    while (s.path.length - 1 > keep) {
      const top = s.path[s.path.length - 1];
      if (!this.pop(s, false)) break; // held down by something wound over it
      rad += top.step;
    }
    s.cut = true;
    s.ver++;
    return { gone: false, unraveled: rad / TAU };
  }

  /** Cuts a bundle at x. The side that thread holds stays; with no thread, the longer side stays. */
  cutBundle(b: Bundle, x: number): { cut: boolean; lost: [number, number] | null } {
    const lo = Math.min(b.xHand, b.xTip);
    const hi = Math.max(b.xHand, b.xTip);
    if (x <= lo + 0.03 || x >= hi - 0.03) return { cut: false, lost: null };
    const span = this.onShank(b);
    const t = span ? this.threadOver(span[0], span[1], b.seq) : { turns: 0, lo: 0, hi: 0 };
    let keepLow: boolean;
    if (t.turns >= BIND_TURNS) {
      if (x > t.lo - 0.06 && x < t.hi + 0.06) return { cut: false, lost: null }; // right in the wraps
      keepLow = x >= t.hi;
    } else keepLow = x - lo > hi - x;
    this.depositBundle(b, -1);
    const handIsLow = b.xHand < b.xTip;
    const lost: [number, number] = keepLow ? [x, hi] : [lo, x];
    if (keepLow === handIsLow) b.xTip = x;
    else b.xHand = x;
    this.depositBundle(b, +1);
    b.ver++;
    return { cut: true, lost };
  }

  // ------------------------------------------------------------ the finished fly

  /**
   * Finishes the fly: anything not tied on falls off, anything wound but not tied off
   * unravels. Returns what fell off.
   */
  finish(): { dropped: number; unraveled: number } {
    let dropped = 0;
    let unraveled = 0;
    for (const b of [...this.bundles]) {
      if (!this.bundleBound(b)) {
        this.removeBundle(b);
        dropped++;
      }
    }
    // Newest first: what was wound last comes off first.
    for (const s of [...this.strands].reverse()) {
      if (s.kind === 'thread') {
        s.cut = true;
        continue;
      }
      if (s.cut) continue;
      const r = this.cutStrand(s);
      if (r.gone) dropped++;
      else if (r.unraveled > 0.5) unraveled++;
    }
    return { dropped, unraveled };
  }

  /** Reads the fly: what it looks like and how it will fish. Does not change anything. */
  summary(dropped = 0, loose = 0): FlySummary {
    const notes: string[] = [];
    // Tail and other soft bundles.
    let tail = 0;
    let tailColor = '';
    let buttMess = 0;
    for (const b of this.bundles) {
      const back = (HOOK.x0 - Math.min(b.xHand, b.xTip)) / HOOK.len;
      if (back > tail) {
        tail = back;
        tailColor = b.color;
      }
      // A long butt left lying forward of the wraps is untidy.
      const span = this.onShank(b);
      if (span) {
        const t = this.threadOver(span[0], span[1], b.seq);
        if (t.turns >= BIND_TURNS && span[1] - t.hi > 0.45) buttMess++;
      }
    }
    // Wound materials.
    const covered = new Uint8Array(BINS);
    let bodyColor = '';
    let hackleRad = 0;
    let hackleColor = '';
    let hLo = Infinity;
    let hHi = -Infinity;
    let rib = false;
    for (const s of this.strands) {
      if (s.kind === 'chenille') {
        for (const p of s.path) for (let b = p.b0; b <= p.b1; b++) covered[b] = 1;
        if (s.path.length) bodyColor = s.color;
      } else if (s.kind === 'hackle') {
        for (const p of s.path) {
          hackleRad += p.step;
          hLo = Math.min(hLo, p.x);
          hHi = Math.max(hHi, p.x);
        }
        if (s.path.length) hackleColor = s.color;
      } else if (s.kind === 'wire' && this.turns(s) >= 2) rib = true;
    }
    let cLo = Infinity;
    let cHi = -Infinity;
    let cN = 0;
    for (let b = this.binOf(HOOK.x0); b <= this.binOf(HOOK.x0 + HOOK.len); b++) {
      if (!covered[b]) continue;
      cN++;
      cLo = Math.min(cLo, b);
      cHi = Math.max(cHi, b);
    }
    const bodyCover = clamp((cN * BIN_W) / HOOK.len, 0, 1);
    const hackleTurns = hackleRad / TAU;
    const hackleSpan = hackleTurns > 0 ? (hHi - hLo) / HOOK.len : 0;

    // Thread: how tight, and whether there are finishing wraps laid last, near the eye.
    let tRad = 0;
    let tTight = 0;
    let lastOther = 0;
    for (const s of this.strands) if (s.kind !== 'thread') lastOther = Math.max(lastOther, s.path[s.path.length - 1]?.seq ?? s.anchorSeq);
    for (const b of this.bundles) lastOther = Math.max(lastOther, b.seq);
    let headRad = 0;
    for (const s of this.strands) {
      if (s.kind !== 'thread') continue;
      for (const p of s.path) {
        tRad += p.step;
        if (p.tight) tTight += p.step;
        if (p.seq > lastOther && p.x > HOOK.x0 + HOOK.len * 0.75) headRad += p.step;
      }
    }
    const materials = this.bundles.length + this.strands.filter((s) => s.kind !== 'thread' && s.path.length > TURN_PTS / 2).length;
    const placed = materials + dropped;
    const headTurns = headRad / TAU;
    const tightFrac = tRad > 0 ? tTight / tRad : 0;

    const movement = Math.round(100 * clamp(0.55 * Math.min(1, tail) + 0.35 * Math.min(1, hackleTurns / 4) + (this.bundles.length ? 0.1 : 0), 0, 1));
    const profile = Math.round(100 * clamp(0.6 * bodyCover + 0.25 * Math.min(1, tail) + 0.15 * Math.min(1, hackleTurns / 4), 0, 1));
    const mess = dropped + loose + buttMess;
    const build =
      materials === 0
        ? Math.round(10 * tightFrac)
        : Math.round(clamp(100 * (0.25 * (materials / placed) + 0.15 * tightFrac + 0.25 * Math.min(1, headTurns / 3) + 0.35 * Math.max(0, 1 - mess * 0.4)) - this.snaps * 4, 0, 100));

    if (dropped) notes.push(`${dropped} thing${dropped > 1 ? 's' : ''} fell off: no thread over ${dropped > 1 ? 'them' : 'it'}`);
    if (loose) notes.push(`${loose} material${loose > 1 ? 's' : ''} came unwound: not tied off`);
    if (buttMess) notes.push('long butt ends left untrimmed');
    if (materials && headTurns < 1.5) notes.push('no finishing wraps behind the eye');
    if (tRad > 0 && tightFrac < 0.6) notes.push('slack thread');
    if (this.snaps) notes.push(`thread snapped ${this.snaps} time${this.snaps > 1 ? 's' : ''}`);

    let name = 'Something New';
    const palmered = hackleTurns >= 2 && hackleSpan >= 0.35;
    if (materials === 0) name = 'Bare Hook';
    else if (tail >= 0.45 && bodyCover >= 0.45 && palmered) name = 'Woolly Bugger';
    else if (bodyCover >= 0.45 && palmered) name = 'Woolly Worm';
    else if (tail >= 0.45 && bodyCover >= 0.45) name = 'Marabou Leech';
    else if (tail >= 0.45) name = 'Marabou Streamer';
    else if (hackleTurns >= 1.5 && hackleSpan < 0.35) name = 'Soft Hackle';
    else if (bodyCover >= 0.45) name = 'Chenille Worm';

    const body: [number, number] | null = cN ? [clamp(xToS(BX0 + cLo * BIN_W), 0, 1), clamp(xToS(BX0 + (cHi + 1) * BIN_W), 0, 1)] : null;
    return {
      name,
      movement,
      profile,
      build,
      stamp: stampFor(build),
      notes,
      dropped,
      look: { tail: Math.round(tail * 100) / 100, tailColor, body, bodyColor, hackle: Math.round(hackleTurns * 10) / 10, hackleColor, rib },
    };
  }
}

export function stampFor(score: number): string {
  if (score >= 90) return 'Sharp';
  if (score >= 75) return 'Clean';
  if (score >= 60) return 'Tidy';
  if (score >= 40) return 'Fishable';
  return 'Messy';
}
