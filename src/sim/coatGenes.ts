// Rare coat patterns as genes. Every horse has two pattern slots, separate from coat colour, so
// any pattern can sit on any colour. A pattern shows only when both slots hold the same one;
// with one copy the horse is a hidden carrier. Purely looks: nothing here touches racing.
import type { HorseDef } from './types';
import { makeRng } from './rng';

export type PatternId = NonNullable<HorseDef['pattern']>;
export type PatternPair = [PatternId | null, PatternId | null];

export const PATTERN_IDS: PatternId[] = ['patchwork', 'snowcap', 'starry', 'marble', 'goldstitch', 'wildflower'];
export const PATTERN_NAME: Record<PatternId, string> = {
  patchwork: 'Patchwork', snowcap: 'Snowcap', starry: 'Starry Night', marble: 'Marble', goldstitch: 'Gold Stitch', wildflower: 'Wildflower',
};

/** Chance that a horse is a natural carrier of a random pattern. */
export const NATURAL_CARRIER = 0.08;
/** Premier Partners come from fancier families. */
export const PREMIER_CARRIER = 0.35;

// Cards and race rooms bring in horses from other phones, so only known patterns count.
const known = (p: unknown): PatternId | null => (PATTERN_IDS.includes(p as PatternId) ? (p as PatternId) : null);

/** The pattern a horse is wearing, if any. */
export const patternOf = (h: HorseDef): PatternId | null => known(h.pattern);

/** A horse's two pattern slots. */
export function patternGenes(h: HorseDef): PatternPair {
  const worn = patternOf(h);
  if (worn) return [worn, worn];
  const g = h.genes?.pattern;
  return Array.isArray(g) ? [known(g[0]), known(g[1])] : [null, null];
}

/** Patterns hiding in a horse (one copy each). Empty for a horse that wears its pattern. */
export const hiddenPatterns = (h: HorseDef): PatternId[] => (patternOf(h) ? [] : [...new Set(patternGenes(h).filter((p): p is PatternId => !!p))]);
/** Every pattern a horse can pass on, worn or hidden. */
export const carriedPatterns = (h: HorseDef): PatternId[] => [...new Set(patternGenes(h).filter((p): p is PatternId => !!p))];

const pickPattern = (rng: () => number): PatternId => PATTERN_IDS[Math.floor(rng() * PATTERN_IDS.length)];

/** Give a horse one hidden copy of a pattern (in an empty slot if it has one). */
export function giveHiddenPattern(h: HorseDef, p: PatternId): void {
  if (patternOf(h)) return;
  const [a, b] = patternGenes(h);
  if (a === p || b === p) return;
  const c = h.coat ?? 'bay', m = h.marking ?? 'none';
  h.genes = { ...(h.genes ?? { coat: [c, c], marking: [m, m] }), pattern: a ? [a, p] : [p, b] };
}

/** Roll whether a horse is a natural carrier, and of what. */
export function rollCarrier(h: HorseDef, rng: () => number, chance = NATURAL_CARRIER): void {
  if (rng() < chance) giveHiddenPattern(h, pickPattern(rng));
}

/** How many foals in a row have missed each pattern, while both parents carried it. */
export type PatternMisses = Partial<Record<PatternId, number>>;

/**
 * Chance of each pattern showing on this pair's foal. Two carriers give 1 in 4. A miss helps the
 * next try: 1 in 2, then certain.
 */
export function patternOdds(a: HorseDef, b: HorseDef, misses: PatternMisses = {}): { id: PatternId; p: number }[] {
  const ga = patternGenes(a), gb = patternGenes(b);
  const odds = carriedPatterns(a).filter((p) => gb.includes(p)).map((id) => {
    const natural = (ga.filter((x) => x === id).length / 2) * (gb.filter((x) => x === id).length / 2);
    const n = misses[id] ?? 0;
    return { id, p: Math.max(natural, n >= 2 ? 1 : n === 1 ? 0.5 : 0) };
  });
  const sum = odds.reduce((t, o) => t + o.p, 0);
  return sum > 1 ? odds.map((o) => ({ id: o.id, p: o.p / sum })) : odds;
}

/** The two pattern slots a foal gets, and what it wears. */
export function inheritPatterns(a: HorseDef, b: HorseDef, rng: () => number, misses: PatternMisses = {}): PatternPair {
  let r = rng();
  for (const o of patternOdds(a, b, misses)) {
    if (r < o.p) return [o.id, o.id];
    r -= o.p;
  }
  // Not showing: one slot from each parent, as long as they don't match.
  const ga = patternGenes(a), gb = patternGenes(b);
  const plain: PatternPair[] = [];
  for (const x of ga) for (const y of gb) if (!x || x !== y) plain.push([x, y]);
  return plain.length ? plain[Math.floor(rng() * plain.length)] : [null, null];
}

const hash = (s: string): number => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * Which pattern a visiting partner should bring for this horse, if any: always for its first foal,
 * then about half the time. `races` is how many races the player has run, so the visitors change
 * after a race and not by leaving the barn and coming back.
 */
export function matchingVisitor(h: HorseDef, code: string, races: number): PatternId | null {
  const mine = carriedPatterns(h);
  if (!mine.length) return null;
  const seed = hash(`${code}:${h.foals ?? 0}:${races}`);
  const rng = makeRng(seed % 100000);
  rng();
  if ((h.foals ?? 0) > 0 && rng() >= 0.5) return null;
  return mine[Math.floor(rng() * mine.length)];
}
