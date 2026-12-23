// Finding the stride: a low, close shot alongside your horse for the first few seconds out of
// the gate. Rings close on the spot where its front hoof lands, in time with the gallop; tap as
// each one lands. All upside: missing a beat (or skipping) costs nothing. The race clock keeps
// running underneath, so the rivals around you are where they really are.
import type { Race } from '../sim/race';
import { STRIDE_BEATS, STRIDE_NEAR, strideScore } from '../sim/gateBreak';
import { cpuJockey } from './broadcast';
import type { Jockey } from './jockey';
import { puppetFrames } from './puppet';
import { cameraCut, cutIn, finishHit, hoofClop } from './sfx';
import { Dust, FLASH, PAPER, RED, band, clamp, comic, dots, ease, ellipse, horseAt, makeTrackside, rays, slam, star } from './trackside';

const BEAT = 760; // ms per gallop stride, one beat each
const FIRST = 1350; // ms from the start of the scene to the first beat
const HOLD = 900; // ms the closing banner stays up
const FRAMES = 10; // gallop poses; pose 5 is the near front hoof touching down
const LAND = 0.5; // where in the gallop cycle that happens
// World units: the ground under your horse is y = 0, your horse stands at x = 0.
const HORSE_W = 290;
const HOOF_X = HORSE_W * 0.21;
const RIVALS = 4;

export interface StrideArt { me: HTMLCanvasElement[]; rivals: Map<string, HTMLCanvasElement[]>; ready: Promise<void> }

/** Draw the horses ahead of time (behind the curtain), so nothing hitches while you're timing taps. */
export function prepareStride(race: Race, jockey: Jockey, riders?: Map<string, { jockey?: Jockey }>): StrideArt {
  const art: StrideArt = { me: [], rivals: new Map(), ready: Promise.resolve() };
  const me = race.player;
  if (!me) return art;
  art.ready = (async () => {
    art.me = await puppetFrames(me.def, jockey, FRAMES, 600, { look: me.def.look, base: 0.985 });
    const near = race.horses.filter((h) => h !== me).sort((a, b) => Math.abs(a.post - me.post) - Math.abs(b.post - me.post)).slice(0, RIVALS);
    for (const h of near) {
      await new Promise((r) => setTimeout(r, 0));
      art.rivals.set(h.def.id, await puppetFrames(h.def, riders?.get(h.def.id)?.jockey ?? cpuJockey(h.def), FRAMES, 300, { look: h.def.look, base: 0.985 }));
    }
  })().catch(() => undefined);
  return art;
}

export interface StrideOpts {
  host: HTMLElement;
  race: Race;
  art: StrideArt;
  night: boolean;
  /** Where the Hold and Whip buttons are (host coordinates): Tap takes the same spot. Null = bottom right. */
  button: { left: number; top: number; width: number; height: number } | null;
  /** 0-1, once, when the last beat is over (or the player skips). */
  onDone: (score: number) => void;
}

/** Plays over `host`, then wipes to the track. Returns a stop function (no callback). */
export function runStride(o: StrideOpts): () => void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = 'stride';
  el.innerHTML = `<canvas></canvas><button class="gs-skip stride-skip" type="button">Skip</button>
    <button class="stride-tap" type="button">TAP!</button>
    <div class="stride-pips" aria-hidden="true">${'<i></i>'.repeat(STRIDE_BEATS)}</div>
    <div class="stride-say" aria-live="polite">Find the stride. Tap as each ring lands.</div>`;
  o.host.append(el);
  const canvas = el.querySelector('canvas')!;
  const g = canvas.getContext('2d')!;
  const say = el.querySelector('.stride-say') as HTMLElement;
  const pips = el.querySelectorAll<HTMLElement>('.stride-pips i');
  const btn = el.querySelector('.stride-tap') as HTMLElement;
  if (o.button) {
    const b = o.button;
    btn.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
    (el.querySelector('.stride-pips') as HTMLElement).style.top = `${b.top + b.height + 22}px`;
  } else el.classList.add('wide');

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
  const t0 = performance.now();
  const beatAt = (i: number) => t0 + FIRST + i * BEAT;
  const got: (number | null)[] = Array(STRIDE_BEATS).fill(null);
  const endAt = beatAt(STRIDE_BEATS - 1) + STRIDE_NEAR * 1000 + 60;
  let pop: { at: number; text: string; good: boolean; n: number } | null = null;
  let doneAt = 0;
  let banner = '';
  let clops = 0;
  let raf = 0;
  let last = t0;
  let gone = false;
  const dust = new Dust();
  const rel = new Map<string, number>(); // rivals' smoothed distance from you (m)

  const mark = (i: number, s: number) => { got[i] = s; pips[i].className = s === 1 ? 'hit' : s ? 'near' : 'miss'; };

  function tap(e: Event): void {
    e.preventDefault();
    if (doneAt) return;
    const now = performance.now();
    // The event's own timestamp is when the finger landed, even if this frame ran late.
    const at = e.timeStamp > now - 200 && e.timeStamp <= now ? e.timeStamp : now;
    const i = clamp(Math.round((at - beatAt(0)) / BEAT), 0, STRIDE_BEATS - 1);
    if (got[i] !== null) return;
    const off = (at - beatAt(i)) / 1000;
    if (off < -STRIDE_NEAR - 0.12) return; // well before the first ring: not a try
    const s = strideScore(off);
    mark(i, s);
    pop = { at: now, text: s === 1 ? (i % 2 ? 'CLOP!' : 'CLIP!') : off < 0 ? 'EARLY' : 'LATE', good: s === 1, n: i };
    say.textContent = s === 1 ? 'Right on it!' : off < 0 ? 'A bit early' : 'A bit late';
    if (s === 1) dust.burst(HOOF_X, 0, 10);
  }

  function finish(): void {
    if (doneAt) return;
    doneAt = performance.now();
    const score = got.reduce<number>((a, b) => a + (b ?? 0), 0) / STRIDE_BEATS;
    banner = score >= 0.99 ? 'PERFECT RHYTHM!' : score >= 0.6 ? 'IN STRIDE!' : score > 0 ? 'SETTLING IN' : 'OFF WE GO';
    say.textContent = banner;
    btn.style.visibility = 'hidden';
    if (score >= 0.99) finishHit(); else if (score >= 0.6) cutIn('go');
    o.onDone(score);
  }

  function leave(): void {
    if (gone) return;
    gone = true;
    cameraCut();
    el.classList.add('out');
    setTimeout(stop, reduced ? 10 : 340);
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (W < 2 || H < 2) { fit(); return; }
    while (clops < STRIDE_BEATS && now >= beatAt(clops)) { hoofClop('canter'); clops++; }
    let next = -1;
    for (let i = 0; i < STRIDE_BEATS; i++) {
      if (got[i] === null && (now - beatAt(i)) / 1000 > STRIDE_NEAR) mark(i, 0);
      if (next < 0 && now < beatAt(i) + 50) next = i;
    }
    if (!doneAt && now > endAt) finish();
    if (doneAt && now > doneAt + HOLD) leave();

    // The picture is composed for a phone held upright and scaled to fit anything else.
    const k = Math.min(W / 390, H / 560);
    const VW = W / k, VH = H / k;
    const ground = Math.max(405, VH * 0.61);
    const good = got.filter((s) => s === 1).length;
    const pull = doneAt && !reduced ? ease((now - doneAt) / 1000) : 0; // the camera eases back at the end
    const kick = pop?.good && !reduced ? clamp(1 - (now - pop.at) / 300) : 0;
    const cyc = LAND + (now - beatAt(0)) / BEAT;
    const cam = cyc * 7 + 60; // metres run, for the scrolling world
    const M = 26;
    const z = 1.5 - 0.42 * pull + 0.05 * kick;

    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    track.sky(g, VW, VH, ground - 130, o.night);

    g.save();
    g.translate(VW / 2 - 66 * z + (Math.random() - 0.5) * 7 * kick, ground + (Math.random() - 0.5) * 7 * kick);
    if (!reduced) g.rotate(-0.055 * (1 - pull));
    g.scale(z, z);
    track.world(g, { L: -VW, R: VW * 1.2, px: cam * M, rail: -98, deep: VH, night: o.night });

    // Rivals ahead or behind as they really are in the race, fanned out a little by post so a
    // tight pack isn't hidden behind your horse; inside lanes sit deeper.
    const me = o.race.player!;
    const pack = o.race.horses.filter((h) => art(h.def.id)).sort((a, b) => a.lane - b.lane);
    for (const h of pack) {
      const want = h.dist - me.dist;
      const was = rel.get(h.def.id) ?? want;
      const d = was + (want - was) * Math.min(1, dt * 6);
      rel.set(h.def.id, d);
      const x = d * M * 1.5 + clamp((h.post - me.post) * 58, -150, 150);
      if (Math.abs(x) > VW) continue;
      const depth = clamp(h.lane / 7);
      const pose = art(h.def.id)!;
      const f = Math.floor((cyc + (h.post * 0.37) % 1) * FRAMES);
      horseAt(g, pose[((f % FRAMES) + FRAMES) % FRAMES], x, -64 + 40 * depth, 146 + 26 * depth);
    }

    if (!doneAt) ellipse(g, HOOF_X, 0, 33, 11, FLASH);
    if (next >= 0 && !doneAt) {
      const p = 1 - (beatAt(next) - now) / BEAT;
      if (p > 0) { const s = 1 + 2.4 * Math.max(0, 1 - p); ellipse(g, HOOF_X, 0, 33 * s, 11 * s, PAPER, Math.min(1, p * 2)); }
    }
    const f = ((Math.floor(cyc * FRAMES) % FRAMES) + FRAMES) % FRAMES;
    if (o.art.me[f]) horseAt(g, o.art.me[f], 0, 0, HORSE_W);

    if (Math.random() < 0.6) dust.kick(-HORSE_W * 0.36, 0);
    dust.draw(g, dt, 60);
    if (pop && now - pop.at < 550) {
      const a = (now - pop.at) / 1000;
      const s = (reduced ? 1 : slam(a / 0.16)) * (a > 0.42 ? 1 - (a - 0.42) / 0.13 : 1);
      if (pop.good) star(g, HOOF_X + 32, -58, 46 * s, FLASH, pop.n);
      comic(g, pop.text, HOOF_X + 32, -58, 24, pop.good ? RED : PAPER, -0.12, s);
    }
    g.restore();

    // Comic treatment: dots in the sky, and ink speed lines that thicken with every good beat.
    if (pull < 1) dots(g, 0, 0, VW, 117, 9, 'rgba(43,33,24,.3)', (_u, v) => 3.2 * (1 - v) * (1 - pull));
    if (!reduced) rays(g, VW / 2, ground - 70, 250 - good * 14 - 26 * kick, (0.3 + good * 0.1) * (1 - pull) + kick * 0.2, now / 5000, VW + VH);
    if (o.night) { g.fillStyle = 'rgba(20,24,64,.3)'; g.fillRect(0, 0, VW, VH); }

    const since = now - t0;
    if (since < 950) band(g, 118, RED, 'FIND THE STRIDE!', Math.min(since / 180, (950 - since) / 140), VW);
    if (doneAt) band(g, 118, good >= 2 ? '#2F5D9E' : '#6B5843', banner, (now - doneAt) / 180, VW);
  }
  const art = (id: string) => o.art.rivals.get(id);

  const onKey = (e: KeyboardEvent) => {
    e.stopImmediatePropagation(); // no whip or hold from in here
    if (e.key === ' ' || e.key === 'Enter') { if (!e.repeat) tap(e); else e.preventDefault(); }
  };
  function stop(): void {
    gone = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey, true);
    el.remove();
  }
  window.addEventListener('keydown', onKey, true);
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); // not a lane drag
    if (!(e.target as HTMLElement).closest('.stride-skip')) tap(e);
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.querySelector('.stride-skip')!.addEventListener('click', () => {
    if (!doneAt) { doneAt = performance.now(); o.onDone(got.reduce<number>((a, b) => a + (b ?? 0), 0) / STRIDE_BEATS); }
    leave();
  });
  raf = requestAnimationFrame(frame);
  return stop;
}
