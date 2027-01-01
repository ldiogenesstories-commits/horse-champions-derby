// Jointed felt puppet horse + jockey, cut from the concept-art parts sheets.
// Each piece turns on a brass pin; a gallop cycle swings the legs, bobs the body
// and sways mane and tail. Pieces are recoloured per horse (coat) and per rider
// (silks, cap), then each pose is baked to a canvas for the broadcast to draw.
import type { HorseDef } from '../sim/types';
import type { Jockey } from './jockey';
import { COATS } from './portrait';
import { makeRng } from '../sim/rng';
import { DEFAULT_LOOK, type Look } from './horseBody';
import type { HairStyle, SilksPattern } from './jockey';
import { BOX, wornPattern, patternCloth, type PuppetView } from './coatPatterns';
import { MASKS, paintMaskBack, paintMaskFront, paintMaskSide } from './masks';

const URLS = import.meta.glob('./puppet/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const HALF = 0.5; // part images are stored at half the parts-sheet resolution

type Vec = [number, number];
interface Part {
  id: string;
  src?: string;
  parent?: string;
  /** Point on this image (parts-sheet px) that sits on the joint. */
  pivot?: Vec;
  /** Joint position on the parent image (parts-sheet px). */
  at?: Vec;
  z?: number;
  rot?: number;
  s?: number;
  /** Extra vertical squash (front view foreshortening). */
  sy?: number;
  flip?: boolean;
  /** How to recolour: coat, mane, silks, cap, or keep the art as is. */
  tint?: 'coat' | 'mane' | 'silks' | 'cap' | 'accent' | 'skin' | 'hair';
  /** Pick the image from the rider (male/female heads). */
  srcFor?: (j: Jockey | null) => string;
  far?: boolean;
  /** A face marking: only drawn on a horse that has it. */
  marking?: NonNullable<HorseDef['marking']>;
  /** Only drawn when the grooming look calls for it. */
  show?: (l: Look, j: Jockey | null) => boolean;
  /** Hair that bends to follow the skull and the crest of the neck, in every pose. */
  crest?: Crest;
  /** Locs: single ropes hanging from a line on the horse. */
  locs?: Locs;
  /** Only this outline of the image is drawn (image px), e.g. just the near ear. */
  clip?: Vec[];
  /** Drawn in code instead of from an image (e.g. hoof polish), in the parent's coordinates. */
  paint?: (g: CanvasRenderingContext2D) => void;
}

/** Hair art laid along a line on the horse, instead of pinned at one point. */
interface Crest {
  /** The line in the art where the hair is rooted (image px), from the poll to the withers. */
  root: Vec[];
  /** The same line on the horse: points on its pieces (parts-sheet px). */
  line: { on: 'head' | 'neck' | 'body' | 'chest'; p: Vec }[];
  /** How far the art reaches out from the root line, and back inside it (image px). */
  out: number;
  inn: number;
  /** Size of the hair away from the line (1 = as drawn). */
  tall: number;
  /** Tips the hair back along the neck, so it lies closer (degrees). */
  lean?: number;
  /** Hangs down from the line rather than standing off it. */
  hang?: boolean;
  /** Single pieces (circles in the art) spaced along the line, instead of one strip. */
  beads?: { at: Vec[]; r: number; n: number };
}
/** A set of locs. Each one hangs by its own weight and swings on its own beat. */
interface Locs {
  /** Where they are rooted, front to back. */
  line: Crest['line'];
  n: number;
  /** Lengths along the line (parts-sheet px), evenly spaced; each loc varies a little. */
  long: number[];
  /** Width of one loc (parts-sheet px). */
  wide: number;
  /** How far the roots stand proud of the line. */
  proud: number;
  /** How far each loc turns with the head or neck rather than hanging straight down (0 to 1), front to back. */
  follow: [number, number];
  /** How far over the roots lie toward the ears before they fall (degrees). */
  hook: number;
  /** A steady slant (degrees, + is toward the tail), front to back. */
  slant?: [number, number];
  /** How much they stream back at a run (1 = side view). */
  trail?: number;
}
// From just behind the ears, round the back of the skull and down the neck to the withers.
const CREST: Crest['line'] = [
  { on: 'head', p: [338, 98] }, { on: 'head', p: [384, 134] }, { on: 'head', p: [420, 188] },
  { on: 'neck', p: [196, 62] }, { on: 'neck', p: [244, 118] }, { on: 'neck', p: [296, 178] }, { on: 'neck', p: [340, 228] },
];
// The body art ends in a stub of thigh; leave it off, so no flap shows behind the hind leg.
const BARREL: Vec[] = [[-5, -5], [540, -5], [540, 155], [437, 160], [431, 172], [423, 184], [412, 195], [398, 205], [384, 212], [370, 216], [356, 215], [344, 212], [335, 207], [322, 200], [312, 230], [-5, 230]];
const FRONT_MANE: Vec[] = [[78, 30], [84, -2], [130, -2], [240, 60], [256, 160], [256, 250], [214, 246], [180, 222], [168, 196], [160, 165], [150, 128], [137, 92], [122, 62], [106, 42], [90, 34]];
const FRONT_CHEST: Vec[] = [[-5, -5], [79, -5], [79, 30], [90, 35], [106, 43], [122, 63], [137, 93], [150, 129], [160, 166], [168, 197], [180, 223], [214, 247], [260, 252], [260, 425], [-5, 425]];
const NEAR_EAR: Vec[] = [[130, 62], [130, 20], [139, -2], [150, 0], [168, 26], [176, 52], [172, 74], [152, 72]];

// Rider hair: one piece per style, placed on the bald head (head-image px). Hair recolours to the rider's hair colour.
const SIDE_HAIR: Record<string, { at: Vec; s: number }> = {
  short: { at: [-27, -9], s: 1 }, ponytail: { at: [-166, -9], s: 1 }, braids: { at: [-54, -9], s: 1 },
  locs: { at: [-119, -9], s: 1 }, puffs: { at: [-97, -35], s: 1 }, spiky: { at: [-53, -92], s: 1.12 },
  afro: { at: [-96, -94], s: 1.12 }, bun: { at: [-37, -95], s: 1.12 }, bob: { at: [-58, -42], s: 1.12 },
  curlytop: { at: [-68, -95], s: 1.12 }, swoop: { at: [-65, -80], s: 1.12 },
};
const FRONT_HAIR: Record<string, { at: Vec; s: number }> = {
  short: { at: [5, -73], s: 1 }, braids: { at: [-20, -44], s: 1 }, ponytail: { at: [37, -142], s: 1 },
  locs: { at: [-89, -95], s: 1 }, puffs: { at: [-126, -151], s: 1 },
};
// Styles with no front-view art yet borrow the closest one for head-on shots.
const FRONT_STAND_IN: Partial<Record<HairStyle, HairStyle>> = { spiky: 'short', afro: 'puffs', bun: 'ponytail', bob: 'short', curlytop: 'short', swoop: 'short' };
function hairParts(parent: string, prefix: string, set: Record<string, { at: Vec; s: number }>, z: number, map: (h: HairStyle) => HairStyle = (h) => h): Part[] {
  return Object.entries(set).map(([name, h]) => ({
    id: `jHair_${name}`, src: `${prefix}_hair_${name}`, parent, pivot: [0, 0] as Vec, at: h.at, s: h.s, z, tint: 'hair' as const,
    show: (_l: Look, j: Jockey | null) => map(j?.hair ?? 'short') === name,
  }));
}

/** The face markings, laid over a head, one layer each. */
const markParts = (head: 'head' | 'f_head', z: number): Part[] => (['blaze', 'star', 'snip'] as const)
  .map((m) => ({ id: `face_${m}`, src: `${head}_${m}`, parent: 'head', z, marking: m }));

// Side-on rig. Parts are listed parents-first. The horse is cut facing left; it is flipped at the root.
const SIDE: Part[] = [
  { id: 'hips' },
  { id: 'body', src: 'body', parent: 'hips', pivot: [534, 220], at: [0, 0], z: 10, tint: 'coat', clip: BARREL },
  { id: 'tail', src: 'tail', parent: 'body', pivot: [24, 70], at: [860, 118], z: 6, rot: 6, tint: 'mane', show: (l) => l.tail === 'loose' },
  { id: 'tailBraid', src: 'g_tail_braid', parent: 'body', pivot: [40, 95], at: [860, 112], z: 6, s: 0.62, rot: 18, tint: 'mane', show: (l) => l.tail === 'braid' },
  { id: 'tailBun', src: 'g_tail_bun', parent: 'body', pivot: [70, 230], at: [872, 128], z: 6, s: 0.42, tint: 'mane', show: (l) => l.tail === 'bun' },
  { id: 'bowTail', src: 'g_bow', parent: 'body', pivot: [181, 108], at: [872, 108], z: 9, s: 0.42, rot: -10, tint: 'accent', show: (l) => l.bow === 'tail' || l.bow === 'both' },
  { id: 'pad', src: 'g_pad', parent: 'body', pivot: [405, 300], at: [400, 150], z: 15, s: 0.5, tint: 'accent', show: (l) => l.pad },
  { id: 'farHindU', src: 'hind_upper', parent: 'body', pivot: [59, 48], at: [728, 368], z: 3, tint: 'coat', far: true },
  { id: 'farHindL', src: 'hind_lower', parent: 'farHindU', pivot: [301, 330], at: [301, 330], z: 4, tint: 'coat', far: true },
  { id: 'farFrontU', src: 'front_upper', parent: 'body', pivot: [216, 51], at: [168, 342], z: 3, tint: 'coat', far: true },
  { id: 'farFrontL', src: 'front_lower', parent: 'farFrontU', pivot: [78, 341], at: [78, 341], z: 4, tint: 'coat', far: true },
  { id: 'neck', src: 'neck', parent: 'body', pivot: [244, 310], at: [163, 89], z: 8, rot: -6, tint: 'coat' },
  // Manes sit behind the head and in front of the neck, rooted along the crest.
  { id: 'mane', src: 'mane', parent: 'neck', z: 10.5, tint: 'mane', show: (l) => l.mane === 'loose', crest: {
    root: [[4, 62], [30, 60], [60, 62], [95, 76], [125, 99], [150, 128], [170, 153], [188, 168], [225, 184], [268, 196]],
    line: [...CREST, { on: 'body', p: [300, 66] }], out: 128, inn: 7, tall: 0.95, lean: 14 } },
  { id: 'maneRun', src: 'g_tail_braid', parent: 'neck', z: 10.5, tint: 'mane', show: (l) => l.mane === 'running', crest: {
    root: [[8, 82], [50, 56], [95, 44], [140, 62], [180, 97], [207, 135], [243, 190], [285, 230], [335, 255], [400, 264], [460, 270], [535, 268]],
    line: [...CREST, { on: 'body', p: [310, 92] }], out: 52, inn: 48, tall: 0.62 } },
  { id: 'maneBtn', src: 'g_mane_buttons', parent: 'neck', z: 10.5, tint: 'mane', show: (l) => l.mane === 'buttons', crest: {
    root: [[0, 0], [1, 0]], line: CREST, out: 0, inn: 0, tall: 0.86, beads: { at: [[154, 31], [200, 45], [247, 64], [291, 87], [333, 115]], r: 23.5, n: 9 } } },
  // Locs fall over the near side: over the back of the jaw, the neck and the shoulder.
  { id: 'maneLocs', src: 'g_locs', parent: 'neck', z: 15.6, tint: 'mane', show: (l) => l.mane === 'locs', locs: {
    line: [{ on: 'head', p: [368, 120] }, { on: 'head', p: [402, 154] }, { on: 'neck', p: [172, 46] }, { on: 'neck', p: [230, 104] }, { on: 'neck', p: [286, 168] }, { on: 'neck', p: [350, 240] }],
    n: 21, long: [340, 430, 450, 420, 350, 260], wide: 43, proud: 8, hook: 78, follow: [0.7, 0.4] } },
  { id: 'bowMane', src: 'g_bow', parent: 'neck', pivot: [181, 108], at: [262, 128], z: 15.8, s: 0.4, rot: 38, tint: 'accent', show: (l) => l.bow === 'mane' || l.bow === 'both' },
  { id: 'head', src: 'head', parent: 'neck', pivot: [350, 300], at: [69, 91], z: 11, s: 0.92, rot: 6, tint: 'coat' },
  ...markParts('head', 11.2),
  { id: 'forelock', src: 'g_forelock', parent: 'head', pivot: [60, 40], at: [276, 92], z: 11.4, s: 0.5, rot: 14, flip: true, tint: 'mane', show: (l) => l.forelock === 'braid' },
  ...MASKS.map((m) => ({ id: `mask_${m.id}`, parent: 'head', z: 11.45, show: (l: Look) => l.mask === m.id, paint: (g: CanvasRenderingContext2D) => { g.scale(1 / HALF, 1 / HALF); paintMaskSide(g, m); } }) as Part),
  { id: 'forelockLoose', src: 'g_forelock_loose', parent: 'head', pivot: [30, 126], at: [270, 92], z: 11.4, s: 0.8, rot: 186, tint: 'mane', show: (l) => l.forelock !== 'braid' && l.mane !== 'locs' },
  { id: 'forelockLocs', src: 'g_locs', parent: 'head', z: 11.4, tint: 'mane', show: (l) => l.forelock !== 'braid' && l.mane === 'locs', locs: {
    line: [{ on: 'head', p: [196, 128] }, { on: 'head', p: [232, 104] }, { on: 'head', p: [272, 88] }], n: 7, long: [150, 215, 225], wide: 35, proud: 4, hook: 20, follow: [1, 1], slant: [-24, -34] } },
  // The near ear again, so the forelock tucks behind it.
  { id: 'earNear', src: 'head', parent: 'neck', pivot: [350, 300], at: [69, 91], z: 11.42, s: 0.92, rot: 6, tint: 'coat', clip: NEAR_EAR },
  // The flower crown is a ring round the ears: near half in front, far half behind the head.
  { id: 'crownFar', src: 'g_crown_far', parent: 'head', at: [160, 60], z: 10.8, s: 0.5, show: (l) => l.crown },
  { id: 'crown', src: 'g_crown_side', parent: 'head', at: [160, 60], z: 15.7, s: 0.5, show: (l) => l.crown },
  { id: 'shoulder', src: 'shoulder', parent: 'body', pivot: [128, 249], at: [147, 348], z: 12, tint: 'coat' },
  { id: 'hindU', src: 'hind_upper', parent: 'body', pivot: [59, 48], at: [743, 377], z: 14, tint: 'coat' },
  { id: 'hindL', src: 'hind_lower', parent: 'hindU', pivot: [301, 330], at: [301, 330], z: 15, tint: 'coat' },
  { id: 'frontU', src: 'front_upper', parent: 'body', pivot: [216, 51], at: [147, 348], z: 14, tint: 'coat' },
  { id: 'frontL', src: 'front_lower', parent: 'frontU', pivot: [78, 341], at: [78, 341], z: 15, tint: 'coat' },
  // Leg wraps and hoof polish ride on each lower leg.
  ...(['frontL', 'farFrontL', 'hindL', 'farHindL'] as const).flatMap((leg) => {
    const front = leg.toLowerCase().includes('front');
    const far = leg.startsWith('far');
    const z = far ? 4.5 : 15.5;
    const hoof: Vec = front ? [69, 680] : [288, 668];
    return [
      { id: `${leg}Wrap`, src: 'g_wrap', parent: leg, pivot: [165, 215], at: front ? [82, 515] : [298, 505], z, s: 0.4, far, show: (l: Look) => l.wraps } as Part,
      { id: `${leg}Gloss`, parent: leg, z: z + 0.1, show: (l: Look) => l.polish, paint: (g: CanvasRenderingContext2D) => {
        g.fillStyle = 'rgba(255,251,242,0.85)'; g.beginPath(); g.ellipse(hoof[0] - 14, hoof[1] - 8, 26, 10, -0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,214,90,0.5)'; g.beginPath(); g.ellipse(hoof[0] + 20, hoof[1] + 4, 12, 6, -0.3, 0, Math.PI * 2); g.fill();
      } } as Part,
    ];
  }),
  { id: 'saddle', src: 'saddle', parent: 'body', pivot: [175, 70], at: [440, 34], z: 16, s: 0.78 },
  // Jockey (cut facing right, so flipped again to ride the same way as the horse).
  { id: 'jHips', parent: 'body', at: [470, -46], s: 0.62, flip: true },
  { id: 'jThigh', src: 'j_thigh', parent: 'jHips', pivot: [86, 114], at: [0, 0], z: 22, rot: -84 },
  { id: 'jShin', src: 'j_shin', parent: 'jThigh', pivot: [76, 52], at: [48, 336], z: 21, rot: 112, s: 0.85 },
  { id: 'jBoot', src: 'j_boot', parent: 'jShin', pivot: [92, 56], at: [76, 339], z: 23, rot: -26, s: 0.8 },
  { id: 'jTorso', src: 'j_torso', parent: 'jHips', pivot: [170, 462], at: [0, 0], z: 20, rot: 56, tint: 'silks' },
  { id: 'jHead', src: 'js_head_male', srcFor: (j) => `js_head_${j?.body ?? 'male'}`, parent: 'jTorso', pivot: [168, 535], at: [175, 40], z: 19, rot: -46, s: 0.7, tint: 'skin' },
  ...hairParts('jHead', 'js', SIDE_HAIR, 19.5),
  { id: 'jCap', src: 'j_cap', parent: 'jHead', pivot: [235, 255], at: [212, 150], z: 24, s: 1, rot: 4, tint: 'cap' },
  { id: 'jUArm', src: 'j_upperarm', parent: 'jTorso', pivot: [171, 56], at: [102, 160], z: 25, rot: -88, tint: 'silks' },
  { id: 'jFArm', src: 'j_forearm', parent: 'jUArm', pivot: [60, 38], at: [66, 226], z: 26, rot: -40, tint: 'silks' },
  { id: 'jGlove', src: 'j_glove', parent: 'jFArm', pivot: [70, 30], at: [60, 210], z: 27, rot: -10 },
];
// Head-on rig: the horse charging at the camera, rider crouched behind the head.
const FRONT: Part[] = [
  { id: 'hips' },
  { id: 'chest', src: 'f_chest', parent: 'hips', pivot: [205, 420], at: [0, 0], z: 10, tint: 'coat', clip: FRONT_CHEST },
  // The mane is part of the chest art: cut off the chest, and drawn here in the mane's own colour.
  { id: 'mane', src: 'f_chest', parent: 'hips', pivot: [205, 420], at: [0, 0], z: 10.1, tint: 'mane', clip: FRONT_MANE, show: (l) => l.mane !== 'locs' },
  { id: 'maneLocs', src: 'g_locs', parent: 'chest', z: 10.2, tint: 'mane', show: (l) => l.mane === 'locs', locs: {
    line: [{ on: 'chest', p: [290, 84] }, { on: 'chest', p: [326, 128] }, { on: 'chest', p: [354, 196] }, { on: 'chest', p: [376, 270] }], n: 12, long: [470, 480, 430, 350], wide: 43, proud: 4, hook: 34, follow: [0, 0], trail: 0.45 } },
  { id: 'hindL', src: 'f_leg_l', parent: 'chest', pivot: [62, 49], at: [118, 722], z: 1, s: 0.82, tint: 'coat', far: true },
  { id: 'hindR', src: 'f_leg_r', parent: 'chest', pivot: [105, 50], at: [292, 722], z: 1, s: 0.82, tint: 'coat', far: true },
  { id: 'bootL', src: 'fj_boot_l', parent: 'chest', pivot: [180, 52], at: [22, 420], z: 2, s: 0.45 },
  { id: 'bootR', src: 'fj_boot_r', parent: 'chest', pivot: [88, 51], at: [388, 420], z: 2, s: 0.45 },
  { id: 'jHips', parent: 'chest', at: [205, 70], s: 0.5 },
  { id: 'jTorso', src: 'fj_torso', parent: 'jHips', pivot: [383, 440], at: [0, 0], z: 3, tint: 'silks' },
  { id: 'jForeL', src: 'fj_forearm_l', parent: 'jTorso', pivot: [58, 319], at: [80, 300], z: 4, rot: -40, tint: 'silks' },
  { id: 'jForeR', src: 'fj_forearm_r', parent: 'jTorso', pivot: [213, 310], at: [690, 300], z: 4, rot: 40, tint: 'silks' },
  { id: 'jGloveL', src: 'fj_glove_l', parent: 'jForeL', pivot: [75, 15], at: [60, 505], z: 11 },
  { id: 'jGloveR', src: 'fj_glove_r', parent: 'jForeR', pivot: [71, 15], at: [215, 500], z: 11 },
  { id: 'jHead', src: 'jf_head_male', srcFor: (j) => `jf_head_${j?.body ?? 'male'}`, parent: 'jTorso', pivot: [174, 440], at: [383, 40], z: 5, s: 1.05, tint: 'skin' },
  ...hairParts('jHead', 'jf', FRONT_HAIR, 5.5, (h) => FRONT_STAND_IN[h] ?? h),
  { id: 'jCap', src: 'fj_cap', parent: 'jHead', pivot: [195, 270], at: [174, 125], z: 6, s: 0.85, tint: 'cap' },
  { id: 'head', src: 'f_head', parent: 'chest', pivot: [132, 300], at: [205, 260], z: 12, tint: 'coat' },
  ...markParts('f_head', 12.2),
  { id: 'forelockLocs', src: 'g_locs', parent: 'head', z: 12.4, tint: 'mane', show: (l) => l.forelock !== 'braid' && l.mane === 'locs', locs: {
    line: [{ on: 'head', p: [92, 112] }, { on: 'head', p: [132, 98] }, { on: 'head', p: [174, 112] }], n: 7, long: [130, 200, 140], wide: 35, proud: 2, hook: 0, follow: [1, 1], slant: [-16, 18], trail: 0.1 } },
  ...MASKS.map((m) => ({ id: `mask_${m.id}`, parent: 'head', z: 12.5, show: (l: Look) => l.mask === m.id, paint: (g: CanvasRenderingContext2D) => { g.scale(1 / HALF, 1 / HALF); paintMaskFront(g, m); } }) as Part),
  { id: 'crown', src: 'g_crown_front', parent: 'head', at: [-10, 0], z: 12.6, s: 0.5, show: (l) => l.crown },
  { id: 'legL', src: 'f_leg_l', parent: 'chest', pivot: [62, 49], at: [78, 690], z: 14, tint: 'coat' },
  { id: 'legR', src: 'f_leg_r', parent: 'chest', pivot: [105, 50], at: [335, 690], z: 14, tint: 'coat' },
];
// Walking away: the rump fills the view, the head peeks over it, the front legs further back.
const BACK: Part[] = [
  { id: 'hips' },
  { id: 'rump', src: 'b_rump', parent: 'hips', pivot: [301, 300], at: [0, 0], z: 10, tint: 'coat' },
  { id: 'head', src: 'b_head', parent: 'rump', pivot: [158, 480], at: [301, 95], z: 2, s: 0.6, tint: 'coat' },
  ...MASKS.map((m) => ({ id: `mask_${m.id}`, parent: 'head', z: 2.5, show: (l: Look) => l.mask === m.id, paint: (g: CanvasRenderingContext2D) => { g.scale(1 / HALF, 1 / HALF); paintMaskBack(g, m); } }) as Part),
  { id: 'maneLocs', src: 'g_locs', parent: 'head', z: 2.55, tint: 'mane', show: (l) => l.mane === 'locs', locs: {
    line: [{ on: 'head', p: [104, 122] }, { on: 'head', p: [158, 106] }, { on: 'head', p: [212, 122] }], n: 9, long: [240, 280, 250], wide: 27, proud: 3, hook: 0, follow: [0, 0], slant: [-7, 7], trail: 0.1 } },
  { id: 'crown', src: 'g_crown_back', parent: 'head', at: [0, 0], z: 2.6, s: 0.5, show: (l) => l.crown },
  { id: 'frontL', src: 'b_front', parent: 'rump', pivot: [68, 47], at: [205, 560], z: 1, s: 0.72, tint: 'coat', far: true },
  { id: 'frontR', src: 'b_front', parent: 'rump', pivot: [68, 47], at: [380, 560], z: 1, s: 0.72, tint: 'coat', far: true },
  { id: 'legL', src: 'b_leg_l', parent: 'rump', pivot: [137, 777], at: [137, 777], z: 12, tint: 'coat' },
  { id: 'legR', src: 'b_leg_r', parent: 'rump', pivot: [449, 777], at: [449, 777], z: 12, tint: 'coat' },
  { id: 'tail', src: 'b_tail', parent: 'rump', pivot: [60, 20], at: [250, 60], z: 14, tint: 'mane' },
];
/** The same view at a gallop with the rider up: seat and boots over the rump, both heads beyond. */
const BACK_RIDE: Part[] = [
  ...BACK,
  { id: 'jBootL', src: 'fj_boot_l', parent: 'rump', pivot: [134, 40], at: [28, 250], z: 13, s: 0.62 },
  { id: 'jBootR', src: 'fj_boot_r', parent: 'rump', pivot: [134, 40], at: [574, 250], z: 13, s: 0.62 },
  { id: 'jHips', parent: 'rump', at: [301, 185], s: 0.68 },
  { id: 'jSaddle', parent: 'jHips', z: 11, paint: (g) => {
    g.beginPath(); g.ellipse(0, 10, 330, 90, 0, 0, Math.PI * 2);
    g.fillStyle = '#6B4128'; g.fill(); g.strokeStyle = '#2B2118'; g.lineWidth = 14; g.stroke();
  } },
  { id: 'jTorso', src: 'jb_torso', parent: 'jHips', pivot: [382, 440], at: [0, 0], z: 11.2, tint: 'silks' },
  { id: 'jHead', src: 'jb_head', parent: 'jTorso', pivot: [174, 440], at: [382, 60], z: 11.1, s: 1.05, tint: 'skin' },
  { id: 'jHairB', src: 'jb_hair', parent: 'jHead', pivot: [16, 10], at: [0, 0], z: 11.15, tint: 'hair' },
  ...hairParts('jHead', 'jf', FRONT_HAIR, 11.3, (h) => FRONT_STAND_IN[h] ?? h),
  { id: 'jCap', src: 'fj_cap', parent: 'jHead', pivot: [195, 270], at: [174, 150], z: 11.4, s: 0.9, tint: 'cap' },
];
const drawOrder = (parts: Part[]) => parts.filter((p) => p.src || p.paint).sort((a, b) => (a.z ?? 0) - (b.z ?? 0));

export type PuppetMode = 'gallop' | 'walk' | 'stand' | 'graze' | 'lie' | MoodMode;
/** Post-race moods and reactions (side view, looping cycles). */
export type MoodMode = 'proud' | 'dejected' | 'rattled' | 'frustrated' | 'overraced' | 'rear' | 'kick' | 'nod';
const MOOD_MODES = new Set<string>(['proud', 'dejected', 'rattled', 'frustrated', 'overraced', 'rear', 'kick', 'nod']);
type Pose = Record<string, number>;

/** Side-on joint angles (degrees; `.y` = lift in px) for a point in the cycle, ph in [0, 1). */
function sidePose(ph: number, mode: PuppetMode = 'gallop'): Pose {
  const a = ph * Math.PI * 2;
  const s = Math.sin;
  const up = (x: number) => Math.max(0, s(x));
  if (mode === 'graze') {
    return { ...REST, neck: GRAZE.neck + 2 * s(a), 'neck.x': GRAZE.x, 'neck.y': GRAZE.y, head: GRAZE.head + 3 * s(a * 2), mane: GRAZE.mane, tail: 6 * s(a) };
  }
  if (mode === 'lie') {
    return { ...LIE, tail: LIE.tail + 4 * s(a), neck: LIE.neck + 2 * s(a) };
  }
  if (MOOD_MODES.has(mode)) return { ...REST, ...STAND_FAR, ...moodPose(a, mode as MoodMode) };
  // Gallop at full stride; walk is the same cycle, gentler; stand is its rest pose.
  const k = mode === 'gallop' ? 1 : mode === 'walk' ? 0.42 : 0;
  const lift = mode === 'gallop' ? 1 : 0.3;
  // Out of a gallop the legs come back under the body.
  const r = mode === 'gallop' ? { frontU: 4, frontL: 0, hindU: -4 } : REST;
  return {
    'hips.y': -16 * lift * k * Math.abs(s(a)), hips: 4.5 * k * s(a + 0.6),
    frontU: r.frontU + 40 * k * s(a), frontL: r.frontL + 62 * k * up(a + 1.6),
    farFrontU: r.frontU + 40 * k * s(a - 0.7), farFrontL: r.frontL + 62 * k * up(a + 0.9),
    hindU: r.hindU - 36 * k * s(a + 2.4), hindL: -52 * k * up(a + 4.0),
    farHindU: r.hindU - 36 * k * s(a + 1.7), farHindL: -52 * k * up(a + 3.3),
    neck: 5 * k * s(a + 1.2), head: -4 * k * s(a + 1.2), tail: (mode === 'stand' ? 3 : 9 * k) * s(a + 0.4), mane: 7 * k * s(a + 2.2),
    'jHips.y': 6 * k * s(2 * a + 1), jTorso: 3 * k * s(2 * a + 1), jUArm: 6 * k * s(a + 0.5), jFArm: -6 * k * s(a + 0.5), jHair: 8 * k * s(2 * a + 2),
    ...(mode === 'stand' ? STAND_FAR : {}),
  };
}
/** Body language after a race. Angles in degrees; neck/head up is positive. */
function moodPose(a: number, mode: MoodMode): Pose {
  const s = Math.sin;
  const up = (x: number) => Math.max(0, s(x));
  switch (mode) {
    case 'proud': // head high, prancing on the spot, tail flagged
      return { neck: 16 + 3 * s(a), head: -10, tail: 26 + 6 * s(a * 2), mane: 8 * s(a + 1),
        frontU: -16 + 34 * up(a), frontL: 14 - 80 * up(a), farFrontU: 4 + 34 * up(a + Math.PI), farFrontL: 4 - 80 * up(a + Math.PI), 'hips.y': -6 * Math.abs(s(a)) };
    case 'dejected': // head hanging, tail limp
      return { neck: -62 + 2 * s(a), 'neck.y': 24, head: 28, tail: -16, mane: 12, hips: -1.5, 'hips.y': 4 };
    case 'rattled': // head up and back, tail clamped, trembling
      return { neck: 22 + 2 * s(a * 6), head: -16 + 2 * s(a * 6), tail: -20, hips: -2 + 1.2 * s(a * 6), frontU: -8, farFrontU: 8, 'hips.y': 1.5 * s(a * 6) };
    case 'frustrated': // stamping a front hoof, tossing the head, swishing the tail
      return { neck: -6 + 14 * up(a + 1), head: 6 - 10 * up(a + 1), tail: 24 * s(a * 2), mane: 10 * s(a + 1),
        frontU: -16 + 44 * up(a), frontL: 14 - 96 * up(a) };
    case 'overraced': // head out low, sides heaving
      return { neck: -22 + 3 * s(a * 2), head: 8, tail: 4 * s(a), 'hips.y': 5 * s(a * 2), hips: 1.5 * s(a * 2) };
    case 'nod': // a happy nod toward you
      return { neck: -14 + 18 * s(a), head: 10 - 8 * s(a), tail: 14 * s(a * 2), mane: 6 * s(a) };
    case 'rear': // up on the hind legs, forelegs pawing the air
      return { hips: 22, 'hips.y': 26, neck: 8, head: -8, tail: -6,
        frontU: 40 + 14 * s(a), frontL: -100 + 20 * s(a), farFrontU: 30 + 14 * s(a + 1.5), farFrontL: -90 + 20 * s(a + 1.5), hindU: -22, farHindU: -14, hindL: 10, farHindL: 6 };
    case 'kick': // weight on the forehand, both hind legs fire out
      return { hips: -12, 'hips.y': -6, neck: -30, head: 16, tail: 34, frontU: 6, farFrontU: 14,
        hindU: 18 - 56 * up(a), hindL: -30 * up(a), farHindU: 30 - 52 * up(a), farHindL: -26 * up(a) };
  }
}
const REST = { frontU: -16, frontL: 14, farFrontU: -16, farFrontL: 14, hindU: 18, farHindU: 18 };
// Standing still, the far legs stand a little apart from the near ones so all four hooves show.
const STAND_FAR = { farFrontU: 4, farFrontL: 4, farHindU: 32, farHindL: -6 };
const GRAZE = { neck: -80, head: 18, mane: 16, x: -150, y: 70 };
const LIE = { 'hips.y': 300, hips: 0, frontU: -78, frontL: 150, farFrontU: -70, farFrontL: 140, hindU: 82, hindL: -150, farHindU: 76, farHindL: -140, neck: 8, head: 4, tail: 20, mane: 0 };

/** Head-on: legs lift and fold toward the camera (shorter as they come up), head and rider bob. */
function frontPose(ph: number, mode: PuppetMode = 'gallop'): Pose {
  const a = ph * Math.PI * 2;
  const s = Math.sin;
  const up = (x: number) => Math.max(0, s(x));
  const k = mode === 'gallop' ? 1 : mode === 'walk' ? 0.4 : 0;
  const leg = (id: string, off: number, lift: number, out: number) => ({
    [`${id}.y`]: -lift * k * up(a + off), [`${id}.sy`]: 1 - 0.24 * k * up(a + off), [id]: out * k * up(a + off),
  });
  return {
    'hips.y': -18 * k * Math.abs(s(a)), hips: 1.5 * k * s(a + 0.6),
    ...leg('legL', 0, 120, 7), ...leg('legR', mode === 'gallop' ? 0.9 : Math.PI, 120, -7),
    ...leg('hindL', 2.3, 70, 4), ...leg('hindR', 3.2, 70, -4),
    'head.y': 14 * k * s(a + 1.2), head: 2 * k * s(a),
    'jHips.y': 8 * k * s(2 * a + 1), 'bootL.y': 6 * k * s(2 * a + 1), 'bootR.y': 6 * k * s(2 * a + 1),
  };
}

/** Walking away: hind feet lift and fold away from the camera, tail swishes, head nods. */
function backPose(ph: number, mode: PuppetMode = 'walk'): Pose {
  const a = ph * Math.PI * 2;
  const s = Math.sin;
  const up = (x: number) => Math.max(0, s(x));
  const k = mode === 'gallop' ? 1 : mode === 'walk' ? 0.5 : 0;
  const leg = (id: string, off: number, lift: number) => ({ [`${id}.y`]: -lift * k * up(a + off), [`${id}.sy`]: 1 - 0.3 * k * up(a + off) });
  return {
    'hips.y': -10 * k * Math.abs(s(a)), hips: 2 * k * s(a),
    ...leg('legL', 0, 110), ...leg('legR', Math.PI, 110), ...leg('frontL', Math.PI / 2, 70), ...leg('frontR', -Math.PI / 2, 70),
    tail: 8 * s(a + 0.5), 'head.y': 10 * k * s(2 * a),
  };
}

interface Rig { parts: Part[]; pose: (ph: number, mode?: PuppetMode) => Pose; flip: boolean; fit: (W: number, H: number, base: number) => { k: number; root: Vec } }
const RIGS = {
  side: { parts: SIDE, pose: sidePose, flip: true, fit: (W: number, H: number, base: number) => { const k = (0.98 * W) / 1850; return { k, root: [W / 2 - 75 * k, base * H - 893 * k] as Vec }; } },
  back: { parts: BACK, pose: backPose, flip: false, fit: (W: number, H: number, base: number) => { const k = (0.9 * H) / 1340; return { k, root: [W / 2, base * H - 886 * k] as Vec }; } },
  backRide: { parts: BACK_RIDE, pose: (ph: number) => backPose(ph, 'gallop'), flip: false, fit: (W: number, H: number, base: number) => { const k = (0.9 * H) / 1800; return { k, root: [W / 2, base * H - 886 * k] as Vec }; } },
  front: { parts: FRONT, pose: frontPose, flip: false, fit: (W: number, H: number, base: number) => { const k = (0.9 * H) / 1800; return { k, root: [W / 2, base * H - 1023 * k] as Vec }; } },
} satisfies Record<string, Rig>;

// ---------- 2D affine [a, b, c, d, e, f] ----------
type M = [number, number, number, number, number, number];
const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const T = (x: number, y: number): M => [1, 0, 0, 1, x, y];
const S = (x: number, y: number): M => [x, 0, 0, y, 0, 0];
const R = (deg: number): M => { const r = deg * Math.PI / 180; const c = Math.cos(r); const s = Math.sin(r); return [c, s, -s, c, 0, 0]; };

// ---------- loading & recolouring ----------
let base: Promise<Map<string, HTMLImageElement>> | null = null;
function loadBase(): Promise<Map<string, HTMLImageElement>> {
  if (!base) {
    base = Promise.all(Object.entries(URLS).map(([path, url]) => new Promise<[string, HTMLImageElement]>((res, rej) => {
      const img = new Image();
      img.onload = () => res([path.replace(/^.*\//, '').replace('.webp', ''), img]);
      img.onerror = rej;
      img.src = url;
    }))).then((e) => new Map(e));
  }
  return base;
}

const hexRgb = (hex: string): [number, number, number] => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Recolour felt to a new colour while keeping its texture and shading: each pixel's brightness
 * relative to the art's base colour scales the target colour. Only saturated warm felt is
 * changed, so white socks, the blaze, eyes, hooves' shine and brass pins stay as drawn.
 */
type Kind = 'coat' | 'mane' | 'silks' | 'cap' | 'accent' | 'skin' | 'hair';
const DEEP_L = 74;
function recolour(img: HTMLImageElement, target: string, kind: Kind, dark = 1, alt?: { target: string; mask: Uint8ClampedArray; deep?: string }, cloth?: Uint8ClampedArray): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, c.width, c.height);
  const p = id.data;
  const [tr, tg, tb] = hexRgb(target);
  // Base brightness of the art's felt: chestnut coat, brown mane, orange silks.
  const baseL = kind === 'coat' ? 118 : kind === 'mane' ? 72 : kind === 'accent' ? 88 : kind === 'skin' ? 112 : kind === 'hair' ? 46 : 140;
  const [ar, ag, ab] = alt ? hexRgb(alt.target) : [0, 0, 0];
  // Speckled coats: the darkest felt (hooves, the mane drawn into the front view) takes the mane colour.
  const deep = alt?.deep ? hexRgb(alt.deep) : null;
  const keep = target === '';
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue;
    let r = p[i], gg = p[i + 1], b = p[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const sat = mx === 0 ? 0 : (mx - mn) / mx;
    const warm = r >= gg && gg >= b * 0.85; // reds, oranges, browns
    // The pink tongue keeps its colour on every coat.
    const tongue = kind === 'coat' && r > 150 && b > gg * 0.82 && sat > 0.3;
    const brass = gg / (r || 1) > 0.7 && b / (r || 1) < 0.62 && r > 130;
    // Accents (bows, pads) are dyed red felt: any strongly coloured pixel takes the new colour.
    const L = lum(r, gg, b);
    // Hair is near-black felt; skin is warm but not the pink lips or white eyes.
    const dyed = kind === 'accent' ? sat > 0.45 && mx > 90
      : kind === 'hair' ? L < 140 && sat < 0.5
      : kind === 'skin' ? warm && sat > 0.2 && L > 45
      : warm && !brass && !tongue && sat > 0.28;
    if (deep && dyed && L < DEEP_L) {
      const k = Math.min(1.5, (L / 68) ** 2.2); // falls off fast, so outlines stay dark brown
      if (L < 42) { p[i] = r * dark; p[i + 1] = gg * dark; p[i + 2] = b * dark; continue; }
      r = deep[0] * k; gg = deep[1] * k; b = deep[2] * k;
    } else if (!keep && dyed) {
      const k = Math.min(2.2, L / baseL);
      if (cloth) { r = cloth[i] * k; gg = cloth[i + 1] * k; b = cloth[i + 2] * k; } else {
      const useAlt = alt && alt.mask[i + 3] > 128;
      r = (useAlt ? ar : tr) * k; gg = (useAlt ? ag : tg) * k; b = (useAlt ? ab : tb) * k;
      }
    }
    p[i] = Math.min(255, r * dark); p[i + 1] = Math.min(255, gg * dark); p[i + 2] = Math.min(255, b * dark);
  }
  g.putImageData(id, 0, 0);
  return c;
}

/** Where the speckles go on one coat piece: the same spots every time for the same piece. */
function spotMask(piece: string, w: number, h: number): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  let seed = 7;
  for (const ch of piece) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rng = makeRng(seed);
  // Thick freckles on the rump and shoulder, lighter ones along the body, a sprinkle on the face and legs.
  const [gap, min, max, bare] = /hind_upper|shoulder|rump|b_leg/.test(piece) ? [24, 3, 9.5, 0.1]
    : /body|chest|neck/.test(piece) ? [26, 2.8, 8, 0.2] : [23, 2, 4.6, 0.3];
  g.fillStyle = '#000';
  for (let y = gap / 2, row = 0; y < h; y += gap, row++) {
    for (let x = row % 2 ? gap : gap / 2; x < w + gap / 2; x += gap) {
      if (rng() < bare) continue;
      const r = min + rng() * rng() * (max - min) * 1.6; // mostly small, a few big
      g.beginPath();
      g.ellipse(x + (rng() - 0.5) * gap * 0.8, y + (rng() - 0.5) * gap * 0.8, r, r * (0.6 + rng() * 0.35), rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  }
  return g.getImageData(0, 0, w, h).data;
}

/** Where the second silks colour goes, as an alpha mask the size of the piece. */
function patternMask(pattern: SilksPattern, w: number, h: number): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.strokeStyle = '#000';
  const u = Math.max(w, h);
  if (pattern === 'hoops') for (let y = h * 0.12; y < h; y += h / 4) g.fillRect(0, y, w, h / 9);
  if (pattern === 'stripes') for (let x = w * 0.08; x < w; x += w / 5) g.fillRect(x, 0, w / 11, h);
  if (pattern === 'halves') g.fillRect(w / 2, 0, w / 2, h);
  if (pattern === 'sash') { g.lineWidth = u / 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.stroke(); }
  if (pattern === 'quarters') { g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); }
  if (pattern === 'checks') { const s = u / 6; for (let y = 0, r = 0; y < h; y += s, r++) for (let x = (r % 2) * s; x < w; x += s * 2) g.fillRect(x, y, s, s); }
  if (pattern === 'spots') { const s = u / 4; for (let y = s / 2, r = 0; y < h + s; y += s * 0.8, r++) for (let x = (r % 2) * s / 2; x < w + s; x += s) { g.beginPath(); g.arc(x, y, s * 0.22, 0, Math.PI * 2); g.fill(); } }
  if (pattern === 'bolt') { g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.3, h * 0.55); g.lineTo(w * 0.52, h * 0.55); g.lineTo(w * 0.38, h); g.lineTo(w * 0.78, h * 0.4); g.lineTo(w * 0.55, h * 0.4); g.lineTo(w * 0.75, 0); g.closePath(); g.fill(); }
  if (pattern === 'chevron') {
    g.lineWidth = u / 12;
    for (let y = -h * 0.2; y < h; y += h / 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(w / 2, y + w * 0.3); g.lineTo(w, y); g.stroke(); }
  }
  if (pattern === 'diamonds' || pattern === 'stars') {
    const step = u / 4;
    for (let row = 0, y = step / 2; y < h + step; y += step * 0.85, row++) {
      for (let x = (row % 2) * step / 2; x < w + step; x += step) {
        g.beginPath();
        const r = step * (pattern === 'stars' ? 0.3 : 0.36);
        const n = pattern === 'stars' ? 10 : 4;
        for (let k = 0; k < n; k++) {
          const a = -Math.PI / 2 + (k * Math.PI * 2) / n;
          const rr = pattern === 'stars' && k % 2 ? r * 0.45 : r;
          g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
        }
        g.closePath(); g.fill();
      }
    }
  }
  return g.getImageData(0, 0, w, h).data;
}

type Src = HTMLImageElement | HTMLCanvasElement;

/** The images for one horse + rider, recoloured. Chestnut coats keep the original felt. */
async function partsFor(def: HorseDef, j: Jockey | null, order: Part[], look: Look = DEFAULT_LOOK, breathe?: () => Promise<unknown>): Promise<Map<string, Src>> {
  const imgs = await loadBase();
  const pat = wornPattern(def);
  const under = def.speckled ?? COATS[def.coat ?? 'bay'];
  const coat = pat ? pat.base(under) : under;
  const natural = !def.speckled && !pat && (def.coat ?? 'bay') === 'chestnut';
  const out = new Map<string, Src>();
  const shares = pat ? clothShares(patternCloth(pat.id, coat, viewOf(order)), order) : null;
  for (const p of order) {
    const key = p.id;
    if (!p.src) continue;
    if (p.show && !p.show(look, j)) continue;
    const img = imgs.get(p.srcFor ? p.srcFor(j) : p.src)!;
    const dark = p.far ? 0.72 : 1;
    if (breathe && p.tint) await breathe();
    let src: Src = img;
    if (p.tint === 'coat') src = def.speckled ? recolour(img, coat.body, 'coat', dark, { target: def.speckled.dot, mask: spotMask(p.src, img.naturalWidth, img.naturalHeight), deep: coat.mane })
      : shares ? recolour(img, coat.body, 'coat', dark, undefined, shares(p, img.naturalWidth, img.naturalHeight))
      : natural && !p.far ? img : recolour(img, natural ? '' : coat.body, 'coat', dark);
    else if (p.tint === 'mane') src = natural ? img : recolour(img, coat.mane, 'mane');
    else if (p.tint === 'silks') src = recolour(img, j?.primary ?? '#D96C2C', 'silks', 1, j && j.pattern !== 'solid' ? { target: j.secondary, mask: patternMask(j.pattern, img.naturalWidth, img.naturalHeight) } : undefined);
    else if (p.tint === 'skin') src = j ? recolour(img, j.skin, 'skin') : img;
    else if (p.tint === 'hair') src = recolour(img, j?.hairColor ?? '#1E1714', 'hair');
    else if (p.tint === 'cap') src = recolour(img, j?.cap ?? '#D96C2C', 'cap');
    else if (p.tint === 'accent') src = recolour(img, (p.id === 'pad' ? look.padColor ?? '' : look.bowColor) || def.color, 'accent', dark);
    else if (p.far) src = recolour(img, '', 'coat', dark);
    out.set(key, src);
  }
  return out;
}

const viewOf = (order: Part[]): PuppetView => (order.some((p) => p.id === 'chest') ? 'front' : order.some((p) => p.src === 'body') ? 'side' : 'back');
/** Cuts each piece's share out of the pattern, lined up as the horse stands at rest, so it runs on across the joints. */
function clothShares(cloth: HTMLCanvasElement, order: Part[]): (p: Part, w: number, h: number) => Uint8ClampedArray {
  const view = viewOf(order);
  const rig: Rig = view === 'back' && order.some((p) => /^j[A-Z]/.test(p.id)) ? RIGS.backRide : RIGS[view];
  const world = poseWorld({ ...rig, flip: false }, 0, 'stand', 1, [0, 0]);
  return (p, w, h) => {
    const m = world.get(p.id)!;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const det = m[0] * m[3] - m[1] * m[2];
    // Piece pixels (half size) <- piece units <- horse units.
    g.setTransform(HALF, 0, 0, HALF, 0, 0);
    g.transform(m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det);
    g.drawImage(cloth, BOX.x, BOX.y, BOX.w, BOX.h);
    return g.getImageData(0, 0, w, h).data;
  };
}

/** World matrix of every part for one pose. */
function poseWorld(rig: Rig, ph: number, mode: PuppetMode, k: number, root: Vec, extra?: Pose): Map<string, M> {
  let po = rig.pose(ph, mode);
  // Extra adjustments replace a joint's value, except body height, which adds on.
  if (extra) po = { ...po, ...extra, 'hips.y': (po['hips.y'] ?? 0) + (extra['hips.y'] ?? 0) };
  const get = (key: string, d = 0) => po[key] ?? d;
  const world = new Map<string, M>();
  for (const p of rig.parts) {
    let m: M;
    if (!p.parent) {
      m = mul(T(root[0], root[1] + get('hips.y') * k), mul(S(rig.flip ? -k : k, k), R(get('hips'))));
    } else {
      const at = p.at ?? [0, 0];
      m = mul(world.get(p.parent)!, T(at[0] + get(`${p.id}.x`), at[1] + get(`${p.id}.y`)));
      m = mul(m, R((p.rot ?? 0) + get(p.id)));
      const s = (p.s ?? 1) * get(`${p.id}.s`, 1);
      m = mul(m, S(p.flip ? -s : s, s * (p.sy ?? 1) * get(`${p.id}.sy`, 1)));
      if (p.pivot) m = mul(m, T(-p.pivot[0], -p.pivot[1]));
    }
    world.set(p.id, m);
  }
  return world;
}

// ---------- hair laid along the crest ----------
/** `n + 1` evenly spaced points on a smooth line through `pts`, each with its unit direction, plus the length. */
function smoothLine(pts: Vec[], n: number, span = 3): { p: Vec[]; t: Vec[]; len: number } {
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const dense: Vec[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < 12; j++) {
      const u = j / 12;
      const f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u);
      dense.push([f(0), f(1)]);
    }
  }
  dense.push(pts[pts.length - 1]);
  const run = [0];
  for (let i = 1; i < dense.length; i++) run.push(run[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const len = run[run.length - 1];
  const p: Vec[] = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const want = (len * i) / n;
    while (j < dense.length - 2 && run[j + 1] < want) j++;
    const u = (want - run[j]) / (run[j + 1] - run[j] || 1);
    p.push([dense[j][0] + (dense[j + 1][0] - dense[j][0]) * u, dense[j][1] + (dense[j + 1][1] - dense[j][1]) * u]);
  }
  // Directions are taken over a wide span, so the hair fans out evenly round bends.
  const t = p.map((_, i): Vec => { const a = p[Math.max(0, i - span)], b = p[Math.min(n, i + span)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  return { p, t, len };
}

/** Draws one triangle of the art onto a triangle of the canvas. */
function drawTri(g: CanvasRenderingContext2D, src: Src, s: [Vec, Vec, Vec], d: [Vec, Vec, Vec]): void {
  const [[x0, y0], [x1, y1], [x2, y2]] = s;
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (!det) return;
  const f = (q: 0 | 1): Vec => [((d[1][q] - d[0][q]) * (y2 - y0) - (d[2][q] - d[0][q]) * (y1 - y0)) / det, ((d[2][q] - d[0][q]) * (x1 - x0) - (d[1][q] - d[0][q]) * (x2 - x0)) / det];
  const [a, c] = f(0), [b, e] = f(1);
  // Grown a little from its middle, evenly on every side, so no seams show between triangles.
  const e0 = Math.hypot(d[1][0] - d[2][0], d[1][1] - d[2][1]), e1 = Math.hypot(d[0][0] - d[2][0], d[0][1] - d[2][1]), e2 = Math.hypot(d[0][0] - d[1][0], d[0][1] - d[1][1]);
  const per = e0 + e1 + e2;
  const area = Math.abs((d[1][0] - d[0][0]) * (d[2][1] - d[0][1]) - (d[2][0] - d[0][0]) * (d[1][1] - d[0][1])) / 2;
  if (area < 0.05) return;
  const cx = (e0 * d[0][0] + e1 * d[1][0] + e2 * d[2][0]) / per, cy = (e0 * d[0][1] + e1 * d[1][1] + e2 * d[2][1]) / per;
  const up = Math.min(3, 1 + (1.1 * per) / (2 * area));
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.beginPath();
  for (const [x, y] of d) g.lineTo(cx + (x - cx) * up, cy + (y - cy) * up);
  g.clip();
  g.setTransform(a, b, c, e, d[0][0] - a * x0 - c * y0, d[0][1] - b * x0 - e * y0);
  g.drawImage(src, 0, 0);
  g.restore();
}

/** Lays hair art along its line on the horse. `sway` tips it back and forth (degrees), `k` is the canvas scale. */
function layHair(g: CanvasRenderingContext2D, src: Src, h: Crest, world: Map<string, M>, sway: number, k: number): void {
  const all = h.line.map(({ on, p }) => { const m = world.get(on)!; return { on, at: [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]] as Vec }; });
  // A foal's big head covers the top of the neck: skip neck points the skull has already passed.
  const nape = all.filter((q) => q.on === 'head').pop()!.at, end = all[all.length - 1].at;
  const line = all.filter((q) => q.on === 'head' || (q.at[0] - nape[0]) * (end[0] - nape[0]) + (q.at[1] - nape[1]) * (end[1] - nape[1]) > 0.06 * ((end[0] - nape[0]) ** 2 + (end[1] - nape[1]) ** 2)).map((q) => q.at);
  const m = world.get(h.line[0].on)!;
  const side = m[0] * m[3] - m[1] * m[2] < 0 ? -1 : 1; // the horse is flipped to face right
  const grow = (Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) / (0.92 * k)); // foals: bigger head, bigger hair
  const size = (h.tall * k * grow) / HALF;
  if (h.beads) {
    const { at, r, n } = h.beads;
    const L = smoothLine(line, n - 1);
    for (let i = n - 1; i >= 0; i--) {
      const [cx, cy] = at[i % at.length];
      g.save();
      g.setTransform(size * side, 0, 0, size, L.p[i][0], L.p[i][1]);
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
      g.drawImage(src, -cx, -cy);
      g.restore();
    }
    return;
  }
  const N = 26, V = 3;
  // Hanging hair falls straight down, but goes half way with the neck when the head drops, so it stays off the face.
  const nk = world.get('neck')!;
  const nl = Math.hypot(nk[2], nk[3]) || 1;
  const ux = -nk[2] / nl + side * 0.12, uy = -nk[3] / nl - 1;
  const up: Vec = [ux / Math.hypot(ux, uy), uy / Math.hypot(ux, uy)];
  const A = smoothLine(h.root, N);
  const B = smoothLine(line, N, 8);
  const tip = ((sway + (h.lean ?? 0)) * Math.PI / 180) * side;
  const s: Vec[][] = [], d: Vec[][] = [];
  for (let i = 0; i <= N; i++) {
    const [ax, ay] = A.t[i], [bx, by] = B.t[i];
    // "Out" from the line: up and away from the horse, or for hanging hair straight up (so "inside" is down).
    const ao: Vec = h.hang ? [0, -1] : [ay, -ax];
    let bo: Vec = [by * side, -bx * side];
    if (h.hang) { bo = up; }
    const c = Math.cos(tip * (h.hang ? 0.5 : 1)), q = Math.sin(tip * (h.hang ? 0.5 : 1));
    bo = [bo[0] * c - bo[1] * q, bo[0] * q + bo[1] * c];
    s.push([]); d.push([]);
    for (let j = 0; j <= V; j++) {
      const v = -h.inn + ((h.out + h.inn) * j) / V;
      s[i].push([A.p[i][0] + ao[0] * v, A.p[i][1] + ao[1] * v]);
      d[i].push([B.p[i][0] + bo[0] * v * size, B.p[i][1] + bo[1] * v * size]);
    }
  }
  for (let i = N - 1; i >= 0; i--) for (let j = 0; j < V; j++) {
    drawTri(g, src, [s[i][j], s[i + 1][j], s[i][j + 1]], [d[i][j], d[i + 1][j], d[i][j + 1]]);
    drawTri(g, src, [s[i + 1][j], s[i + 1][j + 1], s[i][j + 1]], [d[i + 1][j], d[i + 1][j + 1], d[i][j + 1]]);
  }
}

const LOC_KINDS = 5; // ropes side by side on the sheet
/** Hangs a set of locs. `ph` is the point in the stride, so they swing and trail at a run. */
function hangLocs(g: CanvasRenderingContext2D, src: Src, h: Locs, world: Map<string, M>, k: number, sway: number, mode: PuppetMode, ph: number): void {
  const place = (on: string, p: Vec): Vec => { const m = world.get(on)!; return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; };
  const L = smoothLine(h.line.map((q) => place(q.on, q.p)), h.n - 1, 2);
  const m0 = world.get(h.line[0].on)!;
  const side = m0[0] * m0[3] - m0[1] * m0[2] < 0 ? -1 : 1;
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
  const H = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  const cw = w / LOC_KINDS;
  const lerp = (a: number[], t: number) => { const x = t * (a.length - 1); const i = Math.min(a.length - 2, Math.floor(x)); return a[i] + (a[i + 1] - a[i]) * (x - i); };
  // Angle of a piece's own "down" from straight down, as it is turned (0 when standing).
  const turned = (on: string, rest: number) => { const m = world.get(on); return !m ? 0 : Math.atan2(-m[2] * side, m[3]) - rest * Math.PI / 180; };
  const turn = { head: turned('head', 0), neck: turned('neck', -6), body: 0, chest: 0 };
  const trail = (mode === 'gallop' ? 26 : mode === 'walk' ? 5 : 0) * (h.trail ?? 1);
  const rng = makeRng(41);
  const all = L.p.map((p, i) => {
    const t = i / (h.n - 1);
    return { p, i, t, kind: (i * 2 + (i % 3 === 0 ? 1 : 0)) % LOC_KINDS, len: lerp(h.long, t) * (0.74 + rng() * 0.42), wide: h.wide * (0.8 + rng() * 0.34), off: (rng() - 0.5) * 9, beat: rng() * 1.6, up: rng() };
  });
  // Every other loc hangs behind, so they overlap like real ones.
  for (const pass of [1, 0]) for (const q of all) {
    if (q.i % 2 !== pass) continue;
    const [tx, ty] = L.t[q.i];
    const out: Vec = [ty * side, -tx * side];
    const lift = (h.proud * (0.7 + 0.6 * q.up) + (pass ? 5 : 0)) * k;
    const on = q.t < 0.25 && h.line[0].on === 'head' ? 'head' : h.line[Math.round(q.t * (h.line.length - 1))].on;
    const lean = turn[on] * (h.follow[0] + (h.follow[1] - h.follow[0]) * q.t);
    const slant = h.slant ? h.slant[0] + (h.slant[1] - h.slant[0]) * q.t : 0;
    const S = 18;
    const cut = (j: number) => (j / S) ** 1.45; // short pieces at the root, where it bends most
    const hook = h.hook * Math.min(1, 0.25 + q.t * 5) * (0.75 + 0.5 * q.up);
    const mid: Vec[] = [[q.p[0] + out[0] * lift, q.p[1] + out[1] * lift]];
    const len = q.len * k;
    const dir: Vec[] = [];
    for (let j = 0; j <= S; j++) {
      const f = cut(j);
      // + swings toward the tail.
      const deg = q.off * (1 - f * 0.6) + slant * (1 - f * 0.35) + trail * (0.25 + f) + sway * (0.3 + 1.4 * f) * Math.cos(q.beat * f) + (trail ? 5 * Math.sin(ph * Math.PI * 4 - f * 2.6 - q.beat) : 0) + 6.5 * Math.sin(f * (4.5 + q.up * 3) + q.beat * 4) * Math.min(1, f * 3) - hook * Math.exp(-((f / 0.085) ** 1.4));
      const a = deg * Math.PI / 180 - lean;
      dir.push([Math.sin(a) * side, Math.cos(a)]);
      const step = j < S ? (cut(j + 1) - f) * len : 0;
      if (j < S) mid.push([mid[j][0] + dir[j][0] * step, mid[j][1] + dir[j][1] * step]);
    }
    // Short slices, each turned to its own angle and overlapping a little, so bends stay smooth.
    const x0 = q.kind * cw;
    const sx = (q.wide * k) / cw, sy = len / H;
    for (let j = 0; j < S; j++) {
      const y0 = H * cut(j), y1 = H * cut(j + 1);
      const [dx, dy] = dir[j];
      const [nx, ny] = dir[j + 1];
      const lap = Math.min(H * 0.03, 1.5 / sy + (0.3 * q.wide * k * Math.abs(dx * ny - dy * nx)) / sy);
      const from = Math.max(0, y0 - (j ? lap / 2 : 0)), to = Math.min(H, y1 + lap);
      g.setTransform(dy * sx, -dx * sx, dx * sy, dy * sy, mid[j][0], mid[j][1]);
      g.drawImage(src, x0, from, cw, to - from, -cw / 2, from - y0, cw, to - from);
    }
  }
}

function bake(rig: Rig, parts: Map<string, Src>, order: Part[], frames: number, W: number, H: number, mode: PuppetMode, base: number, look: Look = DEFAULT_LOOK, j: Jockey | null = null, extra?: Pose, phase = 0): HTMLCanvasElement[] {
  const { k, root } = rig.fit(W, H, base);
  return Array.from({ length: frames }, (_, f) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const world = poseWorld(rig, phase + f / frames, mode, k, root, extra);
    const sway = rig.pose(phase + f / frames, mode).mane ?? 0;
    for (const p of order) {
      if (p.show && !p.show(look, j)) continue;
      const m = world.get(p.id)!;
      g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      if (p.paint) { g.save(); p.paint(g); g.restore(); continue; }
      const src = parts.get(p.id)!;
      if (p.locs) { hangLocs(g, src, p.locs, world, k, sway, mode, phase + f / frames); continue; }
      if (p.crest) { layHair(g, src, p.crest, world, sway, k); continue; }
      const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (p.clip) {
        g.save(); g.beginPath(); for (const [x, y] of p.clip) g.lineTo(x / HALF, y / HALF); g.clip();
        g.drawImage(src, 0, 0, w / HALF, h / HALF); g.restore(); continue;
      }
      g.drawImage(src, 0, 0, w / HALF, h / HALF);
    }
    return c;
  });
}

/** Rider pieces (jockey, boots) and tack only appear when there is a rider. */
const isTack = (p: Part) => /^(j[A-Z]|boot|saddle)/.test(p.id);
const orderFor = (parts: Part[], def: HorseDef, rider: boolean) => drawOrder(parts).filter((p) => (rider || !isTack(p)) && (!p.marking || p.marking === (def.marking ?? 'none')));

export interface PuppetOpts {
  mode?: PuppetMode;
  /** Where the hooves sit, as a fraction of the height. */
  base?: number;
  /** Grooming look (mane, tail, bows, extras); defaults to the horse's own. */
  look?: Look;
  /** How grown up (0 = newborn foal, 1 = full grown): foals get a bigger head and shorter legs. Side-on only. */
  grow?: number;
}

/** Foal proportions for a growth fraction g (0..1): big head, short chubby legs. */
function growPose(g: number, mode: PuppetMode): Pose {
  const f = 1 - Math.max(0, Math.min(1, g));
  if (f <= 0) return {};
  const head = { 'head.s': 1 + 0.45 * f, 'neck.s': 1 - 0.12 * f };
  // Lying or grazing keeps the grown-up pose; only the head is bigger.
  if (mode === 'lie' || mode === 'graze') return head;
  const leg = 1 - LEG_CUT * f;
  return {
    ...head,
    'hips.y': HIP_DROP * f,
    'frontU.s': leg, 'farFrontU.s': leg, 'hindU.s': leg, 'farHindU.s': leg,
  };
}
/** How much shorter a newborn's legs are, and how far its body drops to keep the hooves on the ground. */
const LEG_CUT = 0.35;
const HIP_DROP = 210;

/**
 * Bake `frames` side-on poses for one horse (and rider, if given) onto canvases sized
 * width × (width·290/320): centred, facing right, hooves on 93% of the height by default.
 */
export async function puppetFrames(def: HorseDef, j: Jockey | null, frames: number, width: number, o: PuppetOpts = {}): Promise<HTMLCanvasElement[]> {
  const order = orderFor(SIDE, def, !!j);
  const look = { ...DEFAULT_LOOK, ...(o.look ?? def.look ?? {}) };
  return bake(RIGS.side, await partsFor(def, j, order, look), order, frames, width, Math.round(width * 290 / 320), o.mode ?? 'gallop', o.base ?? 0.93, look, j, o.grow !== undefined && o.grow < 1 ? growPose(o.grow, o.mode ?? 'gallop') : undefined);
}

/**
 * The same gallop poses plus one big close-up, drawn a piece at a time with a pause between
 * each, so it can happen while something else is moving on screen.
 */
export async function puppetGently(def: HorseDef, j: Jockey | null, o: { frames: number; width: number; base: number; close: number; closePhase: number }, breathe: () => Promise<unknown>): Promise<{ run: HTMLCanvasElement[]; close: HTMLCanvasElement }> {
  const order = orderFor(SIDE, def, !!j);
  const look = { ...DEFAULT_LOOK, ...(def.look ?? {}) };
  const parts = await partsFor(def, j, order, look, breathe);
  const pose = (w: number, base: number, phase: number) => bake(RIGS.side, parts, order, 1, w, Math.round(w * 290 / 320), 'gallop', base, look, j, undefined, phase)[0];
  const run: HTMLCanvasElement[] = [];
  for (let i = 0; i < o.frames; i++) { await breathe(); run.push(pose(o.width, o.base, i / o.frames)); }
  await breathe();
  return { run, close: pose(o.close, 0.93, o.closePhase) };
}

/** Head-on or from behind, rider up, drawn a piece at a time like `puppetGently`. */
export async function puppetEndOn(view: 'front' | 'back', def: HorseDef, j: Jockey, frames: number, width: number, height: number, breathe: () => Promise<unknown>): Promise<HTMLCanvasElement[]> {
  const rig = view === 'front' ? RIGS.front : RIGS.backRide;
  const order = orderFor(rig.parts, def, true);
  const look = { ...DEFAULT_LOOK, ...(def.look ?? {}) };
  const parts = await partsFor(def, j, order, look, breathe);
  const out: HTMLCanvasElement[] = [];
  for (let i = 0; i < frames; i++) { await breathe(); out.push(bake(rig, parts, order, 1, width, height, 'gallop', 0.96, look, j, undefined, i / frames)[0]); }
  return out;
}

/** Head-on poses, width × height, hooves on 96% of the height by default. */
export async function puppetFrontFrames(def: HorseDef, j: Jockey | null, frames: number, width: number, height: number, o: PuppetOpts = {}): Promise<HTMLCanvasElement[]> {
  const order = orderFor(FRONT, def, !!j);
  const look = { ...DEFAULT_LOOK, ...(o.look ?? {}) };
  return bake(RIGS.front, await partsFor(def, j, order, look), order, frames, width, height, o.mode ?? 'gallop', o.base ?? 0.96, look, j);
}

/** Walking-away poses (no rider), width × height, hooves on 96% of the height by default. */
export async function puppetBackFrames(def: HorseDef, frames: number, width: number, height: number, o: PuppetOpts = {}): Promise<HTMLCanvasElement[]> {
  const order = orderFor(BACK, def, false);
  const look = { ...DEFAULT_LOOK, ...(o.look ?? {}) };
  return bake(RIGS.back, await partsFor(def, null, order, look), order, frames, width, height, o.mode ?? 'walk', o.base ?? 0.96, look);
}

/** Where the middle of the head is on a standing side-on puppet baked at `width`, and how wide the head is (canvas px). */
export function puppetHeadSpot(width: number, base = 0.93): { x: number; y: number; size: number } {
  const { k, root } = RIGS.side.fit(width, Math.round(width * 290 / 320), base);
  const m = poseWorld(RIGS.side, 0, 'stand', k, root).get('head')!;
  // The head art is 458 × 504 parts-sheet px.
  const xs: number[] = []; const ys: number[] = [];
  for (const [px, py] of [[0, 0], [458, 0], [0, 504], [458, 504]]) { xs.push(m[0] * px + m[2] * py + m[4]); ys.push(m[1] * px + m[3] * py + m[5]); }
  const w = Math.max(...xs) - Math.min(...xs); const h = Math.max(...ys) - Math.min(...ys);
  return { x: Math.min(...xs) + w / 2, y: Math.min(...ys) + h / 2, size: Math.max(w, h) };
}

/**
 * Where the four hooves sit on a standing side-on puppet baked at `width` (canvas px):
 * near front, far front, near hind, far hind. For tap targets (picking hooves).
 */
export function puppetHoofPoints(width: number, base = 0.93): Vec[] {
  const H = Math.round(width * 290 / 320);
  const { k, root } = RIGS.side.fit(width, H, base);
  const world = poseWorld(RIGS.side, 0, 'stand', k, root);
  const at = (id: string, p: Vec): Vec => { const m = world.get(id)!; return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; };
  return [at('frontL', [69, 680]), at('farFrontL', [69, 680]), at('hindL', [288, 668]), at('farHindL', [288, 668])];
}
