// Play stats: the one place the game reports what players do. Game code calls track() or
// enterScreen(); this file decides whether anything is recorded and where it goes.
//
//   Age not given      -> nothing is recorded
//   Under 13           -> KID_EVENTS only, to our own Supabase (off until KIDS_ROUTE_ON)
//   13 and up, said yes -> everything, to PostHog
//
// Never put anything a player typed (horse, jockey or chick names) in an event.
import { LOCAL_MODE } from '../net/cloud';
import { SUPABASE_KEY, SUPABASE_URL } from '../net/config';
import type { BreakGrade } from '../sim/gateBreak';
import type { DistanceKey } from '../sim/track';
import { KIDS_ROUTE_ON, LIVE_HOST, PLATFORM, POSTHOG_HOST, POSTHOG_KEY } from './config';

/** Every event and what it carries. Add new ones here. */
interface Events {
  session_start: { returning: boolean };
  /** Sent each time the game closes or goes to the background: seconds since the last one. Add them up. */
  session_end: { active_s: number };
  /** Time spent on a screen. `left` is false when the game was closed or hidden while on it. */
  screen_view: { screen: string; active_s: number; left: boolean };
  /** A step of raising a foal is finished. `first`: this phone's first foal (the guided one). */
  foal_step: { step: 'named' | 'born' | 'care' | 'gate' | 'ready'; first: boolean; skipped: boolean };
  /** A tip from the messenger bird's tour: shown, finished, or the whole tour skipped at this step. */
  tour_step: { step: string; action: 'shown' | 'done' | 'skipped' };
  race_start: RaceFacts & { ride: Ride };
  /** `break`: how the gate tap was graded. `stride`: the stride taps, 0-1. Either is left out if it wasn't played. */
  race_finish: RaceFacts & { ride: Ride; place: number; won: boolean; prize: number; break?: BreakGrade; stride?: number };
  /** Closed or switched away from the game mid-race. They may come back: a race_finish with the same race_id means they did. */
  race_left: RaceFacts & { pct: number };
}
type Ride = 'hand' | 'auto';
/** What's known about a race from the start; repeated on each of its events. */
export interface RaceFacts {
  /** The same on every phone in a family race, so it can be counted once. */
  race_id: string;
  kind: 'class' | 'up' | 'big' | 'event' | 'family';
  /** The horse's class (Maiden, Novice...). */
  class: string;
  distance: DistanceKey;
  /** 1 = this horse's first race. */
  career_race: number;
  /** 1 = the first race ever on this phone, counting every horse. */
  player_race: number;
  /** People riding (1 in a solo race). */
  riders: number;
}
type EventName = keyof Events;
/** The smaller set for under-13s. */
const KID_EVENTS: EventName[] = ['session_start', 'session_end', 'screen_view'];

export type AgeBand = 'u13' | '13+' | 'skipped';
/** `ok`: the player's yes/no (13+), or false once an under-13's stats are switched off. */
interface Choice { band?: AgeBand; ok?: boolean; id?: string; tester?: boolean }
interface Queued { id: string; event: EventName; at: string; player: string; session: string; props: Record<string, string | number | boolean> }

const CHOICE_KEY = 'hcd-stats-choice'; // per device: kept out of backups (see cloud.ts)
const QUEUE_KEY = 'hcd-stats-queue';
const SESSION_KEY = 'hcd-stats-session';
const MAX_QUEUE = 300;
const SEND_EVERY = 15_000;
const NEW_SESSION_AFTER = 30 * 60_000;
/** With no taps for this long, the player has probably walked away: stop counting. */
const IDLE_AFTER = 5 * 60_000;

const read = <T>(s: Storage, k: string, fallback: T): T => { try { return JSON.parse(s.getItem(k) ?? 'null') ?? fallback; } catch { return fallback; } };
const write = (s: Storage, k: string, v: unknown): void => { try { s.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const drop = (s: Storage, k: string): void => { try { s.removeItem(k); } catch { /* storage blocked */ } };

let choice: Choice = read<Choice>(localStorage, CHOICE_KEY, {});
const saveChoice = (): void => write(localStorage, CHOICE_KEY, choice);

// ---------- Who may be tracked ----------
const LIVE = !LOCAL_MODE && !import.meta.env.DEV;
type Route = 'posthog' | 'supabase';
function route(): Route | null {
  if (!LIVE) return null;
  if (choice.band === '13+') return POSTHOG_KEY && choice.ok === true ? 'posthog' : null;
  if (choice.band === 'u13') return KIDS_ROUTE_ON && choice.ok !== false ? 'supabase' : null;
  return null;
}

/** What to ask on launch, if anything. A skipped age question isn't asked again (it stays in Options). */
export function needsAsking(): 'age' | 'consent' | null {
  if (!LIVE || !(POSTHOG_KEY || KIDS_ROUTE_ON)) return null;
  if (!choice.band) return 'age';
  return choice.band === '13+' && POSTHOG_KEY && choice.ok === undefined ? 'consent' : null;
}
/** Only the band is kept, never the age itself. The first real answer sticks. */
export function setAge(age: number | null): void {
  if (choice.band && choice.band !== 'skipped') return;
  choice.band = age === null ? 'skipped' : age < 13 ? 'u13' : '13+';
  saveChoice();
  begin();
}
export function setSharing(on: boolean): void {
  choice.ok = on;
  if (!on) {
    // Off means off: forget the ID and anything not sent yet.
    delete choice.id;
    drop(localStorage, QUEUE_KEY);
    drop(sessionStorage, SESSION_KEY);
    session = null;
  }
  saveChoice();
  if (on) begin();
}
/** For the Options page: null when there is nothing to switch. */
export function sharingState(): 'on' | 'off' | 'ask' | null {
  if (!LIVE || !(POSTHOG_KEY || KIDS_ROUTE_ON)) return null;
  if (!choice.band || choice.band === 'skipped') return 'ask';
  if (choice.band === '13+' ? !POSTHOG_KEY : !KIDS_ROUTE_ON) return null;
  return route() ? 'on' : 'off';
}

// ---------- Sessions and time ----------
interface Session { id: string; last: number }
let session: Session | null = null;
let screen = '';
let tv = false;
let clock = 0; // when time was last counted
let sessionMs = 0;
let screenMs = 0;
let paused = document.hidden;

/** Count time since the last look, but not long stretches with no taps. */
function count(): void {
  const now = Date.now();
  if (!paused) { const d = Math.max(0, Math.min(now - clock, IDLE_AFTER)); sessionMs += d; screenMs += d; }
  clock = now;
}
const secs = (ms: number): number => Math.round(ms / 100) / 10;

/** Time-ordered id (UUID v7), which PostHog needs to group a session. */
function uuid7(): string {
  const t = Date.now().toString(16).padStart(12, '0');
  const r = crypto.randomUUID();
  return `${t.slice(0, 8)}-${t.slice(8)}-7${r.slice(15)}`;
}

/** Start (or carry on) a session, if this player may be tracked. Switching horses reloads the page mid-session. */
function begin(): void {
  if (!route()) return;
  const s = session ?? read<Session | null>(sessionStorage, SESSION_KEY, null);
  if (s && Date.now() - s.last < NEW_SESSION_AFTER) {
    if (!session) resetClock();
    session = s;
    touch();
    return;
  }
  const returning = !!choice.id;
  if (!choice.id) { choice.id = crypto.randomUUID(); saveChoice(); }
  session = { id: uuid7(), last: Date.now() };
  resetClock();
  touch();
  track('session_start', { returning });
}
function resetClock(): void { clock = Date.now(); sessionMs = 0; screenMs = 0; }
function touch(): void { if (session) { session.last = Date.now(); write(sessionStorage, SESSION_KEY, session); } }

/** The player moved to another screen (or menu page). */
export function enterScreen(name: string): void {
  if (name === screen) return;
  count();
  if (screen) track('screen_view', { screen, active_s: secs(screenMs), left: true });
  screen = name;
  screenMs = 0;
}
/** This device is showing a family race as the TV, so it isn't a player. */
export function setTv(on: boolean): void { tv = on; }

// ---------- Recording ----------
const isTester = (): boolean => !!choice.tester || (/\.vercel\.app$/.test(location.host) && location.host !== LIVE_HOST);
const device = (): string => (matchMedia('(pointer: coarse)').matches ? 'touch' : 'computer');

export function track<E extends EventName>(event: E, props: Events[E]): void {
  const to = route();
  if (!to || !session || !choice.id) return;
  if (to === 'supabase' && !KID_EVENTS.includes(event)) return;
  const q = read<Queued[]>(localStorage, QUEUE_KEY, []);
  q.push({
    id: crypto.randomUUID(), event, at: new Date().toISOString(), player: choice.id, session: session.id,
    props: { ...props, platform: PLATFORM, version: __APP_VERSION__, tester: isTester(), tv, ...(to === 'posthog' ? { device: device() } : {}) },
  });
  write(localStorage, QUEUE_KEY, q.slice(-MAX_QUEUE));
}

// ---------- Sending ----------
let sending = false;
let wait = SEND_EVERY;
let nextTry = 0;

function request(to: Route, batch: Queued[]): [string, RequestInit] {
  if (to === 'supabase') {
    return [`${SUPABASE_URL}/rest/v1/rpc/stats_put`, { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY }, body: JSON.stringify({ p_events: batch }) }];
  }
  return [`${POSTHOG_HOST}/batch/`, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: POSTHOG_KEY,
      batch: batch.map((e) => ({
        uuid: e.id, event: e.event, distinct_id: e.player, timestamp: e.at,
        // No person profile and no location lookup: just an anonymous ID.
        properties: { ...e.props, $session_id: e.session, $process_person_profile: false, $geoip_disable: true },
      })),
    }),
  }];
}

/** Send what's waiting. `closing`: the page may be going away, so don't wait for a turn. */
async function send(closing = false): Promise<void> {
  const to = route();
  if (!to || (!closing && (sending || Date.now() < nextTry))) return;
  const batch = read<Queued[]>(localStorage, QUEUE_KEY, []).slice(0, 50);
  if (!batch.length) return;
  sending = true;
  let done = false;
  try {
    const [url, init] = request(to, batch);
    const r = await fetch(url, { ...init, method: 'POST', keepalive: closing });
    done = r.ok || r.status === 400 || r.status === 413; // a batch they will never accept: let it go
  } catch { /* offline: keep it for later */ }
  sending = false;
  if (done) {
    // Re-read: more may have been added meanwhile. Each event has its own id, so a repeat is ignored.
    const sent = new Set(batch.map((e) => e.id));
    write(localStorage, QUEUE_KEY, read<Queued[]>(localStorage, QUEUE_KEY, []).filter((e) => !sent.has(e.id)));
  }
  wait = done ? SEND_EVERY : Math.min(wait * 2, 5 * 60_000);
  nextTry = done ? 0 : Date.now() + wait;
}

// ---------- Hidden / back again ----------
let leaving: (() => void) | null = null;
/** Called just before the game closes or goes to the background: the last chance to track(). */
export function onLeaving(f: () => void): void { leaving = f; }
function pause(): void {
  if (paused) return;
  count();
  paused = true;
  leaving?.();
  if (screen && screenMs >= 100) track('screen_view', { screen, active_s: secs(screenMs), left: false });
  if (sessionMs >= 100) track('session_end', { active_s: secs(sessionMs) });
  sessionMs = 0;
  screenMs = 0;
  touch();
  void send(true);
}
function resume(): void {
  if (!paused) return;
  paused = false;
  clock = Date.now();
  begin();
}

/** Call once at startup. `?tester=1` marks this device as ours, `?tester=0` clears it. */
export function initStats(): void {
  const t = new URLSearchParams(location.search).get('tester');
  if (t !== null) { choice.tester = t !== '0'; saveChoice(); }
  clock = Date.now();
  begin();
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
  addEventListener('pagehide', pause);
  addEventListener('pageshow', () => { if (!document.hidden) resume(); });
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, count, { capture: true, passive: true });
  if (LIVE) setInterval(() => void send(), SEND_EVERY);
}
