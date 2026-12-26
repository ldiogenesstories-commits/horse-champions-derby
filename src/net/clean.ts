// Everything that comes from outside this phone (shared horse cards, race rooms, the Family
// Cup, backups) passes through here first. Names and other text could have been written by
// anyone, so nothing in them may ever act as part of the page.
//
//   cleanData  strips the characters that could turn text into page code, everywhere in the data
//   cardOk / memberOk / startOk / snapOk  turn away data that isn't shaped like the real thing
//   esc        for putting text into HTML (a second lock on the same door)

import { friendlyName } from '../game/nameCheck';

/** Text made safe to place inside HTML, including inside an attribute. */
export const esc = (t: unknown): string => String(t ?? '').replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`);

const MAX_TEXT = 300;
const MAX_ITEMS = 500;
const MAX_DEPTH = 14;
/** Fields that hold a name someone typed. Rude ones are swapped out. */
const NAME_KEYS = ['name', 'sire', 'dam', 'bloodline'];
const BAD_KEYS = ['__proto__', 'constructor', 'prototype'];

/** One piece of outside text: no tags, quotes, style rules or web addresses that load by themselves. */
export const cleanText = (t: string): string => strip(t.slice(0, MAX_TEXT));
function strip(t: string): string {
  return t
    .replace(/[\u0000-\u001f\u007f<>"`;{}\\]/g, '')
    .replace(/(url|image|image-set|src|element|cross-fade)\s*\(/gi, '$1 ');
}

/** A cleaned copy of outside data: same shape, every string (and every key) made safe. */
export function cleanData<T>(v: T, depth = 0): T {
  if (typeof v === 'string') return cleanText(v) as T;
  if (typeof v === 'number') return (Number.isFinite(v) ? v : 0) as T;
  if (v === null || typeof v !== 'object') return v;
  if (depth >= MAX_DEPTH) return null as T;
  if (Array.isArray(v)) return v.slice(0, MAX_ITEMS).map((x) => cleanData(x, depth + 1)) as T;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v).slice(0, MAX_ITEMS)) {
    if (BAD_KEYS.includes(k)) continue;
    const c = cleanData(x, depth + 1);
    out[cleanText(k)] = typeof c === 'string' && NAME_KEYS.includes(k) ? friendlyName(c) : c;
  }
  return out as T;
}

/**
 * A backup value made safe. Saves are JSON inside text (and a stable holds more saves inside
 * itself), so open each layer, clean what's in it, and close it again. Nothing is shortened.
 */
export function cleanSave(raw: string): string {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return strip(raw); }
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') return /^\s*[[{]/.test(x) ? cleanSave(x) : strip(x);
    if (Array.isArray(x)) return x.map(walk);
    if (!isObj(x)) return x;
    return Object.fromEntries(Object.entries(x).filter(([k]) => !BAD_KEYS.includes(k)).map(([k, y]) => [strip(k), walk(y)]));
  };
  return JSON.stringify(walk(v));
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && v >= lo && v <= hi;
const isText = (v: unknown, max: number): boolean => typeof v === 'string' && v.length <= max;
const maybe = (v: unknown, ok: (v: unknown) => boolean): boolean => v === undefined || v === null || ok(v);
const STATS = ['speed', 'stamina', 'accel', 'guts', 'gate', 'agility'];

/** Looks like a horse: a name, a paint colour and six stats in range. */
export const horseOk = (h: unknown): boolean => isObj(h)
  && isText(h.name, 40) && maybe(h.color, (c) => isText(c, 40))
  && isObj(h.stats) && STATS.every((k) => isNum((h.stats as Obj)[k], 0, 100))
  && maybe(h.sire, (s) => isText(s, 40)) && maybe(h.dam, (s) => isText(s, 40));

const jockeyOk = (j: unknown): boolean => isObj(j) && maybe(j.name, (n) => isText(n, 40));

/** Looks like a retired horse's card. */
export const cardOk = (c: unknown): boolean => isObj(c) && horseOk(c.horse)
  && isObj(c.record) && ['w', 'p', 's'].every((k) => isNum((c.record as Obj)[k], 0, 1000))
  && maybe(c.races, (n) => isNum(n, 0, 1000)) && maybe(c.points, (n) => isNum(n, 0, 100000)) && isText(c.rank, 40)
  && Array.isArray(c.badges) && c.badges.every((b) => isText(b, 80))
  && maybe(c.earnings, (n) => isNum(n, 0, 1e12)) && maybe(c.jockey, jockeyOk);

const rideOk = (r: unknown): boolean => isObj(r) && isObj(r.plan)
  && isNum(r.confidence, 0, 100) && isNum(r.confCap, 0, 100) && isNum(r.startEnergy, 0, 100);

/** Looks like someone in a race room: a rider with a horse, or a big screen. */
export const memberOk = (m: unknown): boolean => isObj(m) && isText(m.id, 64) && isText(m.name, 40)
  && isNum(m.joinedAt, 0, 1e14) && maybe(m.jockey, jockeyOk)
  && (m.tv === true || (horseOk(m.horse) && rideOk(m.ride)));

/** Looks like the host's "the race is starting" message. */
export const startOk = (s: unknown, distances: string[]): boolean => isObj(s)
  && isNum(s.seed, 0, 2 ** 32) && distances.includes(s.distKey as string)
  && Array.isArray(s.roster) && s.roster.length > 0 && s.roster.length <= 8
  && s.roster.every((r) => isObj(r) && isText(r.id, 64) && isText(r.name, 40) && horseOk(r.horse) && rideOk(r.ride) && maybe(r.jockey, jockeyOk));

/** Looks like the host's picture of the race. */
export const snapOk = (s: unknown): boolean => isObj(s) && isNum(s.t, 0, 1e6)
  && Array.isArray(s.horses) && s.horses.length <= 16 && s.horses.every((h) => isObj(h) && isText(h.id, 80));
