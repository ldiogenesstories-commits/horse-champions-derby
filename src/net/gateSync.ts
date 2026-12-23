// Keeps the starting gate together across a family race.
// 1. Every device measures how far its clock is from the host's (a few quick pings).
// 2. When all the riders' gate scenes are ready, the host names one moment for the bell.
// 3. Each phone times its OWN rider's tap, so a slow connection never costs anyone a break.
// 4. When every rider is out (or too much time has passed) the host starts the race clock
//    and shares the breaks, so every device begins from the identical race.
import type { BreakGrade } from '../sim/gateBreak';

export type Breaks = Record<string, BreakGrade>;
type Out = { type: 'gate'; k: string; seed: number; [x: string]: unknown };

export interface GateSyncOpts {
  seed: number;
  host: boolean;
  /** This device's id, and the device ids of everyone riding. */
  me: string;
  riders: string[];
  /** Every device in the room (riders and big screens): the bell waits for all of them. */
  devices: string[];
  send: (m: Out) => void;
  /** The bell rings at `bellAt` (this device's performance.now clock), after `quiet` ms of stillness. */
  onGo: (bellAt: number, quiet: number) => void;
  /** Another rider's break (for the picture only). */
  onBreak: (device: string, grade: BreakGrade) => void;
  /** Start the race clock now, with these breaks. Called exactly once. */
  onOff: (breaks: Breaks) => void;
}

const SWEEP = 2300; // the camera sweep before the quiet
const LEAD = 450; // time for the bell message to reach everyone
const READY_WAIT = 8000; // never wait longer than this for a slow phone
const TAP_WAIT = 2300; // after the bell: the slowest possible tap plus travel time
const GRADES: BreakGrade[] = ['perfect', 'good', 'ok', 'late', 'early'];

export class GateSync {
  private timers: number[] = [];
  private offset = 0; // host clock minus ours
  private bestRtt = Infinity;
  private readySet = new Set<string>();
  private meReady = false;
  private bell = 0; // host clock (host only)
  private quiet = 0;
  private gone = false; // the bell time is known
  private done = false;
  private breaks: Breaks = {};

  constructor(private o: GateSyncOpts) {
    if (o.host) this.later(READY_WAIT, () => this.go());
    else {
      this.ping(4, 220);
      // If the host never answers (it left, or runs an older version), don't get stuck here.
      this.later(READY_WAIT + 6000, () => this.off({}));
    }
  }

  private later(ms: number, f: () => void): void { this.timers.push(window.setTimeout(f, Math.max(0, ms))); }
  private send(k: string, x: Record<string, unknown> = {}): void { this.o.send({ type: 'gate', k, seed: this.o.seed, ...x }); }

  private ping(n: number, gap: number): void { for (let i = 0; i < n; i++) this.later(i * gap, () => this.send('ping', { c: performance.now() })); }

  /** This device's gate scene is drawn and the curtain is up. */
  ready(): void {
    if (this.meReady || this.done) return;
    this.meReady = true;
    if (this.o.host) { this.readySet.add(this.o.me); this.check(); return; }
    // Drawing the horses can hold up messages, so measure the clock again now that it's quiet.
    this.ping(5, 110);
    const tell = () => { if (this.gone || this.done) return; this.send('ready'); this.later(700, tell); };
    const t0 = performance.now();
    const settled = () => { if (this.bestRtt < Infinity || performance.now() - t0 > 2000) tell(); else { this.ping(1, 0); this.later(250, settled); } };
    this.later(700, settled);
  }

  /** This device's rider has broken. null = no graded tap. */
  broke(grade: BreakGrade): void {
    if (this.done) return;
    this.send('break', { grade });
    if (this.o.host) this.record(this.o.me, grade);
    else this.later(150, () => { if (!this.done) this.send('break', { grade }); }); // once more, in case it was dropped
  }

  handle(m: { from: string; [k: string]: unknown }): void {
    if (m.type !== 'gate' || m.seed !== this.o.seed) return;
    const now = performance.now();
    if (m.k === 'ping' && this.o.host) this.send('pong', { to: m.from, c: m.c, h: now });
    else if (m.k === 'pong' && m.to === this.o.me) {
      const rtt = now - (m.c as number);
      if (rtt < this.bestRtt) { this.bestRtt = rtt; this.offset = (m.h as number) - (now - rtt / 2); }
    } else if (m.k === 'ready' && this.o.host) {
      this.readySet.add(m.from);
      if (this.gone) this.sendGo(); else this.check();
    } else if (m.k === 'go' && !this.o.host && !this.gone && !this.done) {
      // Not measured yet (this device is still catching up): the host repeats the call when asked.
      if (this.bestRtt === Infinity && !this.meReady && (m.in as number) > 2500) return;
      this.gone = true;
      const rough = now + (m.in as number);
      const exact = (m.bell as number) - this.offset;
      const bellAt = this.bestRtt < 2000 && Math.abs(exact - rough) < 1500 ? exact : rough;
      this.o.onGo(bellAt, m.quiet as number);
      this.later(bellAt - now + TAP_WAIT + 2500, () => this.off({}));
    } else if (m.k === 'break' && GRADES.includes(m.grade as BreakGrade)) {
      if (this.done || !this.o.riders.includes(m.from)) return;
      const first = !(m.from in this.breaks);
      if (first) this.o.onBreak(m.from, m.grade as BreakGrade);
      this.record(m.from, m.grade as BreakGrade);
    } else if (m.k === 'off' && !this.o.host) this.off(m.breaks as Breaks);
  }

  /** The race is already running on the host (a message went missing): catch up. */
  force(): void { this.off({}); }
  get waiting(): boolean { return !this.done; }
  stop(): void { this.done = true; this.timers.forEach(clearTimeout); this.timers = []; }

  private check(): void { if (this.meReady && [...this.o.riders, ...this.o.devices].every((r) => this.readySet.has(r))) this.go(); }

  private go(): void {
    if (this.gone || this.done) return;
    this.gone = true;
    this.quiet = 1100 + Math.random() * 1700;
    this.bell = performance.now() + LEAD + SWEEP + this.quiet;
    this.sendGo();
    this.o.onGo(this.bell, this.quiet);
    this.later(this.bell - performance.now() + TAP_WAIT, () => this.finish());
  }
  private sendGo(): void { this.send('go', { bell: this.bell, in: this.bell - performance.now(), quiet: this.quiet }); }

  private record(id: string, g: BreakGrade): void {
    if (id in this.breaks) return;
    this.breaks[id] = g;
    // Only wait for riders who made it to the gate; a phone that dropped out gets an ordinary start.
    if (this.o.host && this.gone && this.o.riders.every((r) => r in this.breaks || !this.readySet.has(r))) this.finish();
  }
  private finish(): void {
    if (this.done) return;
    this.send('off', { breaks: this.breaks });
    this.off(this.breaks);
  }
  private off(b: Breaks): void {
    if (this.done) return;
    this.stop();
    this.o.onOff(b);
  }
}
