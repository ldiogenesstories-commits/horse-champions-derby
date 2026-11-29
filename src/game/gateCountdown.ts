// Pre-race countdown. 3 · 2 · 1 with rattling gates; hand-ridden races then get "hold to rev":
// press and hold to charge the bar, release in the green zone for a clean break.
import { countTick } from './sfx';
import { revZone } from '../sim/startRev';

export interface CountdownResult { p: number | null }
const STEP_MS = 700;
const SWEEP_MS = 1900;
const WAIT_MS = 3000;

/** Runs the countdown inside `stage`. Resolves when the gates should open; cancel() ends it early (null). */
export function runGateCountdown(stage: HTMLElement, opts: { rev: boolean; gate: number }, onCall: (t: string) => void): { done: Promise<CountdownResult>; cancel: () => void } {
  const el = document.createElement('div');
  el.className = 'gcd';
  const { z0, z1 } = revZone(opts.gate);
  el.innerHTML = `<div class="gcd-num" aria-live="assertive"></div>
    ${opts.rev ? `<div class="gcd-rev" hidden><div class="gcd-bar"><i class="gcd-zone" style="bottom:${z0 * 100}%;height:${(z1 - z0) * 100}%"></i><i class="gcd-fill"></i></div><button class="gcd-btn" type="button">HOLD to rev<br><small>let go in the green</small></button></div>` : ''}`;
  stage.appendChild(el);
  stage.classList.add('rattle');
  const num = el.querySelector<HTMLElement>('.gcd-num')!;
  const revBox = el.querySelector<HTMLElement>('.gcd-rev');
  const fill = el.querySelector<HTMLElement>('.gcd-fill');
  const btn = el.querySelector<HTMLButtonElement>('.gcd-btn');
  const timers: number[] = [];
  let raf = 0;
  let finished = false;
  let resolve!: (r: CountdownResult) => void;
  const done = new Promise<CountdownResult>((r) => { resolve = r; });
  const finish = (p: number | null) => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    cancelAnimationFrame(raf);
    stage.classList.remove('rattle');
    el.remove();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    resolve({ p });
  };

  let holdStart = 0;
  let armed = false;
  const level = () => Math.min(1, (performance.now() - holdStart) / SWEEP_MS);
  const press = () => {
    if (!armed || holdStart) return;
    holdStart = performance.now();
    btn?.classList.add('down');
    const tick = () => {
      const p = level();
      if (fill) fill.style.height = `${p * 100}%`;
      if (p >= 1) { release(); return; } // full tank: over-revved
      raf = requestAnimationFrame(tick);
    };
    tick();
  };
  const release = () => {
    if (!armed || !holdStart) return;
    armed = false;
    const p = level();
    if (fill) fill.style.height = `${p * 100}%`;
    finish(p);
  };
  const onKey = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); if (!e.repeat) press(); } };
  const onKeyUp = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === ' ') release(); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  btn?.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); press(); });
  btn?.addEventListener('pointerup', release);
  btn?.addEventListener('pointercancel', release);

  const show = (txt: string, n: number) => {
    num.textContent = txt;
    num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop');
    countTick(n);
  };
  const calls = ['Three…', 'Two…', 'One…'];
  [3, 2, 1].forEach((n, i) => timers.push(window.setTimeout(() => { show(String(n), n); onCall(calls[i]); }, i * STEP_MS)));
  timers.push(window.setTimeout(() => {
    if (!opts.rev) { finish(null); return; }
    num.textContent = 'REV!';
    num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop');
    onCall('Hold to rev… and let go in the green!');
    if (revBox) revBox.hidden = false;
    armed = true;
    // Never leave the field waiting: if you don't rev, you get a sluggish break.
    timers.push(window.setTimeout(() => { if (armed && !holdStart) { armed = false; finish(0); } }, WAIT_MS));
  }, 3 * STEP_MS));

  return { done, cancel: () => finish(null) };
}
