// The race start, played by hand: tap at the bell, then tap along with the first strides.
// Pure rules (no drawing), so scripts/gateTest.ts can check the balance.
import type { Entrant, HorseDef, StartPlan } from './types';

export type BreakGrade = 'perfect' | 'good' | 'ok' | 'late' | 'early';

export interface BreakWindow { perfect: number; good: number; ok: number }

/** Reaction-time windows (seconds after the bell). Gate Skill makes the timing kinder. */
export function breakWindow(def: HorseDef, start: StartPlan, maskHelp?: Entrant['maskHelp']): BreakWindow {
  let perfect = 0.28 + 0.12 * (def.stats.gate / 100);
  if (start === 'fast') perfect -= 0.03; // a Fast Break asks for a sharper tap
  if (start === 'settle') perfect += 0.03;
  if (maskHelp === 'gate') perfect += 0.03;
  return { perfect, good: perfect + 0.16, ok: perfect + 0.42 };
}

/** Grade a tap. `rt` is seconds after the bell: negative = jumped early, null = never tapped. */
export function gradeBreak(rt: number | null, w: BreakWindow): BreakGrade {
  if (rt === null) return 'late';
  if (rt < 0) return 'early';
  return rt <= w.perfect ? 'perfect' : rt <= w.good ? 'good' : rt <= w.ok ? 'ok' : 'late';
}

/** Seconds added to the horse's natural break. Small on purpose: tenths decide sprints. */
export const BREAK_DELAY: Record<BreakGrade, number> = { perfect: -0.13, good: -0.03, ok: 0.05, late: 0.16, early: 0.22 };
/** A Fast Break gains and loses more. */
export const breakScale = (start: StartPlan): number => (start === 'fast' ? 1.3 : start === 'settle' ? 0.8 : 1);

// ---------- Finding the stride ----------
export const STRIDE_BEATS = 4;
/** How close to the beat a tap has to be (seconds) for full and half marks. */
export const STRIDE_HIT = 0.13;
export const STRIDE_NEAR = 0.26;
export const strideScore = (off: number | null): number => (off === null ? 0 : Math.abs(off) <= STRIDE_HIT ? 1 : Math.abs(off) <= STRIDE_NEAR ? 0.5 : 0);
/** Full marks: a little confidence, and an easier rhythm that saves energy for the whole race. */
export const STRIDE_CONFIDENCE = 2;
export const STRIDE_SAVING = 0.012;
