// The starting gate: a head-on felt close-up that opens every solo race.
// The camera sweeps along the stalls to your horse, everything goes quiet, the bell rings
// and the doors fly open. Your tap decides the break; then the field bursts past the lens
// and the picture cuts to the overhead track. Drawn on its own canvas above the race.
import type { Race } from '../sim/race';
import { breakWindow, gradeBreak, type BreakGrade } from '../sim/gateBreak';
import type { HorseState } from '../sim/types';
import { cpuJockey } from './broadcast';
import type { Jockey } from './jockey';
import { puppetFrontFrames } from './puppet';
import { loadScenery, tileRun, tileX, type Scenery } from './scenery';
import { cameraCut, crowdRoar, cutIn, finishHit, gateBell, hoofClop, knock } from './sfx';

const INK = '#2B2118';
const PAPER = '#FFFBF2';
// World units: one stall is STALL wide; the ground is y = 0 and up is negative.
const STALL = 210;
const HORSE_H = 412;
const HORSE_W = HORSE_H * (280 / 378);
const GATE_TOP = -432;
const GALLOP = 8;

const SPLASH: Record<BreakGrade, [string, string]> = {
  perfect: ['PERFECT BREAK!', 'Out like a shot'],
  good: ['GOOD BREAK!', 'Away cleanly'],
  ok: ['AWAY!', 'A touch slow'],
  late: ['SLOW AWAY', 'The gate opened without you'],
  early: ['TOO EARLY!', 'Bumped the door before the bell'],
};

export interface GateOpts {
  host: HTMLElement;
  race: Race;
  jockey: Jockey;
  /** The auto jockey is riding: the scene plays with nothing to tap. */
  auto: boolean;
  night: boolean;
  /** Resolves when the curtain is off the screen. */
  ready: Promise<void>;
  /** The gates are open and the player has (or hasn't) gone: start the race clock. */
  onBreak: (grade: BreakGrade | null) => void;
  /** The picture has cut to the track. */
  onCut: (grade: BreakGrade | null) => void;
  /** Family race: the bell comes from the host, and other riders are in the stalls. */
  family?: {
    /** A big screen with no horse of its own: shows the whole gate, nothing to tap. */
    tv: boolean;
    /** The people riding, by horse id. */
    riders: Map<string, { name: string; jockey?: Jockey }>;
    /** This device can start: the curtain is up and the horses are drawn. */
    onReady: () => void;
  };
}

export interface GateHandle {
  stop: () => void;
  /** Family: the bell rings at `bellAt` (performance.now), after `quiet` ms of stillness. */
  go: (bellAt: number, quiet: number) => void;
  /** Family: another rider has broken. */
  rival: (horseId: string, grade: BreakGrade) => void;
  /** Family: the race clock has started; anyone still in the gate goes now. */
  off: () => void;
}

const CHIP: Record<BreakGrade, [string, string]> = {
  perfect: ['Perfect!', '#FFD23F'], good: ['Good!', '#BFE3A8'], ok: ['Away', PAPER], late: ['Slow', '#E9DCC3'], early: ['Too early', '#FF9C86'],
};

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const outBack = (t: number) => { const x = clamp(t) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };

let fibreTile: HTMLCanvasElement | null = null;
/** One see-through tile of felt fibres, drawn once and laid over every piece. */
function fibres(): HTMLCanvasElement {
  if (fibreTile) return fibreTile;
  const c = fibreTile = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d')!;
  g.lineWidth = 0.8;
  for (const color of ['rgba(255,248,230,.13)', 'rgba(30,18,8,.13)']) {
    g.strokeStyle = color;
    for (let batch = 0; batch < 8; batch++) {
      g.beginPath();
      for (let i = 0; i < 260; i++) {
        const x = Math.random() * 160, y = Math.random() * 160, a = Math.random() * Math.PI;
        g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
      }
      g.stroke();
    }
  }
  return c;
}

/** A piece of felt: base colour, fibres, soft light from above and a stitched edge. */
export function felt(w: number, h: number, color: string, o: { r?: number; stitch?: string | null; edge?: number } = {}): HTMLCanvasElement {
  const S = 2;
  const c = document.createElement('canvas');
  c.width = w * S; c.height = h * S;
  const g = c.getContext('2d')!;
  g.scale(S, S);
  const e = o.edge ?? 3;
  g.beginPath(); g.roundRect(e / 2, e / 2, w - e, h - e, o.r ?? 8);
  g.fillStyle = color; g.fill();
  g.save(); g.clip();
  g.fillStyle = g.createPattern(fibres(), 'repeat')!; g.fillRect(0, 0, w, h);
  const l = g.createLinearGradient(0, 0, 0, h);
  if (e) {
  l.addColorStop(0, 'rgba(255,250,235,.18)'); l.addColorStop(0.35, 'rgba(255,250,235,0)'); l.addColorStop(1, 'rgba(30,18,8,.24)');
  g.fillStyle = l; g.fillRect(0, 0, w, h);
  }
  g.restore();
  if (e) { g.strokeStyle = INK; g.lineWidth = e; g.stroke(); }
  if (o.stitch !== null) {
    g.strokeStyle = o.stitch ?? 'rgba(255,251,242,.75)'; g.lineWidth = 1.6; g.lineCap = 'round'; g.setLineDash([6, 5]);
    g.beginPath(); g.roundRect(e + 5, e + 5, w - 2 * e - 10, h - 2 * e - 10, Math.max(2, (o.r ?? 8) - 5)); g.stroke();
  }
  return c;
}

/** One half of a stall's front doors: a padded frame with bars you can see through. */
function doorArt(color: string): HTMLCanvasElement {
  const w = 90, h = 172;
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h * 2;
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  const cloth = felt(w, h, color, { r: 12 });
  g.drawImage(cloth, 0, 0, w, h);
  // Cut the window, then put the bars across it.
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.roundRect(19, 20, w - 38, 62, 7); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  for (const x of [w * 0.4, w * 0.6]) {
    g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 82); g.stroke();
    g.strokeStyle = '#E9DCC3'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 82); g.stroke();
  }
  const pad = felt(w - 30, 52, '#E2A93B', { r: 14, stitch: 'rgba(43,33,24,.55)' });
  g.drawImage(pad, 15, 100, w - 30, 52);
  return c;
}

export function preloadGate(): void { void loadScenery().catch(() => undefined); }

/** Play the start. `stop` is used if the player leaves the race. */
export function runGate(o: GateOpts): GateHandle {
  const fam = o.family;
  const tv = !!fam?.tv;
  const horses = [...o.race.horses].sort((a, b) => a.post - b.post);
  const me: HorseState | undefined = tv ? undefined : o.race.player;
  const mine = me ? horses.indexOf(me) : -1;
  const mid = me ? mine : (horses.length - 1) / 2; // the stall at the centre of the world
  const win = me && breakWindow(me.def, me.plan.start, me.maskHelp);
  /** Other riders' breaks as they come in. */
  const broke = new Map<string, { at: number; grade: BreakGrade | null }>();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const xOf = (i: number) => (i - mid) * STALL;

  const root = document.createElement('div');
  root.className = `gs${o.night ? ' night' : ''}${tv ? ' tv' : ''}`;
  root.innerHTML = `<canvas></canvas><div class="gs-lines" hidden></div><div class="gs-top"><span class="gs-tag" id="gs-tag" hidden></span><button class="gs-skip" type="button">Skip</button></div>
    <div class="gs-cue" aria-live="assertive"></div>
    <div class="gs-splash" hidden><b></b><span></span></div>
    <button class="gs-go" type="button">${o.auto ? 'Auto jockey is riding' : 'Wait for the bell…'}</button>`;
  o.host.append(root);
  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const canvas = q<HTMLCanvasElement>('canvas');
  const g = canvas.getContext('2d')!;
  const go = q<HTMLButtonElement>('.gs-go');
  const cue = q('.gs-cue');
  const tag = q('.gs-tag');
  go.disabled = o.auto;
  if (fam) q('.gs-skip').hidden = true; // everyone leaves together
  if (tv) go.hidden = true;

  let W = 0, H = 0, dpr = 1;
  const fit = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = root.clientWidth; H = root.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(root);

  // ---------- art ----------
  let sc: Scenery | null = null;
  const stand = new Map<HorseState, HTMLCanvasElement>();
  const run = new Map<HorseState, HTMLCanvasElement[]>();
  void loadScenery().then((s) => { sc = s; }).catch(() => undefined);
  const art = (async () => {
    // Your horse first, then outward, so the close-up is always ready in time.
    for (const h of [...horses].sort((a, b) => Math.abs(horses.indexOf(a) - mid) - Math.abs(horses.indexOf(b) - mid))) {
      const j = h === me ? o.jockey : fam?.riders.get(h.def.id)?.jockey ?? cpuJockey(h.def);
      const look = h.def.look;
      const big = h === me;
      const [w, ht] = big ? [420, 567] : [280, 378];
      stand.set(h, (await puppetFrontFrames(h.def, j, 1, w, ht, { mode: 'stand', look }))[0]);
      if (tv || Math.abs(horses.indexOf(h) - mine) <= 2) run.set(h, await puppetFrontFrames(h.def, j, GALLOP, w, ht, { look }));
      await new Promise((r) => setTimeout(r, 0));
    }
  })().catch(() => undefined);
  const doorL = doorArt('#3E6B48');
  const doorMine = doorArt('#C8452D');
  const post = felt(26, 452, '#2F5D43', { r: 8 });
  const back = felt(STALL, 440, '#1F3427', { r: 2, stitch: null });
  const beam = felt(STALL, 74, '#3E6B48', { r: 6 });
  const plates = horses.map((h) => {
    const c = felt(62, 54, h === me ? '#FFD23F' : PAPER, { r: 10, stitch: 'rgba(43,33,24,.45)' });
    const p = c.getContext('2d')!;
    p.setTransform(2, 0, 0, 2, 0, 0); p.setLineDash([]);
    p.fillStyle = INK; p.font = '900 34px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; p.textAlign = 'center'; p.textBaseline = 'middle';
    p.fillText(String(h.def.number), 31, 29);
    return c;
  });
  // Loose tiles (no edge or shading) so they repeat without seams.
  const dirt = felt(160, 160, '#C39A6B', { r: 0, stitch: null, edge: 0 });
  const turf = felt(160, 160, '#5F9A55', { r: 0, stitch: null, edge: 0 });

  // ---------- state ----------
  type State = 'wait' | 'pan' | 'set' | 'bell' | 'away' | 'done';
  let state: State = 'wait';
  let t0 = 0; // when the pan began
  let bellAt = 0;
  let awayAt = 0;
  let falseAt = 0;
  let grade: BreakGrade | null = null;
  let raf = 0;
  let last = performance.now();
  const PAN = reduced ? 300 : 2300;
  let bellDue = 0;
  // Fiery horses fidget and bump the doors: false alarms while you wait.
  const fidgets: { at: number; i: number; amt: number; played?: boolean }[] = [];
  const dust: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
  const puffs: { x: number; y: number; life: number }[] = [];
  let shake = 0;
  let nextPuff = 0;
  let clop = 0;

  const say = (html: string, cls = '') => { cue.className = `gs-cue ${cls}`; cue.innerHTML = html; };

  function begin(bellAtMs?: number, quiet = 1100 + Math.random() * 1700): void {
    if (state !== 'wait') return;
    state = 'pan';
    bellDue = bellAtMs ?? performance.now() + PAN + quiet;
    t0 = bellDue - quiet - PAN;
    const settle = t0 + PAN;
    const n = me ? Math.round(me.def.fire * (me.maskHelp === 'gate' ? 1 : 2.4) + Math.random()) : 0;
    for (let k = 0; k < n; k++) fidgets.push({ at: settle + 250 + Math.random() * (bellDue - settle - 500), i: mine, amt: 1 });
    for (let k = 0; k < 3; k++) fidgets.push({ at: t0 + 300 + Math.random() * (bellDue - t0 - 500), i: Math.floor(Math.random() * horses.length), amt: 0.8 });
    say('To the gate!');
  }

  function ring(now: number): void {
    state = 'bell';
    bellAt = now;
    gateBell();
    root.classList.add('ring');
    shake = 1;
    if (tv) { say('GO!', 'go'); setTimeout(() => say(''), 900); return; }
    if (o.auto || falseAt) { setTimeout(() => away(falseAt ? 'early' : null), falseAt ? 380 : 300); return; }
    say('GO!', 'go');
    go.textContent = 'GO!';
    go.classList.add('now');
  }

  let released = false; // family: the host has started the race clock
  function off(): void {
    if (released) return;
    released = true;
    const now = performance.now();
    for (const h of horses) if (h !== me && fam?.riders.has(h.def.id) && !broke.has(h.def.id)) broke.set(h.def.id, { at: now, grade: null });
    if (state === 'away' || state === 'done') return;
    // Still in the gate (the TV, or a phone that fell behind): go with the field.
    if (!bellAt) { bellAt = now; gateBell(); }
    state = 'bell';
    away(null);
  }

  function away(gr: BreakGrade | null): void {
    if (state !== 'bell') return;
    state = 'away';
    awayAt = performance.now();
    grade = gr;
    go.classList.remove('now');
    go.style.visibility = 'hidden';
    say('');
    q('.gs-skip').hidden = true;
    if (!released) o.onBreak(gr);
    if (gr) {
      const s = q('.gs-splash');
      s.hidden = false;
      s.classList.add(gr);
      s.querySelector('b')!.textContent = SPLASH[gr][0];
      s.querySelector('span')!.textContent = SPLASH[gr][1];
      if (gr === 'perfect') { finishHit(); crowdRoar(false, true); q('.gs-lines').hidden = false; shake = 1.6; } else if (gr === 'good') cutIn('go');
      else if (gr === 'late' || gr === 'early') cutIn('stumble');
    }
    setTimeout(cut, reduced ? 900 : 1250);
  }

  function cut(): void {
    if (state === 'done') return;
    state = 'done';
    cameraCut();
    o.onCut(grade);
    cancelAnimationFrame(raf);
    root.classList.add('out');
    setTimeout(stop, reduced ? 10 : 340);
  }

  function tap(e?: Event): void {
    e?.preventDefault();
    if (o.auto || !win) return;
    const now = performance.now();
    if (state === 'bell' && !falseAt) {
      // The event's own timestamp is when the finger landed, even if this frame ran late.
      const at = e && e.timeStamp > bellAt - 50 && e.timeStamp <= now ? e.timeStamp : now;
      away(gradeBreak(Math.max(0, (at - bellAt) / 1000), win));
    } else if (state === 'set' && !falseAt) {
      falseAt = now;
      knock(1);
      shake = 0.8;
      fidgets.push({ at: now, i: mine, amt: 1.8, played: true });
      say('Too early!<small>Steady… here comes the bell</small>', 'bad');
      go.textContent = 'Too early!';
      go.disabled = true;
    }
  }

  const onKey = (e: KeyboardEvent) => {
    e.stopImmediatePropagation(); // no whip or hold from inside the gate
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) tap(e); }
  };
  window.addEventListener('keydown', onKey, true);
  root.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('.gs-skip')) tap(e); });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  q('.gs-skip').addEventListener('click', () => {
    if (state === 'away' || state === 'done') return;
    // Skipping gives an ordinary start, never a better or worse one.
    gateBell();
    state = 'away';
    grade = falseAt ? 'early' : null;
    o.onBreak(grade);
    cut();
  });

  // ---------- drawing ----------
  const fid = (i: number, now: number): number => {
    let v = 0;
    for (const f of fidgets) {
      const a = (now - f.at) / 420;
      if (f.i === i && a > 0 && a < 1) v += f.amt * Math.sin(a * Math.PI * 5) * (1 - a);
    }
    return v;
  };

  function drawHorse(i: number, now: number): void {
    const h = horses[i];
    const img = stand.get(h);
    if (!img) return;
    const x = xOf(i);
    const gone = goneAt(i);
    const a = gone ? (now - gone) / 1000 : -1;
    const f = fid(i, now);
    const breathe = Math.sin(now / 520 + i * 1.7);
    let scale = 1, dx = f * 5, dy = breathe * 2, src = img, rot = f * 0.025;
    if (a > 0) {
      const p = clamp(a / 1.15);
      scale = tv ? 1 + 0.75 * p * p + 0.25 * p : 1 + 1.5 * p * p + 0.25 * p;
      dy = 150 * p * p - Math.abs(Math.sin(a * 11)) * 12;
      dx = (i - mid) * (tv ? 60 : 150) * p * p;
      rot = 0;
      const fr = run.get(h);
      if (fr) src = fr[Math.floor(a * 17 + i * 3) % GALLOP];
    } else if (state === 'bell') { scale = 1.02; dy += 5; }
    g.save();
    g.translate(x + dx, dy);
    g.fillStyle = 'rgba(43,33,24,.28)';
    g.beginPath(); g.ellipse(0, 2, 72 * scale, 13 * scale, 0, 0, Math.PI * 2); g.fill();
    g.rotate(rot);
    g.scale(scale, scale * (1 + breathe * 0.004));
    g.drawImage(src, -HORSE_W / 2, -HORSE_H * 0.96, HORSE_W, HORSE_H);
    g.restore();
  }

  /** When horse i left its stall (0 = still in). Rivals go on their own real break times. */
  function goneAt(i: number): number {
    if (state !== 'bell' && state !== 'away' && state !== 'done') return 0;
    if (i === mine) return awayAt ? awayAt + (grade === 'early' ? 260 : grade === 'late' ? 140 : 0) : 0;
    if (fam?.riders.has(horses[i].def.id)) return broke.get(horses[i].def.id)?.at ?? 0; // when they really tapped
    const at = bellAt + 160 + horses[i].startDelay * 700;
    return performance.now() > at ? at : 0;
  }

  function drawDoors(i: number, now: number): void {
    const x = xOf(i);
    const open = bellAt ? outBack((now - bellAt) / 230) : 0;
    const f = fid(i, now);
    const img = i === mine ? doorMine : doorL;
    const sx = Math.max(0.16, 1 - 0.84 * open);
    for (const side of [-1, 1]) {
      g.save();
      g.translate(x + side * (STALL / 2 - 12), -182);
      g.scale(-side, 1);
      // Hinged on the post: as it swings toward you it narrows and its free edge drops and grows.
      g.transform(sx, 0.34 * open, 0, 1 + 0.1 * open, f * 3 * side, Math.abs(f) * -2);
      g.shadowColor = 'rgba(30,18,8,.4)'; g.shadowBlur = 8 * dpr; g.shadowOffsetY = 4 * dpr;
      g.drawImage(img, 0, 0, 90, 172);
      g.restore();
    }
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (W < 2 || H < 2) { fit(); return; } // still hidden behind the closed curtain
    if (state === 'pan' && now - t0 > PAN) {
      state = 'set';
      if (win && !o.auto) say('Steady…<small>Tap when the bell rings</small>');
      else say('Steady…');
    }
    if (state === 'set' && now >= bellDue) ring(now);
    if (state === 'bell' && win && !o.auto && !falseAt && now - bellAt > 1300) away(gradeBreak(null, win));
    for (const f of fidgets) if (!f.played && now >= f.at) { f.played = true; if (state === 'pan' || state === 'set') { knock(f.i === mine ? 0.55 : 0.2); if (f.i === mine) shake = Math.max(shake, 0.35); } }
    shake = Math.max(0, shake - dt * 2.4);

    // Camera: start wide at the far end of the gate, sweep to your stall and push in.
    const p = state === 'wait' ? 0 : ease((now - t0) / PAN);
    const far = mid < horses.length / 2 ? horses.length - 1 : 0;
    // Phones push in on one stall; the big screen pulls back to show the whole gate.
    const closeZ = tv ? Math.min(W / (STALL * (horses.length + 0.4)), H / 640) : Math.min(W / (STALL * 1.75), H / 640);
    const wideZ = tv ? Math.min(W / (STALL * 3.2), H / 640) : Math.min(closeZ, Math.max(W / (STALL * 4.2), H / 1250));
    let z = wideZ + (closeZ - wideZ) * ease((p - 0.35) / 0.65);
    if (state === 'set') z *= 1 + 0.05 * clamp((now - t0 - PAN) / 2800); // the slow tightening before the bell
    if (state === 'bell' || state === 'away') z *= 1.04;
    const camX = xOf(far) * (1 - ease(p / 0.85));
    const groundY = tv ? H * 0.52 + 240 * z : H * 0.5 + 215 * z; // stall centred a little above the middle
    const sx = reduced ? 0 : Math.sin(now / 17) * shake * 7;
    const sy = reduced ? 0 : Math.cos(now / 13) * shake * 5;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizon = groundY - 96 * z;
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    if (o.night) { sky.addColorStop(0, '#1B2547'); sky.addColorStop(1, '#4A5B8C'); } else { sky.addColorStop(0, '#6FB3D2'); sky.addColorStop(1, '#E6F1EE'); }
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // Everything from here is in world units; far layers slide less than the gate.
    const layer = (k: number) => { g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 + sx * k - camX * z * k), dpr * (groundY + sy * k)); };
    const vw = W / z;
    const vh = H / z;
    if (sc) {
      layer(0.12);
      const L = camX * 0.12 - vw, R = camX * 0.12 + vw;
      const topY = -groundY / z;
      if (!o.night) g.drawImage(sc.sun, camX * 0.12 + vw * 0.2, topY + vh * 0.05, 90, 90);
      tileRun(g, [{ img: sc.cloud1, height: 62, gap: 170 }, { img: sc.cloud2, height: 48, gap: 230 }], L, R, -now * 0.006, Math.min(-500, topY + vh * 0.24));
      layer(0.3);
      tileX(g, sc.hills, camX * 0.3 - vw, camX * 0.3 + vw, 0, -300, 190);
      layer(0.5);
      tileRun(g, [{ img: sc.stands, height: 300, gap: 30 }, { img: sc.tree1, height: 230, gap: 16 }, { img: sc.tree2, height: 250, gap: 40 }], camX * 0.5 - vw, camX * 0.5 + vw, -420, -270);
    }
    // Turf strip behind, then the track in the foreground.
    layer(1);
    const grass = g.createPattern(turf, 'repeat')!;
    grass.setTransform(new DOMMatrix().scale(0.5));
    g.fillStyle = grass; g.fillRect(camX - vw, -290, vw * 2, 200);
    const pat = g.createPattern(dirt, 'repeat')!;
    pat.setTransform(new DOMMatrix().scale(0.5));
    g.fillStyle = pat; g.fillRect(camX - vw, -96, vw * 2, vh);
    const shade = g.createLinearGradient(0, -96, 0, 330);
    shade.addColorStop(0, 'rgba(60,34,14,.42)'); shade.addColorStop(0.3, 'rgba(60,34,14,.05)'); shade.addColorStop(1, 'rgba(60,34,14,.28)');
    g.fillStyle = shade; g.fillRect(camX - vw, -96, vw * 2, vh);
    g.strokeStyle = 'rgba(90,55,25,.22)'; g.lineCap = 'round';
    for (let k = 0; k < 7; k++) { g.lineWidth = 3 + k; g.beginPath(); const y = 34 + k * k * 9 + k * 16; g.moveTo(camX - vw, y); g.lineTo(camX + vw, y + 3); g.stroke(); }

    // Stall backs, horses still inside, doors, then the frame in front of them.
    const seen = horses.map((_, i) => i).filter((i) => Math.abs(xOf(i) - camX) < vw / 2 + STALL * 1.5);
    for (const i of seen) g.drawImage(back, xOf(i) - STALL / 2, GATE_TOP + 20, STALL, 424);
    const gone = seen.filter((i) => goneAt(i));
    for (const i of seen) if (!gone.includes(i)) drawHorse(i, now);
    for (const i of seen) drawDoors(i, now);
    const first = xOf(0) - STALL / 2;
    for (let k = 0; k <= horses.length; k++) {
      const x = first + k * STALL;
      if (Math.abs(x - camX) > vw / 2 + 60) continue;
      g.save(); g.shadowColor = 'rgba(30,18,8,.45)'; g.shadowBlur = 9 * dpr; g.shadowOffsetX = 3 * dpr;
      g.drawImage(post, x - 13, GATE_TOP, 26, 452); g.restore();
    }
    g.save(); g.shadowColor = 'rgba(30,18,8,.45)'; g.shadowBlur = 10 * dpr; g.shadowOffsetY = 5 * dpr;
    for (const i of seen) g.drawImage(beam, xOf(i) - STALL / 2, GATE_TOP - 38, STALL, 74);
    g.restore();
    for (const i of seen) {
      const bounce = i === mine && (state === 'set' || state === 'bell') ? 1 + 0.05 * Math.sin(now / 160) : 1;
      g.save(); g.translate(xOf(i), GATE_TOP); g.scale(bounce, bounce); g.drawImage(plates[i], -31, -27, 62, 54); g.restore();
      // The start lamp by each number: amber while waiting, green at the bell.
      for (const s of [-1, 1]) {
        g.fillStyle = bellAt ? '#7BE07B' : '#E2A93B'; g.strokeStyle = INK; g.lineWidth = 3;
        g.beginPath(); g.arc(xOf(i) + s * 58, GATE_TOP, 11, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(xOf(i) + s * 58 - 3, GATE_TOP - 4, 3, 0, Math.PI * 2); g.fill();
      }
    }
    // Family riders: a name over the stall, swapped for how they broke.
    if (fam) for (const i of seen) {
      const id = horses[i].def.id;
      const who = fam.riders.get(id);
      if (!who || i === mine) continue;
      const b = broke.get(id);
      const [text, color] = b?.grade ? CHIP[b.grade] : [who.name, PAPER];
      const pop = b?.grade ? 1 + 0.5 * Math.max(0, 1 - (now - b.at) / 220) : 1;
      g.save();
      g.translate(xOf(i), GATE_TOP - 66); g.scale(pop, pop);
      g.font = '900 26px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = Math.min(STALL - 14, g.measureText(text).width + 30);
      g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 4;
      g.beginPath(); g.roundRect(-w / 2, -21, w, 42, 21); g.fill(); g.stroke();
      g.fillStyle = INK; g.fillText(text, 0, 1, w - 20);
      g.restore();
    }
    // Horses that have broken are out in front of the gate; yours on top.
    for (const i of gone.sort((a, b) => (a === mine ? 1 : 0) - (b === mine ? 1 : 0))) {
      drawHorse(i, now);
      if (Math.random() < 0.7) dust.push({ x: xOf(i) + (i - mid) * 40 + (Math.random() - 0.5) * 150, y: 10, vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 130, r: 12 + Math.random() * 20, life: 1 });
    }
    if (gone.some((i) => i === mine || tv) && now - clop > 95) { clop = now; hoofClop('canter'); }

    // Warm breath in the quiet before the bell.
    if ((state === 'set' || state === 'pan') && now > nextPuff) { nextPuff = now + 1500; for (const s of [-1, 1]) puffs.push({ x: s * 12, y: -222, life: 1 }); }
    for (const u of puffs) { u.life -= dt * 1.1; const k = 1 - u.life; g.fillStyle = `rgba(255,251,242,${0.55 * Math.max(0, u.life)})`; g.beginPath(); g.arc(u.x * (1 + k * 2.6), u.y + k * 16, 7 + k * 17, 0, Math.PI * 2); g.fill(); }
    for (const d of dust) {
      d.life -= dt * 1.5; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 160 * dt;
      g.fillStyle = `rgba(222,190,148,${0.75 * Math.max(0, d.life)})`; g.beginPath(); g.arc(d.x, d.y, d.r * (1.6 - d.life * 0.6), 0, Math.PI * 2); g.fill();
    }
    for (const list of [dust, puffs] as { life: number }[][]) for (let k = list.length - 1; k >= 0; k--) if (list[k].life <= 0) list.splice(k, 1);
    if (o.night) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(20,24,64,.34)'; g.fillRect(0, 0, canvas.width, canvas.height); }

    // Who's in the stall the camera is passing.
    if (state === 'pan' || (state === 'set' && !tv)) {
      const i = Math.round(camX / STALL + mid);
      const h = horses[clamp(i, 0, horses.length - 1)];
      const text = `${h.def.number} · ${h.def.name}`;
      if (tag.textContent !== text) { tag.textContent = text; tag.hidden = false; tag.classList.toggle('me', h === me); }
    } else tag.hidden = true;
  }

  function stop(): void {
    state = 'done';
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', onKey, true);
    root.remove();
  }

  raf = requestAnimationFrame(frame);
  // Wait for the curtain and the horses' art (but never get stuck on it).
  void Promise.all([o.ready, Promise.race([art, new Promise((r) => setTimeout(r, 4000))])]).then(() => {
    if (!fam) { begin(); return; }
    if (state === 'wait') say('Loading the gate…');
    fam.onReady();
  });
  return {
    stop,
    go: (bellAtMs, quiet) => begin(bellAtMs, quiet),
    rival: (id, gr) => { if (!broke.has(id)) broke.set(id, { at: performance.now(), grade: gr }); },
    off,
  };
}
