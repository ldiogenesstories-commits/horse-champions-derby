// The Coat Book: which rare coats this player has seen and bred. Kept in the profile, so it is
// part of every backup.
import { getProfile, setCoats } from './profile';
import { PATTERN_IDS, type PatternId, type PatternMisses } from '../sim/coatGenes';
import { makeRng } from '../sim/rng';

export interface CoatLog {
  /** First sighting: the horse that wore (or carried) it. */
  seen?: Partial<Record<PatternId, string>>;
  /** Bred: the first foal of yours to wear it. */
  bred?: Partial<Record<PatternId, string>>;
  /** Foals in a row that missed it with two carriers. */
  misses?: PatternMisses;
  /** The vet has made the first promised visit. */
  vet?: boolean;
  /** Races run when a coat was last spotted on a rival. */
  spotted?: number;
}

export const coatLog = (): CoatLog => getProfile().coats ?? {};
const update = (patch: CoatLog): void => setCoats({ ...coatLog(), ...patch });

/** Note a coat the player has met. True the first time. */
export function sawCoat(id: PatternId, who: string): boolean {
  const seen = coatLog().seen ?? {};
  if (seen[id]) return false;
  update({ seen: { ...seen, [id]: who } });
  return true;
}
/** A foal was born from parents who could show these patterns: count misses, note a success. */
export function foalBorn(worn: PatternId | null, name: string, possible: PatternId[]): void {
  const log = coatLog();
  const misses = { ...log.misses };
  for (const id of possible) misses[id] = id === worn ? 0 : (misses[id] ?? 0) + 1;
  update({ misses });
  if (!worn) return;
  sawCoat(worn, name);
  if (!log.bred?.[worn]) update({ bred: { ...coatLog().bred, [worn]: name } });
}
export const vetDone = (): boolean => !!coatLog().vet;
export const markVet = (): void => update({ vet: true });
export const spottedNow = (): void => update({ spotted: getProfile().totalRaces });
export const bredCount = (): number => PATTERN_IDS.filter((id) => coatLog().bred?.[id]).length;

/**
 * The coat a computer horse wears in the next race, if any. The first one turns up in a player's
 * second race; after that about 1 race in 8. Coats not seen yet come first.
 */
export function rivalCoat(seed: number): PatternId | null {
  const races = getProfile().totalRaces;
  const rng = makeRng(seed * 19 + races * 7 + 3);
  rng();
  const log = coatLog();
  const due = log.spotted === undefined && races >= 1;
  if (!due && (races < 1 || rng() >= 0.125)) return null;
  const fresh = PATTERN_IDS.filter((id) => !log.seen?.[id]);
  const pool = fresh.length ? fresh : PATTERN_IDS;
  return pool[Math.floor(rng() * pool.length)];
}
