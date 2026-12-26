// Rare coat patterns, laid over any coat colour. Each one is painted once across the whole
// horse, then every puppet piece takes its share, so patches and seams run on over the joints.
import { makeRng } from '../sim/rng';

import { patternOf, type PatternId } from '../sim/coatGenes';
import type { HorseDef } from '../sim/types';

export type PuppetView = 'side' | 'front' | 'back';

export interface CoatColors { body: string; shade: string; mane: string }
export interface CoatPattern {
  id: PatternId;
  name: string;
  /** The colours under the pattern, from the horse's own coat. */
  base: (c: CoatColors) => CoatColors;
  paint: (g: CanvasRenderingContext2D, c: CoatColors, view: PuppetView, rng: () => number) => void;
}

/** The painted area, in puppet units around the hips (the side view faces left). */
export const BOX = { x: -1100, y: -900, w: 2000, h: 2000 };

const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const mix = (a: string, b: string, t: number): string => {
  const x = rgb(a), y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
const bright = (h: string): number => { const [r, g, b] = rgb(h); return 0.3 * r + 0.59 * g + 0.11 * b; };
const flood = (g: CanvasRenderingContext2D, color: string): void => { g.fillStyle = color; g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h); };

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, points: number, turn = 0, inner = 0.42): void {
  g.beginPath();
  for (let k = 0; k < points * 2; k++) {
    const a = turn - Math.PI / 2 + (k * Math.PI) / points;
    const rr = k % 2 ? r * inner : r;
    g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.closePath(); g.fill();
}

/** A soft round-cornered blot, for spots and patches. */
function blot(g: CanvasRenderingContext2D, x: number, y: number, r: number, rng: () => number): void {
  const n = 9, off = Array.from({ length: n }, () => 0.78 + rng() * 0.4);
  const at = (i: number): [number, number] => { const a = (i / n) * Math.PI * 2, q = r * off[((i % n) + n) % n]; return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.9]; };
  const mid = (i: number): [number, number] => { const p = at(i), q = at(i + 1); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
  g.beginPath(); g.moveTo(...mid(0));
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(...at(i), ...mid(i));
  g.closePath(); g.fill();
}

/** Where the eyes, nose and mouth are: patterns stay off it so the horse's expression reads. */
const FACE: Record<PuppetView, [number, number, number, number] | null> = { side: [-740, -390, 215, 215], front: [0, -300, 150, 330], back: null };
const onFace = (view: PuppetView, x: number, y: number): boolean => { const f = FACE[view]; return !!f && ((x - f[0]) / f[2]) ** 2 + ((y - f[1]) / f[3]) ** 2 < 1; };
function clearFace(g: CanvasRenderingContext2D, view: PuppetView, color: string): void {
  const f = FACE[view];
  if (!f) return;
  g.fillStyle = color; g.beginPath(); g.ellipse(f[0], f[1], f[2], f[3], 0, 0, 7); g.fill();
}

/** Uneven quilt squares: corner points of a wobbly grid. */
function grid(rng: () => number, step: number, wobble: number): { cols: number; rows: number; pt: (i: number, j: number) => [number, number] } {
  const cols = Math.ceil(BOX.w / step), rows = Math.ceil(BOX.h / step);
  const pts = Array.from({ length: (cols + 1) * (rows + 1) }, (_, n) => [
    BOX.x + (n % (cols + 1)) * step + (rng() - 0.5) * wobble * step,
    BOX.y + Math.floor(n / (cols + 1)) * step + (rng() - 0.5) * wobble * step,
  ] as [number, number]);
  return { cols, rows, pt: (i, j) => pts[j * (cols + 1) + i] };
}

export const PATTERNS: Record<PatternId, CoatPattern> = {
  // A quiet quilt: big felt scraps in shades of the horse's own coat, with one or two accents.
  patchwork: {
    id: 'patchwork', name: 'Patchwork', base: (c) => c,
    paint: (g, c, view, rng) => {
      const step = 235;
      const { cols, rows, pt } = grid(rng, step, 0.3);
      // Light coats need deeper scraps and darker thread to show the quilt at all.
      const light = bright(c.body) > 135;
      const thread = light ? 'rgba(110,72,40,0.75)' : 'rgba(255,246,224,0.8)';
      const own = light ? [c.body, mix(c.body, '#FFFFFF', 0.45), mix(c.body, '#7A4A28', 0.38), mix(c.body, '#7A4A28', 0.18)]
        : [c.body, mix(c.body, '#FFFFFF', 0.2), mix(c.body, c.shade, 0.55), mix(c.body, '#EADBC0', 0.45)];
      // Accents are softened toward the coat, so they sit in it instead of shouting.
      const scraps = [...own, ...own, mix('#6E8F8C', c.body, 0.25), mix(light ? '#B5654A' : '#D9B36A', c.body, 0.25)];
      let last = -1;
      const above: number[] = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        let k = Math.floor(rng() * scraps.length);
        while (scraps[k] === scraps[last] || scraps[k] === scraps[above[i]]) k = (k + 1) % scraps.length;
        last = k; above[i] = k;
        g.fillStyle = scraps[k]; g.strokeStyle = scraps[k]; g.lineWidth = 3;
        g.beginPath(); g.moveTo(...pt(i, j)); g.lineTo(...pt(i + 1, j)); g.lineTo(...pt(i + 1, j + 1)); g.lineTo(...pt(i, j + 1)); g.closePath(); g.fill(); g.stroke();
      }
      const seams = (dx: number): void => {
        g.beginPath();
        for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) { const p = pt(i, j), q = pt(i + 1, j); g.moveTo(p[0], p[1] + dx); g.lineTo(q[0], q[1] + dx); }
        for (let i = 0; i <= cols; i++) for (let j = 0; j < rows; j++) { const p = pt(i, j), q = pt(i, j + 1); g.moveTo(p[0] + dx, p[1]); g.lineTo(q[0] + dx, q[1]); }
        g.stroke();
      };
      g.lineWidth = 5; g.strokeStyle = 'rgba(43,33,24,0.35)'; seams(0);
      g.setLineDash([17, 13]); g.lineCap = 'round'; g.lineWidth = 4.5; g.strokeStyle = thread; seams(10);
      g.setLineDash([]);
      // A calmer face: the horse's own colour with a single patch, so its expression still reads.
      clearFace(g, view, c.body);
      if (view === 'side') { g.fillStyle = c.body; g.fillRect(-900, -640, 370, 270); }
      if (view === 'side') {
        g.fillStyle = mix(c.body, '#EADBC0', 0.45); g.strokeStyle = thread; g.lineWidth = 4.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-640, -560); g.lineTo(-545, -535); g.lineTo(-540, -385); g.lineTo(-625, -372); g.closePath(); g.fill();
        g.setLineDash([15, 12]); g.stroke(); g.setLineDash([]);
      }
    },
  },
  // A snowy blanket over the back and rump, with spots of the horse's own colour showing through.
  snowcap: {
    id: 'snowcap', name: 'Snowcap', base: (c) => (bright(c.body) > 165 ? { ...c, body: mix(c.body, '#6B5A48', 0.45) } : c),
    paint: (g, c, view, rng) => {
      flood(g, c.body);
      const snow = '#FFFDF6';
      g.fillStyle = snow;
      if (view === 'side') {
        g.beginPath(); g.moveTo(-60, -420);
        g.bezierCurveTo(-120, -150, -60, 40, 60, 70); g.bezierCurveTo(130, 190, 170, 330, 300, 330); g.bezierCurveTo(420, 330, 520, 260, 560, 100); g.lineTo(560, -420);
        g.closePath(); g.fill();
        // Drifted, flaky edge.
        for (let n = 0; n < 64; n++) { const t = rng(); const x = -90 + t * 430, y = t < 0.3 ? -190 + (t / 0.3) * 250 : 60 + (t - 0.3) * 400; blot(g, x + (rng() - 0.5) * 100, y + (rng() - 0.5) * 100, 7 + rng() * 17, rng); }
      } else if (view === 'back') flood(g, snow);
      else for (let n = 0; n < 60; n++) blot(g, -260 + rng() * 520, -420 + rng() * 900, 6 + rng() * 14, rng);
      g.fillStyle = c.shade;
      if (view !== 'front') for (let n = 0, tries = 0; n < (view === 'side' ? 44 : 60) && tries < 900; tries++) {
        const x = view === 'side' ? -40 + rng() * 440 : -400 + rng() * 800, y = view === 'side' ? -215 + rng() * 500 : -500 + rng() * 900;
        if (view === 'side' && y > -40 + (x + 40) * 0.75) continue;
        blot(g, x, y, 10 + rng() * rng() * 24, rng); n++;
      }
    },
  },
  // Midnight felt with stitched stars, thickest over the back, and a pale moonlit mane.
  starry: {
    id: 'starry', name: 'Starry Night', base: () => ({ body: '#26356E', shade: '#18224C', mane: '#C9D4F5' }),
    paint: (g, _c, view, rng) => {
      const sky = g.createLinearGradient(0, -420, 0, 700);
      sky.addColorStop(0, '#1D2760'); sky.addColorStop(0.45, '#33479A'); sky.addColorStop(0.8, '#6A5BB5'); sky.addColorStop(1, '#8F7CCB');
      g.fillStyle = sky; g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      for (let n = 0; n < 900; n++) { g.fillStyle = rng() < 0.7 ? '#EAF0FF' : '#FFE9A8'; g.globalAlpha = 0.55 + rng() * 0.45; g.beginPath(); g.arc(BOX.x + rng() * BOX.w, BOX.y + rng() * BOX.h, 2.5 + rng() * 3.5, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      const put: [number, number][] = [];
      for (let tries = 0; tries < 2600 && put.length < 170; tries++) {
        const x = BOX.x + rng() * BOX.w, y = BOX.y + rng() * BOX.h;
        if (onFace(view, x, y) || put.some(([a, b]) => Math.hypot(a - x, b - y) < 96)) continue;
        put.push([x, y]);
        const r = 13 + rng() * rng() * 26;
        g.fillStyle = '#FFD86B'; star(g, x, y, r, 5, rng() * 0.8);
        if (r > 24) { g.strokeStyle = '#FFF3C4'; g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); g.arc(x, y, r + 11, 0, 7); g.stroke(); g.setLineDash([]); }
      }
    },
  },
  // Stone swirls: pale bands and fine dark veins winding through the coat.
  marble: {
    id: 'marble', name: 'Marble', base: (c) => ({ body: mix(c.body, '#F3EEE4', 0.62), shade: mix(c.shade, '#E4DDD0', 0.4), mane: mix(c.mane, '#5A5148', 0.25) }),
    paint: (g, c, _v, rng) => {
      flood(g, c.body);
      const deep = mix(c.shade, '#3A3431', 0.35);
      const p = Array.from({ length: 6 }, () => rng() * 7);
      const bend = (x: number, y: number): number => 80 * Math.sin(x / 210 + p[0]) + 46 * Math.sin(y / 130 + x / 320 + p[1]) + 22 * Math.sin(x / 62 + p[2]) + 10 * Math.sin(x / 27 + p[3]);
      const line = (y0: number, slope: number, w: number, color: string, alpha: number): void => {
        g.strokeStyle = color; g.globalAlpha = alpha; g.lineCap = 'round';
        let prev: [number, number] | null = null;
        for (let x = BOX.x; x <= BOX.x + BOX.w; x += 12) {
          const y = y0 + x * slope + bend(x, y0);
          if (prev) { g.lineWidth = Math.max(1.5, w * (0.55 + 0.45 * Math.sin(x / 95 + y0))); g.beginPath(); g.moveTo(...prev); g.lineTo(x, y); g.stroke(); }
          prev = [x, y];
        }
      };
      for (let y = BOX.y - 700; y < BOX.y + BOX.h + 700; y += 128) {
        line(y + rng() * 30, 0.5, 58, '#FFFFFF', 0.5);
        line(y + 62 + rng() * 26, 0.5, 34, deep, 0.42);
        line(y + 78 + rng() * 20, 0.5, 9, deep, 0.85);
        if (rng() < 0.6) line(y + 20 + rng() * 40, -0.35, 5, deep, 0.6);
      }
      g.globalAlpha = 1;
    },
  },
  // A dark coat mended with gold thread, like a repaired bowl.
  goldstitch: {
    id: 'goldstitch', name: 'Gold Stitch', base: (c) => ({ body: mix(c.body, '#2A2230', 0.55), shade: mix(c.shade, '#1B1620', 0.6), mane: '#D9A43A' }),
    paint: (g, c, view, rng) => {
      flood(g, c.body);
      const { cols, rows, pt } = grid(rng, 205, 0.95);
      const crack = (a: [number, number], b: [number, number]): void => {
        const pts: [number, number][] = [a];
        for (let k = 1; k < 5; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / 5 + (rng() - 0.5) * 34, a[1] + ((b[1] - a[1]) * k) / 5 + (rng() - 0.5) * 34]);
        pts.push(b);
        for (const [w, col] of [[17, mix(c.body, '#000000', 0.45)], [11, '#F2B632'], [4, '#FFE9A0']] as [number, string][]) {
          g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round';
          g.beginPath(); pts.forEach((q, k) => (k ? g.lineTo(...q) : g.moveTo(...q))); g.stroke();
        }
        // Little stitches across the seam.
        g.strokeStyle = '#F2B632'; g.lineWidth = 5;
        for (let k = 1; k < 5; k++) { const [x, y] = pts[k], d = Math.atan2(pts[k + 1][1] - y, pts[k + 1][0] - x) + Math.PI / 2; g.beginPath(); g.moveTo(x - Math.cos(d) * 15, y - Math.sin(d) * 15); g.lineTo(x + Math.cos(d) * 15, y + Math.sin(d) * 15); g.stroke(); }
      };
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        if (i < cols && rng() < 0.72) crack(pt(i, j), pt(i + 1, j));
        if (j < rows && rng() < 0.72) crack(pt(i, j), pt(i, j + 1));
      }
      clearFace(g, view, c.body);
    },
  },
  // A few simple felt daisies, all one colour, on the shoulder and rump.
  wildflower: {
    id: 'wildflower', name: 'Wildflower', base: (c) => c,
    paint: (g, c, view, rng) => {
      flood(g, c.body);
      const petal = bright(c.body) > 150 ? '#D9688A' : '#FFF6E0';
      const spots: [number, number, number][] = view === 'side'
        ? [[150, -95, 40], [262, -20, 30], [165, 40, 25], [-20, -120, 28], [-120, 15, 25], [-395, 10, 40], [-300, -75, 27], [-330, 105, 25], [215, 230, 27], [-375, 235, 25]]
        : view === 'front' ? [[-105, 190, 36], [85, 130, 28], [100, 280, 30], [-60, 330, 24]] : [[-170, -110, 38], [185, -40, 32], [-120, 110, 26], [150, 160, 26]];
      for (const [x, y, r] of spots) {
        const turn = rng() * 6;
        g.fillStyle = petal; g.strokeStyle = 'rgba(43,33,24,0.35)'; g.lineWidth = 3;
        for (let k = 0; k < 5; k++) {
          const a = turn + (k * Math.PI * 2) / 5;
          g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, r * 0.42, a, 0, 7); g.fill(); g.stroke();
        }
        g.fillStyle = '#F2B632'; g.beginPath(); g.arc(x, y, r * 0.32, 0, 7); g.fill();
      }
    },
  },
};

/** The pattern a horse is wearing (a speckled rival never has one). */
export function wornPattern(def: HorseDef): CoatPattern | undefined {
  const id = def.speckled ? null : patternOf(def);
  return id ? PATTERNS[id] : undefined;
}

const SCALE = 0.5;
const cache = new Map<string, HTMLCanvasElement>();
/** The whole pattern as one picture (half size), ready for each piece to take its share. */
export function patternCloth(id: PatternId, colors: CoatColors, view: PuppetView): HTMLCanvasElement {
  const key = `${id}:${colors.body}:${view}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = BOX.w * SCALE; c.height = BOX.h * SCALE;
  const g = c.getContext('2d')!;
  g.scale(SCALE, SCALE); g.translate(-BOX.x, -BOX.y);
  let seed = 11;
  for (const ch of id + view) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  PATTERNS[id].paint(g, colors, view, makeRng(seed));
  // A race can hold several patterned horses, but keep phones light.
  if (cache.size > 7) cache.delete(cache.keys().next().value!);
  cache.set(key, c);
  return c;
}
