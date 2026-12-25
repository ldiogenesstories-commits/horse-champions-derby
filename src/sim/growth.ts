// Shared growth rules: the starting band every foal rolls in, hidden potential
// (how high each stat can ever be trained), shining-star talents, and tier names.
import type { HorseDef } from './types';

export type StatKey = keyof HorseDef['stats'];
export const STAT_KEYS: StatKey[] = ['speed', 'stamina', 'accel', 'guts', 'gate', 'agility'];

/** Every foal rolls each stat in this band; middle values are most common. */
export const BAND_LO = 52;
export const BAND_HI = 72;
/** A typical horse's peak; potential above this is a gift. */
export const POT_LO = 76;
export const POT_HI = 92;

/** Roll within a range; middle values are most common (average of two rolls). */
export const rollIn = ([lo, hi]: [number, number], rng: () => number): number => Math.round(lo + ((rng() + rng()) / 2) * (hi - lo));

// ---- Shining stars (standout stats) ----
/** A horse with no family (a random one) has this chance of a star, and then of a second. */
export const SPARK_CHANCE = 0.1;
export const SECOND_SPARK_CHANCE = 0.2;
/** Bred foals inherit stars: each star a parent has is a coin flip, like a gene. */
export const PASS_ON_CHANCE = 0.5;
/** Any foal can also be born with a star nobody in the family has. */
export const SURPRISE_STAR_CHANCE = 0.08;
export const MAX_SPARKS = 2;

function giveSpark(stats: HorseDef['stats'], potential: HorseDef['stats'], rng: () => number, k: StatKey): void {
  stats[k] = Math.min(90, stats[k] + 8 + Math.round(rng() * 6));
  potential[k] = Math.min(100, Math.max(potential[k] + 5, stats[k] + 10));
}

/** Stars for a horse with no known parents (mutates stats and potential). */
export function rollSparks(stats: HorseDef['stats'], potential: HorseDef['stats'], rng: () => number): StatKey[] {
  if (rng() >= SPARK_CHANCE) return [];
  const sparks: StatKey[] = [];
  const n = rng() < SECOND_SPARK_CHANCE ? 2 : 1;
  while (sparks.length < n) {
    const pool = STAT_KEYS.filter((k) => !sparks.includes(k));
    sparks.push(pool[Math.floor(rng() * pool.length)]);
  }
  for (const k of sparks) giveSpark(stats, potential, rng, k);
  return sparks;
}

/**
 * Stars a foal inherits (mutates stats and potential). One star from a Premier Partner is certain;
 * every other star either parent has is a coin flip (two flips when both have it).
 */
export function inheritSparks(stats: HorseDef['stats'], potential: HorseDef['stats'], rng: () => number, a: StatKey[], b: StatKey[], premier: { a: boolean; b: boolean }): StatKey[] {
  const sure = premier.a && premier.b ? (rng() < 0.5 ? a : b) : premier.a ? a : premier.b ? b : [];
  const first = sure.length ? sure[Math.floor(rng() * sure.length)] : undefined;
  const others = [...a, ...b].filter((k) => k !== first && rng() < PASS_ON_CHANCE);
  const got = [...new Set(others)].map((k) => [rng(), k] as const).sort((x, y) => x[0] - y[0]).map(([, k]) => k);
  if (first) got.unshift(first);
  if (rng() < SURPRISE_STAR_CHANCE) {
    const pool = STAT_KEYS.filter((k) => !got.includes(k));
    got.push(pool[Math.floor(rng() * pool.length)]);
  }
  const sparks = got.slice(0, MAX_SPARKS);
  for (const k of sparks) giveSpark(stats, potential, rng, k);
  return sparks;
}

/** Exact chances (0-1) that a foal gets at least one star, and two, from the same rules. */
export function starOdds(a: StatKey[], b: StatKey[], premier: { a: boolean; b: boolean }): { any: number; two: number } {
  const sures: StatKey[] = premier.a && premier.b ? [...a, ...b] : premier.a ? a : premier.b ? b : [];
  const weight = (i: number): number => (premier.a && premier.b ? 0.5 / (i < a.length ? a.length : b.length) : 1 / sures.length);
  const from = (first?: StatKey): [number, number] => {
    // Chance of none, and of exactly one, among the coin flips.
    let none = 1, one = 0;
    for (const k of new Set([...a, ...b])) {
      if (k === first) continue;
      const miss = (1 - PASS_ON_CHANCE) ** ([...a, ...b].filter((x) => x === k).length);
      one = one * miss + none * (1 - miss);
      none *= miss;
    }
    const s = SURPRISE_STAR_CHANCE;
    const n0 = none * (1 - s), n1 = one * (1 - s) + none * s;
    return first ? [1, 1 - n0] : [1 - n0, 1 - n0 - n1];
  };
  if (!sures.length) { const [any, two] = from(); return { any, two }; }
  return { any: 1, two: sures.reduce((t, k, i) => t + weight(i) * from(k)[1], 0) };
}

/** Make sure every stat has room to grow above where it starts. */
export function settlePotential(stats: HorseDef['stats'], potential: HorseDef['stats']): void {
  for (const k of STAT_KEYS) potential[k] = Math.min(100, Math.max(potential[k], stats[k] + 10));
}

/** Tier names shown instead of raw numbers (the numbers stay underneath). */
export const TIERS = [
  { name: 'Iron', min: 0, cls: 'iron' },
  { name: 'Bronze', min: 58, cls: 'bronze' },
  { name: 'Silver', min: 70, cls: 'silver' },
  { name: 'Gold', min: 82, cls: 'gold' },
  { name: 'Diamond', min: 92, cls: 'diamond' },
] as const;
export function tierOf(v: number): (typeof TIERS)[number] {
  let t: (typeof TIERS)[number] = TIERS[0];
  for (const x of TIERS) if (v >= x.min) t = x;
  return t;
}

/** A horse's shining-star stats (supports older saves with a single `spark`). */
export const sparksOf = (h: HorseDef): StatKey[] => (h.sparks ?? (h.spark ? [h.spark] : [])).filter((k) => STAT_KEYS.includes(k));
/** Potential for a stat; horses from before potential existed get a fair default. */
export const potentialOf = (h: HorseDef, k: StatKey): number => h.potential?.[k] ?? Math.min(100, Math.max(88, h.stats[k] + 10));
