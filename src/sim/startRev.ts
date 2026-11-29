// The gate "rev": hold to charge during the countdown, release in the green zone for a clean break.
// Pure math, so it can be tested headless. p = how full the bar was on release (0..1).

/** Gate Skill (0-100) widens the green zone. The bar tops out at 1; releasing past the zone is an over-rev. */
export function revZone(gate: number): { z0: number; z1: number } {
  const z1 = 0.88;
  return { z0: z1 - (0.16 + 0.14 * Math.min(1, Math.max(0, gate / 100))), z1 };
}

export type RevQuality = 'perfect' | 'good' | 'weak' | 'over';

/** Seconds to add to the horse's start delay (negative = quicker). Capped at about one length either way. */
export function revResult(p: number, gate: number): { adj: number; quality: RevQuality; stumble: boolean } {
  const { z0, z1 } = revZone(gate);
  if (p > z1) return { adj: 0.35, quality: 'over', stumble: true };
  if (p >= z0) {
    const k = 1 - Math.abs(p - (z0 + z1) / 2) / ((z1 - z0) / 2); // 1 = dead centre
    return { adj: -(0.06 + 0.09 * k), quality: k > 0.7 ? 'perfect' : 'good', stumble: false };
  }
  return { adj: 0.1 * ((z0 - p) / z0), quality: 'weak', stumble: false };
}
