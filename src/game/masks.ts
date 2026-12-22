// Race masks (DOC-style hoods) for the Grooming Station.
// Most are just for looks; four rare ones help one temperament each in races.
// Painted in code onto the puppet's head piece (side, front and back views).
import type { Temperament } from '../sim/personality';
import { owns } from '../profile/profile';

export type MaskKind = 'hood' | 'blinkers' | 'roll' | 'bonnet';
export type MaskPattern = 'plain' | 'stripes' | 'stars' | 'checks' | 'hearts' | 'clovers' | 'flames';
export type MaskHelp = 'gate' | 'calm' | 'traffic' | 'steady';
export type MaskSource = 'starter' | 'shop' | 'dig' | 'big';

export interface MaskDef {
  id: string;
  name: string;
  kind: MaskKind;
  color: string;
  trim: string;
  pattern: MaskPattern;
  patternColor?: string;
  source: MaskSource;
  /** Shop price in Horse Dollars. */
  price?: number;
  /** Rare masks: the temperament it helps, and how. */
  helps?: Temperament;
  help?: MaskHelp;
  blurb: string;
}

export const MASKS: MaskDef[] = [
  { id: 'red', name: 'Classic Red', kind: 'hood', color: '#C8452D', trim: '#FFFBF2', pattern: 'plain', source: 'starter', blurb: 'A proper racing hood. Just for looks.' },
  { id: 'sky', name: 'Sky Blue', kind: 'hood', color: '#6FA8DC', trim: '#FFFBF2', pattern: 'plain', source: 'starter', blurb: 'Cool as a clear morning. Just for looks.' },
  { id: 'candy', name: 'Candy Stripe', kind: 'hood', color: '#F7A8B8', trim: '#FFFBF2', pattern: 'stripes', patternColor: '#FFFBF2', source: 'shop', price: 15_000, blurb: 'Sweet pink stripes. Just for looks.' },
  { id: 'starry', name: 'Starry Night', kind: 'hood', color: '#2B3D66', trim: '#E6B83A', pattern: 'stars', patternColor: '#FFD23F', source: 'shop', price: 20_000, blurb: 'Gold stars on midnight blue. Just for looks.' },
  { id: 'check', name: 'Racing Check', kind: 'hood', color: '#FFFBF2', trim: '#2B2118', pattern: 'checks', patternColor: '#2B2118', source: 'shop', price: 20_000, blurb: 'Chequered-flag fast. Just for looks.' },
  { id: 'heart', name: 'Sweetheart', kind: 'hood', color: '#E2577A', trim: '#FFFBF2', pattern: 'hearts', patternColor: '#FFFBF2', source: 'shop', price: 15_000, blurb: 'Hearts all over. Just for looks.' },
  { id: 'sunburst', name: 'Sunburst', kind: 'hood', color: '#F2A65A', trim: '#C8452D', pattern: 'flames', patternColor: '#FFD23F', source: 'dig', blurb: 'Dug up at the ranch: blazing orange. Just for looks.' },
  { id: 'clover', name: 'Lucky Clover', kind: 'hood', color: '#3E6B48', trim: '#FFFBF2', pattern: 'clovers', patternColor: '#A9D18E', source: 'dig', blurb: 'Dug up at the ranch: four-leaf luck. Just for looks.' },
  { id: 'blinkers', name: 'Gold Blinkers', kind: 'blinkers', color: '#7A2E8E', trim: '#E6B83A', pattern: 'plain', source: 'big', helps: 'skittish', help: 'gate', blurb: 'Eye cups that block out the crowd.' },
  { id: 'velvet', name: 'Velvet Hood', kind: 'bonnet', color: '#5B2A6E', trim: '#E6B83A', pattern: 'plain', source: 'big', helps: 'hotshot', help: 'calm', blurb: 'Soft ear covers that muffle the noise.' },
  { id: 'roll', name: 'Shadow Roll', kind: 'roll', color: '#2F5DA8', trim: '#FFFBF2', pattern: 'plain', source: 'dig', helps: 'gentle', help: 'traffic', blurb: 'A fluffy noseband: eyes forward, not on the horses around it.' },
  { id: 'crest', name: 'Champion Crest', kind: 'hood', color: '#E6B83A', trim: '#2B2118', pattern: 'stars', patternColor: '#FFFBF2', source: 'big', helps: 'proud', help: 'steady', blurb: 'A golden hood fit for a champion.' },
];
export const maskById = (id: string | undefined): MaskDef | undefined => MASKS.find((m) => m.id === id);

export const HELP_TEXT: Record<MaskHelp, string> = {
  gate: 'Calms a Skittish horse at the gate: fewer stumbles, a cleaner break.',
  calm: 'Settles a Hotshot: less energy wasted fighting the jockey early on.',
  traffic: 'Keeps a Gentle horse brave when it gets boxed in.',
  steady: 'Gives a Proud horse a steadier head: starts every race more confident.',
};

// ---------- Owning masks (shared by every horse in this stable) ----------
const KEY = 'hcd-masks-v1';
export function ownedMasks(): string[] {
  let got: string[] = [];
  try { got = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* fresh */ }
  return [...new Set([...MASKS.filter((m) => m.source === 'starter' || (m.source === 'shop' && owns(`mask:${m.id}`))).map((m) => m.id), ...got])];
}
export function giveMask(id: string): boolean {
  const have = ownedMasks();
  if (have.includes(id) || !maskById(id)) return false;
  let got: string[] = [];
  try { got = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* fresh */ }
  localStorage.setItem(KEY, JSON.stringify([...got, id]));
  return true;
}
/** A mask not yet owned from this source (for dig finds and big-race prizes), or null. */
export function unownedFrom(source: MaskSource, rnd = Math.random): MaskDef | null {
  const have = ownedMasks();
  const left = MASKS.filter((m) => m.source === source && !have.includes(m.id));
  return left.length ? left[Math.floor(rnd() * left.length)] : null;
}
/** The race help a worn mask gives this horse (only if it suits its temperament). */
export function maskHelpFor(id: string | undefined, temp: Temperament): MaskHelp | undefined {
  const m = maskById(id);
  return m?.helps === temp ? m.help : undefined;
}

// ---------- Painting ----------
const INK = '#2B2118';
type G = CanvasRenderingContext2D;
type Pt = [number, number];

function poly(g: G, pts: Pt[]): void { g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); }
function star(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
function heart(g: G, x: number, y: number, r: number): void {
  g.beginPath(); g.moveTo(x, y + r * 0.9);
  g.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.35);
  g.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); g.fill();
}
function clover(g: G, x: number, y: number, r: number): void {
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.beginPath(); g.arc(x + dx * r * 0.55, y + dy * r * 0.55, r * 0.55, 0, Math.PI * 2); g.fill(); }
}
/** Fill the current clip with the mask's pattern over a box. */
function pattern(g: G, m: MaskDef, box: [number, number, number, number], s: number): void {
  const [x0, y0, x1, y1] = box;
  g.fillStyle = m.patternColor ?? m.trim;
  g.strokeStyle = m.patternColor ?? m.trim;
  if (m.pattern === 'stripes') { g.lineWidth = 9 * s; for (let x = x0 - (y1 - y0); x < x1; x += 22 * s) { g.beginPath(); g.moveTo(x, y1); g.lineTo(x + (y1 - y0), y0); g.stroke(); } }
  if (m.pattern === 'checks') { const c = 16 * s; for (let y = y0, r = 0; y < y1; y += c, r++) for (let x = x0 + (r % 2) * c; x < x1; x += 2 * c) g.fillRect(x, y, c, c); }
  if (m.pattern === 'stars') for (let y = y0 + 14 * s, r = 0; y < y1; y += 30 * s, r++) for (let x = x0 + (r % 2 ? 22 : 8) * s; x < x1; x += 32 * s) star(g, x, y, 7 * s);
  if (m.pattern === 'hearts') for (let y = y0 + 14 * s, r = 0; y < y1; y += 30 * s, r++) for (let x = x0 + (r % 2 ? 22 : 8) * s; x < x1; x += 32 * s) heart(g, x, y, 7 * s);
  if (m.pattern === 'clovers') for (let y = y0 + 14 * s, r = 0; y < y1; y += 32 * s, r++) for (let x = x0 + (r % 2 ? 24 : 8) * s; x < x1; x += 34 * s) clover(g, x, y, 8 * s);
  if (m.pattern === 'flames') { for (let x = x0; x < x1; x += 24 * s) { g.beginPath(); g.moveTo(x, y1); g.quadraticCurveTo(x + 4 * s, y1 - 30 * s, x + 12 * s, y1 - 46 * s); g.quadraticCurveTo(x + 14 * s, y1 - 22 * s, x + 24 * s, y1); g.closePath(); g.fill(); } }
}

// Side head piece (head.webp, 229×252, muzzle to the lower left, ears at the top).
const SIDE_EYE: Pt = [120, 118];
const SIDE_HOOD: Pt[] = [[98, 38], [128, 44], [170, 40], [200, 70], [214, 120], [206, 168], [176, 184], [132, 178], [96, 166], [72, 148], [70, 120], [82, 76]];
const SIDE_EARS: Pt[][] = [[[100, 46], [108, 6], [132, 44]], [[136, 42], [152, 2], [172, 46]]];

/** Paint a mask on the side-view head (head-image pixels). */
export function paintMaskSide(g: G, m: MaskDef): void {
  g.save();
  g.lineJoin = 'round';
  if (m.kind === 'hood' || m.kind === 'blinkers' || m.kind === 'bonnet') {
    // The hood, with an eye hole (even-odd fill).
    const hood = () => { g.beginPath(); poly(g, SIDE_HOOD); g.moveTo(SIDE_EYE[0] + 22, SIDE_EYE[1]); g.arc(SIDE_EYE[0], SIDE_EYE[1], 22, 0, Math.PI * 2, true); };
    hood(); g.fillStyle = m.color; g.fill('evenodd');
    g.save(); g.clip('evenodd'); pattern(g, m, [60, 30, 220, 190], 1); g.restore();
    hood(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    // Stitched trim round the eye and the edge.
    g.strokeStyle = m.trim; g.lineWidth = 4; g.beginPath(); g.arc(SIDE_EYE[0], SIDE_EYE[1], 25, 0, Math.PI * 2); g.stroke();
    g.setLineDash([5, 4]); g.lineWidth = 2; g.beginPath(); poly(g, SIDE_HOOD.map(([x, y]) => [x + (x > 140 ? -6 : 6), y + (y < 100 ? 6 : -6)] as Pt)); g.stroke(); g.setLineDash([]);
  }
  if (m.kind === 'hood' || m.kind === 'bonnet') {
    // Ear socks.
    for (const ear of SIDE_EARS) { g.beginPath(); poly(g, ear); g.fillStyle = m.kind === 'bonnet' ? m.trim : m.color; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); }
    if (m.kind === 'bonnet') { g.fillStyle = m.color; for (const [x, y] of [[116, 30], [154, 26]] as Pt[]) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); } }
  }
  if (m.kind === 'blinkers') {
    // A cup behind the eye that blocks the view back.
    g.beginPath(); g.moveTo(SIDE_EYE[0] + 24, SIDE_EYE[1] - 32); g.quadraticCurveTo(SIDE_EYE[0] + 62, SIDE_EYE[1], SIDE_EYE[0] + 24, SIDE_EYE[1] + 32); g.closePath();
    g.fillStyle = m.trim; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(43,33,24,.25)'; g.beginPath(); g.ellipse(SIDE_EYE[0] + 34, SIDE_EYE[1], 6, 20, 0, 0, Math.PI * 2); g.fill();
  }
  if (m.kind === 'roll') {
    // Fluffy sheepskin roll across the nose, on a coloured noseband.
    g.strokeStyle = m.color; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(58, 146); g.lineTo(120, 196); g.stroke();
    g.fillStyle = m.trim; g.strokeStyle = INK; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const x = 42 + i * 10; const y = 168 - i * 12; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill(); g.stroke(); }
  }
  g.restore();
}

// Front head piece (f_head.webp, 132×271, eyes at y≈125, ears at the top).
const F_EYES: Pt[] = [[25, 125], [107, 125]];
/** Paint a mask on the head-on view's head. */
export function paintMaskFront(g: G, m: MaskDef): void {
  g.save();
  g.lineJoin = 'round';
  if (m.kind !== 'roll') {
    const band: Pt[] = [[4, 70], [36, 54], [96, 54], [128, 70], [130, 150], [112, 172], [20, 172], [2, 150]];
    const path = () => { g.beginPath(); poly(g, band); for (const [x, y] of F_EYES) { g.moveTo(x + 16, y); g.arc(x, y, 16, 0, Math.PI * 2, true); } };
    path(); g.fillStyle = m.color; g.fill('evenodd');
    g.save(); g.clip('evenodd'); pattern(g, m, [0, 50, 132, 176], 0.8); g.restore();
    path(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    g.strokeStyle = m.trim; g.lineWidth = 3.5; for (const [x, y] of F_EYES) { g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.stroke(); }
    if (m.kind === 'blinkers') for (const [x, y] of F_EYES) { g.fillStyle = m.trim; g.beginPath(); g.ellipse(x + (x < 66 ? -14 : 14), y, 8, 20, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); }
    if (m.kind === 'hood' || m.kind === 'bonnet') for (const ear of [[[8, 60], [22, 4], [44, 54]], [[88, 54], [110, 4], [124, 60]]] as Pt[][]) { g.beginPath(); poly(g, ear); g.fillStyle = m.kind === 'bonnet' ? m.trim : m.color; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); }
  } else {
    g.strokeStyle = m.color; g.lineWidth = 8; g.beginPath(); g.moveTo(6, 196); g.lineTo(126, 196); g.stroke();
    g.fillStyle = m.trim; g.strokeStyle = INK; g.lineWidth = 2; for (let x = 18; x <= 114; x += 16) { g.beginPath(); g.arc(x, 192, 10, 0, Math.PI * 2); g.fill(); g.stroke(); }
  }
  g.restore();
}

// Back head piece (b_head.webp, 158×271): only the back of the hood and the ears show.
export function paintMaskBack(g: G, m: MaskDef): void {
  if (m.kind === 'roll' || m.kind === 'blinkers') return;
  g.save(); g.lineJoin = 'round';
  const back: Pt[] = [[10, 70], [44, 54], [114, 54], [148, 70], [150, 150], [8, 150]];
  g.beginPath(); poly(g, back); g.fillStyle = m.color; g.fill();
  g.save(); g.clip(); pattern(g, m, [0, 50, 158, 154], 0.8); g.restore();
  g.beginPath(); poly(g, back); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  for (const ear of [[[14, 60], [30, 4], [54, 54]], [[104, 54], [128, 4], [144, 60]]] as Pt[][]) { g.beginPath(); poly(g, ear); g.fillStyle = m.kind === 'bonnet' ? m.trim : m.color; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); }
  g.restore();
}
