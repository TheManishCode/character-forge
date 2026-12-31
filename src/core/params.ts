/**
 * The parameter set. Every character in the library is one of these objects;
 * nothing about a character is stored as geometry, so a saved character is a
 * few hundred bytes of JSON and any parameter can be driven live.
 */

export const MONK_TONES: { step: number; hex: string; name: string }[] = [
  { step: 1, hex: '#f6ede4', name: 'Monk 1' },
  { step: 2, hex: '#f3e7db', name: 'Monk 2' },
  { step: 3, hex: '#f7ead0', name: 'Monk 3' },
  { step: 4, hex: '#eadaba', name: 'Monk 4' },
  { step: 5, hex: '#d7bd96', name: 'Monk 5' },
  { step: 6, hex: '#a07e56', name: 'Monk 6' },
  { step: 7, hex: '#825c43', name: 'Monk 7' },
  { step: 8, hex: '#604134', name: 'Monk 8' },
  { step: 9, hex: '#3a312a', name: 'Monk 9' },
  { step: 10, hex: '#292420', name: 'Monk 10' },
];

export const HAIR_COLORS = [
  { hex: '#1b1512', name: 'black' },
  { hex: '#2c211b', name: 'off-black' },
  { hex: '#4a3226', name: 'dark brown' },
  { hex: '#6b4a32', name: 'brown' },
  { hex: '#8d6135', name: 'chestnut' },
  { hex: '#b08048', name: 'light brown' },
  { hex: '#c9a15f', name: 'dark blonde' },
  { hex: '#dcc08a', name: 'blonde' },
  { hex: '#9c4a2a', name: 'auburn' },
  { hex: '#a8a29a', name: 'ash grey' },
  { hex: '#d8d4cd', name: 'white' },
];

export type HairStyleId =
  | 'short-crop' | 'buzz' | 'side-part' | 'curly-short' | 'coils'
  | 'afro' | 'long-straight' | 'long-wavy' | 'bun' | 'ponytail' | 'braids' | 'bald';

export type GarmentSlot = 'top' | 'outer' | 'bottom' | 'shoes';
export type TopId = 'none' | 'tshirt' | 'shirt' | 'tank' | 'hoodie';
export type OuterId = 'none' | 'jacket' | 'blazer';
export type BottomId = 'none' | 'trousers' | 'shorts' | 'skirt';
export type ShoesId = 'none' | 'sneakers' | 'boots';

export interface OutfitSpec {
  top: TopId;
  outer: OuterId;
  bottom: BottomId;
  shoes: ShoesId;
  topColor: string;
  outerColor: string;
  bottomColor: string;
  shoesColor: string;
}

export type AncestryId =
  | 'west-african'
  | 'east-african'
  | 'south-asian'
  | 'east-asian'
  | 'southeast-asian'
  | 'european'
  | 'latin-american'
  | 'pacific';

export interface CharacterParams {
  /** 0 female, 1 male. Continuous, so the body morphs rather than swapping. */
  sex: number;
  /** Metres, 1.45 to 2.05. */
  height: number;
  /** 0 lean to 1 heavy. */
  build: number;
  /** 0 soft to 1 defined. */
  muscle: number;
  shoulderWidth: number;
  hipWidth: number;
  /** 0.9 to 1.1, scales arm and leg length. */
  limbLength: number;
  torsoLength: number;
  neckLength: number;
  headScale: number;
  /** 1 to 10 on the Monk Skin Tone Scale. */
  skinTone: number;
  /** Which MakeHuman race blend the body shape comes from. */
  ancestry: AncestryId;
  faceWidth: number;
  jawWidth: number;
  chinLength: number;
  cheekbone: number;
  browRidge: number;
  noseWidth: number;
  noseBridge: number;
  noseLength: number;
  lipFullness: number;
  eyeSize: number;
  eyeSpacing: number;
  eyeTilt: number;
  earSize: number;
  hairStyle: HairStyleId;
  hairColor: string;
  /** 0 clean shaven to 1 full beard. */
  facialHair: number;
  outfit: OutfitSpec;
}

export const DEFAULT_PARAMS: CharacterParams = {
  sex: 1,
  height: 1.75,
  build: 0.42,
  muscle: 0.45,
  shoulderWidth: 0.5,
  hipWidth: 0.5,
  limbLength: 1,
  torsoLength: 1,
  neckLength: 1,
  headScale: 1,
  skinTone: 5,
  ancestry: 'european',
  faceWidth: 0.5,
  jawWidth: 0.5,
  chinLength: 0.5,
  cheekbone: 0.5,
  browRidge: 0.5,
  noseWidth: 0.5,
  noseBridge: 0.5,
  noseLength: 0.5,
  lipFullness: 0.5,
  eyeSize: 0.5,
  eyeSpacing: 0.5,
  eyeTilt: 0.5,
  earSize: 0.5,
  hairStyle: 'short-crop',
  hairColor: '#2c211b',
  facialHair: 0,
  outfit: {
    top: 'tshirt',
    outer: 'none',
    bottom: 'trousers',
    shoes: 'sneakers',
    topColor: '#3f4a56',
    outerColor: '#2b2f36',
    bottomColor: '#2a3038',
    shoesColor: '#e8e6e1',
  },
};

/**
 * Shape presets. These are stylistic starting points built from published
 * anthropometric ranges for facial and body variation, not a claim to depict
 * any specific person or to be a scientific classification. Treat the name as
 * a label on a starting point, and edit from there.
 */
export const ANCESTRY_PRESETS: { id: string; label: string; patch: Partial<CharacterParams> }[] = [
  {
    id: 'west-african',
    label: 'West African',
    patch: { ancestry: 'west-african', skinTone: 8, faceWidth: 0.62, jawWidth: 0.6, cheekbone: 0.66, browRidge: 0.55, noseWidth: 0.78, noseBridge: 0.35, noseLength: 0.55, lipFullness: 0.78, eyeSize: 0.55, eyeSpacing: 0.55, hairStyle: 'coils', hairColor: '#1b1512', facialHair: 0.3 },
  },
  {
    id: 'east-african',
    label: 'East African',
    patch: { ancestry: 'east-african', skinTone: 8, faceWidth: 0.42, jawWidth: 0.4, cheekbone: 0.6, browRidge: 0.45, noseWidth: 0.55, noseBridge: 0.45, noseLength: 0.62, lipFullness: 0.68, eyeSize: 0.58, eyeSpacing: 0.52, hairStyle: 'coils', hairColor: '#1b1512', facialHair: 0.2 },
  },
  {
    id: 'south-asian',
    label: 'South Asian',
    patch: { ancestry: 'south-asian', skinTone: 6, faceWidth: 0.54, jawWidth: 0.52, cheekbone: 0.56, browRidge: 0.52, noseWidth: 0.62, noseBridge: 0.45, noseLength: 0.55, lipFullness: 0.6, eyeSize: 0.6, eyeSpacing: 0.52, eyeTilt: 0.5, hairStyle: 'side-part', hairColor: '#1b1512', facialHair: 0.35 },
  },
  {
    id: 'east-asian',
    label: 'East Asian',
    patch: { ancestry: 'east-asian', skinTone: 3, faceWidth: 0.6, jawWidth: 0.48, cheekbone: 0.62, browRidge: 0.35, noseWidth: 0.48, noseBridge: 0.28, noseLength: 0.42, lipFullness: 0.52, eyeSize: 0.46, eyeSpacing: 0.56, eyeTilt: 0.62, hairStyle: 'short-crop', hairColor: '#1b1512', facialHair: 0.1 },
  },
  {
    id: 'southeast-asian',
    label: 'Southeast Asian',
    patch: { ancestry: 'southeast-asian', skinTone: 5, faceWidth: 0.58, jawWidth: 0.54, cheekbone: 0.6, browRidge: 0.42, noseWidth: 0.66, noseBridge: 0.35, noseLength: 0.48, lipFullness: 0.6, eyeSize: 0.54, eyeSpacing: 0.54, eyeTilt: 0.56, hairStyle: 'short-crop', hairColor: '#2c211b', facialHair: 0.15 },
  },
  {
    id: 'european',
    label: 'European',
    patch: { ancestry: 'european', skinTone: 2, faceWidth: 0.46, jawWidth: 0.5, cheekbone: 0.5, browRidge: 0.58, noseWidth: 0.42, noseBridge: 0.72, noseLength: 0.6, lipFullness: 0.46, eyeSize: 0.52, eyeSpacing: 0.48, hairStyle: 'side-part', hairColor: '#6b4a32', facialHair: 0.25 },
  },
  {
    id: 'latin-american',
    label: 'Latin American',
    patch: { ancestry: 'latin-american', skinTone: 5, faceWidth: 0.52, jawWidth: 0.52, cheekbone: 0.58, browRidge: 0.5, noseWidth: 0.56, noseBridge: 0.55, noseLength: 0.54, lipFullness: 0.58, eyeSize: 0.54, eyeSpacing: 0.5, hairStyle: 'long-wavy', hairColor: '#2c211b', facialHair: 0.3 },
  },
  {
    id: 'pacific',
    label: 'Pacific Islander',
    patch: { ancestry: 'pacific', skinTone: 6, faceWidth: 0.66, jawWidth: 0.64, cheekbone: 0.66, browRidge: 0.6, noseWidth: 0.8, noseBridge: 0.4, noseLength: 0.55, lipFullness: 0.7, eyeSize: 0.56, eyeSpacing: 0.56, hairStyle: 'long-wavy', hairColor: '#1b1512', facialHair: 0.3 },
  },
];

export const BUILD_PRESETS: { id: string; label: string; patch: Partial<CharacterParams> }[] = [
  { id: 'athletic', label: 'Athletic', patch: { build: 0.3, muscle: 0.78, shoulderWidth: 0.58, hipWidth: 0.46 } },
  { id: 'slim', label: 'Slim', patch: { build: 0.14, muscle: 0.35, shoulderWidth: 0.44, hipWidth: 0.44 } },
  { id: 'average', label: 'Average', patch: { build: 0.42, muscle: 0.45, shoulderWidth: 0.5, hipWidth: 0.5 } },
  { id: 'strong', label: 'Strong', patch: { build: 0.55, muscle: 0.85, shoulderWidth: 0.68, hipWidth: 0.52 } },
  { id: 'heavy', label: 'Heavy', patch: { build: 0.82, muscle: 0.4, shoulderWidth: 0.56, hipWidth: 0.62 } },
];

export const OUTFIT_PRESETS: { id: string; label: string; outfit: OutfitSpec }[] = [
  { id: 'casual', label: 'Casual', outfit: { ...DEFAULT_PARAMS.outfit } },
  { id: 'formal', label: 'Formal', outfit: { top: 'shirt', outer: 'blazer', bottom: 'trousers', shoes: 'boots', topColor: '#f2f0eb', outerColor: '#22262c', bottomColor: '#22262c', shoesColor: '#1a1a1a' } },
  { id: 'outerwear', label: 'Outerwear', outfit: { top: 'hoodie', outer: 'jacket', bottom: 'trousers', shoes: 'sneakers', topColor: '#5c6b73', outerColor: '#3a4a3f', bottomColor: '#31363d', shoesColor: '#d8d4cd' } },
  { id: 'summer', label: 'Summer', outfit: { top: 'tank', outer: 'none', bottom: 'shorts', shoes: 'sneakers', topColor: '#d9cfc0', outerColor: '#2b2f36', bottomColor: '#7b8b7a', shoesColor: '#e8e6e1' } },
  { id: 'dress', label: 'Dress', outfit: { top: 'none', outer: 'none', bottom: 'skirt', shoes: 'boots', topColor: '#3f4a56', outerColor: '#2b2f36', bottomColor: '#4a3f52', shoesColor: '#1a1a1a' } },
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampRange = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Keep a parameter object inside the ranges the generator is built for. */
export function normaliseParams(p: CharacterParams): CharacterParams {
  const outfit: OutfitSpec = {
    top: p.outfit?.top ?? 'none',
    outer: p.outfit?.outer ?? 'none',
    bottom: p.outfit?.bottom ?? 'none',
    shoes: p.outfit?.shoes ?? 'none',
    topColor: p.outfit?.topColor ?? '#3f4a56',
    outerColor: p.outfit?.outerColor ?? '#2b2f36',
    bottomColor: p.outfit?.bottomColor ?? '#2a3038',
    shoesColor: p.outfit?.shoesColor ?? '#e8e6e1',
  };
  return {
    ancestry: p.ancestry ?? 'european',
    sex: clamp01(p.sex),
    height: clampRange(p.height, 1.45, 2.05),
    build: clamp01(p.build),
    muscle: clamp01(p.muscle),
    shoulderWidth: clamp01(p.shoulderWidth),
    hipWidth: clamp01(p.hipWidth),
    limbLength: clampRange(p.limbLength, 0.9, 1.1),
    torsoLength: clampRange(p.torsoLength, 0.92, 1.08),
    neckLength: clampRange(p.neckLength, 0.85, 1.15),
    headScale: clampRange(p.headScale, 0.9, 1.12),
    skinTone: clampRange(Math.round(p.skinTone), 1, 10),
    faceWidth: clamp01(p.faceWidth),
    jawWidth: clamp01(p.jawWidth),
    chinLength: clamp01(p.chinLength),
    cheekbone: clamp01(p.cheekbone),
    browRidge: clamp01(p.browRidge),
    noseWidth: clamp01(p.noseWidth),
    noseBridge: clamp01(p.noseBridge),
    noseLength: clamp01(p.noseLength),
    lipFullness: clamp01(p.lipFullness),
    eyeSize: clamp01(p.eyeSize),
    eyeSpacing: clamp01(p.eyeSpacing),
    eyeTilt: clamp01(p.eyeTilt),
    earSize: clamp01(p.earSize),
    hairStyle: p.hairStyle ?? 'short-crop',
    hairColor: p.hairColor ?? '#2c211b',
    facialHair: clamp01(p.facialHair),
    outfit,
  };
}

export function applyPresets(base: CharacterParams, patches: Partial<CharacterParams>[]): CharacterParams {
  let out: CharacterParams = { ...base };
  for (const patch of patches) {
    out = { ...out, ...patch, outfit: { ...out.outfit, ...(patch.outfit ?? {}) } };
  }
  return normaliseParams(out);
}

export function skinToneHex(step: number): string {
  const found = MONK_TONES.find((t) => t.step === Math.round(step));
  return found ? found.hex : MONK_TONES[4].hex;
}
