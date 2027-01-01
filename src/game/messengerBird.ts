// The felt messenger bird who brings the week's race scroll: jointed puppet, cut from its parts sheet.
// All numbers are pixels on that sheet; the art faces right.
const URLS = import.meta.glob('./bird/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Where each piece was cut from (x, y, w, h) and the point on it that sits on a joint. */
const PARTS = {
  body: { box: [111, 154, 582, 555], pin: [111, 154] },
  head: { box: [847, 128, 328, 361], pin: [937, 430] },
  head_shut: { box: [1302, 128, 330, 361], pin: [1392, 430] },
  beak_up: { box: [1775, 188, 150, 74], pin: [1790, 235] },
  beak_low: { box: [1778, 336, 117, 78], pin: [1785, 345] },
  cap: { box: [2032, 197, 397, 212], pin: [2205, 350] },
  wing: { box: [751, 525, 494, 459], pin: [1193, 878] },
  folded: { box: [1952, 584, 439, 315], pin: [2326, 669] },
  tail: { box: [216, 964, 387, 316], pin: [529, 1024] },
  leg_near: { box: [803, 1055, 221, 313], pin: [893, 1110] },
  leg_far: { box: [1104, 1054, 260, 293], pin: [1160, 1110] },
  scroll: { box: [1460, 1062, 372, 248], pin: [1650, 1180] },
} as const;
type Part = keyof typeof PARTS;

const imgs = new Map<Part, HTMLImageElement>();
function img(n: Part): HTMLImageElement {
  let im = imgs.get(n);
  if (!im) { im = new Image(); im.src = URLS[`./bird/${n}.webp`]; imgs.set(n, im); }
  return im;
}

/** World pixels per sheet pixel. */
const K = 0.095;
/** The middle of the body, which is what the caller positions. */
const MID = [420, 470];
const GROUND = 815;
/** How far the middle of the body is above the feet, in world pixels. */
export const BIRD_LIFT = (GROUND - MID[1]) * K;

/** Start loading every piece, so the first visit doesn't arrive half-drawn. */
export const loadBird = (): Promise<unknown> => Promise.all((Object.keys(PARTS) as Part[]).map((n) => img(n).decode().catch(() => undefined)));

// The far wing is the near wing in shadow. Baked once: canvas filters don't work on every phone.
let dim: HTMLCanvasElement | null = null;
function farWing(im: HTMLImageElement): HTMLCanvasElement {
  if (dim) return dim;
  dim = document.createElement('canvas');
  dim.width = im.naturalWidth; dim.height = im.naturalHeight;
  const g = dim.getContext('2d')!;
  g.drawImage(im, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(20,16,40,.22)';
  g.fillRect(0, 0, dim.width, dim.height);
  return dim;
}

export interface BirdPose {
  perched: boolean;
  /** Wing beat while flying: 1 raised, -1 swept down. */
  flap: number;
  scroll: boolean;
  /** Eyes happily shut. */
  happy: boolean;
}

/** Draw the bird with the middle of its body at the origin, facing right. */
export function drawMessengerBird(g: CanvasRenderingContext2D, p: BirdPose): void {
  const put = (n: Part, x: number, y: number, rot = 0, s = 1, shade = false) => {
    const im = img(n);
    if (!im.complete || !im.naturalWidth) return;
    const { box: [bx, by, w, h], pin: [px, py] } = PARTS[n];
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(s, s);
    g.drawImage(shade ? farWing(im) : im, bx - px, by - py, w, h);
    g.restore();
  };
  g.save();
  g.scale(K, K);
  g.translate(-MID[0], -MID[1]);
  // Wings swing from raised (as drawn) round to swept down and back.
  const beat = -(1 - p.flap) * 0.75;
  if (!p.perched) put('wing', 545, 390, beat * 0.85 + 0.2, 0.9, true);
  // Standing legs, or tucked back underneath in the air.
  const tuck = p.perched ? 0 : 1.15;
  put('leg_far', 440, 640, tuck, 0.6);
  put('tail', 215, 585);
  put('body', 111, 154);
  put('leg_near', 358, 659, tuck, 0.6);
  // Head pieces are placed in the head's own sheet pixels.
  const hx = 496 - 937, hy = 412 - 430;
  put(p.happy ? 'head_shut' : 'head', 496, 412);
  if (!p.scroll && p.happy) put('beak_low', 1150 + hx, 318 + hy, 0.3);
  put('beak_up', 1150 + hx, 300 + hy, !p.scroll && p.happy ? -0.15 : 0);
  if (p.scroll || !p.happy) put('beak_low', 1148 + hx, 316 + hy, -0.22, 0.9);
  put('cap', 1015 + hx, 205 + hy, 0, 0.88);
  if (p.scroll) put('scroll', 1215 + hx, 340 + hy, 0, 0.62);
  if (p.perched) put('folded', 505, 445, -0.08, 0.95);
  else put('wing', 456, 420, beat);
  g.restore();
}
