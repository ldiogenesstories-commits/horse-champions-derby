// Paper-cut horse bust, drawn from the horse's visible genetics (coat + face
// marking) and wearing a bridle in its silks color. Placeholder for the painted,
// layered portrait the final art will use; same inputs, so it swaps in cleanly.
import { esc } from '../net/clean';
import type { HorseDef } from '../sim/types';
import { wornPattern } from './coatPatterns';

export const COATS = {
  bay: { body: '#8A5A36', shade: '#6B4329', mane: '#2B2118' },
  chestnut: { body: '#B0602F', shade: '#8C4A22', mane: '#7A3A1A' },
  grey: { body: '#BDB7AD', shade: '#9C968C', mane: '#6E6A64' },
  black: { body: '#3A3431', shade: '#25211F', mane: '#141110' },
  palomino: { body: '#D9A85B', shade: '#B98A45', mane: '#F4E9D0' },
  // Rare coats
  dapple: { body: '#8E9AA6', shade: '#6C7884', mane: '#E9EDF0' },
  roan: { body: '#A8676B', shade: '#864C50', mane: '#4A2B2D' },
} as const;

const BUST = '22,140 38,72 50,44 60,30 57,13 68,25 78,29 104,61 109,70 104,79 88,81 78,77 70,80 66,98 78,140';
let clipN = 0;
/** The rare coat on the bust: the same idea as the full horse, simple enough to read when tiny. */
function patternBust(def: HorseDef, c: { body: string; shade: string; mane: string }): string {
  const id = wornPattern(def)?.id;
  if (!id) return '';
  const light = parseInt(c.body.slice(1, 3), 16) > 150;
  let art = '';
  if (id === 'patchwork') {
    const thread = light ? '#7A4A28' : '#FFF6E0';
    art = `<path d="M20 112 L48 104 L52 140 L20 140Z" fill="#6E8F8C"/><path d="M48 104 L70 96 L80 140 L52 140Z" fill="#EADBC0" opacity=".55"/><path d="M36 76 L62 70 L70 96 L48 104 L30 108Z" fill="${light ? '#B5654A' : '#D9B36A'}"/><path d="M42 56 L64 48 L62 70 L36 76Z" fill="#FFF6E0" opacity=".28"/>
      <path d="M20 112 L48 104 L70 96 M48 104 L52 140 M36 76 L62 70 L70 96 M62 70 L64 48 M42 56 L64 48" fill="none" stroke="${thread}" stroke-width="1.6" stroke-dasharray="4 2.5"/>`;
  } else if (id === 'snowcap') {
    art = `<path d="M16 100 Q34 92 44 104 T66 108 T90 112 L90 144 L16 144Z" fill="#FFFDF6"/>${[[34, 112, 3.4], [47, 118, 2.6], [58, 114, 3], [40, 128, 3.2], [55, 130, 3.4], [68, 122, 2.4], [30, 134, 2.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.shade}"/>`).join('')}`;
  } else if (id === 'starry') {
    art = [[52, 62, 3.6], [60, 88, 4.2], [42, 98, 3.4], [54, 116, 4], [36, 124, 3.2], [68, 60, 2.8], [84, 66, 2.2]].map(([x, y, r]) => `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3}Z" fill="#FFD76A"/>`).join('')
      + [[58, 74], [46, 82], [50, 104], [62, 104], [40, 112], [62, 128], [74, 70], [66, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#E8ECFF"/>`).join('');
  } else if (id === 'marble') {
    art = [64, 78, 92, 106, 120, 134].map((y, i) => `<path d="M14 ${y} q12 -8 24 0 t24 0 t24 -${2 + i}" fill="none" stroke="${i % 2 ? c.shade : '#FFFFFF'}" stroke-width="${i % 2 ? 3 : 4}" opacity=".7"/>`).join('');
  } else if (id === 'goldstitch') {
    art = '<path d="M24 118 L44 106 L58 112 L76 104 M44 106 L48 82 L62 74 L60 52 M58 112 L62 140 M48 82 L34 90" fill="none" stroke="#E3B04B" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
  } else {
    const petal = light ? '#D9688A' : '#FFF6E0';
    art = [[54, 64, 3.6], [50, 92, 5], [38, 114, 4], [60, 118, 5], [44, 132, 3.6]].map(([x, y, r]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="${-r * 0.7}" rx="${r * 0.5}" ry="${r * 0.62}" transform="rotate(${a})" fill="${petal}"/>`).join('')}<circle r="${r * 0.42}" fill="#F2B632"/></g>`).join('');
  }
  const clip = `pc${++clipN}`;
  return `<clipPath id="${clip}"><polygon points="${BUST}"/></clipPath><g clip-path="url(#${clip})">${art}</g>`;
}

export function portraitSVG(def: HorseDef, size = 96): string {
  const plain = def.speckled ?? COATS[def.coat ?? 'bay'];
  const c = wornPattern(def)?.base(plain) ?? plain;
  const m = def.marking ?? 'none';
  const marking =
    m === 'blaze' ? '<polygon points="73,33 79,31 103,63 98,68" fill="#FFFBF2"/>'
    : m === 'star' ? '<polygon points="76,35 79,39 76,43 73,39" fill="#FFFBF2"/>'
    : m === 'snip' ? '<ellipse cx="103" cy="71" rx="3" ry="4" fill="#FFFBF2"/>'
    : '';
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="Portrait of ${esc(def.name)}">
  <circle cx="60" cy="60" r="58" fill="${esc(def.color)}"/>
  <circle cx="60" cy="60" r="58" fill="#FFFBF2" opacity="0.22"/>
  <g transform="translate(-4 8) scale(0.88)" style="filter: drop-shadow(2px 3px 0 rgba(43,33,24,.3))">
    <polygon points="22,140 38,72 50,44 60,30 57,13 68,25 78,29 104,61 109,70 104,79 88,81 78,77 70,80 66,98 78,140" fill="${c.body}"/>
    <polygon points="66,98 70,80 78,77 88,81 78,140" fill="${c.shade}"/>
    ${spotsBust(def)}${patternBust(def, c)}
    ${maneBust(def, c)}
    <polygon points="57,13 68,25 62,27" fill="${c.shade}"/>
    ${marking}
    <circle cx="76" cy="46" r="2.6" fill="#141110"/>
    <circle cx="76.8" cy="45.2" r="0.8" fill="#FFFBF2"/>
    <ellipse cx="101" cy="69" rx="1.6" ry="1.2" fill="#141110"/>
    <g stroke="#FFFBF2" stroke-width="4.5" fill="none" stroke-linecap="round"><path d="M68 38 L84 76"/><path d="M92 58 L86 80"/></g>
    <g stroke="${esc(def.color)}" stroke-width="3" fill="none" stroke-linecap="round"><path d="M68 38 L84 76"/><path d="M92 58 L86 80"/></g>
    ${extrasBust(def, c)}
  </g>
</svg>`;
}

/** Speckles on the bust, for a horse that has them. */
function spotsBust(def: HorseDef): string {
  if (!def.speckled) return '';
  const dot = def.speckled.dot;
  return [[58, 60, 2.4], [53, 74, 3], [62, 84, 2], [46, 92, 2.8], [57, 100, 3.2], [48, 108, 2], [69, 55, 1.7], [82, 62, 1.6], [73, 68, 2.1], [90, 72, 1.3], [66, 42, 1.4], [60, 70, 1.5], [64, 95, 1.8], [52, 86, 1.6], [66, 62, 1.3]]
    .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.75}" transform="rotate(${x * 7} ${x} ${y})" fill="${dot}"/>`).join('');
}

// Crest of the neck in the bust, withers to poll; mane styles follow it.
const CREST: [number, number][] = [[35, 84], [40, 71], [45, 60], [50, 50], [55, 41], [59, 33]];

function maneBust(def: HorseDef, c: { mane: string; shade: string }): string {
  const style = def.look?.mane ?? 'loose';
  if (style === 'running') return CREST.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="4.2" transform="rotate(-62 ${x} ${y})" fill="${i % 2 ? c.shade : c.mane}" stroke="#2B2118" stroke-width="1"/>`).join('');
  if (style === 'buttons') return CREST.map(([x, y]) => `<circle cx="${x - 1}" cy="${y}" r="4.3" fill="${c.mane}" stroke="#2B2118" stroke-width="1"/>`).join('');
  if (style === 'locs') return CREST.map(([x, y], i) => `<path d="M${x} ${y} q-7 ${10 - i} -5 ${20 - i * 1.5}" stroke="#2B2118" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M${x} ${y} q-7 ${10 - i} -5 ${20 - i * 1.5}" stroke="${i % 2 ? c.shade : c.mane}" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="3 1.5"/>`).join('');
  return `<polygon points="38,72 50,44 60,30 62,36 52,50 44,76 32,104" fill="${c.mane}"/>`;
}

function extrasBust(def: HorseDef, c: { mane: string; shade: string }): string {
  const l = def.look;
  if (!l) return '';
  let out = '';
  out += l.forelock === 'braid'
    ? [[64, 27], [66, 32], [68, 37]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="3.6" fill="${i % 2 ? c.shade : c.mane}" stroke="#2B2118" stroke-width="0.8"/>`).join('')
    : `<path d="M60 23 L68 25 L72 38 L67 35 L64 40 Z" fill="${c.mane}"/>`;
  if (l.crown) {
    out += [[50, 24, '#F7A8B8'], [57, 16, '#FFD23F'], [65, 15, '#FFFBF2'], [73, 21, '#F7A8B8'], [45, 32, '#9CC3D5']]
      .map(([x, y, col]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((r) => `<ellipse cy="-3.2" rx="2.4" ry="3.2" transform="rotate(${r})" fill="${col}" stroke="#2B2118" stroke-width="0.6"/>`).join('')}<circle r="1.7" fill="#E2A93B"/></g>`).join('');
  }
  if (l.bow === 'mane' || l.bow === 'both') {
    const bc = l.bowColor || def.color;
    out += `<g transform="translate(52 30) rotate(-20)"><polygon points="0,0 -10,-7 -10,7" fill="${bc}" stroke="#2B2118" stroke-width="1.5"/><polygon points="0,0 10,-7 10,7" fill="${bc}" stroke="#2B2118" stroke-width="1.5"/><circle r="3.5" fill="${bc}" stroke="#2B2118" stroke-width="1.5"/></g>`;
  }
  return out;
}
