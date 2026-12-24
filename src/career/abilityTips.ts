import type { StatKey } from './feeds';

const HOLD_MS = 300;

/**
 * Tap or hold for ability descriptions. Rows inside `box` carry `data-abil`.
 * Tap opens one (tap again to close); hold peeks, and it goes when you let go.
 */
export function wireAbilityTips(box: HTMLElement, current: () => StatKey | null, set: (k: StatKey | null) => void): void {
  let timer = 0;
  let peeking = false;
  let quietUntil = 0; // letting go of a peek shouldn't count as a tap
  const rowOf = (e: Event): StatKey | undefined => (e.target as HTMLElement).closest<HTMLElement>('[data-abil]')?.dataset.abil as StatKey | undefined;
  const letGo = (): void => {
    window.removeEventListener('pointerup', letGo);
    window.removeEventListener('pointercancel', letGo);
    clearTimeout(timer);
    if (!peeking) return;
    peeking = false; quietUntil = performance.now() + 80;
    set(null);
  };
  box.addEventListener('pointerdown', (e) => {
    const k = rowOf(e);
    clearTimeout(timer);
    if (!k || k === current()) return;
    timer = window.setTimeout(() => { peeking = true; set(k); }, HOLD_MS);
    window.addEventListener('pointerup', letGo);
    window.addEventListener('pointercancel', letGo);
  });
  box.addEventListener('click', (e) => {
    const k = rowOf(e);
    if (!k || performance.now() < quietUntil) return;
    set(current() === k ? null : k);
    box.querySelector<HTMLElement>(`[data-abil="${k}"]`)?.focus({ preventScroll: true });
  });
  box.addEventListener('contextmenu', (e) => { if (rowOf(e)) e.preventDefault(); });
}
