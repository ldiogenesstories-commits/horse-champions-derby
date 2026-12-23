// When does a finish earn the photo? Only when your horse really crossed the line almost
// level with a neighbour, with a place on the podium between them.
import type { Race } from './race';
import type { HorseState } from './types';

/** Metres between two noses at the wire for it to count (about a neck). */
export const PHOTO_M = 1;

export interface PhotoFinish { ahead: HorseState; behind: HorseState; margin: number; won: boolean }

/**
 * Call once your horse has finished. 'wait' = a rival is still a stride from the line and could
 * make it close; null = no photo.
 */
export function photoFinish(r: Race): PhotoFinish | 'wait' | null {
  const me = r.player;
  if (!me?.finished) return null;
  if (r.horses.some((h) => !h.finished && r.distance - h.dist < PHOTO_M * 1.5)) return 'wait';
  let best: PhotoFinish | null = null;
  for (const h of r.horses) {
    if (h === me || !h.finished || Math.abs(h.place - me.place) !== 1 || Math.min(h.place, me.place) > 3) continue;
    const margin = Math.abs(h.finishTime - me.finishTime) * (r.distance / me.finishTime);
    if (margin > PHOTO_M || (best && best.margin <= margin)) continue;
    const won = me.place < h.place;
    best = { ahead: won ? me : h, behind: won ? h : me, margin, won };
  }
  return best;
}

/** Racing's own words for a small gap. */
export const marginWord = (m: number): string => (m <= 0.2 ? 'a nose' : m <= 0.5 ? 'a head' : 'a neck');

/** Is your horse about to hit the line level with someone, with a podium place in it? */
export function tightAtWire(r: Race): boolean {
  const me = r.player;
  if (!me || me.finished) return false;
  const left = r.distance - me.dist;
  if (left > 6) return false;
  const ahead = r.horses.filter((h) => h !== me && h.dist > me.dist);
  const d = r.horses.filter((h) => h !== me).map((h) => h.dist - me.dist);
  const front = d.filter((x) => x > 0 && x < PHOTO_M), back = d.filter((x) => x <= 0 && x > -PHOTO_M);
  return (front.length > 0 && ahead.length <= 3) || (back.length > 0 && ahead.length < 3);
}

/**
 * The big screen's photo: the closest finish that involves one of the family's horses, by the
 * same rule their phones use. 'wait' = one of them is still in a fight at the line.
 */
export function familyPhoto(r: Race, ids: Set<string>): PhotoFinish | 'wait' | null {
  const st = r.standings();
  if (!st[0]?.finished) return null;
  const v = r.distance / st[0].finishTime;
  for (let i = 0; i < 3 && i + 1 < st.length; i++) {
    const [a, b] = [st[i], st[i + 1]];
    if (!a.finished) return null;
    if (!ids.has(a.def.id) && !ids.has(b.def.id)) continue;
    if (!b.finished) return r.distance - b.dist < PHOTO_M * 1.5 ? 'wait' : null;
    const margin = (b.finishTime - a.finishTime) * v;
    if (margin <= PHOTO_M) return { ahead: a, behind: b, margin, won: true };
  }
  return null;
}
