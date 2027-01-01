// A horse's portrait: its felt puppet's head in a circle of its silks colour.
// The head is baked once per look and shared by every place that shows that horse.
import { esc } from '../net/clean';
import type { HorseDef } from '../sim/types';
import { wornPattern } from './coatPatterns';
import { puppetFrames, puppetHeadSpot } from './puppet';

/** Side of the baked head picture, and the width the whole horse is baked at to cut it from. */
const OUT = 240;
const BAKE = 900;

const ready = new Map<string, string>();
const baking = new Set<string>();
// One at a time, so a screen full of horses doesn't stall the phone.
let queue: Promise<unknown> = Promise.resolve();

const keyOf = (def: HorseDef): string => {
  const s = JSON.stringify([def.coat, def.marking, def.speckled, wornPattern(def)?.id, def.look, def.color]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `b${(h >>> 0).toString(36)}-${s.length}`;
};

async function bake(def: HorseDef, key: string): Promise<void> {
  const [frame] = await puppetFrames(def, null, 1, BAKE, { mode: 'stand' });
  const head = puppetHeadSpot(BAKE);
  const side = head.size * 1.12;
  const c = document.createElement('canvas');
  c.width = c.height = OUT;
  // A touch below and behind the head, to take in some neck and mane.
  c.getContext('2d')!.drawImage(frame, head.x - side * 0.55, head.y - side * 0.46, side, side, 0, 0, OUT, OUT);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  ready.set(key, url);
  for (const el of document.querySelectorAll(`image[data-bust="${key}"]`)) el.setAttribute('href', url);
}

export function portraitSVG(def: HorseDef, size = 96): string {
  const key = keyOf(def);
  const url = ready.get(key);
  if (!url && !baking.has(key)) {
    baking.add(key);
    queue = queue.then(() => bake(def, key)).catch(() => undefined).then(() => baking.delete(key));
  }
  // The clip is a CSS shape, so repeated portraits need no ids.
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="Portrait of ${esc(def.name)}">
  <circle cx="60" cy="60" r="58" fill="${esc(def.color)}"/>
  <circle cx="60" cy="60" r="58" fill="#FFFBF2" opacity="0.22"/>
  <image data-bust="${key}"${url ? ` href="${url}"` : ''} x="2" y="2" width="116" height="116" style="clip-path: circle(50%)"/>
</svg>`;
}
