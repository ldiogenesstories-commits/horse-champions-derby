// Training foods bought with real money. The store isn't built yet, so nothing can be bought:
// this holds the rules it will follow, and the switch that turns them on.
//   - Only foods that speed up training can be sold. Never ones that raise a hidden peak or help on race day.
//   - One training food per horse per week, bought or earned (see TRAINING_FOODS in career/feeds.ts).
//   - A horse that eats a bought one is marked for good (HorseDef.paidBoost), and a family race can leave marked horses out.
import type { FoodId } from '../career/feeds';
import { LIVE_HOST } from '../stats/config';

/**
 * What the store may sell. Golden Oats only: scripts/premiumFood.ts shows one every week adds
 * 0 to 2.4 points to a career's win rate. Molasses (up to 3.1) and Peanut Brittle (up to 4.6)
 * go past the 3-point limit, so they stay earned-only.
 */
export const CASH_FOODS: FoodId[] = ['goldenOats'];

/** On when the store opens (VITE_PAID_FOODS=on in Vercel). Preview links and local testing always show it. */
export const PAID_FOODS_ON: boolean = import.meta.env.VITE_PAID_FOODS === 'on' || import.meta.env.DEV
  || (location.hostname.endsWith('.vercel.app') && location.hostname !== LIVE_HOST);
/** Test builds only (never the live game): ?paidtest puts bought Golden Oats in the treat bag. */
export const PAID_TEST: boolean = (import.meta.env.DEV || (location.hostname.endsWith('.vercel.app') && location.hostname !== LIVE_HOST))
  && new URLSearchParams(location.search).has('paidtest');
