// The Ranch: a paper-craft pasture (about three screens wide) seen from a high
// three-quarter angle. Your horse roams it freely; walking up to a station (the barn,
// feed trough, shade tree, training gate) offers a portal to that part of the game.
// Steering: an on-screen thumb stick (or tap-to-go), plus arrow keys / WASD.
import type { HorseDef } from '../sim/types';
import type { Look } from './horseBody';
import { puppetBackFrames, puppetFrames, puppetFrontFrames, type MoodMode } from './puppet';
import { RanchHerd, type HerdHorse, type HerdTap } from './ranchHerd';
import { RanchLife, type Perch } from './ranchLife';
import { critterSound, knock, splash } from './sfx';
import { drawArt, drawSway, ranchImg, ready, type RanchArt } from './ranchArt';
import type { FriendId } from './critters';
import { drawGroundsFloor, ENTRY, glimpseX, GROUNDS_X, groundsHeading, groundsItems, groundsPath, PATH_ARCH, PATH_HOME, PATH_WIPE, preloadGrounds } from './trainingGrounds';

const INK = '#2B2118';
const PAPER = '#FFFBF2';

// World: x across (0..W), y = depth into the pasture (0 = back fence side, D = front).
const W = 2400;
const D = 900;
const TILT = 0.6; // how much depth is squashed on screen (high three-quarter view)
const TOP = 230; // backdrop height above the back fence, in screen-world units
/** The two layers of rolling hills: base height, size, wave length, wave start. */
const FAR_HILL = [TOP - 70, 70, 0.004, 0] as const;
const NEAR_HILL = [TOP - 30, 50, 0.007, 2] as const;
const hillY = (x: number, base: number, amp: number, f: number, ph: number): number => base - Math.sin(x * f + ph) * amp * 0.5 - Math.sin(x * f * 2.3 + ph) * amp * 0.2;
const FENCE = { x0: 50, x1: 2350, y0: 70, y1: 870 };
const HORSE_R = 34;
/** The gate sign's word without its arrow, for the arch. */
const ARCH_WORD = 'TRAINING →'.replace(/\s*→/, '');

const SIDE_FRAMES = 8;
const FB_FRAMES = 6;
const SIDE_W = 170; // world-screen width of the side sprite
const K = SIDE_W / 320; // svg px -> world-screen units

export type StationId = 'barn' | 'feed' | 'shade' | 'train' | 'dig' | 'trophy' | 'groom';
export interface Station { id: StationId; x: number; y: number; label: string; hint: string }
export const STATIONS: Station[] = [
  { id: 'barn', x: 330, y: 205, label: 'Barn', hint: 'Grooming, jockey, treats & more' },
  { id: 'feed', x: 700, y: 300, label: 'Feed trough', hint: 'Feed your horse · 1 action' },
  { id: 'shade', x: 1290, y: 330, label: 'Shade tree', hint: 'Rest in the shade · 1 action' },
  { id: 'train', x: 2250, y: 470, label: 'Training grounds', hint: 'Mini-game drills · 1 action' },
  { id: 'groom', x: 150, y: 480, label: 'Grooming Station', hint: 'Masks, braids, bows & a bath · free' },
  { id: 'trophy', x: 2010, y: 215, label: 'Trophy Room', hint: 'Trophies, legends & keepsakes · free' },
];

type Facing = 'right' | 'left' | 'front' | 'back';
export type Cutscene = 'rest' | 'gate' | 'feed' | 'greet' | 'trough' | 'refuse' | 'quirk' | 'dig' | 'home';
/** A personality quirk the horse shows when you double-tap it (DOC's "check temperament"). */
export type Quirk = 'kick' | 'rear' | 'shiver' | 'nod' | 'lie' | 'prance';
const QUIRK_EMOTE: Record<Quirk, string> = { kick: '💥', rear: '‼', shiver: '💦', nod: '♪', lie: '💤', prance: '★' };
type Pickup = { kind: 'star' | 'heart'; x: number; y: number; age: number; life: number };
export type FeedTaste = 'hates' | 'dislikes' | 'neutral' | 'likes' | 'favourite';
/** Post-race moods (see sim/personality) and how each shows on the ranch. */
export type RanchMood = 'proud' | 'dejected' | 'rattled' | 'frustrated' | 'coasted' | 'overraced';
const MOOD_EMOTE: Record<RanchMood, string> = { proud: '♪', dejected: '💧', rattled: '‼', frustrated: '💢', coasted: '💤', overraced: '💦' };
interface Scene { kind: Cutscene; stage: 'walk' | 'act' | 'exit' | 'mood' | 'react'; t: number; goal: { x: number; y: number; face: Facing } | null; done: () => void; fired: boolean; minD?: number; d?: number }
type Gait = 'stand' | 'walk' | 'trot' | 'canter';
const GAIT_SPEED: Record<Exclude<Gait, 'stand'>, number> = { walk: 95, trot: 185, canter: 300 };
const STRIDE: Record<Gait, number> = { stand: 1, walk: 80, trot: 105, canter: 140 };

interface Circle { x: number; y: number; r: number }
const OBSTACLES: Circle[] = [
  { x: 700, y: 245, r: 60 }, // trough
  { x: 1290, y: 245, r: 34 }, // tree trunk
  { x: 1580, y: 170, r: 52 }, // hay rack
  { x: 470, y: 292, r: 40 }, // wheelbarrow
];
// Hay bales and the pond can be jumped with a running start (a canter).
const BALES: { x: number; y: number; art: RanchArt; w: number }[] = [
  { x: 960, y: 140, art: 'bale_a', w: 104 }, { x: 1030, y: 160, art: 'bale_b', w: 86 }, { x: 520, y: 640, art: 'roll_front', w: 90 },
  { x: 1080, y: 720, art: 'bale_stack', w: 140 }, { x: 2000, y: 560, art: 'roll_side', w: 112 },
];
const BALE_R = 46;
const POND = { x: 1720, y: 660, rx: 150, ry: 120 };
const WATER = { x: 1716, y: 655, rx: 160, ry: 126 }; // the blue part of the pond art (where small animals splash)
const WADE_SPEED = 80; // top speed while splashing through the pond
// The rope swing on the big tree: world x of the seat, the tree's depth row, rope length (screen units).
const SWING = { x: 1364, y: 245, len: 51 };
const JUMP_SPEED = 230; // need at least this much pace to take off
const JUMP_MAX = 380; // longest leap
/** The bare stretch of the big tree's left branch: across from the trunk, and how far up the art (0..1). */
const OWL_BRANCH = { x: -64, up: 0.49 };
const BARN = { x0: 140, x1: 520, y0: 60, y1: 160 };
/** The Trophy Room: a little timber hall near the back fence. */
const HALL = { x0: 1920, x1: 2100, y0: 60, y1: 150 };

// Deterministic scatter for grass tufts and flowers.
function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export interface RanchHooks {
  /** The horse is standing at a station (or left it: null). */
  onNear(st: Station | null): void;
  onGait?(g: Gait): void;
  /** A short caption (critters playing with your horse). */
  onToast?(text: string): void;
  /** A hoof hit the ground (for footstep sounds). */
  onHoof?(gait: Gait): void;
  /** The horse was double-tapped (Check In). */
  onCheckIn?(): void;
  /** The horse ran through a paper star or heart. */
  onPickup?(kind: 'star' | 'heart'): void;
  /** A retired champion has come into view on the hills. */
  onVisitor?(name: string): void;
  /** The paddock or a visiting champion was tapped. */
  onHerd?(tap: HerdTap): void;
}

// Sky through the day: sunrise, late morning, afternoon, golden evening (top, horizon).
const SKY: [number, string, string][] = [
  [0, '#F4B8A0', '#FCE6C8'],
  [0.34, '#8FBFD3', '#E3EFF2'],
  [0.67, '#7FB3CF', '#EDEFD8'],
  [1, '#D97F5E', '#F8C987'],
];
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}
function skyAt(t: number): [string, string] {
  for (let i = 1; i < SKY.length; i++) {
    if (t <= SKY[i][0]) { const [a0, top0, hz0] = SKY[i - 1]; const [a1, top1, hz1] = SKY[i]; const k = (t - a0) / (a1 - a0); return [mix(top0, top1, k), mix(hz0, hz1, k)]; }
  }
  return [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
}

export class Ranch {
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private side: CanvasImageSource[] = [];
  private run: CanvasImageSource[] = [];
  private stand: CanvasImageSource | null = null;
  private graze: CanvasImageSource | null = null;
  private front: CanvasImageSource[] = [];
  private back: CanvasImageSource[] = [];
  private spriteKey = '';
  private raf = 0;
  private last = 0;
  // Horse state
  x = 900; y = 520;
  private heading = 0; // radians, 0 = +x (screen right)
  private speed = 0;
  private phase = 0;
  private facing: Facing = 'right';
  private gait: Gait = 'stand';
  private still = 0; // seconds without input
  private paw = 0;
  private wading = false;
  private lastCritterSplash = 0;
  private wet = 0; // seconds of dripping after leaving the pond
  private swingA = 0; // swing angle (radians, + = toward the right)
  private swingV = 0;
  private treeShake = 0;
  private near: Station | null = null;
  private jump: { t: number; dur: number; h: number } | null = null;
  private scene: Scene | null = null;
  private lieImg: CanvasImageSource | null = null;
  private fade = 0; // 0..1 paper wipe / dusk dim
  private dim = 0;
  private bits: { x: number; y: number; vx: number; vy: number; life: number; txt?: string; c?: string }[] = [];
  // Post-race greeting moment.
  private def: HorseDef | null = null;
  private look: Look | null = null;
  private moodFrames = new Map<string, CanvasImageSource[]>();
  private zoom = 1;
  /** True through the whole after-race sequence (greeting, then the trough): the camera stays close. */
  moment = false;
  hungry = false; // shows a bobbing hay bubble over the trough
  private feedTaste: FeedTaste = 'neutral';
  private quirk: Quirk = 'nod';
  private hurry = false; // tapped on the way out to a drill: skip ahead
  private pickups: Pickup[] = [];
  private nextPickup = 6;
  private hopT = 0; // a happy little hop (s left)
  private lastTap = 0;
  /** This week's dig spot (null once dug, or before it's placed). */
  digSpot: Station | null = null;
  private mood: RanchMood = 'proud';
  private react: { tier: number; anim: MoodMode | 'stand' | 'back'; hop: boolean; emote: string } | null = null;
  // Input
  private stick = { x: 0, y: 0 };
  private keys = new Set<string>();
  private target: { x: number; y: number } | null = null;
  tapMode = false;
  // Camera (world-screen units)
  private camX = 0;
  private camY = 0;
  private camInit = false;
  private k = 1;
  private dust: { x: number; y: number; r: number; life: number }[] = [];
  private tufts: { x: number; y: number; s: number; c: string }[] = [];
  private flowers: { x: number; y: number; c: string }[] = [];
  private clouds: { x: number; y: number; s: number }[] = [];
  private hooks: RanchHooks;
  private life: RanchLife;
  private horseName = 'your horse';
  /** Current time of day (0 sunrise … 1 evening), eased. */
  get timeOfDay(): number { return this.tod; }
  private tod = 0; // time of day shown (eases toward todTarget)
  private barnOpen = 0; // 0 shut .. 1 open (eases when the horse is near)
  private todTarget = 0;

  constructor(private host: HTMLElement, hooks: RanchHooks) {
    this.hooks = hooks;
    this.life = new RanchLife((t) => this.hooks.onToast?.(t), () => this.horseName,
      WATER,
      (x, y, n, power, spread, sound) => {
        this.splashAt(x, y, n, power, spread);
        const now = performance.now();
        // Only what's on screen is heard, softer than the horse, and never a pile-up of sloshes.
        if (!sound || Math.abs(x - this.x) > 420 || now - this.lastCritterSplash < (sound === 'big' ? 60 : 140)) return;
        this.lastCritterSplash = now;
        splash(sound === 'big', sound === 'big' ? 0.5 : 0.6);
      },
      () => this.owlPerches());
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'rn-canvas';
    host.prepend(this.canvas);
    this.g = this.canvas.getContext('2d')!;
    const r = rng(7);
    for (let i = 0; i < 260; i++) this.tufts.push({ x: FENCE.x0 + r() * (FENCE.x1 - FENCE.x0), y: FENCE.y0 + 20 + r() * (FENCE.y1 - FENCE.y0 - 20), s: 0.7 + r() * 0.6, c: r() < 0.5 ? '#5E9B5A' : '#6FAE66' });
    const fc = ['#FFFBF2', '#F7A8B8', '#FFD23F', '#9CC3D5'];
    for (let i = 0; i < 70; i++) this.flowers.push({ x: FENCE.x0 + r() * (FENCE.x1 - FENCE.x0), y: FENCE.y0 + 40 + r() * (FENCE.y1 - FENCE.y0 - 40), c: fc[i % fc.length] });
    for (let i = 0; i < 9; i++) this.clouds.push({ x: r() * W, y: 30 + r() * 90, s: 0.7 + r() * 0.7 });
    // Pointer: tap-to-go on the canvas.
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.scene?.kind === 'gate') { this.hurry = this.scene.stage === 'exit'; return; }
      if (!this.tapMode) return;
      if (this.tapAt(e.clientX, e.clientY)) return; // tapped a critter: go play
      const rect = this.canvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) / this.k + this.camX;
      const sy = (e.clientY - rect.top) / this.k + this.camY;
      this.target = { x: sx, y: (sy - TOP) / TILT };
    });
    // With a mouse: a pointing hand over anything in the background you can tap.
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const rect = this.canvas.getBoundingClientRect();
      this.canvas.style.cursor = this.herd.hit((e.clientX - rect.left) / this.k + this.camX, (e.clientY - rect.top) / this.k + this.camY) ? 'pointer' : '';
    });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    // Double-tap the horse to Check In (works with either steering mode).
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.scene || this.moment) return;
      const rect = this.canvas.getBoundingClientRect();
      const wx = (e.clientX - rect.left) / this.k + this.camX;
      const wy = (e.clientY - rect.top) / this.k + this.camY;
      const hy = this.sy(this.y);
      if (Math.abs(wx - this.x) > 95 || wy > hy + 20 || wy < hy - 175) return;
      const now = performance.now();
      if (now - this.lastTap < 380) { this.lastTap = 0; this.target = null; this.hooks.onCheckIn?.(); }
      else this.lastTap = now;
    });
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.raf) return;
    const k = e.key.toLowerCase();
    if (!['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'shift'].includes(k)) return;
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    e.preventDefault();
    if (e.type === 'keydown') this.keys.add(k); else this.keys.delete(k);
  };

  /** Tap on the field (client coords): if it's on a critter, the horse heads over to play. */
  tapAt(clientX: number, clientY: number): boolean {
    if (this.scene) return false;
    const rect = this.canvas.getBoundingClientRect();
    const wx = (clientX - rect.left) / this.k + this.camX;
    const wsy = (clientY - rect.top) / this.k + this.camY;
    if (this.life.tap(wx, wsy, (y) => this.sy(y))) return true;
    // Your own horse is in front of the paddock: that tap is for it.
    const hy = this.sy(this.y);
    if (Math.abs(wx - this.x) < 70 && wsy < hy + 20 && wsy > hy - 130) return false;
    const herd = this.moment ? null : this.herd.hit(wx, wsy);
    if (herd) this.hooks.onHerd?.(herd);
    return !!herd;
  }

  /** Which barn friends are out on the ranch. */
  setFriends(ids: FriendId[]): void { this.life.setFriends(ids); }
  /** Clementine is sitting on an egg. */
  setEgg(on: boolean): void { this.life.setEgg(on); }

  /** 0 = sunrise … 1 = golden evening. Eases there over a few seconds. */
  setTimeOfDay(v: number, instant = false): void { this.todTarget = Math.max(0, Math.min(1, v)); if (instant) this.tod = this.todTarget; }

  /** The Training Stadium upgrade: its grounds lie past the training gate, under a grand arch. */
  private grounds = false;
  setGrounds(on: boolean): void { this.grounds = on; if (on) preloadGrounds(); }
  /** The training station sits in front of the arch once there is one. */
  private get stations(): Station[] { return this.grounds ? STATIONS.map((s) => (s.id === 'train' ? { ...s, x: ENTRY.arch, y: 462 } : s)) : STATIONS; }
  /** The pasture's right-hand fence, which steps out below the arch. */
  private rightEdge(y: number): number { return !this.grounds ? FENCE.x1 : y < ENTRY.y + HORSE_R * 0.6 ? ENTRY.top : ENTRY.low; }
  /** Back from a drill: trots home through the arch (or is simply at the gate, without the grounds). */
  homeFromDrill(): void {
    if (!this.grounds) { this.place(2230, 480, 'left'); return; }
    this.place(ENTRY.arch, 470, 'front');
    Object.assign(this, groundsPath(PATH_HOME));
    this.scene = { kind: 'home', stage: 'act', t: 0, goal: null, done: () => {}, fired: false, d: PATH_HOME };
    this.hooks.onNear(null); this.near = null;
  }
  /** Moves the horse along the way through the arch: out (1) or home (-1). */
  private alongGrounds(sc: Scene, dir: 1 | -1, dt: number): void {
    const want = (sc.d ?? 0) > PATH_ARCH ? GAIT_SPEED.canter : GAIT_SPEED.trot;
    this.speed += Math.sign(want - this.speed) * Math.min(Math.abs(want - this.speed), 420 * dt);
    const gait: Gait = this.speed > 240 ? 'canter' : 'trot';
    if (gait !== this.gait) { this.gait = gait; this.hooks.onGait?.(gait); }
    sc.d = Math.max(0, (sc.d ?? 0) + dir * this.speed * dt);
    Object.assign(this, groundsPath(sc.d));
    this.heading = groundsHeading(sc.d) + (dir > 0 ? 0 : Math.PI);
    const hx = Math.cos(this.heading); const hy = Math.sin(this.heading) * TILT;
    this.facing = Math.abs(hy) > Math.abs(hx) * 1.15 ? (hy > 0 ? 'front' : 'back') : hx > 0 ? 'right' : 'left';
    const beat = Math.floor(this.phase * 2);
    this.phase = (this.phase + (this.speed * dt) / STRIDE[gait]) % 1;
    if (Math.floor(this.phase * 2) !== beat) this.hooks.onHoof?.(gait);
    if (Math.random() < dt * (gait === 'canter' ? 14 : 6)) this.dust.push({ x: this.x - hx * 50, y: this.y - Math.sin(this.heading) * 20, r: 6, life: 0.5 });
  }

  /** Analogue input from the thumb stick: x, y in -1..1 (y down = toward the camera). */
  setStick(x: number, y: number): void { this.stick = { x, y }; if (x || y) this.target = null; }

  /** Render the horse's walking poses in its current grooming look. */
  async setHorse(def: HorseDef, look: Look): Promise<void> {
    const key = JSON.stringify([def.coat, def.pattern, def.marking, def.color, look]);
    this.horseName = def.name;
    this.def = def; this.look = look;
    if (key === this.spriteKey) return;
    this.spriteKey = key;
    this.moodFrames.clear();
    const sw = 340;
    // The felt puppet: side, front and back.
    const base = 266 / 290;
    const fw = Math.round(sw * 200 / 320);
    const [side, run, [stand], [graze], [lieImg], front, back] = await Promise.all([
      puppetFrames(def, null, SIDE_FRAMES, sw, { mode: 'walk', base, look }),
      puppetFrames(def, null, SIDE_FRAMES, sw, { mode: 'gallop', base, look }),
      puppetFrames(def, null, 1, sw, { mode: 'stand', base, look }),
      puppetFrames(def, null, 1, sw, { mode: 'graze', base, look }),
      puppetFrames(def, null, 1, sw, { mode: 'lie', base, look }),
      puppetFrontFrames(def, null, FB_FRAMES, fw, Math.round(fw * 270 / 200), { mode: 'walk', base: 258 / 270, look }),
      puppetBackFrames(def, FB_FRAMES, fw, Math.round(fw * 270 / 200), { mode: 'walk', base: 258 / 270 }),
    ]);
    Object.assign(this, { side, run, stand, graze, front, back, lieImg });
  }

  start(): void {
    if (this.raf) return;
    if (!this.scene) { this.fade = 0; this.dim = 0; }
    this.last = performance.now();
    const loop = (now: number) => { this.tick(now); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; this.keys.clear(); this.stick = { x: 0, y: 0 }; }

  get busy(): boolean { return !!this.scene; }

  /**
   * A little cutscene for a station action. `done` runs at the moment the action
   * happens (the horse lies down, eats, or has trotted out the gate).
   */
  play(kind: Cutscene, done: () => void): void {
    const goal = kind === 'rest' ? { x: 1215, y: 345, face: 'right' as Facing }
      : kind === 'feed' || kind === 'trough' ? { x: 606, y: 292, face: 'right' as Facing }
      : kind === 'dig' && this.digSpot ? { x: this.digSpot.x - 60, y: this.digSpot.y, face: 'right' as Facing }
      : this.grounds ? { x: ENTRY.arch, y: 470, face: 'back' as Facing } : { x: 2210, y: 480, face: 'right' as Facing };
    this.scene = { kind, stage: 'walk', t: 0, goal, done, fired: false };
    this.hurry = false;
    this.target = null; this.stick = { x: 0, y: 0 }; this.keys.clear();
    this.hooks.onNear(null); this.near = null;
  }

  /** Walk to the trough and wait there while you choose; `arrived` runs on arrival. */
  troughWalk(arrived: () => void): void {
    for (const m of ['frustrated', 'proud'] as MoodMode[]) void this.moodImgs(m);
    if (this.scene?.kind === 'trough' && this.scene.stage === 'act') { arrived(); return; }
    this.play('trough', arrived);
  }

  /** Eat at the trough (from wherever the horse is standing); the reaction shows its taste. */
  troughEat(taste: FeedTaste, done: () => void): void {
    this.feedTaste = taste;
    if (this.scene?.kind !== 'trough') { this.play('feed', done); return; }
    this.scene = { kind: 'feed', stage: 'act', t: 0, goal: null, done, fired: false };
  }

  /** Sniffs it, shakes its head and turns away. */
  troughRefuse(done: () => void): void {
    this.scene = { kind: 'refuse', stage: 'act', t: 0, goal: null, done, fired: false };
  }

  /** Stop and show a personality quirk (kick, rear, shiver, nod, lie down, prance). */
  showQuirk(q: Quirk): void {
    if (this.scene) return;
    this.quirk = q;
    this.speed = 0; this.target = null;
    this.scene = { kind: 'quirk', stage: 'act', t: 0, goal: null, done: () => {}, fired: false };
    for (const m of ['kick', 'rear', 'rattled', 'nod', 'proud'] as MoodMode[]) void this.moodImgs(m);
  }

  /** Bring a wild visitor (butterflies, songbirds, a rabbit) over right now. */
  surpriseVisit(): void { this.life.visit(); }

  // ---------- Background horses: your other horses in the paddock, retired champions on the far hills ----------
  private herd = new RanchHerd(TOP, (x) => hillY(x, ...FAR_HILL), (x) => hillY(x, ...NEAR_HILL), (name) => this.hooks.onVisitor?.(name));
  setStable(list: HerdHorse[]): Promise<void> { return this.herd.setStable(list); }
  setRetired(list: HerdHorse[]): void { this.herd.setRetired(list); }

  // ---------- The Trophy Room: an open felt pavilion with the big-race cups on show ----------
  private cups: { name: string; won: number }[] = [];
  private cupFlash = 0; // seconds of sparkle left after a new cup appears
  /** The four big races and how many times this stable has won each. */
  setTrophies(cups: { name: string; won: number }[]): void {
    const before = this.cups.reduce((a, c) => a + (c.won ? 1 : 0), 0);
    const after = cups.reduce((a, c) => a + (c.won ? 1 : 0), 0);
    if (this.cups.length && after > before) this.cupFlash = 4;
    this.cups = cups;
  }
  private cup(g: CanvasRenderingContext2D, x: number, y: number, s: number, won: boolean, t: number, i: number): void {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.lineJoin = 'round'; g.lineWidth = 2.2;
    if (won) {
      g.fillStyle = '#E6B83A'; g.strokeStyle = INK;
      g.beginPath(); g.moveTo(-10, -30); g.lineTo(10, -30); g.lineTo(8, -16); g.quadraticCurveTo(0, -6, -8, -16); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-10, -27); g.quadraticCurveTo(-18, -26, -15, -19); g.quadraticCurveTo(-13, -15, -8, -16); g.moveTo(10, -27); g.quadraticCurveTo(18, -26, 15, -19); g.quadraticCurveTo(13, -15, 8, -16); g.stroke();
      g.fillRect(-2, -10, 4, 5); g.strokeRect(-2, -10, 4, 5);
      g.fillStyle = '#6E3F1C'; g.fillRect(-8, -5, 16, 5); g.strokeRect(-8, -5, 16, 5);
      g.strokeStyle = 'rgba(255,243,196,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, -27); g.lineTo(-4, -18); g.stroke();
      const tw = (Math.sin(t * 2.5 + i * 1.7) + 1) / 2;
      g.fillStyle = `rgba(255,255,255,${0.35 + tw * 0.65})`; g.beginPath(); g.arc(5, -25, 1.4 + tw * 1.4, 0, Math.PI * 2); g.fill();
    } else {
      g.strokeStyle = 'rgba(110,74,44,.75)'; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(-10, -30); g.lineTo(10, -30); g.lineTo(8, -16); g.quadraticCurveTo(0, -6, -8, -16); g.closePath(); g.stroke();
      g.strokeRect(-8, -5, 16, 5); g.setLineDash([]);
      g.fillStyle = 'rgba(110,74,44,.8)'; g.font = '900 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, -19);
    }
    g.restore();
  }
  private trophyHall(g: CanvasRenderingContext2D, t: number): void {
    const mid = (HALL.x0 + HALL.x1) / 2; const base = this.sy(HALL.y1) + 8;
    const W = 210; const left = mid - W / 2; const postH = 96; const top = base - 14 - postH;
    g.lineJoin = 'round';
    g.fillStyle = 'rgba(43,33,24,.18)'; g.beginPath(); g.ellipse(mid + 10, base, W * 0.6, 13, 0, 0, Math.PI * 2); g.fill();
    // White wooden floor, two steps.
    g.strokeStyle = INK; g.lineWidth = 2.5;
    g.fillStyle = '#EDE3CF'; g.beginPath(); g.rect(left - 10, base - 8, W + 20, 10); g.fill(); g.stroke();
    g.fillStyle = '#FFFBF2'; g.beginPath(); g.rect(left - 2, base - 16, W + 4, 9); g.fill(); g.stroke();
    // Back posts, then the trophy stand, then front posts (so the cups sit inside).
    const posts = [left + 6, left + W * 0.36, left + W * 0.64, left + W - 6];
    const post = (x: number, back: boolean) => {
      g.fillStyle = back ? '#E9DFC9' : '#FFFBF2'; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.rect(x - 5, top, 10, postH + 2); g.fill(); g.stroke();
      g.fillStyle = back ? '#DCCFB4' : '#F1E7D2'; g.beginPath(); g.rect(x - 7, base - 22, 14, 7); g.fill(); g.stroke();
    };
    post(posts[1], true); post(posts[2], true);
    // A stepped felt stand: the middle two cups sit a step higher.
    const standY = base - 16;
    g.fillStyle = '#8A5A34'; g.strokeStyle = INK; g.lineWidth = 2.2;
    g.beginPath(); g.rect(mid - 74, standY - 18, 148, 18); g.fill(); g.stroke();
    g.fillStyle = '#9C6A40'; g.beginPath(); g.rect(mid - 40, standY - 34, 80, 16); g.fill(); g.stroke();
    g.fillStyle = '#C8452D'; g.fillRect(mid - 74, standY - 7, 148, 3); g.fillRect(mid - 40, standY - 24, 80, 3);
    const spots: [number, number][] = [[mid - 56, standY - 18], [mid - 20, standY - 34], [mid + 20, standY - 34], [mid + 56, standY - 18]];
    const cups = this.cups.length ? this.cups : [0, 1, 2, 3].map(() => ({ name: '', won: 0 }));
    cups.slice(0, 4).forEach((c, i) => {
      const [x, y] = spots[i];
      this.cup(g, x, y, 1.15, c.won > 0, t, i);
      if (c.won > 1) { g.fillStyle = '#C8452D'; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 14, y - 34, 7, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#FFFBF2'; g.font = '900 9px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`×${c.won}`, x + 14, y - 33.5); }
    });
    // Sparkle burst when a new cup arrives.
    if (this.cupFlash > 0) {
      this.cupFlash = Math.max(0, this.cupFlash - 1 / 60);
      const k = this.cupFlash / 4;
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 + t; const r = 30 + (1 - k) * 60;
        const x = mid + Math.cos(a) * r; const y = standY - 40 + Math.sin(a) * r * 0.6;
        g.fillStyle = `rgba(255,210,63,${k})`; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 2, y - 2); g.lineTo(x + 6, y); g.lineTo(x + 2, y + 2); g.lineTo(x, y + 6); g.lineTo(x - 2, y + 2); g.lineTo(x - 6, y); g.lineTo(x - 2, y - 2); g.closePath(); g.fill();
      }
    }
    post(posts[0], false); post(posts[3], false);
    // Pink bunting between the front posts.
    g.strokeStyle = '#E2577A'; g.lineWidth = 3;
    for (const [a, b] of [[posts[0], posts[1]], [posts[2], posts[3]]]) { g.beginPath(); g.moveTo(a + 5, top + 26); g.quadraticCurveTo((a + b) / 2, top + 44, b - 5, top + 26); g.stroke(); }
    // Green felt roof with a gold scalloped edge and a cup finial.
    const eave = top + 4; const peak = top - 64;
    g.fillStyle = '#3E6B48'; g.strokeStyle = INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(left - 22, eave); g.lineTo(mid, peak); g.lineTo(left + W + 22, eave); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,233,168,.6)'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(left - 8, eave - 4); g.lineTo(mid, peak + 10); g.lineTo(left + W + 8, eave - 4); g.stroke(); g.setLineDash([]);
    const n = 11; const sw = (W + 44) / n;
    g.fillStyle = '#E6B83A'; g.strokeStyle = INK; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(left - 22, eave);
    for (let i = 0; i < n; i++) { const x = left - 22 + i * sw; g.quadraticCurveTo(x + sw / 2, eave + 14, x + sw, eave); }
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(mid, peak); g.lineTo(mid, peak - 10); g.stroke();
    this.cup(g, mid, peak - 8, 0.8, true, t, 9);
    // Sign board in the gable.
    g.fillStyle = '#FFF1C2'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.roundRect(mid - 50, eave - 30, 100, 18, 5); g.fill(); g.stroke();
    g.fillStyle = INK; g.font = '900 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TROPHY ROOM', mid, eave - 20.5);
  }

  // ---------- The messenger bird: flies in with a race scroll ----------
  private bird: { t: number; stage: 'fly' | 'perch' | 'leave'; fx: number; fy: number; x: number; y: number; dur: number; scroll: boolean; done?: () => void } | null = null;
  /** A paper bird flies in, lands beside the horse with a scroll, then calls arrived(). */
  heraldArrive(arrived: () => void): void {
    const side = this.facing === 'left' ? -1 : 1;
    const x = Math.max(FENCE.x0 + 60, Math.min(FENCE.x1 - 60, this.x + side * 120));
    this.bird = { t: 0, stage: 'fly', fx: x - side * 520, fy: this.sy(this.y) - 420, x, y: this.sy(this.y + 12), dur: 2.4, scroll: true, done: arrived };
    critterSound('bird');
  }
  /** The bird takes off and flies away (scroll delivered). */
  heraldLeave(): void {
    if (!this.bird) return;
    const b = this.bird;
    this.bird = { t: 0, stage: 'leave', fx: b.x, fy: b.y, x: b.x + 560, y: b.y - 460, dur: 1.8, scroll: false };
    critterSound('bird');
  }
  get heraldBusy(): boolean { return !!this.bird; }
  /** Where your horse is standing. */
  get at(): { x: number; y: number } { return { x: this.x, y: this.y }; }

  private drawBird(g: CanvasRenderingContext2D, t: number, dt: number): void {
    const b = this.bird;
    if (!b) return;
    b.t += dt;
    let x: number, y: number, flap: number, facing = b.x >= b.fx ? 1 : -1;
    if (b.stage === 'perch') {
      x = b.x; y = b.y; flap = 0;
      if (Math.sin(t * 2.2) > 0.97) y -= 6; // a little hop now and then
    } else {
      const k = Math.min(1, b.t / b.dur);
      const e = b.stage === 'fly' ? 1 - (1 - k) * (1 - k) : k * k;
      // An arc: swoop in (or climb away) with a bit of bob.
      x = b.fx + (b.x - b.fx) * e;
      y = b.fy + (b.y - b.fy) * e - Math.sin(k * Math.PI) * (b.stage === 'fly' ? 60 : 20) + Math.sin(t * 14) * 3 * (1 - k * 0.5);
      flap = Math.sin(t * (b.stage === 'fly' && k > 0.85 ? 10 : 22));
      if (k >= 1) {
        if (b.stage === 'fly') { b.stage = 'perch'; b.t = 0; const d = b.done; b.done = undefined; this.bits.push(...Array.from({ length: 6 }, () => ({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 60, life: 0.5, c: '#D9C095' }))); d?.(); }
        else { this.bird = null; return; }
      }
    }
    // Shadow on the ground when it's close.
    if (b.stage === 'perch' || (b.stage === 'fly' && b.t / b.dur > 0.6)) { g.fillStyle = 'rgba(43,33,24,.16)'; g.beginPath(); g.ellipse(x, b.y + 2, 18, 5, 0, 0, Math.PI * 2); g.fill(); }
    g.save();
    g.translate(x, y - (b.stage === 'perch' ? 22 : 0));
    g.scale(facing * 1.25, 1.25);
    g.strokeStyle = INK; g.lineWidth = 2.2; g.lineJoin = 'round';
    // Legs (perched).
    if (b.stage === 'perch') { g.beginPath(); g.moveTo(-3, 10); g.lineTo(-4, 18); g.moveTo(4, 10); g.lineTo(5, 18); g.stroke(); }
    // Tail.
    g.fillStyle = '#2F5DA8'; g.beginPath(); g.moveTo(-14, -2); g.lineTo(-30, -10); g.lineTo(-28, 2); g.lineTo(-14, 6); g.closePath(); g.fill(); g.stroke();
    // Far wing.
    const wing = (dy: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(-4, -4); g.quadraticCurveTo(-8, -4 - 22 * dy, -22, -6 - 20 * dy); g.quadraticCurveTo(-10, 4, 4, 0); g.closePath(); g.fill(); g.stroke(); };
    if (b.stage !== 'perch') wing(flap * 0.8, '#3D6FBE');
    // Body and orange breast (felt bluebird).
    g.fillStyle = '#4F86C6'; g.beginPath(); g.ellipse(0, 0, 17, 12, -0.15, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#F2A65A'; g.beginPath(); g.ellipse(5, 4, 9, 7, 0.2, 0, Math.PI * 2); g.fill();
    // Head.
    g.fillStyle = '#4F86C6'; g.beginPath(); g.arc(14, -9, 9, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(17, -11, 1.8, 0, Math.PI * 2); g.fill();
    // Beak.
    g.fillStyle = '#FFD23F'; g.beginPath(); g.moveTo(22, -10); g.lineTo(30, -7); g.lineTo(22, -5); g.closePath(); g.fill(); g.stroke();
    // A little red messenger cap.
    g.fillStyle = '#C8452D'; g.beginPath(); g.moveTo(8, -15); g.quadraticCurveTo(14, -24, 21, -16); g.closePath(); g.fill(); g.stroke();
    // The scroll, held in the beak, with a red ribbon.
    if (b.scroll) {
      g.save(); g.translate(30, -4); g.rotate(0.25);
      g.fillStyle = '#F7EBCB'; g.beginPath(); g.rect(-4, -3, 8, 22); g.fill(); g.stroke();
      g.fillStyle = '#D9BE84'; g.beginPath(); g.ellipse(0, -3, 5, 2.5, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, 19, 5, 2.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#C8452D'; g.fillRect(-4.5, 7, 9, 3);
      g.restore();
    }
    // Near wing (folded when perched).
    if (b.stage === 'perch') { g.fillStyle = '#3D6FBE'; g.beginPath(); g.ellipse(-4, -1, 11, 6, -0.3, 0, Math.PI * 2); g.fill(); g.stroke(); }
    else wing(flap, '#5C93D3');
    g.restore();
    // A bobbing "!" while it waits with the message.
    if (b.stage === 'perch' && b.scroll) {
      const by = y - 74 + Math.sin(t * 4) * 4;
      g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.arc(x, by, 13, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#C8452D'; g.font = '900 17px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', x, by + 1);
    }
  }

  /** Place this week's dig spot (a seeded spot somewhere on the pasture), or clear it. */
  setDigSpot(seed: number | null): void {
    if (seed === null) { this.digSpot = null; return; }
    let r = seed % 2147483647 || 1;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < 40; i++) {
      const x = FENCE.x0 + 120 + rnd() * (FENCE.x1 - FENCE.x0 - 240);
      const y = FENCE.y0 + 120 + rnd() * (FENCE.y1 - FENCE.y0 - 200);
      if (this.blockedSolid(x, y) || this.inJumpable(x, y) || this.stations.some((s) => Math.hypot(s.x - x, s.y - y) < 200)) continue;
      this.digSpot = { id: 'dig', x, y, label: 'Something buried!', hint: 'Dig it up · free' };
      return;
    }
  }

  /** Paw and dig at this week's dig spot; `found` runs when something turns up. */
  dig(found: () => void): void {
    if (this.scene || !this.digSpot) return;
    const sp = this.digSpot;
    void this.moodImgs('frustrated');
    this.play('dig', found);
    this.scene!.goal = { x: sp.x - 60, y: sp.y, face: 'right' };
  }

  private async moodImgs(mode: MoodMode): Promise<void> {
    if (this.moodFrames.has(mode) || !this.def) return;
    this.moodFrames.set(mode, []);
    const frames = await puppetFrames(this.def, null, 8, 340, { mode, base: 266 / 290, look: this.look ?? undefined });
    this.moodFrames.set(mode, frames);
  }

  /** After a race: the horse stands in the pasture showing how it feels, waiting for you. */
  greetStart(mood: RanchMood): void {
    this.place(980, 560, 'right');
    this.still = 0;
    this.mood = mood;
    this.react = null;
    this.scene = { kind: 'greet', stage: 'mood', t: 0, goal: null, done: () => {}, fired: false };
    this.hooks.onNear(null); this.near = null;
    this.moment = true;
    for (const m of ['proud', 'dejected', 'rattled', 'frustrated', 'overraced', 'nod', 'rear', 'kick'] as MoodMode[]) void this.moodImgs(m);
  }

  /**
   * How the horse takes your greeting: tier +2 (a happy hop and hearts) down to
   * -2 (rears or kicks out). `done` runs when the reaction has played.
   */
  greetReact(tier: number, hotshot: boolean, done: () => void): void {
    const sc = this.scene;
    if (!sc || sc.kind !== 'greet') { done(); return; }
    const anim = tier >= 2 ? 'proud' : tier === 1 ? 'nod' : tier === 0 ? 'stand' : tier === -1 ? 'back' : hotshot ? 'rear' : 'kick';
    const emote = tier >= 2 ? '♥' : tier === 1 ? '♥' : tier === 0 ? '…' : tier === -1 ? '😤' : '⚡';
    this.react = { tier, anim, hop: tier >= 2, emote };
    sc.stage = 'react'; sc.t = 0; sc.done = done;
    const hx = this.x + 70; const hy = this.sy(this.y) - 130;
    const n = tier >= 2 ? 9 : tier === 1 ? 3 : 0;
    for (let i = 0; i < n; i++) this.bits.push({ x: hx + (Math.random() - 0.5) * 60, y: hy + Math.random() * 20, vx: (Math.random() - 0.5) * 50, vy: -60 - Math.random() * 50, life: 1.4 + Math.random() * 0.6, txt: '♥', c: '#E2577A' });
  }

  /** Put the horse somewhere (e.g. under the tree after a rest). */
  place(x: number, y: number, facing: Facing = 'right'): void { this.camInit = false; this.scene = null; this.fade = 0; this.dim = 0; this.x = x; this.y = y; this.facing = facing; this.speed = 0; this.target = null; this.still = 4; }

  // ---------- simulation ----------
  /** Is this spot inside a jumpable thing (bale or pond), with the horse's size added? */
  private inJumpable(x: number, y: number): boolean {
    const pad = HORSE_R;
    for (const b of BALES) if (Math.hypot(x - b.x, y - b.y) < BALE_R + pad) return true;
    return Math.hypot((x - POND.x) / (POND.rx + pad), (y - POND.y) / (POND.ry + pad * 0.6)) < 1;
  }

  /** Is the horse standing in the water itself (not just near the edge)? */
  private inPond(x: number, y: number): boolean {
    return Math.hypot((x - POND.x) / (POND.rx - 20), (y - POND.y) / (POND.ry - 16)) < 1;
  }

  /** Throw up water droplets around the hooves. */
  private splashAt(x: number, y: number, n: number, power: number, spread = 80): void {
    const sy = this.sy(y);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI;
      this.bits.push({ x: x + (Math.random() - 0.5) * spread, y: sy - 4, vx: Math.cos(a) * 90 * power, vy: -(90 + Math.random() * 120) * power, life: 0.5 + Math.random() * 0.3, c: Math.random() < 0.5 ? '#BFE3EE' : '#FFFBF2' });
    }
  }

  /** Trotting or cantering through the rope swing sends it flying (and knocking the trunk). */
  private bumpSwing(vx: number, dt: number): void {
    const near = Math.abs(this.x - SWING.x) < 46 && this.y > SWING.y - 20 && this.y < SWING.y + 85;
    if (near && this.speed > 40) {
      const dir = Math.abs(vx) > 20 ? Math.sign(vx) : (this.swingV >= 0 ? 1 : -1);
      const sp = Math.min(this.speed, 320);
      this.swingV = Math.max(-5, Math.min(5, this.swingV + dir * sp * sp * 0.00013 * dt));
    }
    // Pendulum with a little damping.
    this.swingV += (-11 * Math.sin(this.swingA) - 0.7 * this.swingV) * dt;
    this.swingA += this.swingV * dt;
    // The seat meets the trunk when it swings left far enough.
    const minA = -Math.asin(17 / SWING.len);
    if (this.swingA < minA) {
      const hit = Math.abs(this.swingV);
      this.swingA = minA;
      this.swingV = hit * 0.45;
      if (hit > 0.6) {
        knock(Math.min(1, hit / 4));
        this.treeShake = Math.min(1.2, this.treeShake + hit * 0.25);
        for (let i = 0; i < Math.min(6, Math.round(hit * 2)); i++) this.bits.push({ x: SWING.x - 120 + Math.random() * 140, y: this.sy(245) - 260 - Math.random() * 60, vx: (Math.random() - 0.5) * 40, vy: 10, life: 1.4, c: Math.random() < 0.5 ? '#4F8A5B' : '#6FAE66' });
      }
    }
    this.swingA = Math.min(1.25, this.swingA);
    this.treeShake = Math.max(0, this.treeShake - dt * 1.5);
  }

  /** Paper stars and hearts pop up around the pasture (near where you are) and fade away. */
  private stepPickups(dt: number): void {
    this.hopT = Math.max(0, this.hopT - dt);
    for (const p of this.pickups) p.age += dt;
    this.pickups = this.pickups.filter((p) => p.age < p.life);
    if (this.moment) return;
    this.nextPickup -= dt;
    if (this.nextPickup <= 0 && this.pickups.length < 3) {
      this.nextPickup = 7 + Math.random() * 9;
      for (let tries = 0; tries < 12; tries++) {
        const x = this.camX + 80 + Math.random() * 700;
        const y = FENCE.y0 + 60 + Math.random() * (FENCE.y1 - FENCE.y0 - 100);
        if (x < FENCE.x0 + 60 || x > FENCE.x1 - 60 || this.blockedSolid(x, y) || this.inJumpable(x, y) || Math.hypot(x - this.x, y - this.y) < 160) continue;
        this.pickups.push({ kind: Math.random() < 0.35 ? 'heart' : 'star', x, y, age: 0, life: 14 });
        break;
      }
    }
    for (const p of this.pickups) {
      if (p.age < 0.4 || Math.hypot(this.x - p.x, (this.y - p.y) * 1.4) > 62) continue;
      p.age = p.life; // collected
      this.hopT = 0.45;
      const sy = this.sy(p.y) - 40;
      const cols = p.kind === 'heart' ? ['#E2577A', '#F7A8B8', '#FFFBF2'] : ['#FFD23F', '#F2B134', '#FFFBF2', '#9CC3D5'];
      for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2; this.bits.push({ x: p.x, y: sy, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140 - 60, life: 0.7, c: cols[i % cols.length] }); }
      this.hooks.onPickup?.(p.kind);
    }
  }

  private drawPickup(g: CanvasRenderingContext2D, p: Pickup, t: number): void {
    const fade = Math.min(1, p.age / 0.4, (p.life - p.age) / 2.5);
    const bob = Math.sin(t * 3 + p.x) * 6;
    const x = p.x; const y = this.sy(p.y) - 46 + bob;
    const sc = 0.8 + 0.2 * Math.min(1, p.age / 0.4);
    g.save(); g.globalAlpha = Math.max(0, fade);
    g.fillStyle = 'rgba(43,33,24,.16)'; g.beginPath(); g.ellipse(x, this.sy(p.y), 16, 5, 0, 0, Math.PI * 2); g.fill();
    g.translate(x, y); g.scale(sc, sc); g.rotate(Math.sin(t * 2 + p.y) * 0.15);
    g.strokeStyle = INK; g.lineWidth = 2.5; g.lineJoin = 'round';
    g.beginPath();
    if (p.kind === 'star') {
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 8 : 19; const a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fillStyle = '#FFD23F';
    } else {
      g.moveTo(0, 14); g.bezierCurveTo(-24, -2, -14, -22, 0, -9); g.bezierCurveTo(14, -22, 24, -2, 0, 14); g.closePath(); g.fillStyle = '#E2577A';
    }
    g.fill(); g.stroke();
    // A paper fold crease.
    g.strokeStyle = 'rgba(255,251,242,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-6, -4); g.lineTo(4, 6); g.stroke();
    g.restore();
  }

  private drawDigSpot(g: CanvasRenderingContext2D, t: number): void {
    const sp = this.digSpot;
    if (!sp) return;
    const x = sp.x; const y = this.sy(sp.y);
    g.fillStyle = '#8A6A48'; g.strokeStyle = INK; g.lineWidth = 2;
    g.beginPath(); g.ellipse(x, y, 26, 9, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#A9845C';
    for (const [dx, dy] of [[-12, -3], [6, -5], [14, 1], [-4, 2]]) { g.beginPath(); g.arc(x + dx, y + dy, 4, 0, Math.PI * 2); g.fill(); }
    // A glint says something's buried here.
    const tw = (Math.sin(t * 4) + 1) / 2;
    g.fillStyle = `rgba(255,236,150,${0.4 + tw * 0.6})`;
    g.save(); g.translate(x + 8, y - 12); g.rotate(t);
    g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 2 : 7 * (0.6 + tw * 0.4); const a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    g.restore();
  }

  private blockedSolid(x: number, y: number): boolean {
    if (x < FENCE.x0 + HORSE_R || x > this.rightEdge(y) - HORSE_R || y < FENCE.y0 + HORSE_R * 0.6 || y > FENCE.y1 - HORSE_R * 0.4) return true;
    if (x > BARN.x0 - HORSE_R && x < BARN.x1 + HORSE_R && y < BARN.y1 + HORSE_R * 0.5) return true;
    if (x > HALL.x0 - HORSE_R && x < HALL.x1 + HORSE_R && y < HALL.y1 + HORSE_R * 0.5) return true;
    return OBSTACLES.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + HORSE_R);
  }

  /** Cantering into a bale or the pond: leap if there's a clear landing within reach. */
  private tryJump(): boolean {
    const cx = Math.cos(this.heading); const cy = Math.sin(this.heading);
    let entered = false;
    for (let d = 4; d <= JUMP_MAX; d += 4) {
      const x = this.x + cx * d; const y = this.y + cy * d;
      if (this.blockedSolid(x, y)) return false;
      const inside = this.inJumpable(x, y);
      if (inside) entered = true;
      else if (entered) {
        const len = d + 30;
        if (this.blockedSolid(this.x + cx * len, this.y + cy * len)) return false;
        this.jump = { t: 0, dur: len / this.speed, h: 30 + len * 0.11 };
        return true;
      }
    }
    return false;
  }

  private input(): { x: number; y: number } {
    const sc = this.scene;
    if (sc) {
      if (sc.stage !== 'walk' || !sc.goal) return { x: 0, y: 0 };
      const dx = sc.goal.x - this.x; const dy = sc.goal.y - this.y; const d = Math.hypot(dx, dy);
      const p = d < 90 ? 0.3 : 0.7; // slow early so the turn circle is smaller than the arrival zone
      return { x: (dx / d) * p, y: (dy / d) * p };
    }
    let x = this.stick.x;
    let y = this.stick.y;
    if (Math.hypot(x, y) > 0.12) this.life.cancel();
    const k = this.keys;
    const kx = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
    const ky = (k.has('arrowdown') || k.has('s') ? 1 : 0) - (k.has('arrowup') || k.has('w') ? 1 : 0);
    if (kx || ky) {
      const m = Math.hypot(kx, ky);
      const pow = k.has('shift') ? 1 : 0.62; // keys trot; hold Shift to canter
      x = (kx / m) * pow; y = (ky / m) * pow; this.target = null; this.life.cancel();
    }
    if (this.target && !x && !y) {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 14) this.target = null;
      else { const p = Math.min(1, d / 420) * 0.95 + 0.05; x = (dx / d) * Math.max(0.3, p); y = (dy / d) * Math.max(0.3, p); }
    }
    return { x, y };
  }

  private runScene(dt: number): boolean {
    const sc = this.scene;
    if (!sc) return false;
    sc.t += dt;
    if (sc.stage === 'walk') {
      const g = sc.goal!;
      const dGoal = Math.hypot(g.x - this.x, g.y - this.y);
      sc.minD = Math.min(sc.minD ?? Infinity, dGoal);
      // Arrived, or swung past the spot (moving away again after getting close): don't circle back around.
      const passed = dGoal < 90 && dGoal > sc.minD + 10;
      if (dGoal < (sc.kind === 'trough' || sc.kind === 'feed' ? 48 : 24) || passed || sc.t > 3.5) {
        if (passed || sc.t > 3.5) { this.x = g.x; this.y = g.y; }
        this.speed = 0; this.facing = g.face; this.heading = 0; this.gait = 'stand'; this.hooks.onGait?.('stand');
        sc.stage = sc.kind === 'gate' ? 'exit' : 'act'; sc.t = 0;
        if (sc.kind === 'gate') { this.speed = GAIT_SPEED.trot; this.gait = 'trot'; this.hooks.onGait?.('trot'); }
      }
      return false; // normal movement code walks the horse there
    }
    if (sc.kind === 'quirk') {
      if (this.quirk === 'shiver') this.paw = 0;
      if (sc.t > (this.quirk === 'lie' ? 2.8 : 2.2)) { this.scene = null; this.still = 0; }
      return true;
    }
    if (sc.kind === 'dig') {
      if (Math.random() < dt * 9) this.dust.push({ x: this.x + 70 + (Math.random() - 0.5) * 30, y: this.y + 2, r: 5 + Math.random() * 5, life: 0.6 });
      if (sc.t > 1.9 && !sc.fired) {
        sc.fired = true;
        const sp = this.digSpot;
        if (sp) for (let i = 0; i < 10; i++) this.bits.push({ x: sp.x + (Math.random() - 0.5) * 30, y: this.sy(sp.y) - 10, vx: (Math.random() - 0.5) * 120, vy: -120 - Math.random() * 80, life: 0.8, c: '#8A6A48' });
        this.digSpot = null; this.near = null; this.hooks.onNear(null);
        sc.done();
      }
      if (sc.t > 2.6) { this.scene = null; this.still = 0; }
      return true;
    }
    if (sc.kind === 'greet') {
      if (sc.stage === 'mood' && this.mood === 'overraced' && Math.random() < dt * 3) this.bits.push({ x: this.x + (Math.random() - 0.3) * 80, y: this.sy(this.y) - 90, vx: 0, vy: -10, life: 0.7, c: '#9CC3D5' });
      if (sc.stage === 'react' && sc.t > 2.6) { const done = sc.done; this.scene = null; this.react = null; this.still = 0; done(); }
      return true;
    }
    if (sc.kind === 'home') {
      this.alongGrounds(sc, -1, dt);
      // Once it's back in the pasture, steering takes over (or it pulls up by the gate).
      const steering = Math.hypot(this.stick.x, this.stick.y) > 0.12 || this.keys.size > 0 || !!this.target;
      if (sc.d! <= 6 || (steering && this.y > ENTRY.y + HORSE_R)) { this.scene = null; this.still = 0; }
      return true;
    }
    if (sc.kind === 'gate' && this.grounds) {
      // Out under the arch and onto the track, the camera following; a tap skips ahead.
      this.alongGrounds(sc, 1, dt);
      if (sc.d! > PATH_WIPE || this.hurry) this.fade = Math.min(1, this.fade + dt * 1.8);
      if (this.fade >= 1 && !sc.fired) { sc.fired = true; sc.done(); }
      return true;
    }
    if (sc.kind === 'gate') {
      // Trot out through the open gate, then a paper wipe.
      this.x += this.speed * dt; this.phase = (this.phase + (this.speed * dt) / STRIDE.trot) % 1;
      if (Math.random() < dt * 6) this.dust.push({ x: this.x - 50, y: this.y + 2, r: 6, life: 0.5 });
      if (this.x > FENCE.x1 - 20) this.fade = Math.min(1, this.fade + dt * 1.8);
      if (this.fade >= 1 && !sc.fired) { sc.fired = true; sc.done(); }
      return true;
    }
    if (sc.kind === 'rest') {
      const LIE = 3.2;
      this.dim = Math.min(0.42, sc.t < LIE - 0.6 ? sc.t * 0.35 : Math.max(0, 0.42 - (sc.t - (LIE - 0.6)) * 0.8));
      if (sc.t > 0.6 && Math.random() < dt * 2.2) this.bits.push({ x: this.x + 120, y: this.sy(this.y) - 60, vx: 14, vy: -30, life: 1.6, txt: 'z' });
      if (sc.t > LIE - 0.6 && !sc.fired) { sc.fired = true; sc.done(); }
      if (sc.t > LIE) { this.scene = null; this.dim = 0; this.still = 0; }
      return true;
    }
    if (sc.kind === 'trough') { if (!sc.fired) { sc.fired = true; sc.done(); } return true; } // at the trough, waiting for your pick
    if (sc.kind === 'refuse') {
      if (sc.t > 2 && !sc.fired) { sc.fired = true; this.scene = null; this.still = 0; sc.done(); }
      return true;
    }
    // feed: head in the trough, munching; then how it liked it.
    const EAT = 2.2;
    if (sc.t > 1.2 && sc.t - dt <= 1.2) {
      const n = this.feedTaste === 'favourite' ? 8 : this.feedTaste === 'likes' ? 3 : 0;
      for (let i = 0; i < n; i++) this.bits.push({ x: this.x + 60 + (Math.random() - 0.5) * 50, y: this.sy(this.y) - 110, vx: (Math.random() - 0.5) * 50, vy: -60 - Math.random() * 40, life: 1.3 + Math.random() * 0.5, txt: '♥', c: '#E2577A' });
    }
    if (Math.random() < dt * 9) this.bits.push({ x: this.x + 78 + Math.random() * 16, y: this.sy(this.y) - 30, vx: (Math.random() - 0.5) * 40, vy: -40 - Math.random() * 30, life: 0.6, c: Math.random() < 0.5 ? '#E2C46A' : '#E2793B' });
    if (sc.t > 0.8 && !sc.fired) { sc.fired = true; sc.done(); }
    if (sc.t > EAT) { this.scene = null; this.still = 0; }
    return true;
  }

  private step(dt: number): void {
    if (this.runScene(dt)) return;
    if (this.jump) {
      const j = this.jump;
      j.t += dt;
      this.x += Math.cos(this.heading) * this.speed * dt;
      this.y += Math.sin(this.heading) * this.speed * dt;
      if (j.t >= j.dur) {
        this.jump = null;
        for (let i = 0; i < 4; i++) this.dust.push({ x: this.x + (i - 1.5) * 18, y: this.y + 2, r: 7, life: 0.7 });
      }
      return;
    }
    const inp = this.input();
    const mag = Math.min(1, Math.hypot(inp.x, inp.y));
    // Pick the gait from how hard the stick is pushed.
    const want: Gait = mag < 0.12 ? 'stand' : mag < 0.5 ? 'walk' : mag < 0.85 ? 'trot' : 'canter';
    const vmax = want === 'stand' ? 0 : GAIT_SPEED[want];
    // Ease the speed (horses don't stop on a dime) and turn in natural arcs.
    const acc = vmax > this.speed ? 260 : 420;
    this.speed += Math.sign(vmax - this.speed) * Math.min(Math.abs(vmax - this.speed), acc * dt);
    if (mag >= 0.12) {
      const goal = Math.atan2(inp.y, inp.x);
      let d = goal - this.heading;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const rate = (this.speed < 40 ? 9 : 5.2 - this.speed / 120) * (this.scene?.stage === 'walk' ? 2.5 : 1);
      this.heading += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
      this.still = 0;
    } else this.still += dt;
    // Move, sliding along fences and around things instead of sticking.
    let vx = Math.cos(this.heading) * this.speed;
    let vy = Math.sin(this.heading) * this.speed;
    let nx = this.x + vx * dt;
    let ny = this.y + vy * dt;
    const pad = HORSE_R;
    // The step in the fence by the arch: come at it from below and it's a rail across the top, from the left and it's a side rail.
    if (this.grounds && this.x > ENTRY.top - pad && nx > ENTRY.top - pad && ny < ENTRY.y + pad * 0.6) { ny = ENTRY.y + pad * 0.6; vy = 0; }
    const right = this.rightEdge(ny);
    if (nx < FENCE.x0 + pad || nx > right - pad) { nx = Math.max(FENCE.x0 + pad, Math.min(right - pad, nx)); vx = 0; }
    if (ny < FENCE.y0 + pad * 0.6 || ny > FENCE.y1 - pad * 0.4) { ny = Math.max(FENCE.y0 + pad * 0.6, Math.min(FENCE.y1 - pad * 0.4, ny)); vy = 0; }
    // Barn footprint.
    if (nx > BARN.x0 - pad && nx < BARN.x1 + pad && ny < BARN.y1 + pad * 0.5) { ny = BARN.y1 + pad * 0.5; vy = Math.max(0, vy); }
    if (this.speed >= JUMP_SPEED && mag >= 0.12 && this.inJumpable(nx, ny) && this.tryJump()) return;
    for (const o of [...OBSTACLES, ...BALES.map((b) => ({ ...b, r: BALE_R }))]) {
      const dx = nx - o.x; const dy = ny - o.y; const d = Math.hypot(dx, dy); const min = o.r + pad;
      if (d < min && d > 0.01) { nx = o.x + (dx / d) * min; ny = o.y + (dy / d) * min; }
    }
    // The pond: at a canter you leap it (above); slower, you wade right in and splash through.
    const wasWading = this.wading;
    this.wading = this.inPond(nx, ny);
    if (this.wading) {
      if (!wasWading) { // plunge: slow right down with a big splash
        this.speed = Math.min(this.speed, WADE_SPEED + 20);
        this.splashAt(nx, ny, 14, 1);
        splash(true);
      }
      this.speed = Math.min(this.speed, WADE_SPEED + (this.speed > WADE_SPEED ? -60 * dt : 0));
      const k = WADE_SPEED / Math.max(WADE_SPEED, Math.hypot(vx, vy));
      nx = this.x + (nx - this.x) * k; ny = this.y + (ny - this.y) * k;
    } else if (wasWading) { this.wet = 2.5; this.splashAt(nx, ny, 6, 0.6); splash(false); }
    const moved = Math.hypot(nx - this.x, ny - this.y);
    if (this.speed > 1 && (vx !== 0 || vy !== 0) && moved < this.speed * dt * 0.35 && mag >= 0.12) {
      // Pressed into a rail: turn along it.
      this.heading = Math.abs(Math.cos(this.heading)) > Math.abs(Math.sin(this.heading)) ? Math.atan2(Math.sign(Math.sin(this.heading)) || 1, 0) : Math.atan2(0, Math.sign(Math.cos(this.heading)) || 1);
    }
    this.x = nx; this.y = ny;
    const actual = moved / Math.max(dt, 1e-4);
    const gait: Gait = actual < 12 ? 'stand' : actual < 130 ? 'walk' : actual < 240 ? 'trot' : 'canter';
    if (gait !== this.gait) { this.gait = gait; this.hooks.onGait?.(gait); }
    const prevBeat = Math.floor(this.phase * 2);
    this.phase = (this.phase + moved / STRIDE[gait === 'stand' ? 'walk' : gait]) % 1;
    if (gait !== 'stand' && Math.floor(this.phase * 2) !== prevBeat) {
      if (this.wading) { splash(false); this.splashAt(this.x, this.y, 5, 0.5); } else this.hooks.onHoof?.(gait);
    }
    // Dripping for a little while after climbing out.
    if (this.wet > 0) { this.wet -= dt; if (Math.random() < dt * 8) this.bits.push({ x: this.x + (Math.random() - 0.5) * 90, y: this.sy(this.y) - 30 - Math.random() * 40, vx: 0, vy: 10, life: 0.5, c: '#BFE3EE' }); }
    if (this.wading && this.still > 0.5 && Math.random() < dt * 0.8) this.splashAt(this.x, this.y, 2, 0.3); // idle ripples
    this.bumpSwing(vx, dt);
    // Which way the paper horse faces (screen space: depth is squashed).
    if (actual > 12) {
      const sx = vx || Math.cos(this.heading); const sy = (vy || Math.sin(this.heading)) * TILT;
      this.facing = Math.abs(sy) > Math.abs(sx) * 1.15 ? (sy > 0 ? 'front' : 'back') : sx > 0 ? 'right' : 'left';
    }
    if (gait === 'canter' && Math.random() < dt * 12) this.dust.push({ x: this.x - Math.cos(this.heading) * 50, y: this.y - Math.sin(this.heading) * 20, r: 8, life: 0.7 });
    // Pawing at the dirt now and then while idle.
    this.paw = Math.max(0, this.paw - dt);
    if (this.still > 2 && this.still < 3.5 && this.paw === 0 && Math.random() < dt * 0.6) { this.paw = 0.9; this.dust.push({ x: this.x + (this.facing === 'left' ? -40 : 40), y: this.y + 4, r: 6, life: 0.6 }); }
    // Stations.
    if (this.scene) return;
    this.stepPickups(dt);
    let near: Station | null = null;
    for (const s of this.stations) if (Math.hypot(this.x - s.x, (this.y - s.y) * 1.3) < 105) near = s;
    if (this.digSpot && Math.hypot(this.x - this.digSpot.x, (this.y - this.digSpot.y) * 1.3) < 80) near = this.digSpot;
    if (near !== this.near) { this.near = near; this.hooks.onNear(near); }
  }

  // ---------- drawing ----------
  private sy(y: number): number { return TOP + y * TILT; }

  private tick(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.tod += (this.todTarget - this.tod) * Math.min(1, dt * 0.6);
    { const near = Math.hypot(this.x - 330, (this.y - 230) * 1.2) < 300 ? 1 : 0; this.barnOpen += (near - this.barnOpen) * Math.min(1, dt * 2.2); }
    this.life.tod = this.tod;
    this.herd.update(dt, [this.camX, this.camX + this.canvas.clientWidth / this.k], !!this.scene || this.moment);
    const grazing = !this.jump && !this.scene && !this.wading && this.still > 3.5 && this.gait === 'stand' && this.facing !== 'back';
    const lv = this.life.update(dt, { x: this.x, y: this.y, speed: this.speed, heading: this.heading, facing: this.facing, moving: this.speed > 20 && !this.scene, grazing, lift: this.jump ? Math.sin(Math.PI * Math.min(1, this.jump.t / this.jump.dur)) * this.jump.h : 0, tilt: this.jump && (this.facing === 'left' || this.facing === 'right') ? (this.facing === 'right' ? -1 : 1) * Math.cos(Math.PI * this.jump.t / this.jump.dur) * 0.22 : 0, flip: this.facing === 'left' || (grazing && this.facing === 'front' && this.heading > Math.PI / 2) });
    if (lv.goTo && !this.scene) this.target = { x: lv.goTo.x, y: lv.goTo.y + 30 };
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = c.clientWidth;
    const ch = c.clientHeight;
    if (!cw || !ch) return;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    // About 500 world units across on a phone (the ranch is ~5 phone-widths), up to 1100 on a big screen.
    // Close in on the horse for the after-race moment.
    const zoomTo = this.scene?.kind === 'greet' || this.moment ? 0.66 : 1;
    this.zoom += (zoomTo - this.zoom) * Math.min(1, dt * 2.5);
    const viewW = Math.max(480, Math.min(1100, cw * 1.3)) * this.zoom;
    this.k = cw / viewW;
    const viewH = ch / this.k;
    const worldH = TOP + D * TILT + 40;
    // Roaming, only the near edge of the training grounds shows; heading out to a drill, the view follows.
    const out = this.scene?.kind === 'home' || (this.scene?.kind === 'gate' && this.scene.stage === 'exit');
    const right = !this.grounds ? W : out ? GROUNDS_X : glimpseX(viewW);
    const tx = Math.max(0, Math.min(right - viewW, this.x - viewW / 2));
    const ty = viewH >= worldH ? (worldH - viewH) / 2 : Math.max(0, Math.min(worldH - viewH, this.sy(this.y) - viewH * (this.scene?.kind === 'greet' || this.moment ? 0.42 : 0.55)));
    const ease = this.camInit ? Math.min(1, dt * 4) : 1;
    this.camInit = true;
    this.camX += (tx - this.camX) * ease;
    this.camY += (ty - this.camY) * ease;
    this.life.setView(this.camX, this.camX + viewW);
    const g = this.g;
    g.setTransform(dpr * this.k, 0, 0, dpr * this.k, -this.camX * dpr * this.k, -this.camY * dpr * this.k);
    this.drawWorld(g, now / 1000, dt, viewW, viewH);
    // Floating bits (Zzz, munched hay).
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (!b.txt && !b.c?.startsWith('#9C')) b.vy += 160 * dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const b of this.bits) {
      g.globalAlpha = Math.min(1, b.life * 1.5);
      if (b.txt) { g.fillStyle = b.c ?? PAPER; g.strokeStyle = INK; g.lineWidth = 3; g.font = `900 ${Math.round(22 + (1.6 - b.life) * 14)}px system-ui, sans-serif`; g.textAlign = 'center'; g.strokeText(b.txt, b.x, b.y); g.fillText(b.txt, b.x, b.y); }
      else { g.fillStyle = b.c!; g.fillRect(b.x - 3, b.y - 3, 6, 6); }
    }
    g.globalAlpha = 1;
    // Time-of-day light: a rosy sunrise, a golden evening.
    {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const morn = Math.max(0, (0.2 - this.tod) / 0.2);
      const eve = Math.max(0, (this.tod - 0.6) / 0.4);
      if (morn > 0) { g.fillStyle = `rgba(255,186,150,${morn * 0.1})`; g.fillRect(0, 0, cw, ch); }
      if (eve > 0) { g.fillStyle = `rgba(255,140,60,${eve * 0.15})`; g.fillRect(0, 0, cw, ch); g.fillStyle = `rgba(48,36,80,${Math.max(0, eve - 0.5) * 0.22})`; g.fillRect(0, 0, cw, ch); }
    }
    // Dusk dim for a nap, paper wipe for leaving.
    if (this.dim > 0 || this.fade > 0) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.dim > 0) { g.fillStyle = `rgba(34,48,77,${this.dim})`; g.fillRect(0, 0, cw, ch); }
      if (this.fade > 0) {
        g.fillStyle = '#E9DCC3'; g.fillRect(0, 0, cw * this.fade, ch);
        g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(cw * this.fade, 0); g.lineTo(cw * this.fade, ch); g.stroke();
      }
    }
  }

  private drawWorld(g: CanvasRenderingContext2D, t: number, dt: number, viewW: number, viewH: number): void {
    const x0 = this.camX - 40; const x1 = this.camX + viewW + 40;
    // Sky.
    const sky = g.createLinearGradient(0, this.camY - 50, 0, TOP + 40);
    const [skyTop, skyHz] = skyAt(this.tod);
    sky.addColorStop(0, skyTop); sky.addColorStop(1, skyHz);
    g.fillStyle = sky; g.fillRect(x0, this.camY - 60, x1 - x0, TOP + 100 - this.camY);
    // Paper sun: rises on the left, arcs over, sets warm on the right.
    {
      const sx = this.camX + viewW * (0.12 + 0.76 * this.tod);
      const syy = TOP - 95 - Math.sin(Math.PI * Math.min(1, this.tod * 0.9 + 0.08)) * 70;
      const warm = this.tod < 0.15 || this.tod > 0.7;
      g.fillStyle = warm ? 'rgba(255,200,120,.35)' : 'rgba(255,240,180,.35)';
      g.beginPath(); g.arc(sx, syy, 40, 0, Math.PI * 2); g.fill();
      g.fillStyle = warm ? '#FFB45A' : '#FFE27A'; g.strokeStyle = 'rgba(43,33,24,.35)'; g.lineWidth = 2;
      g.beginPath(); g.arc(sx, syy, 24, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    // Paper clouds drifting.
    for (const cl of this.clouds) {
      const cx = ((cl.x + t * 8 * cl.s) % (W + 300)) - 150;
      this.cloud(g, cx, cl.y, cl.s);
    }
    // Rolling hills in layers.
    this.hills(g, x0, x1, FAR_HILL, '#B9D3A4');
    this.herd.drawVisitors(g, t, x0, x1);
    this.hills(g, x0, x1, NEAR_HILL, '#9CC48C');
    // Distant tree line.
    for (let x = 30; x < (this.grounds ? GROUNDS_X : W); x += 140) if (x > x0 - 80 && x < x1 + 80 && (x / 140) % 3 !== 1) this.paperTree(g, x + ((x * 7) % 50), TOP - 6, 0.45, '#6FA46A');
    // Pasture.
    g.fillStyle = '#7FB069'; g.fillRect(x0, TOP - 8, x1 - x0, 4000);
    // Worn dirt path from the barn past the trough to the training gate.
    g.strokeStyle = '#D9C095'; g.lineWidth = 46; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(330, this.sy(170)); g.bezierCurveTo(500, this.sy(420), 1000, this.sy(430), 1290, this.sy(400));
    g.bezierCurveTo(1650, this.sy(370), 1900, this.sy(470), 2350, this.sy(470)); g.stroke();
    g.strokeStyle = 'rgba(43,33,24,.08)'; g.lineWidth = 2; g.setLineDash([8, 10]); g.stroke(); g.setLineDash([]);
    // Grass tufts and flowers.
    for (const tf of this.tufts) {
      if (tf.x < x0 || tf.x > x1) continue;
      const y = this.sy(tf.y);
      g.fillStyle = tf.c; g.beginPath(); g.moveTo(tf.x - 8 * tf.s, y); g.lineTo(tf.x - 3 * tf.s, y - 12 * tf.s); g.lineTo(tf.x, y - 3); g.lineTo(tf.x + 4 * tf.s, y - 14 * tf.s); g.lineTo(tf.x + 8 * tf.s, y); g.closePath(); g.fill();
    }
    for (const f of this.flowers) {
      if (f.x < x0 || f.x > x1) continue;
      const y = this.sy(f.y);
      g.fillStyle = f.c; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.beginPath(); g.arc(f.x + Math.cos(a) * 3.2, y + Math.sin(a) * 2.4, 2.4, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#E2A93B'; g.beginPath(); g.arc(f.x, y, 1.8, 0, Math.PI * 2); g.fill();
    }
    this.drawPond(g, t);
    // Shadows on the ground (tree shade, under the horse).
    drawArt(g, 'shade', 1300, this.sy(300) + 58, 380, 1, 0.34);
    this.herd.drawPaddock(g, t, x0, x1);
    if (this.grounds) drawGroundsFloor(g, (y) => this.sy(y), x1);
    // Back fence.
    this.fenceRun(g, FENCE.x0, this.rightEdge(0), FENCE.y0, x0, x1, null);
    // Side fences (the right one has the training gate).
    this.sideFence(g, FENCE.x0, FENCE.y0, FENCE.y1, [420, 540]);
    if (this.grounds) this.sideFence(g, ENTRY.top, FENCE.y0, ENTRY.y, null);
    else this.sideFence(g, FENCE.x1, FENCE.y0, FENCE.y1, [420, 540]);

    // Depth-sorted props and the horse.
    const items: { y: number; draw: () => void }[] = [
      { y: BARN.y1, draw: () => this.barn(g, t) },
      { y: HALL.y1, draw: () => this.trophyHall(g, t) },
      { y: 245, draw: () => this.trough(g, 700, 245) },
      ...BALES.map((b) => ({ y: b.y, draw: () => this.hay(g, b) })),
      ...this.decor(g, t),
      { y: 245, draw: () => this.bigTree(g, 1290, 245, t) },
      // With the Training Stadium, the fence crosses the end of the path and the arch stands in it.
      ...(this.grounds ? [{
        y: ENTRY.y - 1,
        draw: () => {
          this.fenceRun(g, ENTRY.top, ENTRY.arch - 110, ENTRY.y, x0, x1, null);
          this.fenceRun(g, ENTRY.arch + 110, ENTRY.low, ENTRY.y, x0, x1, null);
          this.sideFence(g, ENTRY.low, ENTRY.y, FENCE.y1, null);
        },
      }] : []),
      ...(this.grounds ? groundsItems(g, (y) => this.sy(y), x0, x1, ARCH_WORD) : this.gateTrees(g)),
      { y: 470, draw: () => this.gateSign(g, 110, 470, '← GROOMING', '#E2577A') },
      { y: 820, draw: () => this.paperTree(g, 430, this.sy(830), 1.9, '#5E9B5A') },
      { y: this.y, draw: () => this.drawHorse(g) },
      ...this.life.items(g, (y) => this.sy(y), this.y),
    ];
    items.sort((a, b) => a.y - b.y);
    this.drawDigSpot(g, t);
    for (const p of this.pickups) items.push({ y: p.y, draw: () => this.drawPickup(g, p, t) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    // Dust.
    for (const d of this.dust) { d.life -= dt; d.r += 18 * dt; }
    this.dust = this.dust.filter((d) => d.life > 0);
    for (const d of this.dust) { g.fillStyle = `rgba(169,143,110,${d.life})`; g.beginPath(); g.arc(d.x, this.sy(d.y) - 4, d.r, 0, Math.PI * 2); g.fill(); }
    this.life.drawFireflies(g, (y) => this.sy(y), t);
    this.drawBird(g, t, dt);
    // Front fence last (in front of everything).
    this.fenceRun(g, FENCE.x0, this.rightEdge(FENCE.y1), FENCE.y1, x0, x1, null);
    // Station marker: a bobbing paper arrow over the station you're next to.
    if (this.near) {
      const s = this.near;
      const top = s.id === 'barn' ? this.sy(60) - 150 : s.id === 'shade' ? this.sy(245) - 260 : s.id === 'train' ? (this.grounds ? this.sy(ENTRY.y) - 280 : this.sy(470) - 120) : s.id === 'trophy' ? this.sy(150) - 230 : s.id === 'groom' ? this.sy(480) - 140 : this.sy(245) - 70;
      const bob = Math.sin(t * 5) * 5;
      g.fillStyle = '#FFD23F'; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(s.x - 14, top + bob); g.lineTo(s.x + 14, top + bob); g.lineTo(s.x + 14, top + 14 + bob); g.lineTo(s.x + 24, top + 14 + bob); g.lineTo(s.x, top + 36 + bob); g.lineTo(s.x - 24, top + 14 + bob); g.lineTo(s.x - 14, top + 14 + bob); g.closePath(); g.fill(); g.stroke();
    }
    // Hungry this week: a bobbing hay bubble over the trough.
    if (this.hungry && !this.scene && !this.moment) {
      const s = STATIONS.find((q) => q.id === 'feed')!;
      const by = this.sy(245) - 110 + Math.sin(t * 3) * 5;
      g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(s.x, by, 26, 22, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(s.x - 6, by + 20); g.lineTo(s.x, by + 32); g.lineTo(s.x + 6, by + 20); g.closePath(); g.fill(); g.stroke();
      g.font = '22px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🌾', s.x, by + 1);
    }
    void viewH;
  }

  private drawHorse(g: CanvasRenderingContext2D): void {
    const x = this.x; const y = this.sy(this.y);
    const lift = this.jump ? Math.sin(Math.PI * Math.min(1, this.jump.t / this.jump.dur)) * this.jump.h : 0;
    const sc = this.scene;
    const lying = sc?.kind === 'rest' && sc.stage === 'act' && sc.t > 0.35 && sc.t < 3.0;
    const eating = sc?.kind === 'feed' && sc.stage === 'act' && (sc.t < 1.25 || this.feedTaste !== 'favourite');
    const grazing = eating || (!this.jump && !sc && !this.wading && this.still > 3.5 && this.gait === 'stand' && this.facing !== 'back');
    const shrink = 1 - lift / 160;
    const sink = this.wading && !this.jump ? 16 : 0; // legs under the water line
    if (!sink) { g.fillStyle = 'rgba(43,33,24,.22)'; g.beginPath(); g.ellipse(x, y, (this.facing === 'left' || this.facing === 'right' || grazing ? 74 : 40) * shrink, 12 * shrink, 0, 0, Math.PI * 2); g.fill(); }
    let img: CanvasImageSource | null | undefined;
    let w: number; let h: number; let ax: number; let ay: number;
    const pose = this.jump ? 0.3 : this.gait === 'stand' ? 0 : this.phase; // legs tucked mid-leap
    if (this.facing === 'front' && !grazing) { img = this.front[Math.floor(pose * FB_FRAMES) % FB_FRAMES]; w = 200 * K; h = 270 * K; ax = 0.5; ay = 258 / 270; }
    else if (this.facing === 'back') { img = this.back[Math.floor(pose * FB_FRAMES) % FB_FRAMES]; w = 200 * K; h = 270 * K; ax = 0.5; ay = 258 / 270; }
    else {
      const cycle = this.jump || this.gait === 'canter' ? this.run : this.side;
      img = lying ? this.lieImg : grazing ? this.graze : this.gait === 'stand' && !this.jump ? this.stand : cycle[Math.floor(pose * SIDE_FRAMES) % SIDE_FRAMES];
      w = SIDE_W; h = 290 * K; ax = 150 / 320; ay = 266 / 290;
    }
    let hop = 0;
    let shiver = 0;
    if (sc?.kind === 'refuse') {
      // Head shake, then a sulky turn away from the trough.
      const frames = this.moodFrames.get('frustrated');
      if (sc.t < 1.1 && frames?.length) img = frames[Math.floor(sc.t / 1.1 * 8) % 8];
      else { img = this.back[0]; w = 200 * K; h = 270 * K; ax = 0.5; ay = 258 / 270; }
    }
    if (sc?.kind === 'feed' && sc.stage === 'act' && sc.t >= 1.25 && this.feedTaste === 'favourite') {
      const frames = this.moodFrames.get('proud');
      if (frames?.length) img = frames[Math.floor(sc.t / 1.3 * 8) % 8];
    }
    if (sc?.kind === 'quirk' || sc?.kind === 'dig') {
      const q = sc.kind === 'dig' ? 'dig' : this.quirk;
      const mode = q === 'dig' ? 'frustrated' : q === 'shiver' ? 'rattled' : q === 'prance' ? 'proud' : q;
      if (q === 'lie') img = sc.t > 0.3 && sc.t < 2.5 ? this.lieImg : this.stand;
      else if (sc.stage !== 'walk') {
        const frames = this.moodFrames.get(mode);
        if (frames?.length) img = frames[Math.floor((sc.t / (q === 'shiver' ? 0.5 : 1.1)) * 8) % 8];
        else img = this.stand;
      }
      if (sc.stage !== 'walk') { w = SIDE_W; h = 290 * K; ax = 150 / 320; ay = 266 / 290; }
      if (q === 'shiver') shiver = Math.sin(performance.now() / 22) * 1.8;
    }
    if (this.hopT > 0 && !sc) hop = Math.sin((1 - this.hopT / 0.45) * Math.PI) * 22;
    if (sc?.kind === 'greet') {
      const r = this.react;
      const mode: string = r ? r.anim : this.mood === 'coasted' ? 'graze' : this.mood;
      const frames = this.moodFrames.get(mode);
      const fr = Math.floor((sc.t / (mode === 'rattled' ? 0.5 : mode === 'kick' || mode === 'rear' ? 1.1 : 1.3)) * 8) % 8;
      if (mode === 'graze') img = this.graze;
      else if (mode === 'stand') img = this.stand;
      else if (mode === 'back') { img = this.back[0]; w = 200 * K; h = 270 * K; ax = 0.5; ay = 258 / 270; }
      else if (frames && frames.length) img = frames[fr];
      if (r?.hop) hop = Math.abs(Math.sin(sc.t * Math.PI * 1.6)) * 26 * (sc.t < 1.9 ? 1 : 0);
      if (!r && this.mood === 'rattled') shiver = Math.sin(performance.now() / 22) * 1.6;
    }
    if (!img) return;
    const jig = shiver || (this.paw > 0 ? Math.sin(this.paw * 30) * 1.5 : eating ? Math.sin(performance.now() / 70) * 1.2 : 0);
    g.save();
    if (sink) { g.beginPath(); g.rect(x - 200, y - 400, 400, 400 - 2); g.clip(); } // hide what's under the surface
    g.translate(x + jig, y - lift - hop + sink);
    if (this.jump && (this.facing === 'left' || this.facing === 'right')) g.rotate((this.facing === 'right' ? -1 : 1) * Math.cos(Math.PI * this.jump.t / this.jump.dur) * 0.22);
    if (this.facing === 'left' || (grazing && this.facing === 'front' && this.heading > Math.PI / 2)) g.scale(-1, 1);
    g.drawImage(img, -w * ax, -h * ay, w, h);
    g.restore();
    if (sink) {
      // Rings of ripples where the legs meet the water.
      const tt = performance.now() / 1000;
      const half = this.facing === 'left' || this.facing === 'right' ? 62 : 30;
      g.strokeStyle = 'rgba(255,251,242,.85)'; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(x, y - 1, half + Math.sin(tt * 4) * 4, 7, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,251,242,.45)'; g.lineWidth = 2;
      const r = (tt * 40) % 40;
      g.beginPath(); g.ellipse(x, y, half + 10 + r, 9 + r * 0.25, 0, 0, Math.PI * 2); g.stroke();
    }
    // A paper thought bubble shows how it feels (and then how it took your greeting).
    const feedEmote = sc?.kind === 'quirk' ? QUIRK_EMOTE[this.quirk] : sc?.kind === 'dig' && sc.stage !== 'walk' ? '❓' : sc?.kind === 'refuse' ? '✖' : sc?.kind === 'feed' && sc.stage === 'act' && sc.t > 1.2
      ? ({ favourite: '♥', likes: '♥', neutral: '😋', dislikes: '…', hates: '✖' } as const)[this.feedTaste] : sc?.kind === 'trough' ? '?' : '';
    if (sc?.kind === 'greet' || feedEmote) {
      const emote = feedEmote || (this.react ? this.react.emote : MOOD_EMOTE[this.mood]);
      const bx = x + 96; const by = y - h * 0.95 - hop + Math.sin(performance.now() / 300) * 3;
      g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(bx, by, 30, 24, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(bx - 26, by + 26, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(bx - 36, by + 38, 3.5, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = emote === '♥' ? '#E2577A' : INK; g.font = '900 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(emote, bx, by + 1);
    }
  }

  // ---------- paper props ----------
  private cloud(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    g.fillStyle = PAPER; g.strokeStyle = 'rgba(43,33,24,.25)'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, 22 * s, Math.PI * 0.5, Math.PI * 1.5); g.arc(x + 26 * s, y - 14 * s, 26 * s, Math.PI, Math.PI * 2); g.arc(x + 56 * s, y, 20 * s, Math.PI * 1.5, Math.PI * 0.5); g.closePath(); g.fill(); g.stroke();
  }

  private hills(g: CanvasRenderingContext2D, x0: number, x1: number, hill: typeof FAR_HILL | typeof NEAR_HILL, col: string): void {
    const [base, amp, f, ph] = hill;
    g.fillStyle = col; g.strokeStyle = 'rgba(43,33,24,.2)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x0, base + amp);
    for (let x = x0; x <= x1; x += 20) g.lineTo(x, hillY(x, base, amp, f, ph));
    g.lineTo(x1, base + amp + 60); g.lineTo(x0, base + amp + 60); g.closePath(); g.fill(); g.stroke();
  }

  private paperTree(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string): void {
    g.fillStyle = 'rgba(43,33,24,.18)'; g.beginPath(); g.ellipse(x + 8 * s, y, 36 * s, 9 * s, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8A5A36'; g.strokeStyle = INK; g.lineWidth = 2;
    g.fillRect(x - 6 * s, y - 50 * s, 12 * s, 50 * s); g.strokeRect(x - 6 * s, y - 50 * s, 12 * s, 50 * s);
    g.fillStyle = col;
    for (const [dx, dy, r] of [[0, -96, 34], [-24, -70, 28], [24, -70, 28], [0, -64, 26]] as const) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); g.stroke(); }
    g.fillStyle = 'rgba(255,251,242,.18)'; g.beginPath(); g.arc(x - 10 * s, y - 106 * s, 12 * s, 0, Math.PI * 2); g.fill();
  }

  private treeSway(t: number): number { return Math.sin(t * 0.8) * 4 + Math.sin(t * 1.9 + 1) * 1.5 + Math.sin(t * 40) * this.treeShake * 5; }

  /** Where Professor Hoot can sit: the tree's left branch, the trough's far end, or the barn's loft window. */
  private owlPerches(): Perch[] {
    const sway = this.treeSway(performance.now() / 1000);
    const near = (x: number, y: number, r: number) => Math.hypot(this.x - x, (this.y - y) * 1.3) < r;
    return [
      { x: 1290 + OWL_BRANCH.x + sway * Math.pow(OWL_BRANCH.up, 1.6), y: 246, z: 375 * OWL_BRANCH.up - 12 },
      { x: 752, y: 246, z: 36, busy: near(700, 260, 170) || !!this.scene },
      { x: (BARN.x0 + BARN.x1) / 2, y: BARN.y1 + 1, z: 176 },
    ];
  }

  private bigTree(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    const sy = this.sy(y) + 12;
    g.fillStyle = 'rgba(43,33,24,.18)'; g.beginPath(); g.ellipse(x, sy - 6, 100, 16, 0, 0, Math.PI * 2); g.fill();
    const sway = this.treeSway(t);
    const { h } = drawSway(g, 'tree', x, sy, 330, sway);
    // The rope swing hangs from the right branch (cut from the tree art so it can swing).
    const k = 330 / 669;
    const px = x - 165 + 483.5 * k + sway * Math.pow(1 - 440 / 760, 1.6);
    const py = sy - h + 440 * (h / 760);
    const a = this.swingA;
    const L = SWING.len;
    const seatX = px + Math.sin(a) * L; const seatY = py + Math.cos(a) * L;
    const cs = Math.cos(a); const sn = Math.sin(a);
    const half = 36.5 * k;
    g.lineCap = 'round';
    for (const d of [-half, half]) {
      g.strokeStyle = '#5A3F28'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(px + d, py - 2); g.lineTo(seatX + d * cs, seatY - d * sn); g.stroke();
      g.strokeStyle = '#D8B27A'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(px + d, py - 2); g.lineTo(seatX + d * cs, seatY - d * sn); g.stroke();
    }
    const seat = ranchImg('swing_seat');
    if (ready(seat)) { g.save(); g.translate(seatX, seatY); g.rotate(-a); g.drawImage(seat, -58 * k, -2, 116 * k, 52 * k); g.restore(); }
    // A few leaves drifting down from the canopy.
    const leaves: RanchArt[] = ['leaf_a', 'leaf_b', 'leaf_c'];
    for (let i = 0; i < 3; i++) {
      const ph = ((t * 0.09 + i / 3) % 1);
      const lx = x - 90 + i * 90 + Math.sin(t * 1.3 + i * 2) * 28 + ph * 30;
      const ly = sy - h * 0.62 + ph * h * 0.6;
      g.save(); g.translate(lx, ly); g.rotate(Math.sin(t * 2 + i) * 0.8); g.globalAlpha = Math.min(1, ph * 8) * (1 - ph * 0.6);
      const im = ranchImg(leaves[i]); if (ready(im)) g.drawImage(im, -9, -9, 18, 18 * im.naturalHeight / im.naturalWidth);
      g.restore();
    }
  }

  /** Sliding doors open as the horse comes near the barn. */
  private barn(g: CanvasRenderingContext2D, t: number): void {
    const mid = (BARN.x0 + BARN.x1) / 2; const base = this.sy(BARN.y1) + 8; const W = 280;
    g.fillStyle = 'rgba(43,33,24,.18)'; g.beginPath(); g.ellipse(mid + 14, base - 2, W * 0.55, 14, 0, 0, Math.PI * 2); g.fill();
    const { h } = drawArt(g, 'barn_open', mid, base, W);
    const left = mid - W / 2;
    // Doors slide along the front wall.
    const dl = left + W * 0.235; const dw = W * 0.2535; const dy = base - h * (1 - 0.624); const dh = h * 0.363;
    const p = this.barnOpen; const slide = dw * 0.96 * p;
    const door = ranchImg('door');
    if (ready(door)) { g.drawImage(door, dl - slide, dy, dw, dh); g.drawImage(door, dl + dw + slide, dy, dw, dh); }
    // Lantern by the door, glowing at dusk.
    const lx = left + W * 0.82; const ly = base - h * 0.5;
    if (this.tod > 0.7) { const a = (this.tod - 0.7) * 1.6; const gr = g.createRadialGradient(lx, ly, 2, lx, ly, 60); gr.addColorStop(0, `rgba(255,214,90,${a})`); gr.addColorStop(1, 'rgba(255,214,90,0)'); g.fillStyle = gr; g.beginPath(); g.arc(lx, ly, 60, 0, Math.PI * 2); g.fill(); }
    drawArt(g, 'lantern', lx, ly + 22, 24);
    // Hanging sign, swinging a touch.
    g.save(); g.translate(left + W + 6, base - h * 0.62); g.rotate(Math.sin(t * 1.1) * 0.04);
    drawArt(g, 'sign', 40, 74, 84); g.restore();
    // Weathervane turning on the roof.
    g.save(); g.translate(mid, base - h + 6); g.scale(Math.cos(t * 0.5), 1); drawArt(g, 'vane', 0, 0, 46); g.restore();
  }

  private trough(g: CanvasRenderingContext2D, x: number, y: number): void {
    const sy = this.sy(y);
    g.fillStyle = 'rgba(43,33,24,.2)'; g.beginPath(); g.ellipse(x + 6, sy + 2, 88, 13, 0, 0, Math.PI * 2); g.fill();
    drawArt(g, 'trough', x, sy + 4, 170);
  }

  private hay(g: CanvasRenderingContext2D, b: { x: number; y: number; art: RanchArt; w: number }): void {
    const sy = this.sy(b.y);
    g.fillStyle = 'rgba(43,33,24,.2)'; g.beginPath(); g.ellipse(b.x + 4, sy + 2, b.w * 0.5, 10, 0, 0, Math.PI * 2); g.fill();
    drawArt(g, b.art, b.x, sy + 6, b.w);
  }

  /** Loose scenery that dresses the ranch (depth-sorted with everything else). */
  private decor(g: CanvasRenderingContext2D, t: number): { y: number; draw: () => void }[] {
    const prop = (art: RanchArt, x: number, y: number, w: number, shadow = true) => ({ y, draw: () => {
      const sy = this.sy(y);
      if (shadow) { g.fillStyle = 'rgba(43,33,24,.18)'; g.beginPath(); g.ellipse(x + 3, sy + 1, w * 0.45, Math.max(5, w * 0.07), 0, 0, Math.PI * 2); g.fill(); }
      drawArt(g, art, x, sy + 4, w);
    } });
    const reeds = (art: RanchArt, x: number, y: number, w: number, ph: number) => ({ y, draw: () => drawSway(g, art, x, this.sy(y) + 4, w, Math.sin(t * 1.4 + ph) * 3.5, 1.2) });
    return [
      prop('rack', 1580, 170, 160),
      prop('barrow', 470, 292, 118),
      prop('sacks', 600, 150, 64),
      prop('bucket_w', 262, 214, 34, false),
      prop('hay_pile', 800, 372, 76),
      prop('bucket', 780, 262, 34, false),
      prop('hay_pile', 1840, 232, 76),
      prop('bale_broken', 1240, 700, 118),
      prop('stump', 790, 770, 70),
      prop('rock', 1470, 335, 52),
      prop('flowers', 1340, 330, 26, false),
      prop('flowers', 1215, 262, 24, false),
      reeds('reeds_a', POND.x + POND.rx + 28, POND.y - 24, 76, 0),
      reeds('reeds_b', POND.x + POND.rx + 2, POND.y + 52, 50, 1.7),
      reeds('reeds_c', POND.x - POND.rx - 14, POND.y - 66, 42, 3.1),
      prop('rocks', POND.x - POND.rx - 30, POND.y + 78, 86, false),
    ];
  }

  private drawPond(g: CanvasRenderingContext2D, t: number): void {
    const cx = POND.x; const cy = this.sy(POND.y);
    const W = 420; const base = drawArt(g, 'pond', cx, cy + 108, W, 0.74);
    void base;
    // Twinkling sparkles on the water.
    for (let i = 0; i < 5; i++) {
      const a = (t * 0.55 + i * 0.37) % 1; const k = Math.sin(a * Math.PI);
      const px = cx - 90 + ((i * 53) % 180) + Math.sin(i * 7) * 10; const py = cy - 18 + ((i * 29) % 56) - 28;
      g.globalAlpha = k * 0.9; drawArt(g, 'sparkle', px, py + 7, 14 + k * 6); g.globalAlpha = 1;
    }
    // Slow ripples spreading and fading.
    for (let i = 0; i < 2; i++) {
      const a = ((t * 0.22 + i * 0.5) % 1); const w = 70 + a * 90;
      const rx = cx + (i ? 40 : -50); const ry = cy + (i ? 14 : -10);
      drawArt(g, i ? 'ripple_b' : 'ripple_a', rx, ry + w * 0.2, w, 0.7, (1 - a) * 0.8);
    }
    // A flowering pad that bobs, with the frog hopping onto it now and then.
    const bob = Math.sin(t * 1.6) * 1.5;
    drawArt(g, 'pad_flower', cx - 26, cy - 22 + bob, 40);
    const hop = (t % 7) / 7; const jumping = hop > 0.9;
    const jh = jumping ? Math.sin((hop - 0.9) * 10 * Math.PI) * 14 : 0;
    drawArt(g, 'frog', cx + 56, cy + 14 + bob - jh, 24);
    // The little dock.
    drawArt(g, 'dock', cx - POND.rx - 70, cy + 30, 190, 0.9);
  }

  /** The plain signpost and the trees by the training gate (the Training Stadium's arch takes their place). */
  private gateTrees(g: CanvasRenderingContext2D): { y: number; draw: () => void }[] {
    return [
      { y: 470, draw: () => this.gateSign(g, 2290, 470) },
      { y: 760, draw: () => this.paperTree(g, 2210, this.sy(760), 1.7, '#4F8A5B') },
      { y: 290, draw: () => this.paperTree(g, 2235, this.sy(290), 1.5, '#5E9B5A') },
    ];
  }

  private gateSign(g: CanvasRenderingContext2D, x: number, y: number, text = 'TRAINING →', fill = PAPER): void {
    const sy = this.sy(y);
    const left = text.startsWith('←');
    g.strokeStyle = INK; g.lineWidth = 2.5;
    g.fillStyle = '#8A5A36'; g.fillRect(x - 4, sy - 90, 8, 90); g.strokeRect(x - 4, sy - 90, 8, 90);
    g.fillStyle = fill; g.beginPath();
    if (left) { g.moveTo(x + 66, sy - 112); g.lineTo(x - 50, sy - 112); g.lineTo(x - 68, sy - 96); g.lineTo(x - 50, sy - 80); g.lineTo(x + 66, sy - 80); }
    else { g.moveTo(x - 66, sy - 112); g.lineTo(x + 50, sy - 112); g.lineTo(x + 68, sy - 96); g.lineTo(x + 50, sy - 80); g.lineTo(x - 66, sy - 80); }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = fill === PAPER ? INK : '#FFFBF2'; g.font = '900 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, sy - 96);
  }

  /** A post-and-rail fence along a row of depth y. */
  /** Felt post-and-rail fence (post and rail cut-outs, a few ivy bays). Posts every 100. */
  private fenceRun(g: CanvasRenderingContext2D, a: number, b: number, y: number, x0: number, x1: number, gap: [number, number] | null): void {
    const sy = this.sy(y);
    const l = Math.max(a, x0); const r = Math.min(b, x1);
    const rail = ranchImg('f_rail');
    if (ready(rail) && r > l) for (const h of [36, 18]) g.drawImage(rail, l, sy - h - 6, r - l, 9);
    const first = Math.ceil((l - 60 - a) / 100);
    for (let i = Math.max(0, first); a + i * 100 <= r + 60 && a + i * 100 <= b; i++) {
      const x = a + i * 100;
      if (gap && x > gap[0] && x < gap[1]) continue;
      if (this.ivyBay(i, y)) drawArt(g, 'f_ivy', x + 50, sy + 3, 100);
      drawArt(g, 'f_post', x, sy + 3, 13, 1);
    }
  }

  private ivyBay(i: number, y: number): boolean { return y < 300 && i % 7 === 3; }

  private sideFence(g: CanvasRenderingContext2D, x: number, y0: number, y1: number, gap: [number, number] | null): void {
    const rail = ranchImg('f_rail');
    const rails = (ya: number, yb: number) => {
      if (!ready(rail)) return;
      for (const h of [36, 18]) { const top = this.sy(ya) - h; const len = this.sy(yb) - this.sy(ya); g.save(); g.translate(x + 4.5, top); g.rotate(Math.PI / 2); g.drawImage(rail, 0, 0, len, 9); g.restore(); }
    };
    if (gap) { rails(y0, gap[0]); rails(gap[1], y1); } else rails(y0, y1);
    const step = (y1 - y0) / Math.round((y1 - y0) / 100);
    for (let y = y0; y <= y1 + 1; y += step) { if (gap && y > gap[0] - 30 && y < gap[1] + 30) continue; drawArt(g, 'f_post', x, this.sy(y) + 3, 13); }
    if (gap) {
      // The training gate stands open: a chunky post at each end with its leaf swung back.
      drawArt(g, 'f_gate_a', x + 14, this.sy(gap[0]) + 4, 46);
      drawArt(g, 'f_gate_b', x - 14, this.sy(gap[1]) + 4, 46);
    }
  }
}
