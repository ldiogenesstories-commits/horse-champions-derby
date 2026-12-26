// The game's language. English is written in the code; other languages live in one text file each
// (es.json, pt.json, ja.json, fr.json, de.json, ko.json), keyed by the English sentence. scripts/langPlugin.ts wires the two together when the
// game is built, so code keeps plain English strings and anything untranslated shows in English.
import { segments, slot } from './segments';
import es from './es.json';
import pt from './pt.json';
import ja from './ja.json';
import fr from './fr.json';
import de from './de.json';
import ko from './ko.json';
import { josa } from './josa';

export type Lang = 'en' | 'es' | 'pt' | 'ja' | 'fr' | 'de' | 'ko';
/** Languages on offer, each named in its own language. */
export const LANGS: { id: Lang; name: string }[] = [{ id: 'en', name: 'English' }, { id: 'es', name: 'Español' }, { id: 'pt', name: 'Português' }, { id: 'fr', name: 'Français' }, { id: 'de', name: 'Deutsch' }, { id: 'ja', name: '日本語' }, { id: 'ko', name: '한국어' }];
const FILES: Partial<Record<Lang, Record<string, string>>> = { es, pt, ja, fr, de, ko };
const KEY = 'hcd-lang-v1';

function pick(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGS.some((l) => l.id === saved)) return saved as Lang;
  } catch { /* private window */ }
  // First visit: follow the phone's own language.
  const own = typeof document === 'undefined' ? '' : (navigator.languages?.[0] ?? navigator.language ?? '').slice(0, 2);
  return LANGS.find((l) => l.id === own)?.id ?? 'en';
}
export const LANG: Lang = pick();
const words = FILES[LANG];

const BACK = 'hcd-lang-back';
/** Switch languages. The game reloads, so every screen starts fresh in the new one, then lands back at `place`. */
export function setLang(l: Lang, place: 'menu' | 'ranch'): void {
  try { localStorage.setItem(KEY, l); sessionStorage.setItem(BACK, place); } catch { /* it just won't be remembered */ }
  location.reload();
}
/** Where to land after a language change (once), or null on an ordinary launch. */
export function takeLangReturn(): string | null {
  try { const p = sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK); return p; } catch { return null; }
}

/** A few words mean different things on different screens; those are listed as "file:word". */
const find = (key: string, file: string): string | undefined => words?.[`${file}:${key}`] ?? words?.[key];

/** Words kept in English inside saves and shared cards (see STORED), turned into this language for show. */
export function tr(text: string): string {
  if (!words) return text;
  const hit = words[`saved:${text}`] ?? words[text];
  if (hit) return hit;
  for (const [re, to] of patterns) {
    const m = re.exec(text);
    if (m) return to.replace(/\{(\d)\}/g, (_x, i: string) => tr(m[Number(i) + 1]));
  }
  return text;
}
// Saved phrases with a name inside, such as "🏆 Royal Derby winner".
const patterns: [RegExp, string][] = Object.entries(words ?? {}).filter(([k]) => k.startsWith('saved:') && k.includes('{0}'))
  .map(([k, v]) => [new RegExp(`^${k.slice(6).replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+)')}$`), v]);

type Part = string | number;
function compile(text: string, file: string): Part[] {
  const out: Part[] = [];
  const put = (s: string, slots?: number[]): void => {
    for (const bit of s.split(slots ? /(\{\d+\})/ : /(\u0001\d+\u0002)/)) {
      const n = /^[{\u0001](\d+)[}\u0002]$/.exec(bit);
      if (n) out.push(slots ? slots[Number(n[1])] : Number(n[1])); else if (bit) out.push(bit);
    }
  };
  for (const p of segments(text)) {
    if (p.raw !== undefined) { put(p.raw); continue; }
    const hit = find(p.key!, file);
    put(p.pre!); put(hit ?? p.key!, p.slots); put(p.post!);
  }
  return out;
}

/** Text helpers for one source file. Added by the build; not called by hand. */
export function langFor(file: string): { t: (s: string) => string; tt: (s: TemplateStringsArray, ...v: unknown[]) => string } {
  const plain = new Map<string, string>();
  const made = new WeakMap<TemplateStringsArray, Part[]>();
  return {
    t(s) {
      if (!words) return s;
      let r = plain.get(s);
      if (r === undefined) plain.set(s, r = compile(s, file).join(''));
      return r;
    },
    tt(s, ...v) {
      if (!words) return String.raw({ raw: s }, ...v);
      let parts = made.get(s);
      if (!parts) made.set(s, parts = compile(s.reduce((a, x, i) => a + slot(i - 1) + x), file));
      const out = parts.map((p) => (typeof p === 'number' ? (typeof v[p] === 'string' ? shown(v[p]) : String(v[p])) : p)).join('');
      return LANG === 'ko' ? josa(out) : out;
    },
  };
}
const shown = (v: string): string => words?.[`saved:${v}`] ?? v;

/** 10,000 written the way this language writes it (10.000 in Brazil). */
export const num = (n: number): string => n.toLocaleString({ en: 'en-US', es: 'es-MX', pt: 'pt-BR', ja: 'ja-JP', fr: 'fr-FR', de: 'de-DE', ko: 'ko-KR' }[LANG]);

/** The full stop, for sentences put together from pieces. */
export const STOP = LANG === 'ja' ? '。' : '.';

/** "2nd" in this language. */
export const ordinalWord = (n: number, english: string): string => ({ en: english, es: `${n}.º`, pt: `${n}º`, ja: `${n}位`, fr: n === 1 ? '1er' : `${n}e`, de: `${n}.`, ko: `${n}위` }[LANG]);

/** Translate the text that is already in index.html. */
function translatePage(): void {
  document.documentElement.lang = LANG;
  if (!words) return;
  const swap = (s: string): string => compile(s, 'index').join('');
  document.title = swap(document.title);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue!.trim() && !/^(SCRIPT|STYLE)$/.test(n.parentElement!.tagName)) n.nodeValue = swap(n.nodeValue!);
  // A short label that means something else here than elsewhere carries its own key.
  for (const el of document.querySelectorAll<HTMLElement>('[data-lang-key]')) el.textContent = words[`index:${el.dataset.langKey}`] ?? el.textContent;
  for (const a of ['aria-label', 'title', 'placeholder', 'alt']) for (const el of document.querySelectorAll(`[${a}]`)) el.setAttribute(a, swap(el.getAttribute(a)!));
}
/** Some Korean sentences get their names filled in after translation, so settle those on screen. */
function settleParticles(): void {
  const fix = (n: Node): void => {
    const text = n.nodeValue;
    if (!text?.includes('(')) return;
    // A name in bold sits in its own piece of text, just before the particle.
    let lead = '';
    for (let e: Node | null = n; e && !lead; e = e.parentNode) {
      for (let p = e.previousSibling; p && !lead; p = p.previousSibling) lead = p.textContent ?? '';
      if (e.parentNode instanceof HTMLElement && /^(DIV|P|LI|BODY|BUTTON)$/.test(e.parentNode.tagName)) break;
    }
    const next = josa(text, lead);
    if (next !== text) n.nodeValue = next;
  };
  const all = (n: Node): void => {
    if (n.nodeType === Node.TEXT_NODE) return fix(n);
    const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) fix(t);
  };
  new MutationObserver((list) => {
    for (const m of list) if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(all);
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  all(document.body);
}
if (typeof document !== 'undefined') {
  translatePage();
  if (LANG === 'ko') settleParticles();
  // Typing Japanese uses Enter to pick characters. That Enter must not also save the name.
  addEventListener('keydown', (e) => { if (e.isComposing || e.keyCode === 229) e.stopImmediatePropagation(); }, true);
}
