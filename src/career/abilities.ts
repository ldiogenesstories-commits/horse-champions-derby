import type { StatKey } from './feeds';

/** What each ability does in a race, in one line. Keep these true to src/sim/race.ts and src/sim/gateBreak.ts. */
export const ABILITY_TIP: Record<StatKey, string> = {
  speed: 'How fast your horse can go flat out.',
  stamina: 'Tires more slowly. Matters most in long races.',
  accel: 'Reaches top speed sooner, with a bigger burst from the whip.',
  guts: 'Fights on when worn out, and digs in beside a rival.',
  gate: 'Quicker starts, fewer stumbles and an easier perfect break.',
  agility: 'Changes lanes faster to slip through traffic.',
};
