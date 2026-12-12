// Feed board + tastes sanity check: npx tsx scripts/feeds.ts
import { FOODS, TASTE, tastesFor, weeklyBoard, type FoodId } from '../src/career/feeds';
const seen: Record<string, number> = {};
let rares = 0, events = 0;
for (let w = 1; w <= 2000; w++) {
  const b = weeklyBoard('horse-x', w, w % 3 === 0 ? ['Night Race', 'Rose Stakes', 'Harvest Cup'][(w / 3) % 3] : undefined);
  if (new Set(b.free).size !== 3) throw new Error(`dup on week ${w}: ${b.free}`);
  if (b.free.includes(b.special)) throw new Error('special also free');
  for (const f of b.free) seen[f] = (seen[f] ?? 0) + 1;
  if (FOODS[b.special].tier === 'rare') rares++;
  if (b.free.some((f) => FOODS[f].tier === 'event')) events++;
}
console.log('free appearances per 2000 weeks:', seen);
console.log('special is rare', (rares / 20).toFixed(1) + '%', '| event food weeks', events);
for (const id of ['a1', 'b2', 'c3']) {
  const t = tastesFor(id, 'intense');
  const g: Record<string, FoodId[]> = {};
  for (const [f, v] of Object.entries(t)) (g[v] ??= []).push(f as FoodId);
  console.log(id, Object.fromEntries(Object.entries(g).map(([k, v]) => [`${TASTE[k as keyof typeof TASTE].label}`, v.join(', ')])));
}
console.log('week 1-4 boards:', [1, 2, 3, 4].map((w) => weeklyBoard('a1', w, w === 3 ? 'Night Race' : undefined)));
