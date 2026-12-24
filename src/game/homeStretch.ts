// The home stretch: for the last straight the race is seen from alongside, with the real HOLD
// and WHIP buttons (or RAIL and WIDE) still under your thumbs. Everything on screen is the live
// race. When the wire is tight the shot leans in and slows, and a truly close finish gets a
// comic photo: two panels, then the print with the noses on the line.
import { RUNOUT, type Race } from '../sim/race';
import type { HorseState } from '../sim/types';
import { MAX_LANE } from '../sim/track';
import type { PhotoFinish } from '../sim/photo';
import { cpuJockey } from './broadcast';
import { runPhoto, type PhotoHandle } from './photoFinish';
import type { Jockey } from './jockey';
import type { FieldArt } from './feltOval';
import { puppetEndOn, puppetGently } from './puppet';
import { cameraCut, cutIn, freezeBeat } from './sfx';
import type { StrideArt } from './strideStart';
import { Dust, FLASH, FONT, INK, PAPER, RED, band, clamp, ease, ellipse, horseAt, makeTrackside, rays } from './trackside';

const FRAMES = 10;
const M = 21; // px per metre
const RAIL = 294; // the inside rail, in a 390 x 560 composition
const NOSE = 0.414; // nose to the middle of the sprite, as a share of its width
const CLOSE_W = 900; // close-ups for the photo

export interface StretchArt extends FieldArt { close: Map<string, HTMLCanvasElement>; ready: Promise<void> }

/**
 * Draw the field a piece at a time while the start plays, so nothing hitches: from behind and
 * side-on first (the overhead view opens with those), then head-on, then the photo close-ups.
 */
export function prepareStretch(race: Race, jockey: Jockey, from: StrideArt | null, riders?: Map<string, { jockey?: Jockey }>, live: () => boolean = () => true): StretchArt {
  const art: StretchArt = { run: new Map(), back: new Map(), front: new Map(), close: new Map(), ready: Promise.resolve() };
  art.ready = (async () => {
    await from?.ready;
    const me = race.player;
    const breathe = async () => { await new Promise((r) => setTimeout(r, 8)); if (!live()) throw new Error('race over'); };
    if (from) { if (me && from.me.length) art.run.set(me.def.id, from.me); for (const [id, f] of from.rivals) art.run.set(id, f); }
    const all = me ? [me, ...race.horses.filter((h) => h !== me)] : race.horses;
    const rider = (h: HorseState) => (h === me ? jockey : riders?.get(h.def.id)?.jockey ?? cpuJockey(h.def));
    for (const h of all) art.back.set(h.def.id, await puppetEndOn('back', h.def, rider(h), 8, 150, 202, breathe));
    // Side-on and close-up share the same recoloured pieces, so they're drawn together.
    const missing = (h: HorseState) => Number(!art.run.has(h.def.id));
    for (const h of [...all].sort((a, b) => missing(b) - missing(a))) {
      const id = h.def.id;
      const d = await puppetGently(h.def, rider(h), { frames: missing(h) ? FRAMES : 0, width: h === me ? 600 : 300, base: 0.985, close: CLOSE_W, closePhase: 0.2 }, breathe);
      if (d.run.length) art.run.set(id, d.run);
      art.close.set(id, d.close);
    }
    for (const h of all) if (!art.front.has(h.def.id)) art.front.set(h.def.id, await puppetEndOn('front', h.def, rider(h), 8, 150, 202, breathe));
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
  const dust = new Dust();
  const t0 = performance.now();
  let last = t0;
  let raf = 0;
  let tenseAt = 0;
  let midY: number | null = null; // where on the screen your horse runs, eased
  let doneAt = 0; // when your horse crossed
  let shot: PhotoHandle | null = null;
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
      const v = h.speed * (h.finished ? RUNOUT : 1); // must match how the race moves it, or it shudders
      if (lead !== null) shown.set(h, h.dist + v * lead);
      else if (was === undefined || Math.abs(h.dist - was) > 12) shown.set(h, h.dist);
      else { const s = was + v * dt; shown.set(h, s + (h.dist - s) * Math.min(1, dt * 6)); }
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

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (W < 2 || H < 2) { fit(); return; }
    if (shot) return; // the photo covers it
    const k = Math.min(W / 390, H / 560);
    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    place(dt);
    world(now, dt, W / k, H / k, k);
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
    if (shot || drag || me.finished || me.auto) return;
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

  raf = requestAnimationFrame(frame);
  return {
    tense() { if (tenseAt || reduced) return false; tenseAt = performance.now(); freezeBeat(1.4); return true; },
    photo: async (p, ord, onReveal) => {
      doneAt ||= performance.now();
      drag = null;
      el.classList.add('photo', 'over');
      shot = runPhoto({ host: o.host, art: o.art.close, photo: p, hero: me, ord, onReveal });
      await shot.done;
      shot = null;
      el.classList.remove('photo');
    },
    stop() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.remove();
      shot?.stop();
    },
  };
}
