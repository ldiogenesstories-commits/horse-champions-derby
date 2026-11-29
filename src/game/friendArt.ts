// Felt-puppet art for the barn friends (cut from the generated sheets). Every pose faces right.
const URLS = import.meta.glob('./friends/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type ArtName =
  | 'cat' | 'cat_loaf' | 'owl' | 'owl_fly' | 'hen' | 'hen_peck' | 'hen_nest' | 'goat'
  | 'chick' | 'chick_round' | 'chick_sleep' | 'egg' | 'egg_crack' | 'egg_hatch' | 'shell_top' | 'shell_bottom'
  | 'ducks' | 'ducks_stack' | 'spider';

export const artUrl = (n: ArtName): string => URLS[`./friends/${n}.webp`];

/** World pixels per art pixel on the ranch, per friend (so every pose of one friend keeps the same scale). */
export const ART_K = { cat: 0.19, hen: 0.17, goat: 0.19, owl: 0.19, ducks: 0.2, chick: 0.12, egg: 0.11 } as const;

/** An <img> for HTML screens (the barn, the album). */
export const artImg = (n: ArtName, cls = ''): string => `<img class="fr ${cls}" src="${artUrl(n)}" alt="" draggable="false">`;
