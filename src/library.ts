import { CharacterParams, DEFAULT_PARAMS, normaliseParams } from './params';

/**
 * The starting character library.
 *
 * Each entry is a full parameter set, not a delta on whatever the previous one
 * left behind, so loading one always produces the same person. They are picked
 * to differ in things a person names out loud, not in slider values: sex,
 * stature, mass, face structure, hair and clothing all move together, and no
 * two of them sit close enough to read as the same character in a second colour.
 *
 * The proportions here are the provisional ones: the anthropometric spec we
 * measured from the reference (docs/humanoit-spec.md) is still being replaced by
 * direct landmark measurements off the reference meshes. When those land, the
 * numbers below get swapped and the six are rebuilt, so treat the measurements
 * as provisional and the identities as settled.
 */
export interface LibraryCharacter {
  id: string;
  name: string;
  /** One line a person could repeat, naming what makes this one different. */
  differs: string;
  params: CharacterParams;
}

const base = (patch: Partial<CharacterParams>): CharacterParams =>
  normaliseParams({ ...DEFAULT_PARAMS, ...patch, outfit: { ...DEFAULT_PARAMS.outfit, ...(patch.outfit ?? {}) } });

export const CHARACTERS: LibraryCharacter[] = [
  {
    id: 'ade',
    name: 'Ade',
    differs: 'Heavy-set bearded man, broad through the hips as well as the shoulders, close coils.',
    params: base({
      sex: 1,
      height: 1.82,
      build: 0.8,
      muscle: 0.45,
      shoulderWidth: 0.56,
      hipWidth: 0.62,
      torsoLength: 1.02,
      neckLength: 0.95,
      skinTone: 8,
      ancestry: 'west-african',
      faceWidth: 0.62,
      jawWidth: 0.6,
      cheekbone: 0.66,
      browRidge: 0.55,
      noseWidth: 0.78,
      noseBridge: 0.35,
      noseLength: 0.55,
      lipFullness: 0.78,
      eyeSize: 0.55,
      eyeSpacing: 0.55,
      hairStyle: 'coils',
      hairColor: '#1b1512',
      facialHair: 0.85,
      outfit: { ...DEFAULT_PARAMS.outfit, top: 'tshirt', topColor: '#3f4a56', bottomColor: '#2a3038' },
    }),
  },
  {
    id: 'wei',
    name: 'Wei',
    differs: 'Short slim clean-shaven man, narrow jaw, close crop. The smallest silhouette in the set.',
    params: base({
      sex: 1,
      height: 1.66,
      build: 0.16,
      muscle: 0.32,
      shoulderWidth: 0.42,
      hipWidth: 0.42,
      limbLength: 0.97,
      torsoLength: 0.98,
      neckLength: 1.02,
      headScale: 1.02,
      skinTone: 3,
      ancestry: 'east-asian',
      faceWidth: 0.6,
      jawWidth: 0.48,
      cheekbone: 0.62,
      browRidge: 0.35,
      noseWidth: 0.48,
      noseBridge: 0.28,
      noseLength: 0.42,
      lipFullness: 0.52,
      eyeSize: 0.46,
      eyeSpacing: 0.56,
      eyeTilt: 0.62,
      hairStyle: 'short-crop',
      hairColor: '#1b1512',
      facialHair: 0,
      outfit: { ...DEFAULT_PARAMS.outfit, top: 'hoodie', topColor: '#5c6b73', bottomColor: '#31363d' },
    }),
  },
  {
    id: 'priya',
    name: 'Priya',
    differs: 'Woman, long wavy hair past the shoulder, soft jaw, taller than she looks because the hips carry the width.',
    params: base({
      sex: 0,
      height: 1.61,
      build: 0.4,
      muscle: 0.4,
      shoulderWidth: 0.44,
      hipWidth: 0.56,
      headScale: 0.98,
      skinTone: 6,
      ancestry: 'south-asian',
      faceWidth: 0.54,
      jawWidth: 0.52,
      cheekbone: 0.58,
      browRidge: 0.52,
      noseWidth: 0.62,
      noseBridge: 0.45,
      noseLength: 0.55,
      lipFullness: 0.6,
      eyeSize: 0.6,
      eyeSpacing: 0.52,
      hairStyle: 'long-wavy',
      hairColor: '#2c211b',
      facialHair: 0,
      outfit: { ...DEFAULT_PARAMS.outfit, top: 'shirt', topColor: '#e7dfd3', bottom: 'trousers', bottomColor: '#3b3f4a', shoes: 'boots', shoesColor: '#2a2320' },
    }),
  },
  {
    id: 'tomas',
    name: 'Tomas',
    differs: 'Athletic man with visible muscle, stubble, side part, jacket over a light tee.',
    params: base({
      sex: 1,
      height: 1.75,
      build: 0.3,
      muscle: 0.78,
      shoulderWidth: 0.58,
      hipWidth: 0.46,
      limbLength: 1.01,
      skinTone: 5,
      ancestry: 'latin-american',
      faceWidth: 0.52,
      jawWidth: 0.52,
      cheekbone: 0.58,
      noseWidth: 0.56,
      noseBridge: 0.55,
      noseLength: 0.54,
      lipFullness: 0.58,
      eyeSize: 0.54,
      hairStyle: 'side-part',
      hairColor: '#2c211b',
      facialHair: 0.28,
      outfit: { ...DEFAULT_PARAMS.outfit, top: 'tshirt', topColor: '#d9cfc0', outer: 'jacket', outerColor: '#3a4a3f', bottomColor: '#2a3038' },
    }),
  },
  {
    id: 'nadia',
    name: 'Nadia',
    differs: 'Tall athletic woman, buzz cut, wide jaw for a woman. Reads as an athlete, not a model.',
    params: base({
      sex: 0,
      height: 1.76,
      build: 0.22,
      muscle: 0.72,
      shoulderWidth: 0.56,
      hipWidth: 0.46,
      limbLength: 1.02,
      headScale: 0.99,
      skinTone: 2,
      ancestry: 'european',
      faceWidth: 0.46,
      jawWidth: 0.56,
      cheekbone: 0.52,
      browRidge: 0.58,
      noseWidth: 0.42,
      noseBridge: 0.72,
      noseLength: 0.6,
      lipFullness: 0.46,
      hairStyle: 'buzz',
      hairColor: '#6b4a32',
      facialHair: 0,
      outfit: { ...DEFAULT_PARAMS.outfit, top: 'tank', topColor: '#4a5b6b', bottom: 'shorts', bottomColor: '#2f3a45' },
    }),
  },
  {
    id: 'mele',
    name: 'Mele',
    differs: 'Woman, tall and heavy, long straight hair, strong wide jaw and a broad nose. The widest face in the set.',
    params: base({
      sex: 0,
      height: 1.72,
      build: 0.78,
      muscle: 0.5,
      shoulderWidth: 0.58,
      hipWidth: 0.66,
      limbLength: 0.99,
      torsoLength: 1.01,
      neckLength: 0.98,
      headScale: 1.02,
      skinTone: 6,
      ancestry: 'pacific',
      faceWidth: 0.66,
      jawWidth: 0.64,
      cheekbone: 0.66,
      browRidge: 0.6,
      noseWidth: 0.8,
      noseBridge: 0.4,
      noseLength: 0.55,
      lipFullness: 0.7,
      eyeSize: 0.56,
      eyeSpacing: 0.56,
      hairStyle: 'long-straight',
      hairColor: '#1b1512',
      facialHair: 0,
      outfit: { ...DEFAULT_PARAMS.outfit, top: 'tank', topColor: '#2f5d5a', bottom: 'skirt', bottomColor: '#3a3f4a', shoes: 'boots', shoesColor: '#2a2320' },
    }),
  },
];

export const findCharacter = (id: string): LibraryCharacter | undefined => CHARACTERS.find((c) => c.id === id);
