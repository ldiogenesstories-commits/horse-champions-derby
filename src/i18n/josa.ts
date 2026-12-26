// Korean particles change with the last sound of the word before them. ko.json writes both forms
// ("{0}이(가)"), and this picks the right one once the name or number is filled in.

/** Does this end in a consonant? 0 = no, 1 = yes, 2 = yes and it is ㄹ. null = can't tell. */
export function ending(before: string): 0 | 1 | 2 | null {
  // Look past quotes, brackets and the like to the last letter or number.
  const word = before.replace(/(<[^>]*>|[^\p{L}\p{N}{}])+$/u, '');
  const c = word.slice(-1);
  if (c >= '가' && c <= '힣') { const j = (c.charCodeAt(0) - 0xac00) % 28; return j === 0 ? 0 : j === 8 ? 2 : 1; }
  if (/\d/.test(c)) return /[178]/.test(c) ? 2 : /[036]/.test(c) ? 1 : 0;
  // Horse names typed in English letters, read the usual Korean way.
  if (/[a-z]/i.test(c)) return /l$/i.test(word) ? 2 : /([mn]|ng)$/i.test(word) ? 1 : 0;
  return null;
}

const PAIRS: [string, string, string][] = [
  // written, after a consonant, after a vowel
  ['이(가)', '이', '가'], ['은(는)', '은', '는'], ['을(를)', '을', '를'], ['와(과)', '과', '와'], ['과(와)', '과', '와'],
  ['(으)로', '으로', '로'], ['(이)에요', '이에요', '예요'], ['(이)랑', '이랑', '랑'], ['(이)라는', '이라는', '라는'],
];
const ALL = new RegExp(PAIRS.map(([w]) => w.replace(/[()]/g, '\\$&')).join('|'), 'g');

/** Settle every particle in `text`. `lead` is whatever comes just before it on screen. */
export function josa(text: string, lead = ''): string {
  if (!text.includes('(')) return text;
  return text.replace(ALL, (written: string, at: number) => {
    const end = ending(lead + text.slice(0, at));
    if (end === null) return written;
    const [, after, open] = PAIRS.find((p) => p[0] === written)!;
    // ㄹ takes "로", like a vowel.
    return end === 0 || (end === 2 && written === '(으)로') ? open : after;
  });
}
