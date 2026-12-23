// Finding the stride: a low, close shot alongside your horse for the first few seconds out of
// the gate. Rings close on the spot where its front hoof lands, in time with the gallop; tap as
// each one lands. All upside: missing a beat (or skipping) costs nothing. The race clock keeps
// running underneath, so the rivals around you are where they really are.
import type { Race } from '../sim/race';
import { STRIDE_BEATS, STRIDE_NEAR, strideScore } from '../sim/gateBreak';
import { cpuJockey } from './broadcast';
import { felt } from './gateScene';
import type { Jockey } from './jockey';
import { puppetFrames } from './puppet';
import { loadScenery, tileRun, tileX, type Scenery } from './scenery';
import { cameraCut, cutIn, finishHit, hoofClop } from './sfx';

const INK = '#2B2118';
const PAPER = '#FFFBF2';
const FLASH = '#FFD23F';
const RED = '#E63B2E';
const FONT = 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

const BEAT = 760; // ms per gallop stride, one beat each
const FIRST = 1350; // ms from the start of the scene to the first beat
const HOLD = 900; // ms the closing banner stays up
const FRAMES = 10; // gallop poses; pose 5 is the near front hoof touching down
const LAND = 0.5; // where in the gallop cycle that happens
// World units: the ground under your horse is y = 0, your horse stands at x = 0.
const HORSE_W = 290;
const HOOF_X = HORSE_W * 0.21;
const RIVALS = 4;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const slam = (t: number) => 1 + 1.4 * Math.pow(1 - clamp(t), 3);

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

  let sc: Scenery | null = null;
  void loadScenery().then((s) => { sc = s; }).catch(() => undefined);
  const dirt = felt(160, 160, '#C39A6B', { r: 0, stitch: null, edge: 0 });
  const turf = felt(160, 160, '#5F9A55', { r: 0, stitch: null, edge: 0 });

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
  const dust: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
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
    if (s === 1) for (let k = 0; k < 10; k++) dust.push({ x: HOOF_X, y: 0, vx: (Math.random() - 0.5) * 240, vy: -40 - Math.random() * 90, r: 6 + Math.random() * 9, life: 1 });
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

  // ---------- drawing helpers ----------
  function comic(text: string, x: number, y: number, size: number, fill: string, rot = 0, k = 1): void {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(k, k);
    g.font = `italic 900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = INK; g.lineWidth = size * 0.26;
    g.strokeText(text, size * 0.05, size * 0.07); g.strokeText(text, 0, 0);
    g.fillStyle = fill; g.fillText(text, 0, 0);
    g.restore();
  }
  function star(x: number, y: number, r: number, fill: string, spin: number): void {
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + spin;
      const q = i % 2 ? r * 0.62 : r * (1 + 0.18 * Math.sin(i * 2.7));
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8);
    }
    g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
  }
  function rays(cx: number, cy: number, inner: number, alpha: number, spin: number, far: number): void {
    if (alpha <= 0.01) return;
    g.save();
    g.globalAlpha = Math.min(1, alpha); g.fillStyle = INK;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + spin + Math.sin(i * 7.3) * 0.05;
      const w = 0.012 + 0.016 * Math.abs(Math.sin(i * 3.1));
      const r = inner * (0.85 + 0.4 * Math.abs(Math.sin(i * 5.7)));
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineTo(cx + Math.cos(a - w) * far, cy + Math.sin(a - w) * far);
      g.lineTo(cx + Math.cos(a + w) * far, cy + Math.sin(a + w) * far);
      g.fill();
    }
    g.restore();
  }
  /** A slanted ink slash with lettering that slams across; k = 0 (off screen) to 1 (in place). */
  function band(y: number, col: string, text: string, k: number, VW: number): void {
    const x = -VW * 1.4 * (1 - ease(k));
    g.save();
    g.translate(x, y); g.transform(1, -0.1, 0, 1, 0, VW * 0.05);
    g.fillStyle = INK; g.fillRect(-60, -40, VW + 120, 80);
    g.fillStyle = col; g.fillRect(-60, -33, VW + 120, 66);
    g.restore();
    comic(text, VW / 2 + x, y, Math.min(40, 620 / text.length), PAPER, -0.1);
  }
  const ellipse = (x: number, y: number, rx: number, ry: number, col: string, alpha = 1) => {
    g.globalAlpha = alpha;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
    g.strokeStyle = col; g.lineWidth = 5; g.stroke();
    g.globalAlpha = 1;
  };
  function horse(img: HTMLCanvasElement, x: number, y: number, w: number): void {
    const h = (w * img.height) / img.width;
    g.fillStyle = 'rgba(43,33,24,.28)';
    g.beginPath(); g.ellipse(x, y, w * 0.38, w * 0.05, 0, 0, Math.PI * 2); g.fill();
    g.drawImage(img, x - w / 2, y + w * 0.017 - h * 0.965, w, h);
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
    const sky = g.createLinearGradient(0, 0, 0, ground - 130);
    if (o.night) { sky.addColorStop(0, '#1B2547'); sky.addColorStop(1, '#4A5B8C'); } else { sky.addColorStop(0, '#6FB3D2'); sky.addColorStop(1, '#E6F1EE'); }
    g.fillStyle = sky; g.fillRect(0, 0, VW, VH);

    g.save();
    g.translate(VW / 2 - 66 * z + (Math.random() - 0.5) * 7 * kick, ground + (Math.random() - 0.5) * 7 * kick);
    if (!reduced) g.rotate(-0.055 * (1 - pull));
    g.scale(z, z);
    const L = -VW, R = VW * 1.2;
    const scroll = (par: number) => -cam * M * par;
    if (sc) {
      if (!o.night) g.drawImage(sc.sun, VW * 0.18, -330, 58, 58);
      tileRun(g, [{ img: sc.cloud1, height: 42, gap: 120 }, { img: sc.cloud2, height: 34, gap: 150 }], L, R, scroll(0.03), -270);
      tileX(g, sc.hills, L, R, scroll(0.1), -124, 104);
      tileRun(g, [{ img: sc.stands, height: 122, gap: 6 }, { img: sc.tree1, height: 112, gap: 6 }, { img: sc.tree2, height: 118, gap: 6 }], L, R, scroll(0.38), -116);
    }
    const cloth = (img: HTMLCanvasElement, par: number, y: number, h: number) => {
      const p = g.createPattern(img, 'repeat')!;
      p.setTransform(new DOMMatrix().translate(scroll(par) % 160, 0).scale(0.5));
      g.fillStyle = p; g.fillRect(L, y, R - L, h);
    };
    cloth(turf, 0.8, -122, 40);
    cloth(dirt, 1, -98, VH);
    const shade = g.createLinearGradient(0, -98, 0, 300);
    shade.addColorStop(0, 'rgba(60,34,14,.42)'); shade.addColorStop(0.3, 'rgba(60,34,14,.04)'); shade.addColorStop(1, 'rgba(60,34,14,.34)');
    g.fillStyle = shade; g.fillRect(L, -98, R - L, VH);
    g.strokeStyle = 'rgba(90,55,25,.2)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let q = 0; q < 26; q++) {
      const x = R - ((cam * M + q * 137) % (R - L)), y = -84 + ((q * 53) % 260);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 34, y); g.stroke();
    }
    if (sc) tileX(g, sc.fence, L, R, scroll(1), -88, 38, true, -3);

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
      horse(pose[((f % FRAMES) + FRAMES) % FRAMES], x, -64 + 40 * depth, 146 + 26 * depth);
    }

    if (!doneAt) ellipse(HOOF_X, 0, 33, 11, FLASH);
    if (next >= 0 && !doneAt) {
      const p = 1 - (beatAt(next) - now) / BEAT;
      if (p > 0) { const s = 1 + 2.4 * Math.max(0, 1 - p); ellipse(HOOF_X, 0, 33 * s, 11 * s, PAPER, Math.min(1, p * 2)); }
    }
    const f = ((Math.floor(cyc * FRAMES) % FRAMES) + FRAMES) % FRAMES;
    if (o.art.me[f]) horse(o.art.me[f], 0, 0, HORSE_W);

    if (Math.random() < 0.6) dust.push({ x: -HORSE_W * 0.36, y: 0, vx: -60 - Math.random() * 60, vy: -20 - Math.random() * 40, r: 7 + Math.random() * 9, life: 1 });
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.life -= dt * 1.8;
      if (d.life <= 0) { dust.splice(i, 1); continue; }
      d.x += (d.vx - 60) * dt; d.y += d.vy * dt;
      g.fillStyle = `rgba(232,206,168,${0.7 * d.life})`;
      g.beginPath(); g.arc(d.x, d.y, d.r * (1.7 - d.life * 0.7), 0, Math.PI * 2); g.fill();
    }
    if (pop && now - pop.at < 550) {
      const a = (now - pop.at) / 1000;
      const s = (reduced ? 1 : slam(a / 0.16)) * (a > 0.42 ? 1 - (a - 0.42) / 0.13 : 1);
      if (pop.good) star(HOOF_X + 32, -58, 46 * s, FLASH, pop.n);
      comic(pop.text, HOOF_X + 32, -58, 24, pop.good ? RED : PAPER, -0.12, s);
    }
    g.restore();

    // Comic treatment: dots in the sky, and ink speed lines that thicken with every good beat.
    g.fillStyle = 'rgba(43,33,24,.3)';
    if (pull < 1) for (let j = 0; j < 13; j++) for (let i = 0; i * 9 < VW + 9; i++) {
      const r = 3.2 * (1 - j / 13) * (1 - pull);
      if (r > 0.3) { g.beginPath(); g.arc(i * 9 + (j % 2) * 4.5, j * 9, r, 0, Math.PI * 2); g.fill(); }
    }
    if (!reduced) rays(VW / 2, ground - 70, 250 - good * 14 - 26 * kick, (0.3 + good * 0.1) * (1 - pull) + kick * 0.2, now / 5000, VW + VH);
    if (o.night) { g.fillStyle = 'rgba(20,24,64,.3)'; g.fillRect(0, 0, VW, VH); }

    const since = now - t0;
    if (since < 950) band(118, RED, 'FIND THE STRIDE!', Math.min(since / 180, (950 - since) / 140), VW);
    if (doneAt) band(118, good >= 2 ? '#2F5D9E' : '#6B5843', banner, (now - doneAt) / 180, VW);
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
