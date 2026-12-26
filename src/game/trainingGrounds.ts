// The Training Stadium's grounds: once the upgrade is bought, a private training track lies past the
// ranch's training gate. From the pasture you only glimpse its near edge; when the horse heads out to a
// drill the camera follows it through the arch and onto the track. Positions are ranch units
// (x across, y = depth); `sy` turns depth into a height on screen.
import { drawArt, ranchImg, type RanchArt } from './ranchArt';

const INK = '#2B2118';
type G = CanvasRenderingContext2D;
type Sy = (y: number) => number;

/** How far right the view reaches while roaming: a glimpse (a wide screen needs a little more, to keep the arch clear of the buttons). */
export const glimpseX = (viewW: number): number => (viewW > 700 ? 2590 : 2490);
/** ...and while the horse is out on the grounds. */
export const GROUNDS_X = 3000;
/** The arch's far post stands inside the pasture. */
export const ARCH_POST = { x: 2293, y: 414, r: 18 };

/** The oval's middle; its far half is always off screen, so it reads as a much bigger place. */
const OVAL = { x: 2960, y: 505 };
const OUTER = { rx: 478, ry: 332 };
const INNER = { rx: 288, ry: 178 };
const HEDGE_W = 156;

const ART: RanchArt[] = ['t_arch_far', 't_arch_near', 't_hut', 't_stalls', 't_cone', 't_jump', 't_oats', 't_water', 't_hay', 't_pole_r', 't_pole_b', 't_post', 't_hedge', 't_flag', 't_lamp'];
export function preloadGrounds(): void { for (const a of ART) ranchImg(a); }

// ---------- The way out: through the arch, then down and round onto the near straight ----------
const PATH: { x: number; y: number; d: number }[] = [];
{
  const add = (x: number, y: number): void => { const p = PATH[PATH.length - 1]; PATH.push({ x, y, d: p ? p.d + Math.hypot(x - p.x, y - p.y) : 0 }); };
  add(2210, 480); add(2470, 486);
  const [a, b, c, e] = [[2470, 486], [2590, 489], [2602, 700], [2800, 737]];
  for (let i = 1; i <= 24; i++) {
    const t = i / 24; const u = 1 - t;
    const at = (k: number) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * e[k];
    add(at(0), at(1));
  }
  add(2900, 752); add(3100, 758);
}
/** Where the horse is, `d` units along the way out from the gate. */
export function groundsPath(d: number): { x: number; y: number } {
  const i = Math.max(1, PATH.findIndex((p) => p.d >= d));
  const b = d >= PATH[PATH.length - 1].d ? PATH[PATH.length - 1] : PATH[i]; const a = PATH[PATH.indexOf(b) - 1];
  const k = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d)));
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
/** Past the arch (pick up the pace), where the screen wipes away, and where the horse starts from on the way home. */
export const PATH_ARCH = 230;
export const PATH_WIPE = 750;
export const PATH_HOME = 540;

// ---------- drawing ----------
const box = (g: G, x: number, y: number, w: number, h: number, fill: string, r = 2): void => {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
};
const poly = (g: G, pts: [number, number][], fill: string): void => {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = fill; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
};

/** The dirt, drawn on the grass before anything that stands on it. */
export function drawGroundsFloor(g: G, sy: Sy, x1: number): void {
  if (x1 < 2340) return;
  const cy = sy(OVAL.y);
  const oval = (rx: number, ry: number): void => { g.beginPath(); g.ellipse(OVAL.x, cy, rx, sy(OVAL.y + ry) - cy, 0, 0, Math.PI * 2); };
  g.lineCap = 'round';
  g.strokeStyle = '#D9C095'; g.lineWidth = 46; g.beginPath(); g.moveTo(2350, sy(470)); g.lineTo(2530, sy(486)); g.stroke();
  oval(OUTER.rx, OUTER.ry); g.fillStyle = '#CFAE80'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(43,33,24,.4)'; g.stroke();
  // The path runs over the track's edge at the way in.
  g.strokeStyle = '#CFAE80'; g.lineWidth = 40; g.beginPath(); g.moveTo(2500, sy(484)); g.lineTo(2530, sy(488)); g.stroke();
  oval(INNER.rx, INNER.ry); g.fillStyle = '#76A661'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(43,33,24,.4)'; g.stroke();
  // Harrowed lanes, stitched.
  g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,250,235,.75)';
  oval(350, 230); g.stroke(); oval(415, 282); g.stroke(); g.setLineDash([]);
  // Hoof prints from this morning's work.
  g.strokeStyle = 'rgba(95,62,34,.45)'; g.lineWidth = 2.5;
  for (let i = 0; i < 40; i++) {
    const a = 1.5 + i * 0.085; const k = i % 2 ? 384 : 370;
    const x = OVAL.x + k * Math.cos(a); if (x > x1 + 10) continue;
    g.beginPath(); g.arc(x, sy(OVAL.y + k * 0.67 * Math.sin(a)), 5, a - 0.4, a + 3.6); g.stroke();
  }
}

/** A stretch of running rail round the oval, from angle a0 to a1 (`gap`: opening at the way in). */
function rail(g: G, sy: Sy, x1: number, rx: number, ry: number, a0: number, a1: number, gap = 0): void {
  const n = Math.round((a1 - a0) * 14); const H = 20;
  const runs: [number, number][][] = [[]]; const posts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const x = OVAL.x + rx * Math.cos(a);
    if (Math.abs(a - Math.PI) < gap || x > x1 + 40) { if (runs[runs.length - 1].length) runs.push([]); continue; }
    const y = sy(OVAL.y + ry * Math.sin(a));
    runs[runs.length - 1].push([x, y - H]);
    if (i % 4 === 0) posts.push([x, y]);
  }
  g.beginPath();
  for (const r of runs) r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  g.lineWidth = 5; g.strokeStyle = '#FBE5BA'; g.stroke();
  g.lineCap = 'butt'; g.setLineDash([4, 4]); g.lineWidth = 1; g.strokeStyle = '#B8893F'; g.stroke(); g.setLineDash([]);
  for (const [x, y] of posts) drawArt(g, 't_post', x, y + 3, 9);
}

function hedge(g: G, y: number, x0: number, x1: number): void {
  for (let x = 2400; x < x1; x += HEDGE_W - 10) if (x + HEDGE_W > x0) drawArt(g, 't_hedge', x + HEDGE_W / 2, y, HEDGE_W);
}

/** The stopwatch house, up on its stand. */
function tower(g: G, b: number): void {
  const H = 84; const l = 2508; const r = 2590; const dx = 30; const dy = 36; const top = b - H;
  const leg = (x: number, y: number): void => box(g, x, y - H, 10, H, '#8A5A36');
  leg(l + dx, b - dy); leg(r - 10 + dx, b - dy);
  g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(l + 6, b - 8); g.lineTo(r - 6, top + 8); g.moveTo(r - 6, b - 8); g.lineTo(l + 6, top + 8); g.stroke();
  leg(l, b); leg(r - 10, b);
  poly(g, [[l - 8, top - 12], [r + 8, top - 12], [r + 8 + dx, top - 12 - dy], [l - 8 + dx, top - 12 - dy]], '#D9B383');
  poly(g, [[r + 8, top - 12], [r + 8 + dx, top - 12 - dy], [r + 8 + dx, top - dy], [r + 8, top]], '#A67C50');
  box(g, l - 8, top - 12, r - l + 16, 12, '#C79A6B');
  drawArt(g, 't_hut', 2567, b - 97, 118.3);
}

/** The word on the arch, tilted with the board and always inside it, whatever the language. */
function archWord(g: G, y: number, word: string): void {
  const ROOM = 82; // the board's width inside its stitching
  g.save();
  g.translate(2351, y - 196); g.transform(1, 0.12, 0, 1, 0, 0); // the board slopes down to the right
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 31px system-ui, sans-serif';
  const w = g.measureText(word).width || 1;
  const squeeze = Math.max(0.46, Math.min(0.8, ROOM / w)); // seen from the side, so letters look narrow
  const size = Math.min(1, ROOM / (w * squeeze));
  g.scale(squeeze * size, size);
  g.fillText(word, 0, 0);
  g.restore();
}

/** Everything that stands on the grounds, to be sorted by depth with the horse. */
export function groundsItems(g: G, sy: Sy, x0: number, x1: number, word: string): { y: number; draw: () => void }[] {
  if (x1 < 2230) return [];
  const PI = Math.PI;
  const at = (art: RanchArt, x: number, y: number, w: number, drop = 0) => ({ y, draw: () => { if (x + w > x0 && x - w < x1) drawArt(g, art, x, sy(y) + drop, w); } });
  const items = [
    { y: 420, draw: () => { drawArt(g, 't_arch_far', 2292.6, sy(420) + 5.7, 53.8); } },
    { y: 549, draw: () => { drawArt(g, 't_arch_near', 2389.1, sy(420) + 87.3, 142.1); archWord(g, sy(420), word); } },
  ];
  if (x1 < 2380) return items;
  return [...items,
    { y: 105, draw: () => hedge(g, sy(105), x0, x1) },
    { y: 185, draw: () => tower(g, sy(200)) },
    { y: 188, draw: () => rail(g, sy, x1, 484, 338, PI, 2 * PI, 0.2) },
    at('t_stalls', 2799, 262, 177.5, 4),
    { y: 330, draw: () => rail(g, sy, x1, 282, 172, PI, 2 * PI) },
    at('t_jump', 2790, 428, 100),
    at('t_cone', 2735, 520, 34), at('t_cone', 2790, 550, 34), at('t_cone', 2845, 515, 34), at('t_cone', 2900, 545, 34),
    at('t_jump', 2860, 640, 100),
    { y: 682, draw: () => rail(g, sy, x1, 282, 172, 0, PI) },
    at('t_pole_r', 2535, 310, 15), at('t_pole_b', 2540, 705, 15),
    at('t_hay', 2462, 360, 66), at('t_water', 2435, 388, 36), at('t_oats', 2488, 394, 36),
    at('t_flag', 2440, 425, 36), at('t_flag', 2492, 600, 36), at('t_lamp', 2466, 552, 26),
    { y: 843, draw: () => rail(g, sy, x1, 484, 338, 0, PI, 0.2) },
    { y: 905, draw: () => hedge(g, sy(905), x0, x1) },
  ];
}
