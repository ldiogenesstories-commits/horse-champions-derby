// Cloud storage in the family's Supabase project, for two things:
//   - Horse cards: a retired horse's card is published under its code (HCD-XXXX-XXXX)
//     so any phone can scan or type it in and add it to its own Hall of Fame.
//   - Backups: everything this device has saved is copied under a private backup code,
//     so the stable survives a cleared browser or moves to a new phone.
// The database tables are closed to the public; the game only reaches them through
// a few small server functions (see supabase/cloud.sql and breeding-codes.sql).
// Offline testing (file:// or ?local) uses a fake cloud kept in this browser.
import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { LIVE_HOST } from '../stats/config';
import { cardOk, cleanData, cleanSave, cleanText } from './clean';

export const LOCAL_MODE = location.protocol === 'file:' || new URLSearchParams(location.search).has('local');

/** Where other people reach the game. Inside the phone apps the page's own address only works on that phone. */
const NATIVE = Capacitor.isNativePlatform();
export const PUBLIC_HOST = NATIVE ? LIVE_HOST : location.host;
export const PUBLIC_PAGE = NATIVE ? LIVE_HOST : `${location.host}${location.pathname}`;
const PUBLIC_URL = NATIVE ? `https://${LIVE_HOST}/` : `${location.origin}${location.pathname}`;

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 40 } }, auth: { persistSession: false } });
  return client;
}

const fake = (k: string) => `hcd-fakecloud-${k}`;

/** Offline stand-in for supabase/breeding-codes.sql (same rules, one browser). */
function fakeCards(fn: string, a: Record<string, unknown>): unknown {
  interface Meta { share: string; home: number; shared: number; owner?: string }
  const K = fake('cards-meta');
  const all: Record<string, Meta> = JSON.parse(localStorage.getItem(K) ?? '{}');
  const meta = (code: string): Meta | null => (all[code] ??= { share: code, home: 0, shared: 0 }, localStorage.getItem(fake(code)) ? all[code] : (delete all[code], null));
  const byShare = (x: string) => Object.keys(all).find((c) => all[c].share === x) ?? (!all[x] && meta(x) ? x : undefined);
  const fresh = () => { const r = randCode(8); return `HCD-${r.slice(0, 4)}-${r.slice(4)}`; };
  const done = <R>(r: R): R => { localStorage.setItem(K, JSON.stringify(all)); return r; };
  if (fn === 'card_get') {
    const c = byShare(a.p_code as string);
    if (!c) return null;
    const m = all[c];
    return { ...JSON.parse(localStorage.getItem(fake(c))!), code: c, sharedLeft: Math.max(0, Math.min(4 - m.shared, 6 - m.shared - m.home)) };
  }
  if (fn === 'card_new_code') { const m = meta(a.p_code as string); if (!m || m.owner !== a.p_owner) return null; m.share = fresh(); return done(m.share); }
  if (fn === 'cards_sync') return done((a.p_cards as { code: string; home: number }[]).flatMap(({ code, home }) => {
    const m = meta(code);
    if (!m || (m.owner && m.owner !== a.p_owner)) return [];
    m.owner = a.p_owner as string; m.home = Math.max(m.home, home);
    return [{ code, share: m.share, home: m.home, shared: m.shared }];
  }));
  for (const g of a.p_guests as string[]) {
    const c = byShare(g);
    if (!c) return { ok: false, code: g, why: 'used' };
    if (all[c].shared >= 4 || all[c].shared + all[c].home >= 6) return { ok: false, code: g, why: 'full' };
    all[c].shared++; all[c].share = fresh();
  }
  for (const c of a.p_own as string[]) {
    const m = meta(c);
    if (!m || m.owner !== a.p_owner) return { ok: false, code: c, why: 'owner' };
    if (m.shared + m.home >= 6) return { ok: false, code: c, why: 'full' };
    m.home++;
  }
  return done({ ok: true });
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  if (LOCAL_MODE) {
    if (fn === 'card_put') { if (!localStorage.getItem(fake(args.p_code as string))) localStorage.setItem(fake(args.p_code as string), JSON.stringify(args.p_data)); return null; }
    if (fn === 'card_get' || fn === 'cards_sync' || fn === 'card_new_code' || fn === 'breed_claim') return fakeCards(fn, args) as T;
    if (fn === 'family_put' || fn === 'family_get' || fn === 'family_leave') {
      // A fake family table: { [code]: { [member]: data } }, members shown under a stand-in hash.
      const k = fake(`family-${(args.p_code as string).toUpperCase()}`);
      const all: Record<string, unknown> = JSON.parse(localStorage.getItem(k) ?? '{}');
      if (fn === 'family_put') { all[args.p_member as string] = { ...(args.p_data as object), updated: new Date().toISOString() }; localStorage.setItem(k, JSON.stringify(all)); return null; }
      if (fn === 'family_leave') { delete all[args.p_member as string]; localStorage.setItem(k, JSON.stringify(all)); return null; }
      return Object.entries(all).map(([m, d]) => ({ ...(d as object), id: `h${m.slice(0, 6)}` })) as T;
    }
    if (fn === 'save_put') { localStorage.setItem(fake(args.p_key as string), JSON.stringify(args.p_data)); return null; }
    const raw = localStorage.getItem(fake((args.p_code ?? args.p_key) as string));
    return raw ? (JSON.parse(raw) as T) : null;
  }
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? null) as T | null;
}

// ---------- Horse cards ----------
const CODE_RE = /^HCD-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/;

/** Tidy whatever was typed or scanned into a card code, or null if it isn't one. */
export function cleanCardCode(input: string): string | null {
  const fromUrl = input.match(/[?&]card=([^&#\s]+)/);
  const raw = decodeURIComponent(fromUrl ? fromUrl[1] : input).toUpperCase().replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0').replace(/I/g, '1');
  const body = raw.startsWith('HCD') ? raw.slice(3) : raw;
  if (body.length !== 8) return null;
  const code = `HCD-${body.slice(0, 4)}-${body.slice(4)}`;
  return CODE_RE.test(code) ? code : null;
}

/** The address a card's QR points to: any phone camera opens the game on that card. */
export const cardUrl = (code: string) => `${PUBLIC_URL}?card=${code}`;

export async function publishCard(code: string, card: unknown): Promise<void> {
  await call('card_put', { p_code: code, p_data: card });
}

/** Proves these cards are yours. Kept with the save, so it's in Backup & restore too. */
const OWNER_KEY = 'hcd-owner-key';
function ownerKey(): string {
  let k = localStorage.getItem(OWNER_KEY);
  if (!k) { k = randCode(32); localStorage.setItem(OWNER_KEY, k); }
  return k;
}

export interface CardStatus { code: string; share: string; home: number; shared: number }
/** Check in your own cards: their current codes, and foals used by you and by friends. */
export async function syncCards(cards: { code: string; home: number }[]): Promise<CardStatus[]> {
  return cards.length ? (await call<CardStatus[]>('cards_sync', { p_owner: ownerKey(), p_cards: cards })) ?? [] : [];
}
/** Swap one of your cards to a new code. Null if the server doesn't know it as yours. */
export const newCardCode = (code: string): Promise<string | null> => call<string>('card_new_code', { p_owner: ownerKey(), p_code: code });

export type BreedClaim = { ok: true } | { ok: false; code: string; why: 'full' | 'used' | 'owner' };
/** Use one foal from every horse involved (or none, if any can't). `guests` are friends' codes, `own` your cards' ids. */
export async function claimFoals(guests: string[], own: string[]): Promise<BreedClaim> {
  const r = await call<BreedClaim>('breed_claim', { p_owner: ownerKey(), p_guests: guests, p_own: own });
  if (!r) throw new Error('no answer');
  return r;
}

export async function fetchCard<T>(code: string): Promise<T | null> {
  // Anyone can write a card, so clean it and turn away anything that isn't one.
  const c = cleanData(await call<T>('card_get', { p_code: code }));
  return cardOk(c) ? c : null;
}

// ---------- Backups ----------
const SYNC_KEY = 'hcd-backup-code';
const SYNC_AT = 'hcd-backup-at';
/** Everything the game keeps on this device (except per-device ids, play stats and the fake cloud). */
const BACKED_UP = (k: string) => k.startsWith('hcd-') && !k.startsWith('hcd-fakecloud-') && !k.startsWith('hcd-stats-') && k !== 'hcd-device-id' && k !== SYNC_KEY && k !== SYNC_AT;

export function backupCode(): string {
  let code = localStorage.getItem(SYNC_KEY);
  if (!code) {
    const A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const buf = new Uint32Array(12);
    crypto.getRandomValues(buf);
    const ch = Array.from(buf, (n) => A[n % A.length]).join('');
    code = `SAVE-${ch.slice(0, 4)}-${ch.slice(4, 8)}-${ch.slice(8)}`;
    localStorage.setItem(SYNC_KEY, code);
  }
  return code;
}

export function cleanBackupCode(input: string): string | null {
  const fromUrl = input.match(/[?&]restore=([^&#\s]+)/);
  const raw = decodeURIComponent(fromUrl ? fromUrl[1] : input).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/I/g, '1');
  const body = raw.startsWith('SAVE') ? raw.slice(4) : raw;
  if (body.length !== 12 || /[01]/.test(body)) return null;
  return `SAVE-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8)}`;
}

export const restoreUrl = (code: string) => `${PUBLIC_URL}?restore=${code}`;

export function lastBackup(): Date | null {
  const t = Number(localStorage.getItem(SYNC_AT));
  return t ? new Date(t) : null;
}

interface Backup { v: 1; at: number; data: Record<string, string> }

function snapshot(): Backup {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (BACKED_UP(k)) data[k] = localStorage.getItem(k)!;
  }
  return { v: 1, at: Date.now(), data };
}

let timer = 0;
let status: (s: 'saving' | 'saved' | 'offline') => void = () => {};
export function onBackupStatus(cb: typeof status): void { status = cb; }

/** Back up soon (calls within a few seconds are folded into one upload). */
export function scheduleBackup(delayMs = 4000): void {
  clearTimeout(timer);
  timer = window.setTimeout(() => void backupNow(), delayMs);
}

export async function backupNow(): Promise<boolean> {
  clearTimeout(timer);
  try {
    status('saving');
    const b = snapshot();
    await call('save_put', { p_key: backupCode(), p_data: b });
    localStorage.setItem(SYNC_AT, String(b.at));
    status('saved');
    return true;
  } catch {
    status('offline');
    return false;
  }
}

/** What a backup holds, for the "restore?" question. */
export async function peekBackup(code: string): Promise<{ at: number; horse: string; hall: number } | null> {
  const b = await call<Backup>('save_get', { p_key: code });
  if (!b?.data) return null;
  let horse = '';
  let hall = 0;
  try { horse = JSON.parse(b.data['hcd-career-v1'] ?? '{}').horse?.name ?? ''; } catch { /* unnamed */ }
  try { hall = JSON.parse(b.data['hcd-hall-v1'] ?? '[]').length; } catch { /* none */ }
  return { at: Number(b.at) || 0, horse: cleanText(String(horse)), hall };
}

/** Replace this device's save with the backup, and keep backing up to that code. */
export async function restoreBackup(code: string): Promise<boolean> {
  const b = await call<Backup>('save_get', { p_key: code });
  if (!b?.data) return false;
  const drop: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (BACKED_UP(k)) drop.push(k); }
  for (const k of drop) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(b.data)) if (BACKED_UP(k)) localStorage.setItem(k, cleanSave(String(v)));
  localStorage.setItem(SYNC_KEY, code);
  localStorage.setItem(SYNC_AT, String(b.at));
  return true;
}


// ---------- Family Cup ----------
// Each phone posts its own totals under a shared family code; the Cup ranks everyone.
const FAMILY_KEY = 'hcd-family-v1';
const MEMBER_KEY = 'hcd-family-member';
const A32 = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const randCode = (n: number): string => { const buf = new Uint32Array(n); crypto.getRandomValues(buf); return Array.from(buf, (x) => A32[x % A32.length]).join(''); };
export interface FamilyLink { code: string; name: string }
export interface FamilyStats { name: string; wins: number; bigWins: number; horses: number; best: { name: string; wins: number; note: string } | null; color: string }
export interface FamilyMember extends FamilyStats { id: string; updated: string; me?: boolean }

export function familyLink(): FamilyLink | null {
  try { const f = JSON.parse(localStorage.getItem(FAMILY_KEY) ?? 'null'); return f?.code ? f : null; } catch { return null; }
}
export function setFamilyLink(f: FamilyLink | null): void {
  if (f) localStorage.setItem(FAMILY_KEY, JSON.stringify(f)); else localStorage.removeItem(FAMILY_KEY);
}
function memberId(): string {
  let m = localStorage.getItem(MEMBER_KEY);
  if (!m) { m = `M-${randCode(16)}`; localStorage.setItem(MEMBER_KEY, m); }
  return m;
}
export const newFamilyCode = (): string => `FAM-${randCode(6)}`;
export function cleanFamilyCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/I/g, '1');
  const body = raw.startsWith('FAM') ? raw.slice(3) : raw;
  return body.length === 6 && /^[2-9A-HJ-NP-Z]{6}$/.test(body) ? `FAM-${body}` : null;
}
export async function pushFamily(stats: FamilyStats): Promise<void> {
  const f = familyLink();
  if (!f) return;
  await call('family_put', { p_code: f.code, p_member: memberId(), p_data: stats });
}
/** Everyone in the family, with this phone marked `me`. */
export async function fetchFamily(): Promise<FamilyMember[]> {
  const f = familyLink();
  if (!f) return [];
  const rows = cleanData((await call<FamilyMember[]>('family_get', { p_code: f.code })) ?? []);
  const mine = await meHash();
  return rows.map((r) => ({ ...r, me: r.id === mine }));
}
export async function leaveFamily(): Promise<void> {
  const f = familyLink();
  if (f) await call('family_leave', { p_code: f.code, p_member: memberId() }).catch(() => null);
  setFamilyLink(null);
}
/** The same hash the server shows for this phone (md5 of the member id; the fake cloud uses a prefix). */
async function meHash(): Promise<string> {
  const m = memberId();
  if (LOCAL_MODE) return `h${m.slice(0, 6)}`;
  return md5(m);
}
// Tiny MD5 (for matching our own row in the Family Cup list).
function md5(str: string): string {
  const k: number[] = []; for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
  const r = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length; const n = (((len + 8) >> 6) + 1) * 16; const w = new Array<number>(n).fill(0);
  for (let i = 0; i < len; i++) w[i >> 2] |= bytes[i] << ((i % 4) * 8);
  w[len >> 2] |= 0x80 << ((len % 4) * 8); w[n - 2] = len * 8;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < n; o += 16) {
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; } else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; } else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = b;
      const x = (a + f + k[i] + w[o + g]) | 0;
      b = (b + ((x << r[i]) | (x >>> (32 - r[i])))) | 0; a = t;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  return [a0, b0, c0, d0].map((v) => Array.from({ length: 4 }, (_, i) => ((v >>> (i * 8)) & 255).toString(16).padStart(2, '0')).join('')).join('');
}
