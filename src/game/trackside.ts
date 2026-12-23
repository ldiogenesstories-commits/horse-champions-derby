// The side-on world shared by the stride start and the home stretch: a scrolling felt
// racetrack, plus the comic lettering, bursts and speed lines drawn over it.
import { felt } from './gateScene';
import { loadScenery, tileRun, tileX, type Scenery } from './scenery';

export const INK = '#2B2118';
export const PAPER = '#FFFBF2';
export const FLASH = '#FFD23F';
export const RED = '#E63B2E';
export const FONT = 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const ease = (t: number): number => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const slam = (t: number): number => 1 + 1.4 * Math.pow(1 - clamp(t), 3);

type G = CanvasRenderingContext2D;

export function comic(g: G, text: string, x: number, y: number, size: number, fill: string, rot = 0, k = 1): void {
  g.save();
  g.translate(x, y); g.rotate(rot); g.scale(k, k);
  g.font = `italic 900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = size * 0.26;
  g.strokeText(text, size * 0.05, size * 0.07); g.strokeText(text, 0, 0);
  g.fillStyle = fill; g.fillText(text, 0, 0);
  g.restore();
}

export function star(g: G, x: number, y: number, r: number, fill: string, spin: number): void {
  g.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + spin;
    const q = i % 2 ? r * 0.62 : r * (1 + 0.18 * Math.sin(i * 2.7));
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8);
  }
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
}

/** Speed lines from `inner` px outward. */
export function rays(g: G, cx: number, cy: number, inner: number, alpha: number, spin: number, far: number, col = INK, n = 46): void {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha = Math.min(1, alpha); g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin + Math.sin(i * 7.3) * 0.05;
    const w = 0.012 + 0.016 * Math.abs(Math.sin(i * 3.1));
    const r = inner * (0.85 + 0.4 * Math.abs(Math.sin(i * 5.7)));
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.lineTo(cx + Math.cos(a - w) * far, cy + Math.sin(a - w) * far);
    g.lineTo(cx + Math.cos(a + w) * far, cy + Math.sin(a + w) * far);
    g.fill();
  }
  g.restore();
}

/** Halftone dots; `size` gives the radius at u, v (0-1 across and down). */
export function dots(g: G, x: number, y: number, w: number, h: number, step: number, col: string, size: (u: number, v: number) => number): void {
  g.fillStyle = col;
  for (let j = 0; j * step < h; j++) for (let i = 0; i * step < w + step; i++) {
    const r = size((i * step) / w, (j * step) / h);
    if (r > 0.3) { g.beginPath(); g.arc(x + i * step + ((j % 2) * step) / 2, y + j * step, r, 0, Math.PI * 2); g.fill(); }
  }
}

/** A slanted ink slash with lettering that slams across; k = 0 (off screen) to 1 (in place). */
export function band(g: G, y: number, col: string, text: string, k: number, VW: number): void {
  const x = -VW * 1.4 * (1 - ease(k));
  g.save();
  g.translate(x, y); g.transform(1, -0.1, 0, 1, 0, VW * 0.05);
  g.fillStyle = INK; g.fillRect(-60, -40, VW + 120, 80);
  g.fillStyle = col; g.fillRect(-60, -33, VW + 120, 66);
  g.restore();
  comic(g, text, VW / 2 + x, y, Math.min(40, 620 / text.length), PAPER, -0.1);
}

export function ellipse(g: G, x: number, y: number, rx: number, ry: number, col: string, alpha = 1): void {
  g.globalAlpha = alpha;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
  g.strokeStyle = col; g.lineWidth = 5; g.stroke();
  g.globalAlpha = 1;
}

/** A felt horse standing on (x, y), `w` wide, with its shadow. */
export function horseAt(g: G, img: HTMLCanvasElement, x: number, y: number, w: number): void {
  const h = (w * img.height) / img.width;
  g.fillStyle = 'rgba(43,33,24,.28)';
  g.beginPath(); g.ellipse(x, y, w * 0.38, w * 0.05, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(img, x - w / 2, y + w * 0.017 - h * 0.965, w, h);
}

/** Kicked-up dirt. */
export class Dust {
  private p: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
  burst(x: number, y: number, n: number): void { for (let k = 0; k < n; k++) this.p.push({ x, y, vx: (Math.random() - 0.5) * 240, vy: -40 - Math.random() * 90, r: 6 + Math.random() * 9, life: 1 }); }
  kick(x: number, y: number, r = 7): void { this.p.push({ x, y, vx: -60 - Math.random() * 60, vy: -20 - Math.random() * 40, r: r + Math.random() * 9, life: 1 }); }
  draw(g: G, dt: number, drift: number): void {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const d = this.p[i];
      d.life -= dt * 1.8;
      if (d.life <= 0) { this.p.splice(i, 1); continue; }
      d.x += (d.vx - drift) * dt; d.y += d.vy * dt;
      g.fillStyle = `rgba(232,206,168,${0.7 * d.life})`;
      g.beginPath(); g.arc(d.x, d.y, d.r * (1.7 - d.life * 0.7), 0, Math.PI * 2); g.fill();
    }
  }
}

export interface Trackside {
  /** Behind everything, in screen units. */
  sky: (g: G, w: number, h: number, horizon: number, night: boolean) => void;
  /** The world from x = L to R, with the rail at y = `rail`; `px` is how far it has scrolled. */
  world: (g: G, o: { L: number; R: number; px: number; rail: number; deep: number; night: boolean; crowd?: number }) => void;
  art: () => Scenery | null;
}

export function makeTrackside(): Trackside {
  let sc: Scenery | null = null;
  void loadScenery().then((s) => { sc = s; }).catch(() => undefined);
  const dirt = felt(160, 160, '#C39A6B', { r: 0, stitch: null, edge: 0 });
  const turf = felt(160, 160, '#5F9A55', { r: 0, stitch: null, edge: 0 });
  return {
    art: () => sc,
    sky(g, w, h, horizon, night) {
      const sky = g.createLinearGradient(0, 0, 0, Math.max(1, horizon));
      if (night) { sky.addColorStop(0, '#1B2547'); sky.addColorStop(1, '#4A5B8C'); } else { sky.addColorStop(0, '#6FB3D2'); sky.addColorStop(1, '#E6F1EE'); }
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
    },
    world(g, { L, R, px, rail, deep, night, crowd = 0 }) {
      const at = (par: number) => -px * par;
      if (sc) {
        if (!night) g.drawImage(sc.sun, L + (R - L) * 0.54, rail - 232, 58, 58);
        tileRun(g, [{ img: sc.cloud1, height: 42, gap: 120 }, { img: sc.cloud2, height: 34, gap: 150 }], L, R, at(0.03), rail - 172);
        tileX(g, sc.hills, L, R, at(0.1), rail - 26, 104);
        tileRun(g, [{ img: sc.stands, height: 122, gap: 6 }, { img: sc.tree1, height: 112, gap: 6 }, { img: sc.tree2, height: 118, gap: 6 }], L, R, at(0.38), rail - 18 - crowd);
      }
      const cloth = (img: HTMLCanvasElement, par: number, y: number, h: number) => {
        const p = g.createPattern(img, 'repeat')!;
        p.setTransform(new DOMMatrix().translate(at(par) % 160, 0).scale(0.5));
        g.fillStyle = p; g.fillRect(L, y, R - L, h);
      };
      cloth(turf, 0.8, rail - 24, 40);
      cloth(dirt, 1, rail, deep);
      const shade = g.createLinearGradient(0, rail, 0, rail + 398);
      shade.addColorStop(0, 'rgba(60,34,14,.42)'); shade.addColorStop(0.3, 'rgba(60,34,14,.04)'); shade.addColorStop(1, 'rgba(60,34,14,.34)');
      g.fillStyle = shade; g.fillRect(L, rail, R - L, deep);
      g.strokeStyle = 'rgba(90,55,25,.2)'; g.lineWidth = 2; g.lineCap = 'round';
      for (let q = 0; q < 26; q++) {
        const x = R - ((px + q * 137) % (R - L)), y = rail + 14 + ((q * 53) % 260);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 34, y); g.stroke();
      }
      if (sc) tileX(g, sc.fence, L, R, at(1), rail + 10, 38, true, -3);
    },
  };
}
