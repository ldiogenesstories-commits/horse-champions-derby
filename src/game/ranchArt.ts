// Felt-puppet scenery for the ranch (cut from the generated sheets): barn, tree, pond, hay and feed props.
const URLS = import.meta.glob('./ranchart/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type RanchArt =
  | 'barn_open' | 'barn_closed' | 'door' | 'sign' | 'vane' | 'lantern' | 'fork' | 'sacks' | 'bucket_w'
  | 'bale_a' | 'bale_b' | 'bale_c' | 'bale_stack' | 'roll_front' | 'roll_side' | 'bale_broken'
  | 'trough' | 'rack' | 'barrow' | 'pitch_pile' | 'hay_pile' | 'bucket'
  | 'tree' | 'swing_seat' | 'shade' | 'stump' | 'bench' | 'rock' | 'flowers' | 'leaf_a' | 'leaf_b' | 'leaf_c'
  | 'pond' | 'pad_flower' | 'pad' | 'ripple_a' | 'ripple_b' | 'frog' | 'dock' | 'reeds_a' | 'reeds_b' | 'reeds_c' | 'rocks' | 'sparkle'
  | 'f_post' | 'f_rail' | 'f_ivy' | 'f_gate_a' | 'f_gate_b'
  // The Training Stadium's grounds.
  | 't_arch_far' | 't_arch_near' | 't_hut' | 't_stalls' | 't_cone' | 't_jump' | 't_oats' | 't_water' | 't_hay'
  | 't_pole_r' | 't_pole_b' | 't_post' | 't_hedge' | 't_flag' | 't_lamp';

const cache = new Map<string, HTMLImageElement>();
/** The image (kicks off loading the first time). Draw only when `.complete` and `naturalWidth > 0`. */
export function ranchImg(n: RanchArt): HTMLImageElement {
  let im = cache.get(n);
  if (!im) { im = new Image(); im.src = URLS[`./ranchart/${n}.webp`]; cache.set(n, im); }
  return im;
}
export const ready = (im: HTMLImageElement): boolean => im.complete && im.naturalWidth > 0;

/** Draw art with its bottom-centre at (x, y), `w` wide (height keeps the art's proportions unless `hk` squashes it). */
export function drawArt(g: CanvasRenderingContext2D, n: RanchArt, x: number, y: number, w: number, hk = 1, alpha = 1): { w: number; h: number } {
  const im = ranchImg(n);
  const h = ready(im) ? w * (im.naturalHeight / im.naturalWidth) * hk : w * hk;
  if (!ready(im)) return { w, h };
  if (alpha !== 1) g.globalAlpha = alpha;
  g.drawImage(im, x - w / 2, y - h, w, h);
  if (alpha !== 1) g.globalAlpha = 1;
  return { w, h };
}

/** Draw art that sways in the wind: horizontal strips shift more the higher they are (rooted at the bottom). */
export function drawSway(g: CanvasRenderingContext2D, n: RanchArt, x: number, y: number, w: number, sway: number, power = 1.6): { w: number; h: number } {
  const im = ranchImg(n);
  if (!ready(im)) return { w, h: w };
  const h = w * (im.naturalHeight / im.naturalWidth);
  const N = Math.max(12, Math.min(64, Math.round(h / 8)));
  const sh = im.naturalHeight / N; const dh = h / N;
  for (let i = 0; i < N; i++) {
    const up = 1 - (i + 0.5) / N; // 1 at the top, 0 at the root
    const off = sway * Math.pow(up, power);
    g.drawImage(im, 0, i * sh, im.naturalWidth, sh + 1, x - w / 2 + off, y - h + i * dh, w, dh + 1);
  }
  return { w, h };
}
