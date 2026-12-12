// Clementine's egg. Five weeks after she moves in she lays an egg; three or four weeks later it
// hatches into a chick that joins the barn. Weeks are barn weeks: every week that passes on any horse.
export const EGG_AFTER_WEEKS = 5;
export const HATCH_WEEKS = [3, 4] as const;

export interface HenState {
  /** Weeks Clementine has lived here (counted until she lays). */
  weeks: number;
  /** Weeks the egg has been warming, or null when there is no egg. */
  eggAge: number | null;
  /** Weeks the egg needs (3 or 4), fixed when it is laid. */
  hatchIn: number;
  /** The chick's name once it has hatched and been named. */
  chick: string | null;
}

export const NEW_HEN = (): HenState => ({ weeks: 0, eggAge: null, hatchIn: 3, chick: null });

export type HenEvent = 'laid' | 'ready' | null;

/** One barn week passes (call only while Clementine lives here). Returns a new state plus what happened. */
export function henWeek(s: HenState, rnd: () => number = Math.random): { state: HenState; event: HenEvent } {
  if (s.chick) return { state: s, event: null };
  if (s.eggAge === null) {
    const weeks = s.weeks + 1;
    if (weeks >= EGG_AFTER_WEEKS) return { state: { ...s, weeks, eggAge: 0, hatchIn: HATCH_WEEKS[rnd() < 0.5 ? 0 : 1] }, event: 'laid' };
    return { state: { ...s, weeks }, event: null };
  }
  if (s.eggAge >= s.hatchIn) return { state: s, event: null }; // already waiting to hatch
  const eggAge = s.eggAge + 1;
  return { state: { ...s, eggAge }, event: eggAge >= s.hatchIn ? 'ready' : null };
}

/** Is the egg ready to hatch (time for the cinematic)? */
export const eggReady = (s: HenState): boolean => s.eggAge !== null && s.eggAge >= s.hatchIn && !s.chick;
/** Is there an egg Clementine is still sitting on? */
export const hasEgg = (s: HenState): boolean => s.eggAge !== null && !s.chick;
/** Hatched: the chick joins the barn. */
export const hatch = (s: HenState, name: string): HenState => ({ ...s, eggAge: null, chick: name });
/** Weeks left until the egg hatches (0 if none). */
export const weeksToHatch = (s: HenState): number => (s.eggAge === null ? 0 : Math.max(0, s.hatchIn - s.eggAge));
