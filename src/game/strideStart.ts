// Finding the stride: the first few seconds out of the gate, on the overhead track view.
// Rings close on a hoof in time with the gallop; tap as each one lands. All upside: missing
// a beat (or ignoring it) costs nothing.
import { STRIDE_BEATS, STRIDE_HIT, STRIDE_NEAR, strideScore } from '../sim/gateBreak';
import { hoofClop } from './sfx';

const BEAT = 760; // ms between beats
const LEAD = 760; // ms a ring takes to close

const HOOF = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M14 50 C4 36 6 10 30 8 C54 10 56 36 46 50 L37 50 C43 36 42 20 30 19 C18 20 17 36 23 50 Z" fill="#FFD23F" stroke="#2B2118" stroke-width="4" stroke-linejoin="round"/></svg>';

/** Runs over `host`; calls back with 0-1 when done. Returns a stop function (no callback). */
export function runStride(host: HTMLElement, box: { left: number; top: number; width: number; height: number }, onDone: (score: number) => void): () => void {
  const el = document.createElement('div');
  el.className = 'stride';
  el.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  el.innerHTML = `<div class="st-title">Find the stride</div>
    <div class="st-target">${HOOF}<i class="st-ring"></i></div>
    <div class="st-say" aria-live="polite">Tap as the ring lands</div>
    <div class="st-pips">${'<i></i>'.repeat(STRIDE_BEATS)}</div>`;
  host.append(el);
  const ring = el.querySelector('.st-ring') as HTMLElement;
  const msg = el.querySelector('.st-say') as HTMLElement;
  const target = el.querySelector('.st-target') as HTMLElement;
  const pips = el.querySelectorAll('.st-pips i');
  const start = performance.now() + 500;
  const beatAt = (i: number) => start + LEAD + i * BEAT;
  const got: (number | null)[] = Array(STRIDE_BEATS).fill(null);
  let clops = 0;
  let raf = 0;
  let over = false;

  const mark = (i: number, score: number) => {
    got[i] = score;
    pips[i].className = score === 1 ? 'hit' : score ? 'near' : 'miss';
  };

  function tap(e: Event): void {
    e.preventDefault();
    e.stopPropagation();
    const now = performance.now();
    const at = e.timeStamp > now - 200 && e.timeStamp <= now ? e.timeStamp : now;
    const i = Math.max(0, Math.min(STRIDE_BEATS - 1, Math.round((at - beatAt(0)) / BEAT)));
    if (got[i] !== null) return;
    const off = (at - beatAt(i)) / 1000;
    if (off < -STRIDE_NEAR - 0.12) return; // well before the first ring: not a try
    const s = strideScore(off);
    mark(i, s);
    msg.textContent = s === 1 ? 'Right on it!' : off < 0 ? 'A bit early' : 'A bit late';
    target.classList.remove('hit', 'near');
    void target.offsetWidth;
    target.classList.add(s === 1 ? 'hit' : 'near');
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    while (clops < STRIDE_BEATS && now >= beatAt(clops)) { hoofClop('canter'); clops++; }
    let next = -1;
    for (let i = 0; i < STRIDE_BEATS; i++) {
      if (got[i] === null && (now - beatAt(i)) / 1000 > STRIDE_NEAR) mark(i, 0);
      if (next < 0 && now < beatAt(i) + STRIDE_HIT * 1000 && got[i] === null) next = i;
    }
    if (next >= 0) {
      const p = Math.max(0, Math.min(1, (now - (beatAt(next) - LEAD)) / LEAD));
      ring.style.opacity = p > 0 ? '1' : '0';
      ring.style.transform = `scale(${2 - p})`;
    } else ring.style.opacity = '0';
    if (!over && now > beatAt(STRIDE_BEATS - 1) + STRIDE_NEAR * 1000 + 60) finish();
  }

  function finish(): void {
    over = true;
    const score = got.reduce<number>((a, b) => a + (b ?? 0), 0) / STRIDE_BEATS;
    msg.textContent = score >= 0.99 ? 'Perfect rhythm!' : score >= 0.6 ? 'Found the stride!' : score > 0 ? 'Settling in' : 'Off we go';
    el.classList.add('done');
    onDone(score);
    setTimeout(stop, 800);
  }

  const onKey = (e: KeyboardEvent) => { if (e.key === ' ' && !over) { e.stopImmediatePropagation(); if (!e.repeat) tap(e); else e.preventDefault(); } };
  function stop(): void {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey, true);
    el.remove();
  }
  window.addEventListener('keydown', onKey, true);
  el.addEventListener('pointerdown', (e) => { if (!over) tap(e); });
  raf = requestAnimationFrame(frame);
  return stop;
}
