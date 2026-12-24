// Ranch life: wild critters (butterflies, rabbits, songbirds) and your unlocked barn
// friends roaming the pasture. Wild ones scatter when your horse comes close; friends
// trot along behind for a bit. Tap a creature and your horse heads over and, more often
// than not, gets to play: a butterfly lands on its nose, a rabbit races alongside,
// Biscuit hops up for a ride, the Puddle Twins fall in line…
import { FRIENDS, type FriendId } from './critters';
import { artUrl, ART_K, type ArtName } from './friendArt';
import { critterSound } from './sfx';

const INK = '#2B2118';
const PAPER = '#FFFBF2';

type Wild = 'butterfly' | 'rabbit' | 'bird';
export type CritterKind = Wild | Exclude<FriendId, 'spider'>;
type Play = 'nose' | 'back' | 'race' | 'line' | 'circle';
type State = 'idle' | 'wander' | 'flee' | 'follow' | 'play' | 'gone';

const PLAY: Record<CritterKind, Play> = { butterfly: 'nose', bird: 'back', rabbit: 'race', cat: 'back', hen: 'back', goat: 'race', ducks: 'line', owl: 'circle', chick: 'back' };
const WILD: Wild[] = ['butterfly', 'rabbit', 'bird'];
const FRIEND_HOME: Record<Exclude<FriendId, 'spider'>, { x: number; y: number }> = {
  cat: { x: 560, y: 200 }, hen: { x: 820, y: 320 }, goat: { x: 1060, y: 230 }, ducks: { x: 1600, y: 730 }, owl: { x: 1290, y: 246 }, chick: { x: 770, y: 345 },
};
// Size each friend's SVG is drawn at on the ranch (world-screen units, width).
const FRIEND_W: Record<Exclude<FriendId, 'spider'>, number> = { cat: 40, hen: 38, goat: 54, ducks: 52, owl: 36, chick: 22 };
// Which art poses each friend uses on the ranch (preloaded when they move in).
const POSES: Record<Exclude<FriendId, 'spider'>, ArtName[]> = {
  cat: ['cat', 'cat_loaf'], hen: ['hen', 'hen_peck', 'hen_nest'], goat: ['goat'], ducks: ['ducks', 'ducks_stack'], owl: ['owl_perch', 'owl_fly'], chick: ['chick', 'chick_round', 'chick_sleep'],
};
const KEY_OF: Record<Exclude<FriendId, 'spider'>, keyof typeof ART_K> = { cat: 'cat', hen: 'hen', goat: 'goat', ducks: 'ducks', owl: 'owl', chick: 'chick' };
// One id per felt butterfly (bf0..bf5 in the art).
const BUTTERFLY_COLORS = ['0', '1', '2', '3', '4', '5'];
const BIRD_COLORS = ['#2F5D9E', '#C8452D', '#8C6A3E', '#E2A93B'];

export interface HorseView {
  x: number; y: number; speed: number; heading: number;
  facing: 'right' | 'left' | 'front' | 'back';
  moving: boolean;
  grazing: boolean; // head down (side sprite, even when facing front)
  flip: boolean; // side sprite drawn facing left
  lift: number; // jump height (screen px) the horse is drawn above the ground
  tilt: number; // the horse's jump rotation about its feet (radians, canvas direction)
}

interface Critter {
  kind: CritterKind;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  home: { x: number; y: number };
  state: State;
  t: number; // time left in the current state
  dir: 1 | -1;
  phase: number;
  color: string;
  cool: number; // seconds before it will follow / react again
  slot: number; // for the duck line / circling angle
  stay: number; // wild visitors: seconds until they head off
  pose: ArtName | null; // a temporary pose override (e.g. the twins stacking up)
  poseT: number;
  gx: number; gy: number; // where it's heading this frame
  wade: boolean; // splashing through the pond right now
  stride: number; // distance since the last splashy step
  drip: number; // seconds of dripping after climbing out
  cross: Cross | null; // leaping / fluttering over the pond
  perch: number; // the owl: which perch it's on (or flying to)
  glide: { x: number; y: number; z: number; t: number; dur: number } | null; // the owl: on the wing, and where from
}

/** Somewhere the owl can sit: `y` is the depth row, `z` the height above it. `busy`: your horse is in the way. */
export interface Perch { x: number; y: number; z: number; busy?: boolean }

/** A trip over the pond: the rabbit takes one big leap, birds jump and then flutter. */
interface Cross { x0: number; y0: number; x1: number; y1: number; z0: number; t: number; dur: number; h: number; flutter: boolean }

/** The water itself (an ellipse in world units). */
export interface Water { x: number; y: number; rx: number; ry: number }
/** Throw up droplets at a spot (n drops, 0..1 power, how wide); `sound`: a plunge, a step, or silent. */
export type SplashFn = (x: number, y: number, n: number, power: number, spread: number, sound: 'big' | 'step' | null) => void;

// These run straight through the water: how deep they sit, how wide they splash, and their stride.
const WADERS: Partial<Record<CritterKind, { sink: number; w: number; stride: number }>> = {
  goat: { sink: 13, w: 46, stride: 34 }, cat: { sink: 10, w: 36, stride: 28 }, ducks: { sink: 9, w: 46, stride: 26 },
};
// These keep their feet dry and go over the top.
const HOPPERS: CritterKind[] = ['rabbit', 'hen', 'chick', 'bird'];
const BANK = 14; // take-off and landing distance from the water's edge
// Where the wing sits in the hen and chick art (fractions of the sprite), so it can flap.
const WING: Partial<Record<CritterKind, { cx: number; cy: number; rx: number; ry: number; px: number; py: number }>> = {
  hen: { cx: 0.38, cy: 0.565, rx: 0.235, ry: 0.15, px: 0.555, py: 0.49 },
  chick: { cx: 0.335, cy: 0.52, rx: 0.205, ry: 0.17, px: 0.5, py: 0.45 },
};

const BOUNDS = { x0: 90, x1: 2310, y0: 95, y1: 850 };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clampX = (x: number) => Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, x));
const clampY = (y: number) => Math.max(BOUNDS.y0, Math.min(BOUNDS.y1, y));
const isWild = (k: CritterKind): k is Wild => (WILD as string[]).includes(k);

export class RanchLife {
  private list: Critter[] = [];
  private imgs = new Map<string, HTMLImageElement>();
  /** Clementine is sitting on an egg (she stays on her nest; the egg sits beside her). */
  private egg = false;
  private engaged: Critter | null = null;
  private engageT = 0;
  private fireflies = Array.from({ length: 22 }, () => ({ x: rnd(1150, 1850), y: rnd(250, 800), z: rnd(20, 90), p: Math.random() * 6 }));
  /** Time of day 0 (sunrise) .. 1 (golden evening); the owl comes out late. */
  tod = 0;
  /** Seconds until the next wild visit (the first one comes along fairly soon). */
  private nextVisit = rnd(8, 15);
  private view = { x0: 0, x1: 1000 };

  constructor(
    private toast: (text: string) => void,
    private horseName: () => string,
    private water: Water,
    private onSplash: SplashFn,
    private perches: () => Perch[],
  ) {
  }

  /** Tell the critters what part of the pasture is on screen (visitors arrive in view). */
  setView(x0: number, x1: number): void { this.view = { x0, x1 }; }

  /** A pleasant visit now and then: a few butterflies, a pair of songbirds, or a rabbit. */
  /** A pleasant visit now and then (or right now, as a surprise). */
  visit(): void {
    const roll = Math.random();
    const kind: Wild = roll < 0.4 ? 'butterfly' : roll < 0.75 ? 'bird' : 'rabbit';
    const n = kind === 'butterfly' ? 2 + Math.floor(Math.random() * 2) : kind === 'bird' ? 2 : 1;
    const span = this.view.x1 - this.view.x0;
    const cx = clampX(this.view.x0 + span * rnd(0.2, 0.8));
    const cy = rnd(260, 800);
    if (kind === 'rabbit') for (const p of ['rabbit_sit', 'rabbit_nibble', 'rabbit_crouch', 'rabbit_sleep'] as ArtName[]) this.art(p);
    for (let i = 0; i < n; i++) {
      this.add(kind, { x: cx + rnd(-90, 90), y: clampY(cy + rnd(-60, 60)) });
      if (kind === 'butterfly') { const bc = this.list[this.list.length - 1].color; this.art(`bf${bc}_open` as ArtName); this.art(`bf${bc}_shut` as ArtName); }
      const c = this.list[this.list.length - 1];
      c.stay = rnd(35, 70);
      if (kind === 'bird') c.z = rnd(220, 320); // flutter down from the sky
      if (kind === 'butterfly') c.z = rnd(110, 160);
      if (kind === 'rabbit') { // hop in from the nearer screen edge
        const fromLeft = cx - this.view.x0 < this.view.x1 - cx;
        c.vx = c.x; c.vy = c.y;
        c.x = fromLeft ? this.view.x0 - 60 : this.view.x1 + 60; c.state = 'wander'; c.t = 4;
      }
    }
    if (kind !== 'rabbit') critterSound(kind);
  }

  /** Wild visitors still out on the pasture. */
  get visitors(): number { return this.list.filter((c) => isWild(c.kind)).length; }

  /** Which barn friends are unlocked (the spider stays home in her web). */
  setFriends(ids: FriendId[]): void {
    const want = ids.filter((f): f is Exclude<FriendId, 'spider'> => f !== 'spider');
    this.list = this.list.filter((c) => isWild(c.kind) || want.includes(c.kind as Exclude<FriendId, 'spider'>));
    for (const f of want) {
      if (this.list.some((c) => c.kind === f)) continue;
      this.add(f, FRIEND_HOME[f]);
      for (const n of POSES[f]) this.art(n);
    }
  }

  /** A pose's image, loaded once. */
  private art(n: ArtName): HTMLImageElement {
    let img = this.imgs.get(n);
    if (!img) { img = new Image(); img.src = artUrl(n); this.imgs.set(n, img); }
    return img;
  }

  /** Is Clementine's egg out on the ranch? */
  setEgg(on: boolean): void { this.egg = on; if (on) { this.art('egg'); this.art('hen_nest'); } }

  private add(kind: CritterKind, at: { x: number; y: number }): void {
    this.list.push({
      kind, x: at.x + rnd(-40, 40), y: at.y + rnd(-30, 30), z: kind === 'butterfly' ? rnd(20, 50) : 0,
      vx: 0, vy: 0, vz: 0, home: { ...at }, state: 'idle', t: rnd(0.5, 3), dir: Math.random() < 0.5 ? 1 : -1,
      phase: Math.random() * 10, color: kind === 'butterfly' ? BUTTERFLY_COLORS[Math.floor(Math.random() * BUTTERFLY_COLORS.length)] : BIRD_COLORS[Math.floor(Math.random() * 4)],
      cool: 0, slot: this.list.filter((c) => c.kind === kind).length, stay: Infinity, pose: null, poseT: 0,
      gx: at.x, gy: at.y, wade: false, stride: 0, drip: 0, cross: null, perch: 0, glide: null,
    });
  }

  // ---------- where the horse's nose and back are (world x, screen-y offset above the ground) ----------
  /** Carry a point on the horse along with its jump: lifted, and swung by the leap's tilt about the feet. */
  private carried(h: HorseView, p: { x: number; y: number; up: number }): { x: number; y: number; up: number } {
    if (!h.lift && !h.tilt) return p;
    const dx = p.x - h.x; const c = Math.cos(h.tilt); const s = Math.sin(h.tilt);
    return { x: h.x + dx * c + p.up * s, y: p.y, up: p.up * c - dx * s + h.lift };
  }
  private nose(h: HorseView): { x: number; y: number; up: number } {
    const s = h.flip ? -1 : 1;
    if (h.grazing) return this.carried(h, { x: h.x + 84 * s, y: h.y, up: 74 });
    if (h.facing === 'front') return this.carried(h, { x: h.x + 2, y: h.y + 4, up: 72 });
    if (h.facing === 'back') return this.carried(h, { x: h.x, y: h.y - 4, up: 112 });
    return this.carried(h, { x: h.x + 80 * s, y: h.y, up: 104 });
  }
  private back(h: HorseView): { x: number; y: number; up: number } {
    if (!h.grazing && (h.facing === 'front' || h.facing === 'back')) return this.carried(h, { x: h.x, y: h.y, up: 92 });
    return this.carried(h, { x: h.x + (h.flip ? -6 : 6), y: h.y, up: 86 });
  }

  // ---------- simulation ----------
  update(dt: number, h: HorseView): { goTo?: { x: number; y: number } } {
    let goTo: { x: number; y: number } | undefined;
    // Visits: only one group at a time, with a quiet spell in between.
    if (this.visitors === 0) { this.nextVisit -= dt; if (this.nextVisit <= 0) { this.visit(); this.nextVisit = rnd(30, 75); } }
    for (const c of this.list) {
      if (isWild(c.kind) && c.state !== 'play' && c !== this.engaged) {
        c.stay -= dt;
        if (c.stay <= 0 && c.state !== 'flee' && c.state !== 'gone') { this.leave(c); continue; }
      }
      c.phase += dt;
      c.poseT = Math.max(0, c.poseT - dt);
      c.cool = Math.max(0, c.cool - dt);
      c.t -= dt;
      if (c.cross) { this.stepCross(c, dt); continue; } // mid-leap over the pond
      const px = c.x; const py = c.y; const pz = c.z;
      c.gx = c.x; c.gy = c.y;
      const dx = c.x - h.x;
      const dy = (c.y - h.y) * 1.3;
      const d = Math.hypot(dx, dy);
      const owlAway = c.kind === 'owl' && this.tod < 0.7;

      // Your horse is coming to play with this one.
      if (c === this.engaged) {
        this.engageT -= dt;
        if (c.state !== 'play' && d < 95) {
          this.engaged = null;
          const friend = !isWild(c.kind);
          if (Math.random() < (friend ? 0.85 : 0.7)) this.startPlay(c);
          else this.decline(c, h);
        } else if (this.engageT <= 0) this.engaged = null;
      }

      switch (c.state) {
        case 'play': this.stepPlay(c, h, dt); break;
        case 'gone':
          break; // flew off: removed below
        case 'flee':
          c.x += c.vx * dt; c.y += c.vy * dt; c.z = Math.max(0, c.z + c.vz * dt);
          if (c.kind === 'rabbit') c.z = Math.abs(Math.sin(c.phase * 9)) * 16;
          if (c.kind === 'bird' && c.z > 420) c.state = 'gone';
          if (c.kind === 'butterfly' && c.z > 160) c.state = 'gone';
          if (c.kind === 'rabbit' && (c.x < this.view.x0 - 80 || c.x > this.view.x1 + 80 || c.x <= BOUNDS.x0 || c.x >= BOUNDS.x1)) c.state = 'gone';
          if (c.state === 'flee' && c.t <= 0) {
            if (c.stay <= 0) c.state = 'gone'; // was leaving anyway
            else { c.state = 'idle'; c.t = rnd(1, 3); }
          }
          if (c.kind !== 'rabbit') { c.x = clampX(c.x); c.y = clampY(c.y); }
          break;
        case 'follow': {
          // Trot along behind the horse (ducks keep a little line).
          const back = 70 + c.slot * 30 + (c.kind === 'ducks' ? 10 : 0);
          const tx = h.x - Math.cos(h.heading) * back + (c.kind === 'ducks' ? 0 : 30 * (c.slot % 2 ? 1 : -1));
          const ty = h.y - Math.sin(h.heading) * back * 0.8 + 18;
          this.seek(c, tx, ty, Math.max(70, Math.min(260, h.speed + 40)), dt);
          c.z = c.kind === 'goat' ? Math.abs(Math.sin(c.phase * 8)) * 8 : Math.abs(Math.sin(c.phase * 12)) * 3;
          if (c.t <= 0 || d > 520) { c.state = 'wander'; c.t = rnd(3, 6); c.cool = 9; c.vx = c.home.x; c.vy = c.home.y; }
          break;
        }
        default: {
          // Wild critters scatter from a horse on the move.
          if (isWild(c.kind) && c !== this.engaged && d < (h.moving ? 150 + h.speed * 0.35 : 60) && (h.moving || c.kind !== 'butterfly')) { this.flee(c, h); break; }
          // Friends tag along when the horse trots by.
          if (!isWild(c.kind) && !owlAway && c.kind !== 'owl' && !(c.kind === 'hen' && this.egg) && c.cool <= 0 && h.moving && h.speed > 60 && d < 190) {
            c.state = 'follow'; c.t = rnd(4, 6.5); critterSound(c.kind); break;
          }
          this.idle(c, dt);
        }
      }
      this.meetWater(c, h, px, py, pz, dt);
    }
    this.list = this.list.filter((c) => c.state !== 'gone');
    if (this.engaged && this.engaged.state !== 'play') goTo = { x: this.engaged.x, y: this.engaged.y };
    return { goTo };
  }

  // ---------- the pond ----------
  /** Inside the water? (below 1 = in; pad widens it to the bank) */
  private depth(x: number, y: number, pad = 0): number {
    const w = this.water;
    return Math.hypot((x - w.x) / (w.rx + pad), (y - w.y) / (w.ry + pad));
  }

  /** After a critter has moved: splash through the pond, or hop / flutter over it. */
  private meetWater(c: Critter, h: HorseView, px: number, py: number, pz: number, dt: number): void {
    const riding = c.state === 'play' && ['nose', 'back', 'circle'].includes(PLAY[c.kind]);
    const flying = c.kind === 'butterfly' || c.kind === 'owl' || (c.kind === 'bird' && c.state === 'flee');
    if (riding || flying) { c.wade = false; return; }

    if (HOPPERS.includes(c.kind)) {
      if (this.depth(c.x, c.y, BANK) >= 1) return;
      const goal = c.state === 'wander' ? { x: c.vx, y: c.vy } : c.state === 'flee' ? { x: c.x + c.vx * 5, y: c.y + c.vy * 5 } : { x: c.gx, y: c.gy };
      // Your horse is leaping the pond: go over right along with it.
      const ux = Math.cos(h.heading); const uy = Math.sin(h.heading);
      if (h.lift > 0 && (c.state === 'follow' || c.state === 'play') && this.depth(c.x + ux * 40, c.y + uy * 40) < 1) { goal.x = c.x + ux * 600; goal.y = c.y + uy * 600; }
      if (c.z <= 60 && this.depth(goal.x, goal.y, BANK) > 1.02) { this.startCross(c, goal, pz); return; }
      const w = this.water;
      const ox = c.x - w.x || 1; const oy = c.y - w.y;
      if (this.depth(px, py, BANK) > 0.9 || c.z > 60) { // where it's going is in the water: wait on the bank
        const k = 1 / Math.max(0.01, this.depth(c.x, c.y, BANK));
        c.x = w.x + ox * k; c.y = w.y + oy * k;
      } else this.startCross(c, { x: c.x + ox * 50, y: c.y + oy * 50 }, pz); // dropped off mid-pond: head for the nearest bank
      return;
    }

    const wd = WADERS[c.kind];
    if (!wd) return;
    if (this.depth(c.x, c.y) < 1) {
      if (c.wade) { c.x = px + (c.x - px) * 0.8; c.y = py + (c.y - py) * 0.8; } // the water drags a little
      c.z *= 0.5;
      const moved = Math.hypot(c.x - px, c.y - py);
      const brisk = Math.min(1, moved / Math.max(dt, 1e-4) / 180);
      if (!c.wade) {
        c.wade = true; c.stride = 0;
        const plunge = Math.max(brisk, pz > 30 ? 1 : 0);
        this.onSplash(c.x, c.y, 4 + Math.round(plunge * 7), 0.35 + plunge * 0.45, wd.w, plunge > 0.4 ? 'big' : 'step');
      } else if ((c.stride += moved) > wd.stride) {
        c.stride = 0;
        this.onSplash(c.x, c.y, 2 + Math.round(brisk * 4), 0.25 + brisk * 0.4, wd.w, brisk > 0.35 ? 'step' : null); // a gentle paddle is quiet
      }
    } else if (c.wade) {
      c.wade = false; c.drip = 1.6;
      this.onSplash(c.x, c.y, 5, 0.5, wd.w, 'step');
    } else if (c.drip > 0) {
      c.drip -= dt;
      if (Math.random() < dt * 6) this.onSplash(c.x, c.y, 1, 0.12, wd.w, null);
    }
  }

  /** Take off over the pond toward `goal`, landing just past the far bank. */
  private startCross(c: Critter, goal: { x: number; y: number }, z0: number): void {
    const dx = goal.x - c.x; const dy = goal.y - c.y; const d = Math.hypot(dx, dy) || 1;
    let len = 0;
    do len += 6; while (len < 400 && this.depth(c.x + (dx / d) * len, c.y + (dy / d) * len, BANK + 4) < 1);
    const flutter = c.kind !== 'rabbit';
    c.cross = {
      x0: c.x, y0: c.y, x1: clampX(c.x + (dx / d) * len), y1: clampY(c.y + (dy / d) * len), z0, t: 0, flutter,
      dur: flutter ? 0.45 + len / 230 : 0.35 + len / 480,
      h: flutter ? 24 + Math.min(26, len * 0.12) : 16 + len * 0.22,
    };
    if (Math.abs(dx) > 3) c.dir = dx > 0 ? 1 : -1;
    if (flutter && len > 60) critterSound(c.kind);
  }

  private stepCross(c: Critter, dt: number): void {
    const j = c.cross!;
    j.t += dt;
    const k = Math.min(1, j.t / j.dur);
    c.x = j.x0 + (j.x1 - j.x0) * k; c.y = j.y0 + (j.y1 - j.y0) * k;
    const drop = j.z0 * (1 - k); // started from a horse's back
    if (j.flutter) {
      // A quick jump, a bobbing flutter that slowly sinks, then down on the bank.
      const env = k < 0.2 ? Math.sin((k / 0.2) * Math.PI / 2) : k > 0.78 ? Math.cos(((k - 0.78) / 0.22) * Math.PI / 2) : 1;
      c.z = drop + env * (j.h * (1 - k * 0.3) + Math.sin(j.t * 15) * 3.5);
    } else c.z = drop + Math.sin(Math.PI * k) * j.h;
    if (k >= 1) { c.z = 0; c.cross = null; }
  }

  private seek(c: Critter, tx: number, ty: number, speed: number, dt: number): void {
    c.gx = tx; c.gy = ty;
    const dx = tx - c.x; const dy = ty - c.y; const d = Math.hypot(dx, dy);
    if (d > 2) { const s = Math.min(d, speed * dt); c.x += (dx / d) * s; c.y += (dy / d) * s; if (Math.abs(dx) > 3) c.dir = dx > 0 ? 1 : -1; }
    c.x = clampX(c.x); c.y = clampY(c.y);
  }

  private idle(c: Critter, dt: number): void {
    if (c.kind === 'butterfly') {
      // Lazy loops.
      c.vx += rnd(-60, 60) * dt; c.vy += rnd(-40, 40) * dt;
      c.vx = Math.max(-40, Math.min(40, c.vx)); c.vy = Math.max(-25, Math.min(25, c.vy));
      c.x = clampX(c.x + c.vx * dt); c.y = clampY(c.y + c.vy * dt);
      c.z += (35 + Math.sin(c.phase * 1.7) * 18 - c.z) * Math.min(1, dt * 2);
      if (Math.abs(c.vx) > 3) c.dir = c.vx > 0 ? 1 : -1;
      return;
    }
    if (c.kind === 'bird' && c.z > 0) { c.z = Math.max(0, c.z - 160 * dt); return; } // landing
    if (c.kind === 'owl') { this.roost(c, dt); return; }
    if (c.kind === 'hen' && this.egg) { // brooding: back to the nest and stay put
      c.state = 'idle'; c.z = 0;
      this.seek(c, c.home.x, c.home.y, 110, dt);
      return;
    }
    if (c.state === 'wander') {
      const home = !isWild(c.kind) ? c.home : null;
      const hop = c.kind === 'rabbit' || c.kind === 'bird';
      this.seek(c, c.vx, c.vy, hop ? 110 : c.kind === 'ducks' ? 40 : 55, dt);
      c.z = hop ? Math.abs(Math.sin(c.phase * (c.kind === 'bird' ? 14 : 8))) * (c.kind === 'bird' ? 5 : 12) : 0;
      const keepGoing = c.wade && c.kind !== 'ducks'; // only the ducklings like to stop for a paddle
      if ((c.t <= 0 && !keepGoing) || Math.hypot(c.vx - c.x, c.vy - c.y) < 4) { c.state = 'idle'; c.t = rnd(1.5, 4); c.z = 0; void home; }
      return;
    }
    c.z = 0;
    if (c.t <= 0 || (c.wade && c.kind !== 'ducks')) {
      // Pick a little stroll (friends stay near home).
      const base = isWild(c.kind) ? { x: c.x, y: c.y } : c.home;
      const r = c.kind === 'rabbit' ? 120 : c.kind === 'bird' ? 70 : c.kind === 'ducks' ? 80 : 110;
      c.vx = clampX(base.x + rnd(-r, r)); c.vy = clampY(base.y + rnd(-r * 0.6, r * 0.6));
      c.state = 'wander'; c.t = rnd(1.5, 3.5);
    }
  }

  /** The owl sits on the tree branch, the trough or the barn, and glides to another now and then. */
  private roost(c: Critter, dt: number): void {
    const spots = this.perches();
    if (!c.glide) {
      const at = spots[c.perch];
      c.x = at.x; c.y = at.y; c.z = at.z;
      if (c.t > 0 && !at.busy) return;
      this.takeOff(c);
    }
    const f = c.glide!; const to = spots[c.perch];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur); const e = k * k * (3 - 2 * k);
    c.x = f.x + (to.x - f.x) * e; c.y = f.y + (to.y - f.y) * e;
    c.z = f.z + (to.z - f.z) * e + Math.sin(Math.PI * k) * 34;
    if (k >= 1) { c.glide = null; c.t = rnd(14, 26); }
  }

  /** Off to a different perch from wherever it is now. */
  private takeOff(c: Critter): void {
    const spots = this.perches();
    const free = spots.map((_, i) => i).filter((i) => i !== c.perch && !spots[i].busy);
    c.perch = free[Math.floor(Math.random() * free.length)];
    const to = spots[c.perch];
    c.glide = { x: c.x, y: c.y, z: c.z, t: 0, dur: 0.9 + Math.hypot(to.x - c.x, to.z - c.z) / 300 };
    c.dir = to.x >= c.x ? 1 : -1;
  }

  /** Time to go: birds and butterflies fly off, a rabbit hops away out of view. */
  private leave(c: Critter): void {
    const right = c.x > (this.view.x0 + this.view.x1) / 2;
    const sp = c.kind === 'rabbit' ? 170 : c.kind === 'bird' ? 200 : 90;
    c.vx = (right ? 1 : -1) * sp; c.vy = rnd(-20, 20);
    c.vz = c.kind === 'bird' ? 170 : c.kind === 'butterfly' ? 35 : 0;
    c.dir = right ? 1 : -1; c.state = 'flee'; c.t = 12; c.stay = 0;
  }

  private flee(c: Critter, h: HorseView): void {
    const dx = c.x - h.x || 1; const dy = c.y - h.y; const d = Math.hypot(dx, dy) || 1;
    const sp = c.kind === 'rabbit' ? 320 : c.kind === 'bird' ? 260 : 170;
    c.vx = (dx / d) * sp; c.vy = (dy / d) * sp * 0.6;
    c.vz = c.kind === 'bird' ? 220 : c.kind === 'butterfly' ? 60 : 0;
    c.dir = c.vx > 0 ? 1 : -1;
    c.state = 'flee'; c.t = c.kind === 'rabbit' ? 0.9 : 3;
    c.stay = Math.min(c.stay, rnd(4, 12)); // spooked visitors don't hang around long
    if (c.kind !== 'butterfly') critterSound(c.kind);
  }

  // ---------- playing ----------
  private startPlay(c: Critter): void {
    c.state = 'play'; c.t = c.kind === 'rabbit' || c.kind === 'goat' ? 7 : 6.5; c.slot = 0;
    critterSound(c.kind);
    const n = this.horseName();
    const f = FRIENDS.find((x) => x.id === c.kind)?.name;
    const msg: Record<CritterKind, string> = {
      butterfly: `A butterfly landed on ${n}'s nose!`,
      bird: `A songbird hops onto ${n}'s back for a ride.`,
      rabbit: `Race you! A rabbit is racing alongside ${n}.`,
      cat: `${f} hops up onto ${n}'s back. Giddy-up!`,
      hen: `${f} flaps up and hitches a ride.`,
      goat: `${f} wants to race! Boing, boing, boing.`,
      ducks: `${f} fall in line behind ${n}.`,
      owl: `${f} swoops down and circles ${n}. Hoo!`,
      chick: `${f} flutters up onto ${n}'s back. Peep!`,
    };
    c.glide = null;
    this.toast(msg[c.kind]);
  }

  private decline(c: Critter, h: HorseView): void {
    const f = FRIENDS.find((x) => x.id === c.kind)?.name;
    const msg: Record<CritterKind, string> = {
      butterfly: 'The butterfly flutters off. Maybe next time!',
      bird: 'Tweet! The bird was feeling shy.',
      rabbit: 'The rabbit bolts into the grass. Too quick!',
      cat: `${f} is busy being a cat right now.`,
      hen: `${f} has important pecking to do.`,
      goat: `${f} is chewing something. Probably not food.`,
      ducks: `${f} are playing leapfrog. Not now!`,
      owl: `${f} keeps one eye closed. Not now.`,
      chick: `${f} is busy chasing a very small bug.`,
    };
    this.toast(msg[c.kind]);
    if (isWild(c.kind)) this.flee(c, h);
    else { c.cool = 4; critterSound(c.kind); if (c.kind === 'ducks') { c.pose = 'ducks_stack'; c.poseT = 3.5; } }
  }

  private stepPlay(c: Critter, h: HorseView, dt: number): void {
    const mode = PLAY[c.kind];
    if (mode === 'nose' || mode === 'back') {
      const p = mode === 'nose' ? this.nose(h) : this.back(h);
      // Settle on: ease in, then ride along exactly.
      const k = h.lift > 0 ? 1 : Math.min(1, dt * 8);
      c.x += (p.x - c.x) * k; c.y += (p.y - c.y) * k;
      c.z += (p.up + (c.kind === 'butterfly' ? Math.sin(c.phase * 2) * 2 : 0) - c.z) * k;
      c.dir = h.flip ? -1 : 1;
    } else if (mode === 'race') {
      // Run alongside (just in front of the horse, nearer the camera).
      const side = 46;
      const ahead = h.moving ? 30 : 0;
      const tx = h.x + Math.cos(h.heading) * ahead - Math.sin(h.heading) * side;
      const ty = h.y + Math.sin(h.heading) * ahead + Math.cos(h.heading) * side * 0.8 + 20;
      if (h.moving) this.seek(c, tx, ty, h.speed + 120, dt);
      else { c.slot += dt * 2.4; this.seek(c, h.x + Math.cos(c.slot) * 110, h.y + Math.sin(c.slot) * 70, 220, dt); } // hop rings around a standing horse
      c.z = Math.abs(Math.sin(c.phase * (c.kind === 'rabbit' ? 11 : 8))) * (c.kind === 'rabbit' ? 18 : 12);
    } else if (mode === 'line') {
      const back = 80;
      this.seek(c, h.x - Math.cos(h.heading) * back, h.y - Math.sin(h.heading) * back * 0.8 + 18, Math.max(80, h.speed + 40), dt);
      c.z = Math.abs(Math.sin(c.phase * 12)) * 3;
    } else {
      // circle: loops around the horse's head.
      c.slot += dt * 2.6;
      c.x = h.x + Math.cos(c.slot) * 120; c.y = h.y + Math.sin(c.slot) * 60; c.z = 130 + Math.sin(c.slot * 2) * 20;
      c.dir = -Math.sin(c.slot) > 0 ? 1 : -1;
    }
    if (c.t <= 0 && !(h.lift > 0 && (mode === 'nose' || mode === 'back'))) { // riders hold on until the horse lands
      if (isWild(c.kind)) { this.flee(c, h); c.stay = 0; }
      else if (c.kind === 'owl') { c.state = 'idle'; c.cool = 8; this.takeOff(c); }
      else { c.state = 'wander'; c.t = 3; c.cool = 8; c.vx = c.home.x; c.vy = c.home.y; c.z = 0; }
    }
  }

  /** A tap at screen-world coords: returns true if it was on a critter (the horse heads over). */
  tap(wx: number, wsy: number, sy: (y: number) => number): boolean {
    let best: Critter | null = null;
    let bd = 46;
    for (const c of this.list) {
      if (c.state === 'gone' || c.state === 'play' || (c.kind === 'owl' && this.tod < 0.7)) continue;
      const size = isWild(c.kind) ? (c.kind === 'butterfly' ? 14 : 16) : FRIEND_W[c.kind as Exclude<FriendId, 'spider'>] / 2;
      const d = Math.hypot(wx - c.x, wsy - (sy(c.y) - c.z - size));
      if (d < bd + size * 0.5) { bd = d; best = c; }
    }
    if (!best) return false;
    if (best.kind === 'hen' && this.egg) { // she won't leave the egg
      this.toast(`${FRIENDS.find((x) => x.id === 'hen')?.name} is sitting on her egg. Shh!`);
      critterSound('hen');
      return true;
    }
    this.engaged = best;
    this.engageT = 7;
    critterSound(best.kind);
    if (best.kind === 'owl') { this.engaged = null; this.startPlay(best); } // the owl comes to you
    return true;
  }

  /** The player steered away: stop heading for that critter. */
  cancel(): void { this.engaged = null; }

  get playing(): boolean { return this.list.some((c) => c.state === 'play'); }

  // ---------- drawing ----------
  /** Depth-sortable draw calls (y = depth row), merged into the ranch's own sort. */
  items(g: CanvasRenderingContext2D, sy: (y: number) => number, horseY: number): { y: number; draw: () => void }[] {
    const out: { y: number; draw: () => void }[] = [];
    for (const c of this.list) {
      if (c.state === 'gone' || (c.kind === 'owl' && this.tod < 0.7 && c.state !== 'play')) continue;
      const riding = c.state === 'play' && (PLAY[c.kind] === 'nose' || PLAY[c.kind] === 'back' || PLAY[c.kind] === 'circle');
      out.push({ y: c.glide ? 900 : riding ? horseY + 0.5 : c.y, // on the wing: over everything
        draw: () => this.drawOne(g, c, sy) });
    }
    const hen = this.list.find((c) => c.kind === 'hen');
    if (this.egg && hen) {
      const ex = hen.home.x + 30; const ey = hen.home.y + 6;
      out.push({ y: ey, draw: () => {
        const img = this.art('egg');
        if (!img.complete || !img.naturalWidth) return;
        const k = ART_K.egg; const w = img.naturalWidth * k; const h = img.naturalHeight * k;
        const gy = sy(ey);
        g.fillStyle = 'rgba(43,33,24,0.16)'; g.beginPath(); g.ellipse(ex, gy, 8, 3, 0, 0, Math.PI * 2); g.fill();
        g.save(); g.translate(ex, gy); g.rotate(Math.sin(performance.now() / 700) * 0.04); g.drawImage(img, -w / 2, -h, w, h); g.restore();
      } });
    }
    return out;
  }

  private drawOne(g: CanvasRenderingContext2D, c: Critter, sy: (y: number) => number): void {
    const x = c.x; const gy = sy(c.y); const y = gy - c.z;
    const onHorse = c.state === 'play' && (PLAY[c.kind] === 'nose' || PLAY[c.kind] === 'back');
    const sink = c.wade ? WADERS[c.kind]?.sink ?? 0 : 0; // legs under the water line
    // Ground shadow (not while perched on the horse, or in the water).
    if (!onHorse && !sink && c.kind !== 'owl') {
      g.fillStyle = `rgba(43,33,24,${Math.max(0.05, 0.18 - c.z / 900)})`;
      g.beginPath(); g.ellipse(x, gy, c.kind === 'butterfly' ? 6 : c.kind === 'goat' ? 22 : c.kind === 'chick' ? 7 : 13, 4, 0, 0, Math.PI * 2); g.fill();
    }
    g.save();
    if (sink) { g.beginPath(); g.rect(x - 80, gy - 160, 160, 159); g.clip(); }
    g.translate(x, y + sink);
    if (c.dir < 0) g.scale(-1, 1);
    if (c.cross && !c.cross.flutter) g.rotate(-Math.cos(Math.PI * Math.min(1, c.cross.t / c.cross.dur)) * 0.35); // nose up, then down
    g.strokeStyle = INK; g.lineWidth = 1.6; g.lineJoin = 'round'; g.lineCap = 'round';
    if (c.kind === 'butterfly') this.butterfly(g, c);
    else if (c.kind === 'rabbit') this.rabbit(g, c);
    else if (c.kind === 'bird') this.bird(g, c);
    else {
      const img = this.art(this.poseOf(c));
      if (img.complete && img.naturalWidth) {
        const k = ART_K[KEY_OF[c.kind as Exclude<FriendId, 'spider'>]];
        const w = img.naturalWidth * k;
        const h = img.naturalHeight * k;
        // Friends face right in their art; a little waddle when moving.
        const tilt = c.state === 'follow' || c.state === 'wander' || PLAY[c.kind] === 'race' && c.state === 'play' ? Math.sin(c.phase * 10) * 0.08 : c.glide ? Math.sin(c.phase * 9) * 0.07 : 0;
        g.rotate(tilt);
        g.drawImage(img, -w / 2, -h, w, h);
        if (c.cross?.flutter) this.flap(g, c, img, w, h);
      }
    }
    g.restore();
    if (sink) {
      // Ripples where the legs meet the water.
      const half = WADERS[c.kind]!.w * 0.5; const r = (c.phase * 26) % 22;
      g.lineWidth = 2; g.strokeStyle = 'rgba(255,251,242,.85)';
      g.beginPath(); g.ellipse(x, gy - 1, half + Math.sin(c.phase * 5) * 2, 4.5, 0, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = `rgba(255,251,242,${0.5 * (1 - r / 22)})`;
      g.beginPath(); g.ellipse(x, gy, half + 5 + r, 5.5 + r * 0.25, 0, 0, Math.PI * 2); g.stroke();
    }
  }

  /** The felt wing, lifted from the sprite and beating about its brass pin. */
  private flap(g: CanvasRenderingContext2D, c: Critter, img: HTMLImageElement, w: number, h: number): void {
    const q = WING[c.kind];
    if (!q) return;
    const px = (q.px - 0.5) * w; const py = (q.py - 1) * h;
    g.save();
    g.translate(px, py); g.rotate(0.75 + Math.sin(c.cross!.t * 34) * 0.75); g.translate(-px, -py);
    g.beginPath(); g.ellipse((q.cx - 0.5) * w, (q.cy - 1) * h, q.rx * w, q.ry * h, 0, 0, Math.PI * 2);
    g.save(); g.clip(); g.drawImage(img, -w / 2, -h, w, h); g.restore();
    g.lineWidth = 1.4; g.stroke();
    g.restore();
  }

  /** Which cut-out pose this friend is in right now. */
  private poseOf(c: Critter): ArtName {
    if (c.cross && (c.kind === 'hen' || c.kind === 'chick')) return c.kind;
    if (c.pose && c.poseT > 0) return c.pose;
    const walking = c.state === 'follow' || c.state === 'wander' || (c.state === 'play' && PLAY[c.kind] === 'race');
    switch (c.kind) {
      case 'cat': return c.state === 'idle' ? 'cat_loaf' : 'cat';
      case 'hen':
        if (this.egg && !walking) return 'hen_nest';
        return c.state === 'idle' && Math.sin(c.phase * 2.2) > 0.55 ? 'hen_peck' : 'hen';
      case 'owl': return c.state === 'play' || c.glide ? 'owl_fly' : 'owl_perch';
      case 'chick':
        if (c.state === 'idle') return this.tod > 0.8 ? 'chick_sleep' : Math.sin(c.phase * 1.7) > 0.4 ? 'chick_round' : 'chick';
        return 'chick';
      default: return c.kind === 'ducks' ? 'ducks' : 'goat';
    }
  }

  private butterfly(g: CanvasRenderingContext2D, c: Critter): void {
    const perched = c.state === 'play';
    const id = `bf${c.color}`;
    const open = this.art(`${id}_open` as ArtName); const shut = this.art(`${id}_shut` as ArtName);
    if (!open.complete || !open.naturalWidth || !shut.complete || !shut.naturalWidth) return;
    const k = ART_K.bf;
    if (perched && Math.sin(c.phase * 0.8) > 0.2) {
      // Resting: wings folded up, side view.
      const w = shut.naturalWidth * k; const h = shut.naturalHeight * k;
      g.drawImage(shut, -w / 2, -h * 0.8, w, h);
      return;
    }
    // Flapping: the open wings squash in and out.
    const flap = Math.abs(Math.sin(c.phase * (perched ? 3 : 14)));
    const w = open.naturalWidth * k * (0.35 + flap * 0.65); const h = open.naturalHeight * k;
    g.drawImage(open, -w / 2, -h * 0.55, w, h);
  }

  private rabbit(g: CanvasRenderingContext2D, c: Critter): void {
    const k = ART_K.rabbit;
    const moving = c.state === 'wander' || c.state === 'flee' || c.state === 'play' || !!c.cross;
    const pose: ArtName = moving ? 'rabbit_crouch'
      : this.tod > 0.85 && c.stay > 0 ? 'rabbit_sleep'
      : Math.sin(c.phase * 0.9) > 0.1 ? 'rabbit_nibble' : 'rabbit_sit';
    const img = this.art(pose);
    if (!img.complete || !img.naturalWidth) return;
    const stretch = c.z > 1 ? 1.1 : 1;
    const w = img.naturalWidth * k * stretch; const h = img.naturalHeight * k * (c.z > 1 ? 0.95 : 1);
    g.drawImage(img, -w / 2, -h, w, h);
  }

  private bird(g: CanvasRenderingContext2D, c: Critter): void {
    const flying = c.z > 2 && c.state !== 'play';
    g.fillStyle = c.color;
    g.beginPath(); g.ellipse(0, -7, 8, 6.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(6, -12, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#E2A93B'; g.beginPath(); g.moveTo(10, -13); g.lineTo(15, -12); g.lineTo(10, -10.5); g.closePath(); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(7.5, -13, 1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(-7, -8); g.lineTo(-13, -11); g.lineTo(-12, -5); g.closePath(); g.fillStyle = c.color; g.fill(); g.stroke();
    // Wing: flapping when airborne, tucked otherwise.
    g.fillStyle = PAPER;
    const a = flying ? Math.sin(c.phase * 30) * 0.9 : 0.15;
    g.save(); g.translate(-1, -8); g.rotate(-a); g.beginPath(); g.ellipse(-3, flying ? -5 : 0, 6, 3.2, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
    if (!flying) { g.beginPath(); g.moveTo(-1, -1); g.lineTo(-1, 2); g.moveTo(2, -1); g.lineTo(2, 2); g.stroke(); }
  }

  /** Evening fireflies over the pond and under the big tree (screen-world coords). */
  drawFireflies(g: CanvasRenderingContext2D, sy: (y: number) => number, t: number): void {
    const on = Math.max(0, (this.tod - 0.72) / 0.28);
    if (on <= 0) return;
    for (const f of this.fireflies) {
      const glow = (Math.sin(t * 2.2 + f.p * 3) + 1) / 2;
      const fx = f.x + Math.sin(t * 0.6 + f.p) * 30;
      const fy = sy(f.y) - f.z - Math.sin(t * 0.9 + f.p * 2) * 12;
      g.globalAlpha = on * glow;
      g.fillStyle = 'rgba(255,230,120,.35)'; g.beginPath(); g.arc(fx, fy, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFF2A8'; g.beginPath(); g.arc(fx, fy, 2.2, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }
}
