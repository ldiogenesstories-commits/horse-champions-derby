// A light check for rude names. It catches the common words, simple disguises (sh1t, f.u.c.k,
// shiiit, f**k) and leaves innocent names alone (Peacock, Grape Swank, Push It). Mild words such
// as "hell" and "crap" are allowed. It is a speed bump, not a wall: someone determined can beat it.
//
// The lists are scrambled with ROT13 (each letter moved 13 places) so the words aren't sitting in
// plain sight. To add one, scramble it the same way and add it to a list.
const rot = (s: string): string => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
const list = (s: string): string[] => rot(s).split(' ');

/** Rude wherever they appear, even inside a longer word. */
const ANYWHERE = list('uvwhrchgn uvwbchgn tvyvcbyynf znycnevqb qnza shpx fuvg ovgpu phag avttre avttn snttbg juber chffl nffubyr onfgneq qvpxurnq cravf intvan cbea fyhg ergneq wvmm qvyqb oybjwbo ohyyfuvg zbgureshpx craqrwb zvreqn puvatn');
/** Rude only as a word of their own (many innocent words contain them). */
const WHOLE = list('qnzzvg nff nefr wnpxnff qhzonff snggnff qvpx pbpx gjng jnax jnaxre encr encvfg encre nany nahf phz frzra frk frkl gvg gvggl obbo obbovr obbol cvff cvffrq snt fcvp puvax xvxr qlxr genaal pbba tbbx jrgonpx cnxv avt anmv uvgyre xxx chgn chgb jgs fgsh pnoeba pnoeban craqrwn phyreb phyren iretn wbqre znevpba znevpn phyb grgn pbaub pnenwb cvapur');
/** Innocent words that hold a rude one. */
const FINE = /scunthorpe|pussy ?cat|pussy ?willow|moby dick|booby trap|shiitake|shitake|poorness|snigger/g;

// Each letter may be stretched ("shiiit"); a double letter needs at least two, so "as" isn't "ass".
const stretch = (w: string): string => w.replace(/([a-z])\1*/g, (run, c: string) => (run.length > 1 ? `${c}{${run.length},}` : `${c}+`));
const ANY_RE = new RegExp(ANYWHERE.map(stretch).join('|'));
const WHOLE_RE = new RegExp(`^(${[...ANYWHERE, ...WHOLE].map(stretch).join('|')})(s|es|z)?$`);
const ALL = [...ANYWHERE, ...WHOLE];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i', '|': 'i' };
const unleet = (w: string, one: string): string => w.replace(/[013457@$!|]/g, (c) => (c === '1' || c === '!' || c === '|' ? one : LEET[c]));

function badWord(raw: string): boolean {
  const w = raw.replace(/^['!]+|['!]+$/g, '').replace(/'/g, '');
  if (!/[a-z*]/.test(w) && !/[@$]/.test(w)) return false; // plain numbers are fine
  for (const one of ['i', 'l']) {
    const t = unleet(w, one);
    if (ANY_RE.test(t) || WHOLE_RE.test(t)) return true;
  }
  // Starred-out letters: "f**k".
  if (/[a-z]/.test(w) && /[*#]/.test(w)) {
    const re = new RegExp(`^${unleet(w, 'i').replace(/[^a-z*#]/g, '').replace(/[*#]/g, '[a-z]')}$`);
    return ALL.some((x) => x.length > 3 && re.test(x));
  }
  return false;
}

/** True if a name has a rude word in it. */
export function rudeName(name: string): boolean {
  // "ñ" is a letter of its own: without this, a rude word would look like the Spanish for "cone".
  const flat = name.normalize('NFC').replace(/ñ/g, 'nh').replace(/Ñ/g, 'NH').normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '');
  // As typed, and again with "BigWord" split into two words.
  return [flat, flat.replace(/([a-z])([A-Z])/g, '$1 $2')].some((v) => {
    const words = v.toLowerCase().replace(FINE, ' ').split(/[^a-z0-9@$!|*#']+/).filter(Boolean);
    if (words.some(badWord)) return true;
    // Letters typed one at a time: "s h i t".
    const spelled = words.map((w) => (w.length === 1 ? w : ' ')).join('').split(' ');
    if (spelled.some((w) => w.length > 2 && badWord(w))) return true;
    // A word cut in two must match exactly, so "Push It" is fine.
    return words.some((w, i) => i > 0 && words[i - 1].length > 1 && w.length > 1 && ANYWHERE.includes(unleet(words[i - 1] + w, 'i')));
  });
}

export const RUDE_NOTE = "Let's keep names family friendly. Try another one!";
/** For names coming from other phones: a rude one is swapped for a plain one. */
export const friendlyName = (name: string): string => (rudeName(name) ? 'No Name' : name);
