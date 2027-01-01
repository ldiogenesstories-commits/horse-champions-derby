// Sam the messenger bird's tour. The first time a player reaches a screen the view dims, one thing is
// lit, and the bird says what it is. One tap on Skip ends the whole tour. The steps are in steps.ts.
import { getProfile, setTour, type TourState } from '../profile/profile';
import { track } from '../stats/stats';
import { birdArt } from './bird';
import { wiggle } from './wiggle';
import { LOBBY_LINE, RACE_STEP, STEPS, WALK_BY_TAP, type Step, type StepId } from './steps';

export interface TourHost {
  hasHorse(): boolean;
  /** Something else has the player's attention (a scene, a greeting, a pop-up): wait. */
  busy(): boolean;
  /** Steering by tapping, with no joystick. */
  tapMode(): boolean;
  /** Where the horse is on the ranch, to notice it has been walked. */
  horseAt(): { x: number; y: number } | null;
}

/** Full-screen scenes and questions that the bird never talks over. */
const COVERS = '.intro, .ask, .grow, .tx, .ped-overlay, .qr-scan, .drill-result, .fx-finish';
const WALKED = 60;

let host: TourHost | null = null;
let open: { step: Step; root: HTMLElement; done?: () => void; from?: { x: number; y: number }; touched: boolean; frame: number } | null = null;

const state = (): TourState => getProfile().tour ?? {};
const seen = (id: StepId): boolean => !!state().seen?.includes(id);
const wanted = (id: StepId): boolean => !state().dismissed && !seen(id);
const markSeen = (id: StepId): void => { if (!seen(id)) setTour({ ...state(), seen: [...(state().seen ?? []), id] }); };

/** Is there still something to show on this screen? Other arrivals (the news bird) hold back for it. */
export const tourPending = (screen: string): boolean => STEPS.some((s) => s.screen === screen && wanted(s.id));
export const tourOpen = (): boolean => !!open;

function eligible(s: Step): boolean {
  if (!wanted(s.id)) return false;
  if (s.id === 'home-new') return !state().existing && !host!.hasHorse();
  if (s.id === 'home-back') return !!state().existing && host!.hasHorse();
  return true;
}

/** The area covering the step's elements, or null if none is on screen. */
function area(s: Step): DOMRect | null {
  const boxes = s.anchor.flatMap((a) => [...document.querySelectorAll(a)]).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((r) => r.left)), y = Math.min(...boxes.map((r) => r.top));
  return new DOMRect(x, y, Math.max(...boxes.map((r) => r.right)) - x, Math.max(...boxes.map((r) => r.bottom)) - y);
}

// Only the ones on screen: some of these wait hidden in the page.
const covered = (): boolean => [...document.querySelectorAll(COVERS)].some((e) => e.getClientRects().length > 0) || document.documentElement.classList.contains('lang-swap');

function close(): void {
  if (!open) return;
  const o = open;
  open = null;
  cancelAnimationFrame(o.frame);
  o.root.remove();
  o.done?.();
}

function finish(): void {
  if (!open) return;
  markSeen(open.step.id);
  track('tour_step', { step: open.step.id, action: 'done' });
  close();
}

function skip(step: StepId): void {
  setTour({ ...state(), dismissed: true });
  track('tour_step', { step, action: 'skipped' });
}

function show(step: Step, done?: () => void): void {
  const walk = step.id === 'walk';
  const tapping = walk && host!.tapMode();
  const root = document.createElement('div');
  root.className = `tour${walk ? ' free' : ''}`;
  root.innerHTML = `<i class="tour-shade"></i><i class="tour-shade"></i><i class="tour-shade"></i><i class="tour-shade"></i><i class="tour-ring"></i>
    <div class="tour-bubble" role="dialog" aria-live="polite"><span class="tour-bird"></span><p></p>
      <div class="tour-btns"><button type="button" class="tour-skip">Skip</button>${step.button === 'Next' ? '<button type="button" class="tour-next">Next</button>' : step.button === 'Got it' ? '<button type="button" class="tour-next">Got it</button>' : ''}</div></div>`;
  root.querySelector('.tour-bird')!.append(birdArt());
  wiggle(root.querySelector('p')!, tapping ? WALK_BY_TAP : step.line);
  root.querySelector('.tour-skip')!.addEventListener('click', () => { skip(step.id); close(); });
  root.querySelector('.tour-next')?.addEventListener('click', finish);
  open = { step, root, done, touched: false, frame: 0 };
  document.body.append(root);
  track('tour_step', { step: step.id, action: 'shown' });
  document.querySelector(step.anchor[0])?.scrollIntoView({ block: 'center' }); // clear of any button pinned to the bottom
  place();
}

/** Keep the light on its element as the page scrolls, resizes or animates. */
function place(): void {
  if (!open) return;
  const { step, root } = open;
  const W = window.innerWidth, H = window.innerHeight;
  const found = area(step);
  const pad = 8;
  const r = found ? { l: found.left - pad, t: found.top - pad, r: found.right + pad, b: found.bottom + pad } : { l: W / 2, t: H / 2, r: W / 2, b: H / 2 };
  const put = (el: HTMLElement, x: number, y: number, w: number, h: number) => { el.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`; };
  const shades = root.querySelectorAll<HTMLElement>('.tour-shade');
  put(shades[0], 0, 0, W, r.t);
  put(shades[1], 0, r.b, W, H - r.b);
  put(shades[2], 0, r.t, r.l, r.b - r.t);
  put(shades[3], r.r, r.t, W - r.r, r.b - r.t);
  const ring = root.querySelector('.tour-ring') as HTMLElement;
  put(ring, r.l, r.t, r.r - r.l, r.b - r.t);
  ring.hidden = !found;
  const bubble = root.querySelector('.tour-bubble') as HTMLElement;
  const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  const centre = (r.l + r.r) / 2;
  // Below the lit thing if it fits, else above; walking keeps to the top, clear of the thumb.
  const y = step.id === 'walk' ? H * 0.22 : r.b + 48 + bh < H ? r.b + 44 : r.t - bh - 16;
  // A small screen with no room either side of the lit thing: tighten the bubble, and stay that way.
  if (found && r.b + 48 + bh >= H && r.t - bh - 16 < 40) root.classList.add('tight');
  bubble.style.left = `${Math.min(Math.max(10, centre - bw / 2), W - bw - 10)}px`;
  bubble.style.top = `${Math.min(Math.max(40, y), H - bh - 10)}px`;
  open.frame = requestAnimationFrame(place);
}

/** A small, undimmed tip in the family race lobby. It sits in the page, so it blocks nothing. */
function lobbyTip(): void {
  const here = document.body.dataset.screen === 'family' ? document.querySelector<HTMLElement>('#family-root') : null;
  const old = document.querySelector('.tour-lobby');
  if (!here) { old?.remove(); return; }
  const members = here.querySelector('#lb-members');
  // A player's first race: once the solo race has been taught, the lobby has nothing to add.
  if (old || !members || here.dataset.tv === '1' || !host!.hasHorse() || !wanted('lobby') || !wanted('race')) return;
  const tip = document.createElement('div');
  tip.className = 'card tour-lobby';
  tip.innerHTML = `<span class="tour-bird"></span><p></p><div class="tour-btns"><button type="button" class="tour-skip">Skip</button><button type="button" class="tour-next">Close</button></div>`;
  tip.querySelector('.tour-bird')!.append(birdArt());
  wiggle(tip.querySelector('p')!, LOBBY_LINE);
  tip.querySelector('.tour-skip')!.addEventListener('click', () => { skip('lobby'); tip.remove(); });
  tip.querySelector('.tour-next')!.addEventListener('click', () => { track('tour_step', { step: 'lobby', action: 'done' }); tip.remove(); });
  members.before(tip);
  markSeen('lobby'); // once only, even after a rejoin
  track('tour_step', { step: 'lobby', action: 'shown' });
}

function tick(): void {
  if (!host) return;
  lobbyTip();
  const screen = document.body.dataset.screen ?? '';
  if (open) {
    // Left the screen, or something bigger came along: put it away, to show again later.
    if (screen !== open.step.screen || covered() || host.busy()) { close(); return; }
    if (open.step.id === 'walk') {
      const at = host.horseAt();
      if (open.touched && at && open.from && Math.hypot(at.x - open.from.x, at.y - open.from.y) > WALKED) finish();
    }
    return;
  }
  if (covered() || host.busy()) return;
  const next = STEPS.find((s) => s.screen === screen && eligible(s) && area(s.id === 'walk' && host!.tapMode() ? { ...s, anchor: ['#rn-stage'] } : s));
  if (next) show(next.id === 'walk' && host.tapMode() ? { ...next, anchor: [] } : next);
}

/** Before the gate of a hand-ridden solo race. Resolves when the bird is done (or at once). */
export function raceTip(): Promise<void> {
  if (!host || !wanted('race')) return Promise.resolve();
  close();
  return new Promise((res) => show(RACE_STEP, res));
}

/** "Replay bird tour": everything is new again. */
export function replayTour(): void {
  document.querySelector('.tour-lobby')?.remove();
  setTour({ existing: !!host?.hasHorse() });
}

export function initTour(h: TourHost): void {
  host = h;
  // Decided once, on the first launch with the tour: players who already had a horse get the short hello.
  if (state().existing === undefined) setTour({ ...state(), existing: h.hasHorse() });
  // Tapping the lit element counts as done; the tap still reaches it.
  document.addEventListener('click', (e) => {
    if (open && e.target instanceof Element && open.step.anchor.some((a) => (e.target as Element).closest(a))) finish();
  }, { capture: true });
  document.addEventListener('pointerdown', (e) => {
    if (open?.step.id === 'walk' && e.target instanceof Element && e.target.closest('#rn-stage')) { open.touched = true; open.from ??= host!.horseAt() ?? undefined; }
  }, { capture: true });
  document.addEventListener('keydown', () => { if (open?.step.id === 'walk') { open.touched = true; open.from ??= host!.horseAt() ?? undefined; } }, { capture: true });
  setInterval(tick, 250);
}
