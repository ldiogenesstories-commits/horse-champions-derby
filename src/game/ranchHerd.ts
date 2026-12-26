// Horses in the background of the ranch. Scenery only: tapping them just opens a question.
//  - the paddock behind the back fence: the other horses in your stable
//  - the far hills: retired champions, who drop by now and then (often none, never more than three)
import type { HorseDef } from '../sim/types';
import type { Look } from './horseBody';
import { puppetFrames } from './puppet';

export interface HerdHorse { id: string; def: HorseDef; look?: Look; foal?: boolean }
export type HerdTap = { kind: 'paddock'; count: number } | { kind: 'visitor'; name: string };

const INK = '#2B2118';
const RAIL = '#F3E6CC';
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
/** Let the page draw a frame or two between horses, so nothing stutters. */
const breathe = (): Promise<void> => new Promise((r) => setTimeout(r, 40));

interface Mate { stand: HTMLCanvasElement; graze: HTMLCanvasElement; run: HTMLCanvasElement[]; x: number; y: number; k: number; ph: number; flip: boolean }
/** Paddock corners along the back fence, between the barn and the hay. */
const PEN = { a: 492, b: 965 };
/** Where each horse grazes: x, and height above/below the back of the pasture. The fourth is the one that trots. */
const SPOTS = [[590, 16], [760, 14], [880, 20], [672, -14], [824, -16], [530, -12], [925, -12]];

interface Visitor { id: string; name: string; walk: HTMLCanvasElement[]; stand: HTMLCanvasElement; graze: HTMLCanvasElement; x: number; dir: number; t: number; stay: number; up: number; stage: 'in' | 'stay' | 'out'; move: number; ph: number }
export const MAX_VISITORS = 3;
/** Open stretches of far hill, clear of the barn, paddock, big tree and Trophy Room. */
const HILLS: [number, number][] = [[1500, 1600], [1650, 1740], [1780, 1860], [2190, 2330]];
const VISITOR_W = 42;
const RISE = 46; // how far a visitor drops out of sight behind the near hill

export class RanchHerd {
  private mates: Mate[] = [];
  private mateKey = '';
  private lap = 0; // how far round its lap the trotting horse is
  private lapClock = rnd(6, 14); // counts down; trots while below 0
  private retired: HerdHorse[] = [];
  private visitors: Visitor[] = [];
  private coming = new Set<string>();
  private nextVisit = 0;
  private started = false;

  constructor(private top: number, private farHill: (x: number) => number, private nearHill: (x: number) => number, private onVisit: (name: string) => void) {}

  // ---------- Your other horses ----------
  async setStable(list: HerdHorse[]): Promise<void> {
    const pick = list.slice(0, SPOTS.length);
    const key = JSON.stringify(pick.map((h) => [h.id, h.def.coat, h.def.pattern, h.def.marking, h.def.color, h.look, h.foal]));
    if (key === this.mateKey) return;
    this.mateKey = key;
    const runner = Math.min(3, pick.length - 1);
    const out: Mate[] = [];
    for (const [i, h] of pick.entries()) {
      try {
        const o = { look: h.look, ...(h.foal ? { grow: 0.35 } : {}) };
        const [graze] = await puppetFrames(h.def, null, 1, 190, { mode: 'graze', ...o });
        const [stand] = await puppetFrames(h.def, null, 1, 190, { mode: 'stand', ...o });
        await breathe();
        const run = i === runner ? await puppetFrames(h.def, null, 8, 190, { mode: 'gallop', ...o }) : [];
        const [x, dy] = SPOTS[i];
        const y = this.top + (i === runner ? -14 : dy);
        out.push({ graze, stand, run, x, y, k: (0.86 + (y - this.top) / 200) * (h.foal ? 0.72 : 1), ph: i * 1.9, flip: i % 2 === 1 });
      } catch { /* one horse that won't draw shouldn't empty the paddock */ }
      await breathe();
      if (key !== this.mateKey) return; // the stable changed meanwhile
    }
    this.mates = out.sort((p, q) => p.y - q.y);
  }

  drawPaddock(g: CanvasRenderingContext2D, t: number, x0: number, x1: number): void {
    const { a, b } = PEN;
    if (b + 40 < x0 || a - 40 > x1) return;
    const top = this.top - 48; const bot = this.top + 58;
    g.fillStyle = '#94C178'; g.strokeStyle = 'rgba(43,33,24,.16)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(a - 24, bot); g.lineTo(a + 8, top + 6); g.quadraticCurveTo((a + b) / 2, top - 12, b - 8, top + 6); g.lineTo(b + 24, bot); g.closePath(); g.fill(); g.stroke();
    const rail = (xa: number, ya: number, xb: number, yb: number): void => {
      g.lineCap = 'round'; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb);
      g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.strokeStyle = RAIL; g.lineWidth = 2.6; g.stroke();
    };
    const n = 8;
    const at = (i: number) => { const k = i / n; return { x: a + 8 + (b - a - 16) * k, y: top + 6 - Math.sin(Math.PI * k) * 9 }; };
    for (const h of [8, 16]) {
      for (let i = 0; i < n; i++) { const p = at(i); const q = at(i + 1); rail(p.x, p.y - h, q.x, q.y - h); }
      rail(a + 8, top + 6 - h, a - 24, bot - h * 1.4); rail(b - 8, top + 6 - h, b + 24, bot - h * 1.4);
    }
    g.fillStyle = RAIL; g.strokeStyle = INK; g.lineWidth = 1.4;
    for (let i = 0; i <= n; i++) { const p = at(i); g.beginPath(); g.rect(p.x - 2.6, p.y - 21, 5.2, 21); g.fill(); g.stroke(); }
    for (const m of this.mates) {
      const lapping = m.run.length > 0 && this.lapClock < 0;
      const x = m.run.length ? 728 + Math.sin(this.lap) * 170 : m.x + Math.sin(t * 0.07 + m.ph) * 14;
      const img = lapping ? m.run[Math.floor(t * 12) % m.run.length] : Math.sin(t * 0.4 + m.ph) > 0.35 ? m.stand : m.graze;
      const flip = m.run.length ? Math.cos(this.lap) < 0 : m.flip;
      this.put(g, img, x, m.y, 104 * m.k, flip, 0.16);
    }
  }

  // ---------- Retired champions dropping by ----------
  setRetired(list: HerdHorse[]): void {
    this.retired = list;
    this.visitors = this.visitors.filter((v) => list.some((h) => h.id === v.id));
    if (this.started || !list.length) return;
    this.started = true;
    // Often nobody, usually one or two, once in a while three.
    const r = Math.random();
    const n = r < 0.35 ? 0 : r < 0.72 ? 1 : r < 0.93 ? 2 : 3;
    for (let i = 0; i < n; i++) void this.invite(true);
    this.nextVisit = rnd(25, 55);
  }

  private async invite(already = false): Promise<void> {
    if (this.visitors.length + this.coming.size >= MAX_VISITORS) return;
    const free = this.retired.filter((h) => !this.coming.has(h.id) && !this.visitors.some((v) => v.id === h.id));
    if (!free.length) return;
    const h = free[Math.floor(Math.random() * free.length)];
    this.coming.add(h.id);
    try {
      await breathe();
      const walk = await puppetFrames(h.def, null, 6, 110, { mode: 'walk', look: h.look });
      const [stand] = await puppetFrames(h.def, null, 1, 110, { mode: 'stand', look: h.look });
      const [graze] = await puppetFrames(h.def, null, 1, 110, { mode: 'graze', look: h.look });
      const room = HILLS.filter(([a, b]) => !this.visitors.some((v) => v.x > a - 50 && v.x < b + 50));
      if (!room.length || !this.retired.some((r) => r.id === h.id)) return;
      const [a, b] = room[Math.floor(Math.random() * room.length)];
      this.visitors.push({ id: h.id, name: h.def.name, walk, stand, graze, x: rnd(a, b), dir: Math.random() < 0.5 ? -1 : 1, t: already ? rnd(0, 25) : 0, stay: rnd(45, 95), up: already ? 1 : 0, stage: already ? 'stay' : 'in', move: rnd(3, 8), ph: rnd(0, 6) });
    } catch { /* it'll visit another day */ } finally { this.coming.delete(h.id); }
  }

  private seen = new Set<string>();
  /** `view`: the stretch of ranch on screen. `quiet`: hold any "back for a visit" note for later. */
  update(dt: number, view: [number, number], quiet: boolean): void {
    this.lapClock -= dt;
    if (this.lapClock < 0) { this.lap += dt * 0.6; if (this.lapClock < -10) this.lapClock = rnd(10, 20); }
    if (this.started && (this.nextVisit -= dt) <= 0) { this.nextVisit = rnd(25, 55); if (Math.random() < 0.65) void this.invite(); }
    for (const v of this.visitors) {
      v.t += dt; v.move -= dt;
      if (v.stage === 'in') { v.up = Math.min(1, v.up + dt / 4); if (v.up >= 1) { v.stage = 'stay'; v.t = 0; } }
      else if (v.stage === 'stay') { if (v.t > v.stay) v.stage = 'out'; }
      else v.up -= dt / 4;
      // Amble a few steps, stop to graze, amble on; turn back at the edge of the open hill.
      if (v.move < -5) { v.move = rnd(6, 14); if (Math.random() < 0.4) v.dir *= -1; }
      if (this.walking(v)) {
        v.x += v.dir * 7 * dt;
        const [a, b] = HILLS.reduce((p, q) => (Math.abs(v.x - (q[0] + q[1]) / 2) < Math.abs(v.x - (p[0] + p[1]) / 2) ? q : p));
        if (v.x < a) v.dir = 1; else if (v.x > b) v.dir = -1;
      }
      if (!quiet && !this.seen.has(v.id) && v.up > 0.7 && v.x > view[0] + 25 && v.x < view[1] - 25) { this.seen.add(v.id); this.onVisit(v.name); }
    }
    this.visitors = this.visitors.filter((v) => { const gone = v.stage === 'out' && v.up <= 0; if (gone) this.seen.delete(v.id); return !gone; });
  }
  private walking = (v: Visitor): boolean => v.stage !== 'stay' || v.move < 0;
  private groundAt(v: Visitor): number { const far = this.farHill(v.x); return far + Math.max(7, (this.nearHill(v.x) - far) * 0.4) + (1 - v.up) * RISE; }

  /** Call between the far hill and the near one, so visitors come and go over the rise. */
  drawVisitors(g: CanvasRenderingContext2D, t: number, x0: number, x1: number): void {
    for (const v of this.visitors) {
      if (v.x < x0 - 40 || v.x > x1 + 40) continue;
      const img = this.walking(v) ? v.walk[Math.floor(t * 5 + v.ph) % v.walk.length] : Math.sin(t * 0.3 + v.ph) > 0.4 ? v.stand : v.graze;
      g.globalAlpha = 0.9;
      this.put(g, img, v.x, this.groundAt(v), VISITOR_W, v.dir < 0, 0.1);
      g.globalAlpha = 1;
    }
  }

  /** What's under a tap at this spot (world units), if anything. */
  hit(x: number, y: number): HerdTap | null {
    for (const v of this.visitors) if (v.up > 0.5 && Math.abs(x - v.x) < 34 && Math.abs(y - (this.groundAt(v) - 17)) < 32) return { kind: 'visitor', name: v.name };
    if (x > PEN.a - 15 && x < PEN.b + 10 && y > this.top - 78 && y < this.top + 48) return { kind: 'paddock', count: this.mates.length };
    return null;
  }

  private put(g: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, w: number, flip: boolean, shade: number): void {
    const h = w * img.height / img.width;
    g.fillStyle = `rgba(43,33,24,${shade})`; g.beginPath(); g.ellipse(x, y, w * 0.31, w * 0.05, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h * 0.93, w, h); g.restore();
  }
}
