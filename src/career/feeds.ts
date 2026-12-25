// Feeds: a weekly rotating feed board and each horse's tastes.
// Every week the board offers 3 free meals (one staple, two others) plus one special
// food that costs Horse Dollars. Bought or won foods go to the treat bag and keep.
// Each horse has a taste for every food, from "hates it" to "favourite", hidden
// until it tries that food.

export type StatKey = 'speed' | 'stamina' | 'accel' | 'guts' | 'gate' | 'agility';
export type FoodId =
  | 'hay' | 'oats' | 'carrots'
  | 'alfalfa' | 'beets' | 'bananas' | 'barley' | 'peppermints' | 'celery' | 'apples' | 'clover' | 'bran'
  | 'watermelon' | 'molasses' | 'flaxseed' | 'chamomile' | 'brittle'
  | 'goldenOats' | 'honeyMash' | 'starfruit' | 'rainbowCarrot'
  | 'moonMelon' | 'roseHip' | 'pumpkin';
export type Tier = 'staple' | 'common' | 'uncommon' | 'rare' | 'event';

export interface Food { name: string; ico: string; effect: string; tier: Tier; price?: number; stat?: StatKey; event?: string }

export const FOODS: Record<FoodId, Food> = {
  hay: { name: 'Hay', ico: '🌾', effect: 'Fatigue −15', tier: 'staple' },
  oats: { name: 'Oats', ico: '🥣', effect: 'Next drill gains +25%', tier: 'staple' },
  carrots: { name: 'Carrots', ico: '🥕', effect: 'Trust +2', tier: 'staple' },
  alfalfa: { name: 'Alfalfa', ico: '🌿', effect: 'Next Stamina drill +40%', tier: 'common', stat: 'stamina' },
  beets: { name: 'Sugar Beets', ico: '🟣', effect: 'Next Speed drill +40%', tier: 'common', stat: 'speed' },
  bananas: { name: 'Bananas', ico: '🍌', effect: 'Next Acceleration drill +40%', tier: 'common', stat: 'accel' },
  barley: { name: 'Barley', ico: '🌾', effect: 'Next Guts drill +40%', tier: 'common', stat: 'guts' },
  peppermints: { name: 'Peppermints', ico: '🍬', effect: 'Next Gate drill +40%', tier: 'common', stat: 'gate' },
  celery: { name: 'Celery Crunch', ico: '🥬', effect: 'Next Agility drill +40%', tier: 'common', stat: 'agility' },
  apples: { name: 'Apples', ico: '🍎', effect: '+5 Confidence next race', tier: 'common' },
  clover: { name: 'Clover Bundle', ico: '🍀', effect: 'Fatigue −10, Trust +1', tier: 'common' },
  bran: { name: 'Bran Mash', ico: '🥣', effect: 'Fatigue −20', tier: 'common' },
  watermelon: { name: 'Watermelon Slice', ico: '🍉', effect: 'Fatigue −20, +3 Confidence next race', tier: 'uncommon', price: 3000 },
  molasses: { name: 'Molasses Crunch', ico: '🍯', effect: 'Next drill +60%, but Fatigue +10', tier: 'uncommon', price: 9000 },
  flaxseed: { name: 'Flaxseed', ico: '✨', effect: 'Glossy coat: +3 Confidence next race, Trust +1', tier: 'uncommon', price: 3000 },
  chamomile: { name: 'Chamomile Mash', ico: '🌼', effect: 'Calm: Fatigue −10, +4 Confidence next race', tier: 'uncommon', price: 3500 },
  brittle: { name: 'Peanut Brittle', ico: '🥜', effect: 'Every drill this week +15%', tier: 'uncommon', price: 16500 },
  goldenOats: { name: 'Golden Oats', ico: '✨', effect: 'Next drill +50%', tier: 'rare', price: 10000 },
  honeyMash: { name: 'Honey Mash', ico: '🍯', effect: 'Fatigue −30, Trust +2', tier: 'rare', price: 8000 },
  starfruit: { name: 'Starfruit', ico: '⭐', effect: "Raises a stat's hidden peak by 3", tier: 'rare', price: 37500 },
  rainbowCarrot: { name: 'Rainbow Carrot', ico: '🌈', effect: 'Trust +4, reveals what your horse needs', tier: 'rare', price: 10000 },
  moonMelon: { name: 'Moon Melon', ico: '🌙', effect: '+8 Confidence next race', tier: 'event', event: 'Night' },
  roseHip: { name: 'Rose Hip Tea', ico: '🌹', effect: 'Trust +3', tier: 'event', event: 'Rose' },
  pumpkin: { name: 'Pumpkin', ico: '🎃', effect: 'Fatigue −25, Trust +1', tier: 'event', event: 'Harvest' },
};

/** Strong foods that speed up training: a horse can have one of these a week, bought or earned. */
export const TRAINING_FOODS: FoodId[] = ['goldenOats', 'molasses', 'brittle'];

const ALL = Object.keys(FOODS) as FoodId[];
const byTier = (t: Tier) => ALL.filter((f) => FOODS[f].tier === t);

// ---------- seeded randomness ----------
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed: number) { let s = seed || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }
function shuffle<T>(a: T[], r: () => number): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// ---------- the weekly board ----------
export interface Board { free: FoodId[]; special: FoodId; price: number }

/** This week's board for this horse (the same all week; changes when the week does). */
export function weeklyBoard(horseId: string, week: number, eventName?: string): Board {
  const r = rng(hash(`${horseId}:${week}`));
  const staple = shuffle(byTier('staple'), r)[0];
  const pool = shuffle(byTier('common'), r);
  const free: FoodId[] = [staple, pool[0], pool[1]];
  // Event weeks bring their themed food; otherwise a free uncommon now and then.
  const ev = eventName && byTier('event').find((f) => FOODS[f].event && eventName.includes(FOODS[f].event!));
  if (ev) free[2] = ev;
  else if (r() < 0.2) free[2] = shuffle(byTier('uncommon'), r)[0];
  const special = r() < 0.25 ? shuffle(byTier('rare'), r)[0] : shuffle(byTier('uncommon').filter((f) => !free.includes(f)), r)[0];
  return { free, special, price: FOODS[special].price ?? 3000 };
}

// ---------- tastes ----------
export type Taste = 'hates' | 'dislikes' | 'neutral' | 'likes' | 'favourite';
export const TASTE: Record<Taste, { mult: number; trust: number; tag: string; label: string }> = {
  hates: { mult: 0.25, trust: -2, tag: '✖', label: 'Hates it' },
  dislikes: { mult: 0.5, trust: -1, tag: '👎', label: "Doesn't like it much" },
  neutral: { mult: 1, trust: 0, tag: '', label: 'Eats it' },
  likes: { mult: 1, trust: 1, tag: '♥', label: 'Likes it' },
  favourite: { mult: 1.25, trust: 2, tag: '♥♥', label: 'Favourite' },
};

// A horse's favourite leans on its Need (what it craves in life).
const FAV_BY_NEED: Record<string, FoodId[]> = {
  lazy: ['carrots', 'beets', 'bananas'],
  intense: ['oats', 'alfalfa', 'barley'],
  social: ['hay', 'clover', 'apples'],
  loner: ['hay', 'celery', 'bran'],
  showoff: ['carrots', 'peppermints', 'apples'],
};

/** Every food's taste for one horse: 1 favourite, 1 hated, 2 disliked, 5 liked, the rest neutral. */
export function tastesFor(horseId: string, need = 'social'): Record<FoodId, Taste> {
  const r = rng(hash(`taste:${horseId}`));
  const favs = FAV_BY_NEED[need] ?? FAV_BY_NEED.social;
  const fav = favs[Math.floor(r() * favs.length)];
  const out = Object.fromEntries(ALL.map((f) => [f, 'neutral'])) as Record<FoodId, Taste>;
  out[fav] = 'favourite';
  // Rares and event foods are treats nobody hates.
  const everyday = shuffle(ALL.filter((f) => f !== fav && !['rare', 'event'].includes(FOODS[f].tier)), r);
  out[everyday[0]] = 'hates';
  out[everyday[1]] = 'dislikes';
  out[everyday[2]] = 'dislikes';
  for (const f of shuffle(ALL.filter((f) => out[f] === 'neutral'), r).slice(0, 5)) out[f] = 'likes';
  return out;
}

/** What the horse does when it eats, by taste. */
export function tasteLine(name: string, food: string, t: Taste, firstTime: boolean): string {
  const f = food.toLowerCase();
  switch (t) {
    case 'hates': return `${name} HATES ${f}! Spat most of it out.`;
    case 'dislikes': return `${name} doesn't like ${f} very much. Picked at it.`;
    case 'likes': return `${name} likes ${f}!`;
    case 'favourite': return firstTime ? `${name} LOVES ${f}! Favourite found.` : `${name} gobbles up its favourite!`;
    default: return `${name} ate all of the ${f}.`;
  }
}
