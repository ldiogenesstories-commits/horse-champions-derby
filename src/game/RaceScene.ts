// The overhead race view. Lays out the oval (drawn by FeltOval),
// runs the sim on a fixed step, and handles drag-to-change-lane.
import Phaser from 'phaser';
import { Race, STEP } from '../sim/race';
import { MAX_LANE, RADIUS, STRAIGHT, trackParam } from '../sim/track';
import type { HorseState } from '../sim/types';
import { FeltOval, type FieldArt, type OvalGeom, type OvalMark } from './feltOval';
import { FLASH } from './trackside';

export interface StageLayout {
  landscape: boolean;
  width: number;
  height: number;
  infield: { x: number; y: number; w: number; h: number };
}

export interface SceneHooks {
  onLayout: (l: StageLayout) => void;
  onTick: (race: Race) => void;
  onFinish: (race: Race) => void;
  onLaneRequest: (lane: number) => void;
}

const K_STRAIGHT = STRAIGHT / RADIUS;

export class RaceScene extends Phaser.Scene {
  private race!: Race;
  private hooks!: SceneHooks;
  private gameSpeed = 1;
  private acc = 0;
  private finishTimer = -1;
  private felt: FeltOval | null = null;
  private tex: Phaser.Textures.CanvasTexture | null = null;
  private img: Phaser.GameObjects.Image | null = null;
  private art: FieldArt | null = null;
  // Render geometry (px)
  private r = 100;
  private s = 200;
  private laneSp = 6;
  private cx = 0;
  private cy = 0;
  private landscape = false;
  private tokR = 9;
  private dpr = 1;
  // Drag-to-lane
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragLane = 0;
  private dragBaseLane = 0;

  constructor() {
    super('race');
  }

  setDpr(dpr: number): void {
    this.dpr = dpr;
  }

  /** The felt horses, filled in as they're drawn. */
  setArt(art: FieldArt | null): void { this.art = art; }

  private youText = 'YOU';
  /** Label shown over your token (your jockey's name). */
  setYouLabel(text: string): void {
    this.youText = text;
  }

  /** Hold the race clock (e.g. while a curtain is up, or for a finish freeze-frame). */
  private held = false;
  private holdUntil = 0;
  setHeld(on: boolean): void { this.held = on; if (!on) this.acc = 0; }
  freeze(ms: number): void { this.holdUntil = performance.now() + ms; }
  /** Slow motion: 1 = normal. */
  rate = 1;
  /** Race seconds since the last step, for drawing between steps. */
  get lead(): number { return this.acc; }

  setup(race: Race, hooks: SceneHooks, gameSpeed: number): void {
    this.race = race;
    this.hooks = hooks;
    this.gameSpeed = gameSpeed;
    this.rate = 1;
    this.holdUntil = 0;
    this.acc = 0;
    this.finishTimer = -1;
    if (this.felt) this.layout();
  }

  create(): void {
    this.felt = new FeltOval(() => this.layout());
    this.scale.on('resize', () => this.layout());
    this.layout();

    this.bindDrag();
  }

  /** Fit the stadium into the available space. */
  private layout(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const d = this.dpr;
    this.landscape = W > H * 1.15;
    this.laneSp = Phaser.Math.Clamp(Math.min(W, H) / d / 52, 5, 13) * d;
    const band = (MAX_LANE + 1) * this.laneSp;
    const side = this.landscape ? 118 * d : 0; // room for edge buttons
    const top = this.laneSp * 5; // horses along the top edge stand taller than the track
    const longAvail = (this.landscape ? W - side * 2 : H - top) - 2 * band - 12 * d;
    const shortAvail = (this.landscape ? H - top : W) - 2 * band - 12 * d;
    this.r = Math.max(30, Math.min(shortAvail / 2, longAvail / (2 + K_STRAIGHT)));
    // The straights stretch to use whatever length is left.
    this.s = Math.max(this.r * K_STRAIGHT, longAvail - 2 * this.r);
    this.cx = W / 2;
    this.cy = (H + top) / 2;
    this.tokR = Phaser.Math.Clamp(this.laneSp / d * 1.25, 6.5, 9.5) * d;
    this.drawTrack();

    const padA = this.r - 20 * d; // across the infield
    const padL = this.s / 2 + this.r * 0.4; // along the infield
    const inf = this.landscape
      ? { x: this.cx - padL, y: this.cy - padA, w: padL * 2, h: padA * 2 }
      : { x: this.cx - padA, y: this.cy - padL, w: padA * 2, h: padL * 2 };
    const infield = { x: inf.x / d, y: inf.y / d, w: inf.w / d, h: inf.h / d };
    this.hooks?.onLayout({ landscape: this.landscape, width: W / d, height: H / d, infield });
  }

  /** Local (portrait) stadium coords → screen. */
  private toScreen(x: number, y: number): { x: number; y: number } {
    return this.landscape ? { x: this.cx - y, y: this.cy + x } : { x: this.cx + x, y: this.cy + y };
  }

  /** Race distance + lane → screen position. */
  private point(dist: number, lane: number): { x: number; y: number } {
    const { seg, frac } = trackParam(dist, this.race.distance);
    const off = (lane + 0.5) * this.laneSp;
    const r = this.r + off;
    const half = this.s / 2;
    let x = 0;
    let y = 0;
    if (seg === 'right') { x = r; y = half - frac * this.s; }
    else if (seg === 'left') { x = -r; y = -half + frac * this.s; }
    else if (seg === 'top') { const th = frac * Math.PI; x = r * Math.cos(th); y = -half - r * Math.sin(th); }
    else { const th = Math.PI + frac * Math.PI; x = r * Math.cos(th); y = half - r * Math.sin(th); }
    return this.toScreen(x, y);
  }

  private geom(): OvalGeom {
    return { W: this.scale.width, H: this.scale.height, r: this.r, s: this.s, sp: this.laneSp, cx: this.cx, cy: this.cy, landscape: this.landscape, dpr: this.dpr, lanes: MAX_LANE + 1 };
  }

  private drawTrack(): void {
    const W = Math.max(1, Math.round(this.scale.width)), H = Math.max(1, Math.round(this.scale.height));
    if (!this.tex) {
      this.tex = this.textures.createCanvas('felt-oval', W, H);
      this.img = this.add.image(0, 0, 'felt-oval').setOrigin(0);
    } else if (this.tex.width !== W || this.tex.height !== H) { this.tex.setSize(W, H); this.img?.setTexture('felt-oval').setSize(W, H); }
    this.felt?.build(this.geom(), Array.from({ length: MAX_LANE + 1 }, (_, i) => this.point(this.race.distance, i)));
  }

  /**
   * A horse is as long as 40 m of this track, so close horses are drawn further apart than they
   * are. The order never changes, and it's true to scale at the start and at the line.
   */
  private spread(): (d: number) => number {
    const at = this.race.player?.dist ?? Math.max(...this.race.horses.map((h) => h.dist));
    const k = Phaser.Math.Clamp((this.race.distance - at) / 120, 0, 1) * Phaser.Math.Clamp(at / 60, 0, 1);
    return (d) => { const g = Math.abs(d - at); return at + Math.sign(d - at) * (g + 40 * k * (1 - Math.exp(-g / 14))); };
  }

  update(_t: number, deltaMs: number): void {
    if (!this.race) return;
    if (this.held || performance.now() < this.holdUntil) { this.acc = 0; this.drawHorses(); return; }
    this.acc += Math.min(deltaMs, 100) / 1000 * this.gameSpeed * this.rate;
    let n = 0;
    while (this.acc >= STEP && n < 12) {
      this.race.step(STEP);
      this.acc -= STEP;
      n++;
    }
    this.drawHorses();
    this.hooks.onTick(this.race);
    if (this.race.finished && this.finishTimer < 0) this.finishTimer = 1.6;
    if (this.finishTimer > 0) {
      this.finishTimer -= deltaMs / 1000;
      if (this.finishTimer <= 0) {
        this.finishTimer = 0;
        this.hooks.onFinish(this.race);
      }
    }
  }

  private drawHorses(): void {
    if (!this.tex || !this.felt) return;
    const wide = this.spread();
    const field = this.race.horses.map((h) => {
      const real = h.dist + (h.finished ? 0 : h.speed * this.acc); // between steps, keep it gliding
      const p = this.point(wide(real), h.lane), q = this.point(wide(real) + 1, h.lane);
      return { h, x: p.x, y: p.y, dx: q.x - p.x, dy: q.y - p.y, phase: real };
    });
    const marks: OvalMark[] = [];
    const pl = this.race.player;
    if (pl && !pl.finished && (this.dragging || Math.abs(pl.targetLane - pl.lane) > 0.3)) {
      const lane = this.dragging ? this.dragLane : pl.targetLane;
      // Red = a horse is in the way; the request stays and goes through when a gap opens.
      const blocked = !this.dragging && this.race.laneBlocked(pl, Math.sign(lane - pl.lane));
      marks.push({ ...this.point(pl.dist + 9, lane), color: blocked ? '#FF5A3C' : FLASH, dashed: true });
    }
    this.felt.draw(this.tex.context, this.geom(), field, this.art, marks, pl ? this.youText : '');
    this.tex.refresh();
  }

  // ---------- Drag your horse to change lanes ----------
  // Read the finger from the page itself. Phaser measures its canvas while the curtain still
  // hides it, so its own pointer positions can be wildly off. Listening on the whole stage also
  // catches a thumb that lands on the infield side of a horse running along the rail.
  private bindDrag(): void {
    const canvas = this.game.canvas;
    const stage = canvas.closest<HTMLElement>('#stage') ?? canvas;
    let id: number | null = null;
    const at = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      return { x: ((e.clientX - b.left) * this.scale.width) / b.width, y: ((e.clientY - b.top) * this.scale.height) / b.height };
    };
    stage.addEventListener('pointerdown', (e) => {
      if (id !== null && this.dragging) return; // a second finger (Hold or Whip) leaves the drag alone
      if ((e.target as HTMLElement).closest('button, select, input, label, a')) return;
      const p = at(e);
      this.onDown(p.x, p.y);
      if (this.dragging) id = e.pointerId;
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id || !this.dragging) return;
      const p = at(e);
      this.updateDragLane(p.x, p.y);
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerId !== id) return;
      id = null;
      const p = at(e);
      this.onUp(p.x, p.y);
    });
    window.addEventListener('pointercancel', (e) => { if (e.pointerId === id) { id = null; this.dragging = false; } });
  }

  private onDown(x: number, y: number): void {
    const pl = this.race?.player;
    if (!pl || pl.finished || pl.auto) return;
    const pos = this.point(pl.dist, pl.lane);
    if (Phaser.Math.Distance.Between(x, y, pos.x, pos.y) > Math.max(56 * this.dpr, this.tokR * 5)) return;
    this.dragging = true;
    this.dragStart = { x, y };
    this.dragBaseLane = Math.round(pl.lane);
    this.dragLane = this.dragBaseLane;
  }

  /** Where the finger is, as a lane. ~14px per lane; a quick flick of 8px+ always moves at least one lane. */
  private updateDragLane(x: number, y: number): void {
    const pl = this.race?.player;
    if (!pl) return;
    const a = this.point(pl.dist, 0);
    const b = this.point(pl.dist, 1);
    const nx = b.x - a.x;
    const ny = b.y - a.y;
    const len = Math.hypot(nx, ny) || 1;
    const proj = ((x - this.dragStart.x) * nx + (y - this.dragStart.y) * ny) / len;
    let steps = Math.round(proj / (14 * this.dpr));
    if (steps === 0 && Math.abs(proj) >= 8 * this.dpr) steps = Math.sign(proj);
    this.dragLane = Phaser.Math.Clamp(this.dragBaseLane + steps, 0, MAX_LANE);
  }

  private onUp(x: number, y: number): void {
    if (!this.dragging) return;
    // A fast flick can lift before the last move event, so read where the finger ended.
    this.updateDragLane(x, y);
    this.dragging = false;
    if (this.dragLane !== this.dragBaseLane) this.hooks.onLaneRequest(this.dragLane);
  }

  /** For keyboard lane nudges. */
  nudgeLane(dir: number): void {
    const pl = this.race?.player;
    if (!pl || pl.auto) return;
    const base = Math.round(pl.targetLane);
    this.hooks.onLaneRequest(Phaser.Math.Clamp(base + dir, 0, MAX_LANE));
  }
}

export type { HorseState };
