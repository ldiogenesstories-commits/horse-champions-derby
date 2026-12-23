// The home stretch: for the last straight the race is seen from alongside, with the real HOLD
// and WHIP buttons (or RAIL and WIDE) still under your thumbs. Everything on screen is the live
// race. When the wire is tight the shot leans in and slows, and a truly close finish gets a
// comic photo: two panels, then the print with the noses on the line.
import type { Race } from '../sim/race';
import type { HorseState } from '../sim/types';
import { MAX_LANE } from '../sim/track';
import { marginWord, type PhotoFinish } from '../sim/photo';
import { cpuJockey } from './broadcast';
import { felt } from './gateScene';
import type { Jockey } from './jockey';
import { puppetGently } from './puppet';
import { cameraCut, crowdRoar, cutIn, finishHit, freezeBeat } from './sfx';
import type { StrideArt } from './strideStart';
import { Dust, FLASH, FONT, INK, PAPER, RED, band, clamp, comic, dots, ease, ellipse, horseAt, makeTrackside, rays, slam, star } from './trackside';

const FRAMES = 10;
const M = 21; // px per metre
const RAIL = 294; // the inside rail, in a 390 x 560 composition
const NOSE = 0.414; // nose to the middle of the sprite, as a share of its width
const CLOSE_W = 900; // close-ups for the photo
const CLOSE_NOSE = 0.914;

export interface StretchArt { run: Map<string, HTMLCanvasElement[]>; close: Map<string, HTMLCanvasElement> }

/** Draw the rest of the field a pose at a time while the race runs, so nothing hitches. */
export function prepareStretch(race: Race, jockey: Jockey, from: StrideArt | null, riders?: Map<string, { jockey?: Jockey }>, live: () => boolean = () => true): StretchArt {
  const art: StretchArt = { run: new Map(), close: new Map() };
  void (async () => {
    await from?.ready;
    const me = race.player;
    const breathe = async () => { await new Promise((r) => setTimeout(r, 25)); if (!live()) throw new Error('race over'); };
    if (from) { if (me && from.me.length) art.run.set(me.def.id, from.me); for (const [id, f] of from.rivals) art.run.set(id, f); }
    const all = me ? [me, ...race.horses.filter((h) => h !== me)] : race.horses;
    all.sort((a, b) => Number(art.run.has(a.def.id)) - Number(art.run.has(b.def.id))); // the missing ones first
    for (const h of all) {
      const id = h.def.id;
      const j = h === me ? jockey : riders?.get(id)?.jockey ?? cpuJockey(h.def);
      const d = await puppetGently(h.def, j, { frames: art.run.has(id) ? 0 : FRAMES, width: h === me ? 600 : 300, base: 0.985, close: CLOSE_W, closePhase: 0.2 }, breathe);
      if (d.run.length) art.run.set(id, d.run);
      art.close.set(id, d.close);
    }
  })().catch(() => undefined);
  return art;
}

export interface StretchOpts {
  host: HTMLElement;
  race: Race;
  art: StretchArt;
  night: boolean;
  /** Seconds of race time since the last step, so slow motion stays smooth; null = networked, smooth it here. */
  lead: () => number | null;
  /** Where the buttons start (host px from the top): the horses run above them. Null = buttons at the sides. */
  floor: () => number | null;
  /** The player asked for a lane. */
  onLane: (lane: number) => void;
}

export interface StretchHandle {
  /** Lean in for a tight finish. True if it did, and the race should slow. */
  tense: () => boolean;
  /** Play the photo. `onReveal` fires as the result shows; resolves when the scene is back on the track. */
  photo: (p: PhotoFinish, ord: (n: number) => string, onReveal: () => void) => Promise<void>;
  stop: () => void;
}

const PANELS = 2400, FLASHED = 220, PRINT = 3300; // ms

export function runHomeStretch(o: StretchOpts): StretchHandle {
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const race = o.race;
  const me = race.player!;
  const el = document.createElement('div');
  el.className = 'hstretch';
  el.innerHTML = '<canvas></canvas><div class="hs-say" aria-live="polite">Home stretch!</div>';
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

  const track = makeTrackside();
  const cloth = felt(160, 160, '#3E6B48', { r: 0, stitch: null, edge: 0 });
  const dust = new Dust();
  const t0 = performance.now();
  let last = t0;
  let raf = 0;
  let tenseAt = 0;
  let midY: number | null = null; // where on the screen your horse runs, eased
  let doneAt = 0; // when your horse crossed
  let shot: { p: PhotoFinish; at: number; ord: (n: number) => string; end: () => void; reveal: () => void; shown: boolean; hit: number } | null = null;
  const shown = new Map<HorseState, number>();

  cameraCut();
  cutIn('stretch');

  // ---------- The live race from alongside ----------
  const laneY = (lane: number) => RAIL + 24 + lane * 21;
  const laneW = (lane: number) => 164 + lane * 7;

  /** Where to draw each horse: the race itself, smoothed between steps (or between network updates). */
  function place(dt: number): void {
    const lead = o.lead();
    for (const h of race.horses) {
      const was = shown.get(h);
      if (lead !== null) shown.set(h, h.dist + h.speed * lead);
      else if (was === undefined || Math.abs(h.dist - was) > 12) shown.set(h, h.dist);
      else { const s = was + h.speed * dt; shown.set(h, s + (h.dist - s) * Math.min(1, dt * 6)); }
    }
  }

  function world(now: number, dt: number, VW: number, VH: number, k: number): void {
    const mine = shown.get(me)!;
    const left = race.distance - mine;
    const s = tenseAt ? ease((now - tenseAt) / 1300) : 0;
    if (me.finished && !doneAt) { doneAt = now; el.classList.add('over'); }
    const after = doneAt ? ease((now - doneAt) / 700) : 0; // ease back out once it's over
    const near = reduced ? 0 : ease((132 - left) / 110) * (1 - after);
    const z = 1 + 0.3 * near + 0.62 * s * (1 - after);
    // The camera rides with you, then waits at the post for the rest of the field.
    const cam = Math.min(mine, race.distance + 1.5);
    const X = (m: number) => (m - cam) * M;
    const L = -VW, R = VW * 1.3;
    const fy = laneY(me.lane) - 40;

    track.sky(g, VW, VH, RAIL - 30, o.night);
    g.save();
    // Hooves above the buttons, room for the lanes outside you, and never a head off the top.
    const floor = after ? VH : (o.floor() ?? VH * k) / k;
    const fit1 = Math.min(VH * 0.6, floor - 24 - 40 * z - (MAX_LANE - me.lane) * 15);
    const goal = Math.min(Math.max(fit1, 56 + 145 * z), floor - 14 - 40 * z);
    midY = midY === null || !dt ? goal : midY + (goal - midY) * Math.min(1, dt * 5);
    g.translate(VW * 0.6, midY);
    if (!reduced) g.rotate(-0.03 * near - 0.045 * s * (1 - after));
    g.scale(z, z);
    g.translate(0, -fy);
    const hop = reduced ? 0 : Math.abs(Math.sin(now / 130)) * 4 * near;
    track.world(g, { L, R, px: cam * M, rail: RAIL, deep: VH * 1.4, night: o.night, crowd: hop });

    const wire = X(race.distance);
    if (wire < R) {
      for (let c = 0; c < 10; c++) for (let e = 0; e < 2; e++) { g.fillStyle = (c + e) % 2 ? INK : PAPER; g.fillRect(wire + e * 9, RAIL + c * 19, 9, 19.5); }
      const post = track.art()?.finish;
      if (post) { const h = 150, w = (post.naturalWidth * h) / post.naturalHeight; g.drawImage(post, wire + 9 - w / 2, RAIL + 8 - h, w, h); }
    }

    const myX = X(mine) - laneW(me.lane) * NOSE;
    const pack = [...race.horses].sort((a, b) => a.lane - b.lane);
    for (const h of pack) {
      const w = laneW(h.lane), x = X(shown.get(h)!) - w * NOSE, y = laneY(h.lane);
      if (x < L - w || x > R + w) continue;
      const poses = o.art.run.get(h.def.id);
      const f = Math.floor((((shown.get(h)! / 7 + h.post * 0.37) % 1) + 1) * FRAMES) % FRAMES;
      if (h === me && !me.finished) ellipse(g, x, y, w * 0.4, w * 0.075, FLASH);
      if (!poses?.[f]) continue;
      // A horse outside you would hide yours, so it goes see-through while it does.
      const covers = h !== me && h.lane > me.lane ? clamp(1.6 - Math.abs(x - myX) / (w * 0.42)) : 0;
      g.globalAlpha = 1 - 0.5 * covers;
      if (h.surgeT > 0 && !reduced) {
        g.strokeStyle = INK; g.lineWidth = 3;
        for (let q = 0; q < 4; q++) { const yy = y - w * (0.2 + q * 0.14); g.beginPath(); g.moveTo(x - w * 0.46 - q * 7, yy); g.lineTo(x - w * 0.8 - ((q * 31) % 23), yy); g.stroke(); }
      }
      horseAt(g, poses[f], x, y, w);
      g.globalAlpha = 1;
      if (!reduced && dt && Math.random() < 0.25) dust.kick(x - w * 0.36, y, 4);
    }
    dust.draw(g, dt, 160);

    if (!me.finished) {
      const w = laneW(me.lane), y = laneY(me.lane);
      const want = drag ? drag.lane : Math.abs(me.targetLane - me.lane) > 0.3 && !me.auto ? me.targetLane : null;
      if (want !== null) {
        const dir = Math.sign(want - me.lane);
        const col = !drag && race.laneBlocked(me, dir) ? '#FF5A3C' : FLASH;
        g.setLineDash([9, 7]); ellipse(g, myX + 22, laneY(want), w * 0.36, w * 0.07, col); g.setLineDash([]);
      }
      if (s < 0.3) tag('YOU', clamp(myX + 12, L, R), y - w * 0.98, 12);
    }
    g.restore();

    if (!reduced) rays(g, VW * 0.6, midY, 300 - 50 * near - 80 * s, (0.05 + 0.38 * near + 0.4 * s) * (1 - after), now / 4200, VW + VH);
    if (o.night) { g.fillStyle = 'rgba(20,24,64,.3)'; g.fillRect(0, 0, VW, VH); }
    if (s && after < 1) { // colour drains out as time slows
      const k = s * (1 - after);
      g.save();
      g.globalCompositeOperation = 'saturation'; g.fillStyle = `rgba(128,128,128,${0.8 * k})`; g.fillRect(0, 0, VW, VH);
      g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(230,59,46,${0.4 * k})`; g.fillRect(0, 0, VW, VH);
      g.restore();
    }
    const since = now - t0;
    if (since < 1350) band(g, 118, RED, 'HOME STRETCH!', reduced ? 1 : Math.min(since / 180, (1350 - since) / 150), VW);
    else if (!me.finished) tag(`${Math.max(0, Math.round(left))} m to go`, VW / 2, 40, 17);
  }

  function tag(text: string, x: number, y: number, size: number): void {
    g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(text).width + size * 1.1, h = size * 1.6;
    g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    g.fillStyle = FLASH; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    g.fillStyle = INK; g.fillText(text, x, y + 0.5);
  }

  // ---------- The photo ----------
  const rims = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  /** The horse close up, cut out of paper. */
  function closeUp(h: HorseState, x: number, y: number, w: number, rim: boolean): void {
    const img = o.art.close.get(h.def.id) ?? o.art.run.get(h.def.id)?.[2];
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
    const { ahead, behind } = shot!.p;
    const rival = ahead === me ? behind : ahead;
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
        closeUp(me, nose - w * CLOSE_NOSE - 10 + drift * 1.35, mid + 34, w * 1.04, true);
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
        one(me, VW - 40);
      });
      g.restore();
    }
    const k = (at: number) => (reduced ? 1 : slam((t - at) / 0.16));
    if (t > 0.68 || reduced) comic(g, 'PHOTO', mid - 190, VH * 0.84, 92, PAPER, -0.08, k(0.68));
    if (t > 0.86 || reduced) comic(g, 'FINISH!', mid + 165, VH * 0.81, 92, FLASH, -0.08, k(0.86));
    if (t < 0.1 && !reduced) { g.fillStyle = `rgba(255,251,242,${1 - t / 0.1})`; g.fillRect(0, 0, VW, VH); }
  }

  function print(t: number, now: number, VW: number, VH: number): void {
    const { ahead, behind, margin, won } = shot!.p;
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
    const cap = `${ahead.place}. ${ahead.def.name}   ${behind.place}. ${behind.def.name}`;
    let size = 17;
    do g.font = `900 ${size}px ${FONT}`; while (g.measureText(cap).width > pw && --size > 9);
    g.fillText(cap, 0, ph / 2 + 28);
    g.restore();
    const pop = (at: number) => (reduced ? 1 : slam((t - at) / 0.18));
    if (t > 0.75 || reduced) {
      const x = VW / 2 + 104, y = cy - 150;
      star(g, x, y, 62 * pop(0.75), won ? FLASH : PAPER, 0.2);
      comic(g, `${shot!.ord(me.place)}${won ? '!' : ''}`, x, y, 42, won ? RED : FLASH, -0.14, pop(0.75));
    }
    if (t > 1.2 || reduced) {
      const by = marginWord(margin).toUpperCase();
      const text = won ? (me.place === 1 ? `WINNER BY ${by}!` : `${shot!.ord(me.place).toUpperCase()} BY ${by}!`) : `SO CLOSE! JUST ${by}!`;
      comic(g, text, VW / 2, Math.min(VH - 34, cy + 236), Math.min(32, 560 / text.length), PAPER, -0.05, pop(1.2));
    }
    if (t < 0.25 && !reduced) { g.fillStyle = `rgba(255,251,242,${1 - t / 0.25})`; g.fillRect(0, 0, VW, VH); }
  }

  function photoFrame(now: number, VW: number, VH: number): void {
    const t = now - shot!.at;
    if (shot!.hit === 0 && t > 680) { finishHit(); shot!.hit = 1; }
    if (t < PANELS) { panels(t / 1000, VW, VH); return; }
    if (t < PANELS + FLASHED && !reduced) { panels(PANELS / 1000, VW, VH); g.fillStyle = PAPER; g.globalAlpha = clamp((t - PANELS) / 90); g.fillRect(0, 0, VW, VH); g.globalAlpha = 1; return; }
    print((t - PANELS - FLASHED) / 1000, now, VW, VH);
    if (t > PANELS + FLASHED + 750) reveal();
  }
  function reveal(): void {
    if (!shot || shot.shown) return;
    shot.shown = true;
    const { ahead, behind, margin, won } = shot.p;
    say.textContent = `Photo finish. ${ahead.def.name} ${shot.ord(ahead.place)}, ${behind.def.name} ${shot.ord(behind.place)}, by ${marginWord(margin)}.`;
    finishHit();
    crowdRoar(won && me.place === 1, me.place <= 3);
    shot.reveal();
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (W < 2 || H < 2) { fit(); return; }
    const k = Math.min(W / 390, H / 560);
    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    place(dt);
    if (shot) photoFrame(now, W / k, H / k); else world(now, dt, W / k, H / k, k);
  }

  // ---------- Drag up or down to change lanes ----------
  let drag: { id: number; y: number; base: number; lane: number } | null = null;
  const aim = (e: PointerEvent) => {
    const dy = e.clientY - drag!.y;
    let n = Math.round(dy / 18);
    if (!n && Math.abs(dy) >= 8) n = Math.sign(dy); // a quick flick is always one lane
    drag!.lane = clamp(drag!.base + n, 0, MAX_LANE);
  };
  const down = (e: PointerEvent) => {
    e.stopPropagation(); // the overhead view underneath listens for drags too
    if (shot) { skip(); return; }
    if (drag || me.finished || me.auto) return;
    const base = Math.round(me.lane);
    drag = { id: e.pointerId, y: e.clientY, base, lane: base };
  };
  const move = (e: PointerEvent) => { if (drag?.id === e.pointerId) aim(e); };
  const up = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    if (e.type === 'pointerup') { aim(e); if (drag.lane !== drag.base && !me.finished) o.onLane(drag.lane); }
    drag = null;
  };
  el.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);

  /** A tap moves the photo along: panels to print, print to the track. */
  function skip(): void {
    if (!shot) return;
    const t = performance.now() - shot.at;
    if (t < 900) return; // still whipping when it froze
    if (t < PANELS) shot.at -= PANELS - t;
    else if (shot.shown && t > PANELS + FLASHED + 1400) endPhoto();
    arm();
  }
  let timer = 0;
  // A plain timer, so a phone that stops drawing (screen off, other app) still moves on.
  const arm = () => { clearTimeout(timer); if (shot) timer = window.setTimeout(endPhoto, PANELS + FLASHED + PRINT - (performance.now() - shot.at)); };
  function endPhoto(): void {
    clearTimeout(timer);
    if (!shot) return;
    reveal();
    const s = shot;
    shot = null;
    el.classList.remove('photo');
    s.end();
  }

  raf = requestAnimationFrame(frame);
  return {
    tense() { if (tenseAt || reduced) return false; tenseAt = performance.now(); freezeBeat(1.4); return true; },
    photo: (p, ord, onReveal) => new Promise<void>((end) => {
      shot = { p, at: performance.now(), ord, end, reveal: onReveal, shown: false, hit: 0 };
      doneAt ||= shot.at;
      drag = null;
      el.classList.add('photo', 'over');
      say.textContent = 'Photo finish!';
      cutIn('photo');
      arm();
    }),
    stop() {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.remove();
      const s = shot; shot = null; s?.end();
    },
  };
}
