// Felt-puppet art for the barn friends (cut from the generated sheets). Every pose faces right.
const URLS = import.meta.glob('./friends/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type ArtName =
  | 'cat' | 'cat_loaf' | 'owl' | 'owl_fly' | 'owl_perch' | 'hen' | 'hen_peck' | 'hen_nest' | 'goat'
  | 'chick' | 'chick_round' | 'chick_sleep' | 'egg' | 'egg_crack' | 'egg_hatch' | 'shell_top' | 'shell_bottom'
  | 'ducks' | 'ducks_stack' | 'spider'
  | 'rabbit_sit' | 'rabbit_nibble' | 'rabbit_crouch' | 'rabbit_sleep'
  | 'bf0_open' | 'bf0_shut' | 'bf1_open' | 'bf1_shut' | 'bf2_open' | 'bf2_shut' | 'bf3_open' | 'bf3_shut' | 'bf4_open' | 'bf4_shut' | 'bf5_open' | 'bf5_shut';

export const artUrl = (n: ArtName): string => URLS[`./friends/${n}.webp`];

/** World pixels per art pixel on the ranch, per friend (so every pose of one friend keeps the same scale). */
export const ART_K = { cat: 0.19, hen: 0.17, goat: 0.19, owl: 0.19, ducks: 0.2, chick: 0.12, egg: 0.11, rabbit: 0.27, bf: 0.42 } as const;

/** An <img> for HTML screens (the barn, the album). */
export const artImg = (n: ArtName, cls = ''): string => `<img class="fr ${cls}" src="${artUrl(n)}" alt="" draggable="false">`;
