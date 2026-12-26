// Splits a piece of game text into the bits a translator sees. HTML layout is left out: a tag
// ends a sentence, except <b>, <i> and <em>, which stay inside it. Text that only shows on hover
// or to screen readers (aria-label, title, placeholder, alt) counts too.
// Used by the game (i18n.ts) and by scripts/lang.ts, so both always agree.

/** A slot for a value, written {0}, {1}… in the language files. */
export const slot = (i: number): string => `\u0001${i}\u0002`;
const SLOT = /\u0001(\d+)\u0002/g;
const TOKENS = /(<(?!\/?(?:b|i|em)>)[^>]*>)/;
const ATTR = /((?:aria-label|title|placeholder|alt)=")([^"]*)(")/g;

export interface Piece {
  /** Kept exactly as it is. */
  raw?: string;
  /** What the translator sees, with slots numbered from 0. */
  key?: string;
  /** Which of the text's values each slot stands for. */
  slots?: number[];
  /** Spaces around the sentence, put back after translating. */
  pre?: string;
  post?: string;
}

const hasWords = (s: string): boolean => /\p{L}/u.test(s.replace(SLOT, '').replace(/<[^>]*>/g, '').replace(/&#?\w+;/g, ''));

function piece(whole: string): Piece {
  if (!hasWords(whole)) return { raw: whole };
  // A stray </i> before the sentence, or <b> after it, belongs to the layout too.
  const lead = /^(?:\s*<\/(?:b|i|em)>)*/.exec(whole)![0], tail = /(?:<(?:b|i|em)>\s*)*$/.exec(whole)![0];
  const s = whole.slice(lead.length, whole.length - tail.length);
  // Bold around the whole sentence is layout, not part of it.
  const m = /^(\s*(?:<(?:b|i|em)>)?\s*)([\s\S]*?)(\s*(?:<\/(?:b|i|em)>)?\s*)$/.exec(s)!;
  let [, pre, mid, post] = m;
  const opened = /<(b|i|em)>/.exec(pre), closed = /<\/(b|i|em)>/.exec(post);
  if (!opened !== !closed || /<\/?(b|i|em)>/.test(opened ? mid : '')) { pre = /^\s*/.exec(s)![0]; post = /\s*$/.exec(s)![0]; mid = s.slice(pre.length, s.length - post.length); }
  const slots: number[] = [];
  const key = mid.replace(/\s+/g, ' ').replace(SLOT, (_m, n: string) => { slots.push(Number(n)); return `{${slots.length - 1}}`; });
  return { key, slots, pre: lead + pre, post: post + tail };
}

export function segments(text: string): Piece[] {
  const out: Piece[] = [];
  for (const [n, part] of text.split(TOKENS).entries()) {
    if (!part) continue;
    if (n % 2 === 0) { out.push(piece(part)); continue; } // between tags
    let at = 0;
    for (const m of part.matchAll(ATTR)) {
      const from = m.index! + m[1].length;
      out.push({ raw: part.slice(at, from) }, piece(m[2]));
      at = from + m[2].length;
    }
    out.push({ raw: part.slice(at) });
  }
  return out;
}
