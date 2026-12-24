// The overhead race view as a felt playset: a stitched infield, a raked dirt track and the
// real felt horses running round it, seen from behind, the side or the front by direction.
// RaceScene owns the race and the geometry; this only draws.
import type { HorseState } from '../sim/types';
import { felt } from './gateScene';
import { loadScenery, type Scenery } from './scenery';
import { FLASH, FONT, INK, PAPER } from './trackside';

/** Gallop poses by horse id, filled in while the race gets under way. */
export interface FieldArt { run: Map<string, HTMLCanvasElement[]>; back: Map<string, HTMLCanvasElement[]>; front: Map<string, HTMLCanvasElement[]> }

export interface OvalGeom { W: number; H: number; r: number; s: number; sp: number; cx: number; cy: number; landscape: boolean; dpr: number; lanes: number }
export interface OvalHorse { h: HorseState; x: number; y: number; dx: number; dy: number; phase: number }
export interface OvalMark { x: number; y: number; color: string; dashed: boolean }

const STRIDE = 7; // metres per gallop cycle

export class FeltOval {
  private ground: HTMLCanvasElement | null = null;
  private sc: Scenery | null = null;
  private dust: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
  private last = 0;
  private reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  constructor(redraw: () => void) {
    void loadScenery().then((s) => { this.sc = s; redraw(); }).catch(() => undefined);
  }

  /** The table everything stands on. Drawn once per layout. */
  build(o: OvalGeom, line: { x: number; y: number }[]): void {
    const c = this.ground ?? document.createElement('canvas');
    c.width = Math.max(1, Math.round(o.W)); c.height = Math.max(1, Math.round(o.H));
    this.ground = c;
    const g = c.getContext('2d')!;
    const d = o.dpr;
    const cloth = (color: string) => {
      const p = g.createPattern(felt(160, 160, color, { r: 0, stitch: null, edge: 0 }), 'repeat')!;
      p.setTransform(new DOMMatrix().scale(0.5 * d));
      return p;
    };
    const oval = (off: number) => {
      const w = 2 * (o.r + off), l = o.s + 2 * (o.r + off);
      const [bw, bh] = o.landscape ? [l, w] : [w, l];
      g.beginPath(); g.roundRect(o.cx - bw / 2, o.cy - bh / 2, bw, bh, Math.max(1, o.r + off));
    };
    const band = o.lanes * o.sp;
    g.fillStyle = cloth('#6BA35C'); g.fillRect(0, 0, c.width, c.height);
    g.save(); g.shadowColor = 'rgba(30,18,8,.35)'; g.shadowBlur = 8 * d; g.shadowOffsetY = 3 * d;
    oval(band + 3 * d); g.fillStyle = PAPER; g.fill(); g.restore();
    oval(band); g.fillStyle = cloth('#C39A6B'); g.fill();
    // Raked dirt, then a soft shadow under the inside rail.
    g.strokeStyle = 'rgba(90,55,25,.13)'; g.lineWidth = 1.2 * d;
    for (let q = 5 * d; q < band; q += 5 * d) { oval(q); g.stroke(); }
    g.save(); oval(band); g.clip(); g.shadowColor = 'rgba(30,18,8,.5)'; g.shadowBlur = 9 * d;
    oval(0); g.fillStyle = PAPER; g.fill(); g.restore();
    oval(-3 * d); g.fillStyle = cloth('#3E6B48'); g.fill();
    g.strokeStyle = 'rgba(255,251,242,.6)'; g.lineWidth = 1.6 * d; g.setLineDash([7 * d, 6 * d]); oval(-10 * d); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(43,33,24,.55)'; g.lineWidth = 1.2 * d; oval(0); g.stroke(); oval(band + 3 * d); g.stroke();
    // The finish line, two checks deep.
    const across = o.landscape ? 1 : 0;
    line.forEach((p, i) => {
      for (let e = 0; e < 2; e++) {
        const t = 4.5 * d, a = o.sp;
        g.fillStyle = (i + e) % 2 ? INK : PAPER;
        if (across) g.fillRect(p.x - t + e * t, p.y - a / 2, t, a + 0.5); else g.fillRect(p.x - a / 2, p.y - t + e * t, a + 0.5, t);
      }
    });
    if (this.sc) {
      const tree = (img: HTMLImageElement, x: number, y: number, h: number) => {
        const w = (img.naturalWidth * h) / img.naturalHeight;
        g.fillStyle = 'rgba(30,18,8,.22)'; g.beginPath(); g.ellipse(x, y - h * 0.02, w * 0.34, h * 0.07, 0, 0, Math.PI * 2); g.fill();
        g.drawImage(img, x - w / 2, y - h, w, h);
      };
      const { tree1, tree2, tree3 } = this.sc, u = Math.min(o.r * 0.42, 56 * d);
      tree(tree1, u * 0.34, u * 1.06, u); tree(tree2, o.W - u * 0.36, u * 1.02, u * 0.95);
      tree(o.landscape ? tree1 : tree3, o.W - u * 0.36, o.H - 2 * d, u * 0.9);
    }
  }

  draw(g: CanvasRenderingContext2D, o: OvalGeom, field: OvalHorse[], art: FieldArt | null, marks: OvalMark[], you: string): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    g.clearRect(0, 0, o.W, o.H);
    if (this.ground) g.drawImage(this.ground, 0, 0);
    const u = Math.max(o.sp / 7.6, 0.84 * o.dpr); // everything scales with the lanes, down to a readable size
    const ring = (x: number, y: number, rx: number, ry: number, col: string, dashed = false) => {
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      if (dashed) g.setLineDash([5 * u, 4 * u]);
      g.strokeStyle = INK; g.lineWidth = 5 * u; g.stroke(); g.strokeStyle = col; g.lineWidth = 3 * u; g.stroke(); g.setLineDash([]);
    };
    // Lower on the screen is nearer; your horse is always on top so you never lose it.
    const order = [...field].sort((a, b) => Number(a.h.isPlayer) - Number(b.h.isPlayer) || a.y - b.y);
    let me: OvalHorse | null = null;
    let head = 0;
    for (const f of order) {
      const { h, x, y } = f;
      const mine = h.isPlayer;
      const m = Math.hypot(f.dx, f.dy) || 1, ux = f.dx / m, uy = f.dy / m;
      const side = Math.abs(ux) > 0.42;
      // If the right view isn't drawn yet, any view of the horse beats a counter.
      const want = side ? 'run' : uy < 0 ? 'back' : 'front';
      const kind = art && ([want, 'run', 'back', 'front'] as const).find((k) => art[k].get(h.def.id)?.length);
      const poses = kind ? art![kind].get(h.def.id) : undefined;
      const flat = kind === 'run'; // the side-on art
      const w = (flat ? (mine ? 60 : 52) : mine ? 46 : 40) * u;
      if (mine) { me = f; ring(x, y, 20 * u, 9 * u, FLASH); }
      if (h.boxed && Math.floor(now / 250) % 2 === 0) ring(x, y, 22 * u, 11 * u, '#FF5A3C');
      if (h.surgeT > 0) { // speed lines after a whip
        g.strokeStyle = INK; g.lineWidth = 2 * u; g.globalAlpha = 0.7;
        for (const q of [-1, 0, 1]) { const sx = x - ux * 24 * u - uy * q * 6 * u, sy = y - 12 * u - uy * 14 * u + ux * q * 7 * u; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - ux * 15 * u, sy - uy * 15 * u); g.stroke(); }
        g.globalAlpha = 1;
      }
      if (!poses?.length) { this.token(g, f, u); if (mine) head = 16 * u; continue; }
      const n = poses.length;
      const img = this.small(poses[Math.floor((((f.phase / STRIDE + h.post * 0.37) % 1) + 1) * n) % n], Math.ceil(w));
      const ht = (w * img.height) / img.width;
      g.fillStyle = 'rgba(43,33,24,.26)'; g.beginPath(); g.ellipse(x, y, w * (flat ? 0.36 : 0.3), w * 0.07 + 1, 0, 0, Math.PI * 2); g.fill();
      g.save();
      g.translate(x, y + 3 * u);
      if (flat) { // lean into the slope of the turn, like paper swinging round
        g.rotate(Math.atan2(uy, Math.abs(ux)) * 0.45 * (ux < 0 ? -1 : 1));
        if (ux < 0) g.scale(-1, 1);
      }
      g.drawImage(img, -w / 2, -ht * (flat ? 0.985 : 0.96), w, ht);
      g.restore();
      // Saddle number, to match the strip above the track.
      if (mine) head = ht * 0.98; else this.chip(g, x - (flat ? Math.sign(ux) * w * 0.12 : 0), y - ht * (flat ? 0.4 : 0.34), 5.4 * u, h);
      if (dt && !this.reduced && h.speed > 2 && Math.random() < 0.3) this.dust.push({ x: x - ux * 14 * u, y: y - uy * 8 * u, vx: (Math.random() - 0.5) * 10 * u, vy: (-8 - Math.random() * 12) * u, r: 2.6 * u * (0.6 + Math.random()), life: 1 });
    }
    this.dust = this.dust.filter((p) => (p.life -= dt * 1.8) > 0);
    for (const p of this.dust) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      g.fillStyle = `rgba(232,206,168,${0.5 * p.life})`; g.beginPath(); g.arc(p.x, p.y, p.r * (1.7 - p.life * 0.7), 0, Math.PI * 2); g.fill();
    }
    for (const k of marks) ring(k.x, k.y, 14 * u, 8 * u, k.color, k.dashed);
    if (me && you) {
      const size = 10 * Math.max(1, u / o.dpr) * o.dpr;
      g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(you).width + size * 1.1, hh = size * 1.6;
      const x = Math.max(w / 2 + 3, Math.min(o.W - w / 2 - 3, me.x)), y = Math.max(hh / 2 + 2, me.y - head - hh * 0.35);
      g.beginPath(); g.roundRect(x - w / 2, y - hh / 2, w, hh, hh / 2);
      g.fillStyle = FLASH; g.fill(); g.strokeStyle = INK; g.lineWidth = 2 * o.dpr; g.stroke();
      g.fillStyle = INK; g.fillText(you, x, y + 0.5);
    }
  }

  /** Each pose shrunk once, cleanly, to the size it's shown at. */
  private shrunk = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
  private small(img: HTMLCanvasElement, w: number): HTMLCanvasElement {
    let c = this.shrunk.get(img);
    if (c?.width === w || img.width <= w) return c?.width === w ? c : img;
    let src = img;
    // Halving in steps keeps thin outlines from breaking up.
    while (src.width / 2 >= w) { const q = document.createElement('canvas'); q.width = Math.round(src.width / 2); q.height = Math.round(src.height / 2); q.getContext('2d')!.drawImage(src, 0, 0, q.width, q.height); src = q; }
    c = document.createElement('canvas');
    c.width = w; c.height = Math.round((w * img.height) / img.width);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    this.shrunk.set(img, c);
    return c;
  }

  private chip(g: CanvasRenderingContext2D, x: number, y: number, r: number, h: HorseState): void {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = h.def.color; g.fill(); g.strokeStyle = PAPER; g.lineWidth = r * 0.24; g.stroke();
    g.fillStyle = light(h.def.color) ? INK : PAPER;
    g.font = `900 ${r * 1.35}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(h.def.number), x, y + r * 0.06);
  }

  /** Plain counter, for the moment before a horse's felt is ready. */
  private token(g: CanvasRenderingContext2D, f: OvalHorse, u: number): void {
    this.chip(g, f.x, f.y, (f.h.isPlayer ? 13 : 10) * u, f.h);
  }
}

export function light(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}
