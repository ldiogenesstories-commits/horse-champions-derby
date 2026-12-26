// The photo finish: two comic panels, a camera flash, then the print with the noses on the
// line. Covers whatever hosts it (the race stage on phones and on the TV).
import type { HorseState } from '../sim/types';
import { marginWord, type PhotoFinish } from '../sim/photo';
import { felt } from './gateScene';
import { crowdRoar, cutIn, finishHit } from './sfx';
import { FLASH, FONT, INK, PAPER, RED, clamp, comic, dots, ease, rays, slam, star } from './trackside';

const CLOSE_NOSE = 0.914; // the nose, across a close-up's width
const PANELS = 2400, FLASHED = 220, PRINT = 3300; // ms

export interface PhotoOpts {
  host: HTMLElement;
  /** Close-ups by horse id. */
  art: Map<string, HTMLCanvasElement>;
  photo: PhotoFinish;
  /** Whose photo it is: the red panel, the big place and the headline are theirs. Null = a neutral view (the TV). */
  hero: HorseState | null;
  ord: (n: number) => string;
  /** Extra name for a horse's rider. */
  rider?: (h: HorseState) => string | undefined;
  /** The result is showing. */
  onReveal: () => void;
}
export interface PhotoHandle { done: Promise<void>; stop: () => void }

export function runPhoto(o: PhotoOpts): PhotoHandle {
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Neutral view: the panels go by post, so they don't hint at who won.
  const hero = o.hero ?? (o.photo.ahead.post > o.photo.behind.post ? o.photo.ahead : o.photo.behind);
  const name = (h: HorseState) => { const r = o.rider?.(h); return r ? `${h.def.name} (${r})` : h.def.name; };
  const el = document.createElement('div');
  el.className = 'photofin';
  el.innerHTML = '<canvas></canvas><div class="hs-say" aria-live="polite">Photo finish!</div>';
  o.host.append(el);
  const canvas = el.querySelector('canvas')!;
  const g = canvas.getContext('2d')!;
  const say = el.querySelector('.hs-say') as HTMLElement;
  let W = 0, H = 0, dpr = 1;
  const fit = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = el.clientWidth; H = el.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(el);
  const cloth = felt(160, 160, '#3E6B48', { r: 0, stitch: null, edge: 0 });
  let at = performance.now();
  let shown = false, hit = false, over = false;
  let raf = 0, timer = 0;
  let finish = () => {};
  const done = new Promise<void>((r) => { finish = r; });

  const rims = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  /** The horse close up, cut out of paper. */
  function closeUp(h: HorseState, x: number, y: number, w: number, rim: boolean): void {
    const img = o.art.get(h.def.id);
    if (!img) return;
    const hh = (w * img.height) / img.width;
    if (rim) {
      let f = rims.get(img);
      if (!f) {
        f = document.createElement('canvas'); f.width = img.width / 2; f.height = img.height / 2;
        const q = f.getContext('2d')!;
        q.drawImage(img, 0, 0, f.width, f.height); q.globalCompositeOperation = 'source-in'; q.fillStyle = PAPER; q.fillRect(0, 0, f.width, f.height);
        rims.set(img, f);
      }
      for (const [dx, dy] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) g.drawImage(f, x + dx, y + dy, w, hh);
    }
    g.drawImage(img, x, y, w, hh);
  }

  function panel(pts: [number, number][], fill: string, VW: number, VH: number, draw: () => void): void {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.save(); g.clip(); g.fillStyle = fill; g.fillRect(-50, -50, VW + 100, VH + 100); draw(); g.restore();
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke();
  }

  function panels(t: number, VW: number, VH: number): void {
    const { ahead, behind } = o.photo;
    const rival = ahead === hero ? behind : ahead;
    const a = reduced ? 1 : ease(t / 0.22), b = reduced ? 1 : ease((t - 0.3) / 0.22), drift = reduced ? 0 : t * 9;
    if (VW > VH * 1.15) { widePanels(t, VW, VH, rival, a, b, drift); return; }
    // The gap between the panels runs up to the right.
    const mid = VH / 2, tilt = 55, w = Math.max(760, VW * 1.1);
    const nose = VW * 0.93; // both noses near the right edge
    g.fillStyle = INK; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(-VW * (1 - a), 0);
    panel([[-20, -20], [VW + 20, -20], [VW + 20, mid - tilt - 8], [-20, mid + tilt - 8]], '#FFC21A', VW, VH, () => {
      rays(g, VW * 0.75, mid * 0.6, 20, 1, 0.1, VW + VH, '#F0821E', 34);
      dots(g, 0, 0, VW, mid + tilt, 11, 'rgba(230,59,46,.5)', (_u, v) => 5 * Math.max(0, v - 0.35));
      closeUp(rival, nose - w * CLOSE_NOSE + drift, Math.min(0, mid - w * 0.43), w, true);
    });
    g.restore();
    if (b > 0) {
      g.save(); g.translate(VW * (1 - b), 0);
      panel([[-20, mid + tilt + 8], [VW + 20, mid - tilt + 8], [VW + 20, VH + 20], [-20, VH + 20]], RED, VW, VH, () => {
        rays(g, VW * 0.8, mid * 1.6, 20, 1, 0.3, VW + VH, '#A81E1A', 34);
        dots(g, 0, mid - tilt, VW, VH - mid + tilt, 11, 'rgba(43,33,24,.4)', (_u, v) => 5.4 * Math.max(0, v - 0.45));
        closeUp(hero, nose - w * CLOSE_NOSE - 10 + drift * 1.35, mid + 34, w * 1.04, true);
      });
      g.restore();
    }
    const k = (at: number) => (reduced ? 1 : slam((t - at) / 0.16));
    // The lettering rides the gap between the panels.
    const slope = Math.atan2(2 * tilt, VW + 40), size = Math.min(74, VW * 0.126);
    const on = (u: number) => [VW / 2 + u * size * Math.cos(slope), mid - u * size * Math.sin(slope)] as const;
    if (t > 0.68 || reduced) { const [x, y] = on(-2.05); comic(g, 'PHOTO', x, y, size, PAPER, -slope, k(0.68)); }
    if (t > 0.86 || reduced) { const [x, y] = on(1.75); comic(g, 'FINISH!', x, y, size, FLASH, -slope, k(0.86)); }
    if (t < 0.1 && !reduced) { g.fillStyle = `rgba(255,251,242,${1 - t / 0.1})`; g.fillRect(0, 0, VW, VH); }
  }

  /** The same on a phone held sideways or a big screen: side by side, leaning. */
  function widePanels(t: number, VW: number, VH: number, rival: HorseState, a: number, b: number, drift: number): void {
    const mid = VW / 2, lean = 70, w = Math.max(VH * 1.45, VW * 0.52);
    const one = (h: HorseState, nose: number) => closeUp(h, nose - w * CLOSE_NOSE + drift, 6, w, true);
    g.fillStyle = INK; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(0, -VH * (1 - a));
    panel([[-20, -20], [mid + lean - 8, -20], [mid - lean - 8, VH + 20], [-20, VH + 20]], '#FFC21A', VW, VH, () => {
      rays(g, mid * 0.8, VH * 0.4, 20, 1, 0.1, VW + VH, '#F0821E', 34);
      dots(g, 0, 0, mid + lean, VH, 11, 'rgba(230,59,46,.5)', (_u, v) => 5 * Math.max(0, v - 0.35));
      one(rival, mid - 10);
    });
    g.restore();
    if (b > 0) {
      g.save(); g.translate(0, VH * (1 - b));
      panel([[mid + lean + 8, -20], [VW + 20, -20], [VW + 20, VH + 20], [mid - lean + 8, VH + 20]], RED, VW, VH, () => {
        rays(g, VW * 0.9, VH * 0.4, 20, 1, 0.3, VW + VH, '#A81E1A', 34);
        dots(g, mid - lean, 0, mid + lean, VH, 11, 'rgba(43,33,24,.4)', (_u, v) => 5.4 * Math.max(0, v - 0.45));
        one(hero, VW - 40);
      });
      g.restore();
    }
    const k = (at: number) => (reduced ? 1 : slam((t - at) / 0.16));
    if (t > 0.68 || reduced) comic(g, 'PHOTO', mid - 190, VH * 0.84, 92, PAPER, -0.08, k(0.68));
    if (t > 0.86 || reduced) comic(g, 'FINISH!', mid + 165, VH * 0.81, 92, FLASH, -0.08, k(0.86));
    if (t < 0.1 && !reduced) { g.fillStyle = `rgba(255,251,242,${1 - t / 0.1})`; g.fillRect(0, 0, VW, VH); }
  }

  function print(t: number, now: number, VW: number, VH: number): void {
    const { ahead, behind, margin } = o.photo;
    const top = o.hero ?? ahead, won = top === ahead;
    const pat = g.createPattern(cloth, 'repeat')!;
    pat.setTransform(new DOMMatrix().scale(0.5));
    g.fillStyle = pat; g.fillRect(0, 0, VW, VH);
    const cy = Math.max(252, VH * 0.44);
    rays(g, VW / 2, cy, 210, 0.22, reduced ? 0 : now / 8000, VW + VH, FLASH, 30);
    const k = reduced ? 1 : ease(t / 0.35);
    const pw = 330, ph = 252;
    g.save();
    g.translate(VW / 2, cy - 60 * (1 - k)); g.rotate(-0.06 - 0.12 * (1 - k)); g.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k);
    g.fillStyle = 'rgba(20,14,8,.32)'; g.fillRect(-pw / 2 - 8, -ph / 2 - 4, pw + 26, ph + 72);
    g.fillStyle = PAPER; g.fillRect(-pw / 2 - 13, -ph / 2 - 13, pw + 26, ph + 70);
    g.save();
    g.beginPath(); g.rect(-pw / 2, -ph / 2, pw, ph); g.clip();
    g.fillStyle = '#C9A578'; g.fillRect(-pw / 2, -ph / 2, pw, ph);
    g.fillStyle = '#E8D6B6'; g.fillRect(-pw / 2, -ph / 2, pw, ph * 0.5);
    // The winner's nose touches the line; the other is as far back as it really was.
    const line = 112, cw = 430, px = cw / 3;
    for (const h of [ahead, behind].sort((a, b) => a.lane - b.lane)) {
      const inner = h.lane <= Math.min(ahead.lane, behind.lane) && (h.lane < Math.max(ahead.lane, behind.lane) || h === ahead);
      closeUp(h, line - cw * CLOSE_NOSE - (h === behind ? Math.max(5, margin * px) : 0), inner ? -112 : -46, cw, false);
    }
    g.globalCompositeOperation = 'color'; g.fillStyle = '#9A7B52'; g.fillRect(-pw / 2, -ph / 2, pw, ph);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(43,33,24,.07)';
    for (let x = -pw / 2; x < pw / 2; x += 5) g.fillRect(x, -ph / 2, 1.5, ph);
    g.fillStyle = RED; g.fillRect(line - 1.5, -ph / 2, 3, ph);
    g.restore();
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    const cap = `${ahead.place}. ${name(ahead)}   ${behind.place}. ${name(behind)}`;
    let size = 17;
    do g.font = `900 ${size}px ${FONT}`; while (g.measureText(cap).width > pw && --size > 9);
    g.fillText(cap, 0, ph / 2 + 28);
    g.restore();
    const pop = (at: number) => (reduced ? 1 : slam((t - at) / 0.18));
    if (t > 0.75 || reduced) {
      const x = VW / 2 + 104, y = cy - 150;
      star(g, x, y, 62 * pop(0.75), won ? FLASH : PAPER, 0.2);
      comic(g, `${o.ord(top.place)}${won && !o.ord(top.place).endsWith('.') ? '!' : ''}`, x, y, 42, won ? RED : FLASH, -0.14, pop(0.75));
    }
    if (t > 1.2 || reduced) {
      const by = marginWord(margin).toUpperCase();
      const text = !o.hero ? `${name(ahead).toUpperCase()} BY ${by}!` : won ? (top.place === 1 ? `WINNER BY ${by}!` : `${o.ord(top.place).toUpperCase()} BY ${by}!`) : `SO CLOSE! JUST ${by}!`;
      comic(g, text, VW / 2, Math.min(VH - 34, cy + 236), Math.min(32, 560 / text.length), PAPER, -0.05, pop(1.2));
    }
    if (t < 0.25 && !reduced) { g.fillStyle = `rgba(255,251,242,${1 - t / 0.25})`; g.fillRect(0, 0, VW, VH); }
  }

  function photoFrame(now: number, VW: number, VH: number): void {
    const t = now - at;
    if (!hit && t > 680) { finishHit(); hit = true; }
    if (t < PANELS) { panels(t / 1000, VW, VH); return; }
    if (t < PANELS + FLASHED && !reduced) { panels(PANELS / 1000, VW, VH); g.fillStyle = PAPER; g.globalAlpha = clamp((t - PANELS) / 90); g.fillRect(0, 0, VW, VH); g.globalAlpha = 1; return; }
    print((t - PANELS - FLASHED) / 1000, now, VW, VH);
    if (t > PANELS + FLASHED + 750) reveal();
  }
  function reveal(): void {
    if (shown) return;
    shown = true;
    const { ahead, behind, margin } = o.photo;
    say.textContent = `Photo finish. ${name(ahead)} ${o.ord(ahead.place)}, ${name(behind)} ${o.ord(behind.place)}, by ${marginWord(margin)}.`;
    finishHit();
    const top = o.hero ?? ahead;
    crowdRoar(top.place === 1, top.place <= 3);
    o.onReveal();
  }
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (W < 2 || H < 2) { fit(); return; }
    const k = Math.min(W / 390, H / 560);
    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    photoFrame(now, W / k, H / k);
  }

  // A plain timer, so a phone that stops drawing (screen off, other app) still moves on.
  const arm = () => { clearTimeout(timer); timer = window.setTimeout(end, PANELS + FLASHED + PRINT - (performance.now() - at)); };
  function close(): void {
    over = true;
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    ro.disconnect();
    el.remove();
    finish();
  }
  function end(): void { if (!over) { reveal(); close(); } }
  /** A tap moves the photo along: panels to print, print to the track. */
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const t = performance.now() - at;
    if (t < 900) return; // still whipping when it froze
    if (t < PANELS) { at -= PANELS - t; arm(); } else if (shown && t > PANELS + FLASHED + 1400) end();
  });

  cutIn('photo');
  arm();
  raf = requestAnimationFrame(frame);
  return { done, stop() { if (!over) close(); } };
}
