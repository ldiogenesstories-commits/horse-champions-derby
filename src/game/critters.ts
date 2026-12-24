// Barn friends: paper-cut critters that move into the stable over time,
// plus the weaver spider's web notes and the rosette wall.
import { artImg, artUrl, type ArtName } from './friendArt';

export type FriendId = 'cat' | 'spider' | 'hen' | 'owl' | 'goat' | 'ducks' | 'chick';

export interface FriendInfo {
  id: FriendId;
  name: string;
  kind: string;
  unlock: string; // how you earn it (shown in the album)
  lines: string[]; // what happens when you tap it
}

export const FRIENDS: FriendInfo[] = [
  { id: 'cat', name: 'Biscuit', kind: 'barn cat', unlock: 'Win your first race', lines: ['Biscuit purrs and kneads the hay.', 'Biscuit blinks slowly at you. That means love.', 'Biscuit is pretending not to watch the horse. Biscuit is watching the horse.'] },
  { id: 'spider', name: 'Willa', kind: 'weaver spider', unlock: 'Reach Trust 25', lines: ['Willa is busy spinning. Read her web!', 'Willa waves three of her eight legs.', 'Willa says the web is a first draft.'] },
  { id: 'hen', name: 'Clementine', kind: 'speckled hen', unlock: 'Win 3 races', lines: ['Clementine pecks at a stray oat.', 'Bawk! Clementine found a button.', 'Clementine supervises the hay. Sternly.'] },
  { id: 'owl', name: 'Professor Hoot', kind: 'barn owl', unlock: 'Win a Night Race', lines: ['Professor Hoot opens one eye. Hoo.', 'Professor Hoot approves of night racing.', 'The Professor is napping. Do not tell him it is daytime.'] },
  { id: 'goat', name: 'Pickles', kind: 'pygmy goat', unlock: "Discover your horse's favourite food", lines: ['Pickles is trying to eat the nameplate.', 'Pickles headbutts the hay bale. It deserved it.', 'Pickles and your horse are sharing a snack.'] },
  { id: 'ducks', name: 'The Puddle Twins', kind: 'ducklings', unlock: 'Score an S in the Swim Session', lines: ['Peep peep! The twins followed you from the pool.', 'The Puddle Twins waddle in a tiny line.', 'One twin sits on the other twin. Teamwork.'] },
  {
    id: 'chick', get name() { return chickName; }, kind: 'chick', unlock: "Clementine's egg hatches",
    get lines() { return [`${chickName} peeps and hops after Clementine.`, `${chickName} tries to peck a stray oat. Almost.`, `${chickName} falls asleep mid-peep.`]; },
  },
];

let chickName = 'Little Chick';
/** The name the player gave Clementine's chick. */
export function setChickName(n: string): void { chickName = n || 'Little Chick'; }

const INK = '#2B2118';

const BARN_POSE: Record<FriendId, ArtName> = { cat: 'cat', spider: 'spider', hen: 'hen', owl: 'owl_perch', goat: 'goat', ducks: 'ducks', chick: 'chick' };

/** A friend's portrait as an <img> (the barn, the album). `pose` overrides the default. */
export const critterHTML = (id: FriendId, pose?: ArtName): string => artImg(pose ?? BARN_POSE[id]);

/** Willa's web, with a word woven into it. state: idle, working (weaving a new word), fresh (just finished). */
export function webSVG(note: string, state: 'idle' | 'working' | 'fresh' = 'idle'): string {
  const spokes = [0, 30, 60, 90].map((a) => {
    const r = (a * Math.PI) / 180;
    return `<path d="M0 0 L${(Math.cos(r) * 118).toFixed(1)} ${(Math.sin(r) * 118).toFixed(1)}" stroke="#FFFBF2" stroke-width="1" opacity="0.8"/>`;
  }).join('');
  const rings = [26, 46, 66, 86, 104].map((rad) => {
    const pts = [0, 30, 60, 90].map((a) => { const r = (a * Math.PI) / 180; return `${(Math.cos(r) * rad).toFixed(1)},${(Math.sin(r) * rad).toFixed(1)}`; });
    return `<polyline points="${pts.join(' ')}" fill="none" stroke="#FFFBF2" stroke-width="1" opacity="0.7"/>`;
  }).join('');
  const label = state === 'working' ? "Willa is weaving a new word" : `Willa's web says: ${note}`;
  return `<svg viewBox="0 0 120 92" width="132" height="101" class="web-svg ${state}" aria-label="${label}">
    ${spokes}${rings}
    <text x="62" y="54" text-anchor="middle" transform="rotate(32 62 54)" class="web-word">${note}</text>
    ${state === 'working' ? '<path class="web-new-thread" d="M30 20 C50 30 60 44 86 66 M44 14 C60 30 74 40 96 50" stroke="#FFFBF2" stroke-width="1.2" fill="none"/>' : ''}
    ${state === 'fresh' ? '<g class="web-sparkle" fill="#FFD23F"><path d="M22 30 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/><path d="M96 74 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z"/><path d="M70 22 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z"/></g>' : ''}
    <g transform="translate(100 62)"><g class="spider">
      <path d="M0 -8 V-70" stroke="#FFFBF2" stroke-width="0.8" opacity="0.9"/>
      <image href="${artUrl('spider')}" x="-14" y="-9.5" width="28" height="19.3"/>
    </g></g>
  </svg>`;
}

/** A prize rosette for the stall wall. */
export function rosetteSVG(color: string, special = false): string {
  const petals = Array.from({ length: 10 }, (_, i) => `<ellipse cx="0" cy="-8" rx="3.6" ry="6" transform="rotate(${i * 36})" fill="${color}" stroke="${INK}" stroke-width="0.8"/>`).join('');
  return `<svg viewBox="-14 -14 28 40" width="20" height="29"><path d="M-6 6 L-9 25 L-4 21 L-2 26 L0 8 M6 6 L9 25 L4 21 L2 26 L0 8" fill="${color}" stroke="${INK}" stroke-width="0.8"/>${petals}<circle r="5.5" fill="${special ? '#FFD23F' : '#FFFBF2'}" stroke="${INK}" stroke-width="1"/>${special ? '<path d="M0 -3 l1 2.2 2.4 .3 -1.8 1.6 .5 2.4 -2.1 -1.2 -2.1 1.2 .5 -2.4 -1.8 -1.6 2.4 -.3z" fill="#C8452D"/>' : '<text y="2.2" text-anchor="middle" font-size="6" font-weight="900" fill="#2B2118">1</text>'}</svg>`;
}
