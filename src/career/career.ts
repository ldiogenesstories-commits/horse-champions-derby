import { hd } from '../game/money';
import { ARC_LABEL, arcOf } from '../sim/arc';
// Career arc: a horse races 25 times, then retires with a ceremony, a rank,
// badges, and a collectible virtual card (unique code + QR) for the Hall of Fame.
import qrcode from 'qrcode-generator';
import type { HorseDef } from '../sim/types';
import { horseBodySVG, type Look } from '../game/horseBody';
import { riderSVG, silksBadge, type Jockey } from '../game/jockey';
import { cardUrl } from '../net/cloud';
import { tr } from '../i18n/i18n';
import { esc } from '../net/clean';
import { hiddenPatterns, PATTERN_NAME, patternOf } from '../sim/coatGenes';
import { puppetFrames } from '../game/puppet';

export const CAREER_RACES = 25;

export interface CareerLog {
  eventWins: string[];
  horseshoe?: boolean;
  crowdGifts: number;
  distances: string[];
  bestPlace: number;
  /** Class ladder: current class (0 = Maiden), wins in it, highest class reached, Grand Prix wins. */
  cls?: number;
  clsWins?: number;
  topClass?: number;
  gpWins?: number;
  /** Career points from placings, weighted by class. */
  ladderPts?: number;
  /** Horse Dollars won in prizes this career. */
  earnings?: number;
  /** Big races won (names). */
  bigWins?: string[];
  /** Head-to-head records against named rivals. */
  rivals?: Record<string, { beat: number; lost: number }>;
}
export const NEW_CAREER = (): CareerLog => ({ eventWins: [], crowdGifts: 0, distances: [], bestPlace: 99 });

export interface RetiredCard {
  /** Permanent id (the card's first code). What people type in is `shareCode`. */
  code: string;
  /** The code that works right now. It changes every time a friend breeds with it. */
  shareCode?: string;
  /** Your own horses: foals friends have had with this horse. */
  sharedFoals?: number;
  /** Friends' horses: foals the code can still give, when last looked up. */
  sharedLeft?: number;
  /** Friends' horses: the code has been used, so a new one is needed to breed again. */
  codeUsed?: boolean;
  horse: HorseDef;
  look: Look;
  record: { w: number; p: number; s: number };
  races: number;
  points: number;
  rank: string;
  badges: string[];
  trust: number;
  /** Prize money won over the career. */
  earnings?: number;
  retiredOn: string; // ISO date
  jockey?: Jockey;
  /** Uploaded so other phones can scan it in. */
  published?: boolean;
  /** Scanned in from someone else's card (not raised in this stable). */
  guest?: boolean;
}

export function careerPoints(rec: { w: number; p: number; s: number }, log: CareerLog): number {
  // Careers from before the class ladder use the flat formula.
  const placings = log.ladderPts !== undefined ? Math.round(log.ladderPts) : rec.w * 10 + rec.p * 6 + rec.s * 3;
  return placings + log.eventWins.length * 12;
}

export function rankFor(points: number): string {
  // Tuned for the class ladder (wins high up the ladder are worth more).
  if (points >= 430) return 'Legend';
  if (points >= 290) return 'Champion';
  if (points >= 190) return 'Star';
  if (points >= 100) return 'Contender';
  return 'Fan Favourite';
}

export function badgesFor(log: CareerLog, trust: number): string[] {
  const b: string[] = [];
  if ((log.earnings ?? 0) >= 1_000_000) b.push('💰 Millionaire');
  for (const w of [...new Set(log.bigWins ?? [])]) b.push(`🏆 ${w} winner`);
  if (log.gpWins) b.push(log.gpWins > 1 ? `${log.gpWins}x Grand Prix winner` : 'Grand Prix winner');
  else if ((log.topClass ?? 0) > 0) b.push(`Reached ${['Maiden', 'Novice', 'Graded', 'Stakes', 'Grand Prix'][log.topClass!]}`);
  for (const e of [...new Set(log.eventWins)]) b.push(`${e} winner`);
  if (log.crowdGifts > 0) b.push('Crowd Favourite');
  if (new Set(log.distances).size >= 4) b.push('Ran every distance');
  if (trust >= 100) b.push('Best Friends');
  else if (trust >= 75) b.push('Trusted Partner');
  return b;
}

/** Short readable code, e.g. HCD-7KQ2-M9XA (no 0/O/1/I to avoid mix-ups). */
export function makeCode(): string {
  const A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const buf = new Uint32Array(8);
  crypto.getRandomValues(buf);
  const ch = Array.from(buf, (n) => A[n % A.length]).join('');
  return `HCD-${ch.slice(0, 4)}-${ch.slice(4)}`;
}

export function qrSVG(text: string, px = 112): string {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#2B2118"/></svg>`;
}

/** The code to show, share or breed with. */
export const shareCodeOf = (c: RetiredCard): string => c.shareCode ?? c.code;

/** What the QR carries: a link that opens the game on this card, on any phone. */
export function qrPayload(c: RetiredCard): string {
  return cardUrl(shareCodeOf(c));
}

const STAT_ROWS: [keyof HorseDef['stats'], string][] = [
  ['speed', 'SPD'], ['stamina', 'STA'], ['accel', 'ACC'], ['guts', 'GUT'], ['gate', 'GTE'], ['agility', 'AGI'],
];

const artCache = new Map<string, Promise<string>>();
/** The card's picture: the felt puppet mid-gallop, ridden in its jockey's silks. */
function cardArt(c: RetiredCard): Promise<string> {
  const key = JSON.stringify([c.code, c.horse.coat, c.horse.marking, c.horse.pattern, c.jockey?.primary, c.jockey?.cap, c.look]);
  let art = artCache.get(key);
  if (!art) {
    art = puppetFrames(c.horse, c.jockey ?? null, 12, 560, { look: c.look }).then((f) => {
      // A touch smaller than the frame so the outstretched hooves stay on the card.
      const out = document.createElement('canvas');
      out.width = f[2].width; out.height = f[2].height;
      out.getContext('2d')!.drawImage(f[2], out.width * 0.05, out.height * 0.08, out.width * 0.88, out.height * 0.88);
      return out.toDataURL('image/png');
    });
    artCache.set(key, art);
  }
  return art;
}

/** Swap each card's drawn horse (in `root`, same order as `cards`) for the felt puppet once it's ready. */
export async function paintCardArt(root: HTMLElement, cards: RetiredCard[]): Promise<void> {
  const arts = [...root.querySelectorAll<HTMLElement>('.hcard-art')];
  await Promise.all(cards.map(async (c, i) => {
    const el = arts[i];
    if (!el) return;
    const url = await cardArt(c);
    if (!el.isConnected) return;
    const img = new Image();
    img.src = url;
    img.alt = c.horse.name;
    el.replaceChildren(img);
  }));
}

/** "Snowcap coat", or "Carries the Snowcap coat" for a hidden one. */
export function coatLine(h: HorseDef): string {
  const worn = patternOf(h);
  if (worn) return `✨ ${PATTERN_NAME[worn]} coat`;
  const hidden = hiddenPatterns(h).map((p) => PATTERN_NAME[p]);
  return hidden.length ? `✨ Carries the ${hidden.join(' and ')} coat${hidden.length > 1 ? 's' : ''}` : '';
}

export function cardHTML(c: RetiredCard): string {
  const s = c.horse.stats;
  const date = new Date(c.retiredOn).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  return `<article class="hcard" style="--silk:${esc(c.horse.color)}">
    <header class="hcard-top"><span class="hcard-brand">Horse Champions Derby</span><span class="hcard-rank">${c.guest ? 'Guest · ' : ''}${esc(tr(c.rank))}</span></header>
    <div class="hcard-art">${horseBodySVG(c.horse, c.look, { shine: true, rider: c.jockey ? riderSVG(c.jockey) : undefined })}</div>
    <h3 class="hcard-name">${esc(c.horse.name)}</h3>
    ${c.horse.sire ? `<div class="hcard-jockey">By ${esc(c.horse.sire)} out of ${esc(c.horse.dam)}${c.horse.generation ? ` · Gen ${esc(c.horse.generation)}` : ''}</div>` : ''}
    ${c.jockey ? `<div class="hcard-jockey">${silksBadge(c.jockey, 16)} Ridden by ${esc(tr(c.jockey.name))}</div>` : ''}
    <div class="hcard-jockey">${ARC_LABEL[arcOf(c.horse)]}</div>
    ${coatLine(c.horse) ? `<div class="hcard-jockey">${coatLine(c.horse)}</div>` : ''}
    <div class="hcard-rec">${c.record.w}–${c.record.p}–${c.record.s} <small>in ${esc(c.races)} races · ${esc(c.points)} pts</small></div>
    ${c.earnings ? `<div class="hcard-earn">Earned ${hd(c.earnings)}</div>` : ''}
    <div class="hcard-stats">${STAT_ROWS.map(([k, l]) => `<div><span>${l}</span><b>${Math.round(s[k])}</b><i style="width:${Math.round(s[k])}%"></i></div>`).join('')}</div>
    ${c.badges.length ? `<ul class="hcard-badges">${c.badges.map((b) => `<li>${esc(tr(b))}</li>`).join('')}</ul>` : ''}
    <footer class="hcard-foot"><div><b>${c.codeUsed ? 'Code used' : esc(shareCodeOf(c))}</b><small>Retired ${date}</small></div>${c.codeUsed ? '' : qrSVG(qrPayload(c), 76)}</footer>
  </article>`;
}
