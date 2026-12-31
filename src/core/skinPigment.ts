/**
 * Skin as pigment, not paint.
 *
 * Colour comes from two pigments: melanin in the epidermis and haemoglobin in
 * the dermis, with oxygen saturation deciding how red the blood reads. A thin
 * epidermis is crossed by Beer-Lambert; the dermis is a Kubelka-Munk slab; the
 * reflected spectrum is turned into sRGB through the CIE 1931 observer.
 *
 * Sources, all published data or published formulae:
 * - Melanin absorption: mu_a = 1.70e12 * lambda^-3.48 cm^-1 for skin,
 *   Steven L. Jacques, OMLC, https://omlc.org/spectra/melanin/mua.html
 *   (after Jacques and McAuliffe 1991; Jacques, Glickman and Schwartz 1996).
 * - Haemoglobin molar extinction coefficients, 2 nm steps: Scott Prahl,
 *   "Tabulated Molar Extinction Coefficient for Hemoglobin in Water", OMLC,
 *   https://omlc.org/spectra/hemoglobin/summary.html
 *   (data compiled by W. B. Gratzer and N. Kollias).
 * - CIE 1931 2 degree standard observer, 10 nm steps: CIE.
 *
 * Nothing here is taken from another renderer's code. The approach is the
 * standard two-layer skin model; the numbers are the published ones above.
 */

import * as THREE from 'three';

/** Wavelengths used, nm. */
export const LAMBDA = [400,410,420,430,440,450,460,470,480,490,500,510,520,530,540,550,560,570,580,590,600,610,620,630,640,650,660,670,680,690,700];

/** Haemoglobin molar extinction, cm^-1/(mol/l): [nm, HbO2, Hb] at 2 nm steps. */
const HB = [400,266232,223296,402,284224,236188,404,308716,253368,406,354208,270548,408,422320,287356,410,466840,303956,412,500200,321344,414,524280,342596,416,521880,363848,418,515520,385680,420,480360,407560,422,431880,429880,424,376236,461200,426,326032,481840,428,283112,500840,430,246072,528600,432,214120,552160,434,165332,552160,436,132820,547040,438,119140,501560,440,102580,413280,442,92780,363240,444,81444,282724,446,76324,237224,448,67044,173320,450,62816,103292,452,58864,62640,454,53552,36170,456,49496,30698.8,458,47496,25886.4,460,44480,23388.8,462,41320,20891.2,464,39807.2,19260.8,466,37073.2,18142.4,468,34870.8,17025.6,470,33209.2,16156.4,472,31620,15310,474,30113.6,15048.4,476,28850.8,14792.8,478,27718,14657.2,480,26629.2,14550,482,25701.6,14881.2,484,25180.4,15212.4,486,24669.6,15543.6,488,24174.8,15898,490,23684.4,16684,492,23086.8,17469.6,494,22457.6,18255.6,496,21850.4,19041.2,498,21260,19891.2,500,20932.8,20862,502,20596.4,21832.8,504,20418,22803.6,506,19946,23774.4,508,19996,24745.2,510,20035.2,25773.6,512,20150.4,26936.8,514,20429.2,28100,516,21001.6,29263.2,518,22509.6,30426.4,520,24202.4,31589.6,522,26450.4,32851.2,524,29269.2,34397.6,526,32496.4,35944,528,35990,37490,530,39956.8,39036.4,532,43876,40584,534,46924,42088,536,49752,43592,538,51712,45092,540,53236,46592,542,53292,48148,544,52096,49708,546,49868,51268,548,46660,52496,550,43016,53412,552,39675.2,54080,554,36815.2,54520,556,34476.8,54540,558,33456,54164,560,32613.2,53788,562,32620,52276,564,33915.6,50572,566,36495.2,48828,568,40172,46948,570,44496,45072,572,49172,43340,574,53308,41716,576,55540,40092,578,54728,38467.6,580,50104,37020,582,43304,35676.4,584,34639.6,34332.8,586,26600.4,32851.6,588,19763.2,31075.2,590,14400.8,28324.4,592,10468.4,25470,594,7678.8,22574.8,596,5683.6,19800,598,4504.4,17058.4,600,3200,14677.2,602,2664,13622.4,604,2128,12567.6,606,1789.2,11513.2,608,1647.6,10477.6,610,1506,9443.6,612,1364.4,8591.2,614,1222.8,7762,616,1110,7344.8,618,1026,6927.2,620,942,6509.6,622,858,6193.2,624,774,5906.8,626,707.6,5620,628,658.8,5366.8,630,610,5148.8,632,561.2,4930.8,634,512.4,4730.8,636,478.8,4602.4,638,460.4,4473.6,640,442,4345.2,642,423.6,4216.8,644,405.2,4088.4,646,390.4,3965.08,648,379.2,3857.6,650,368,3750.12,652,356.8,3642.64,654,345.6,3535.16,656,335.2,3427.68,658,325.6,3320.2,660,319.6,3226.56,662,314,3140.28,664,308.4,3053.96,666,302.8,2967.68,668,298,2881.4,670,294,2795.12,672,290,2708.84,674,285.6,2627.64,676,282,2554.4,678,279.2,2481.16,680,277.6,2407.92,682,276,2334.68,684,274.4,2261.48,686,272.8,2188.24,688,274.4,2115,690,276,2051.96,692,277.6,2000.48,694,279.2,1949.04,696,282,1897.56,698,286,1846.08,700,290,1794.28];

/** CIE 1931 2 degree observer at the wavelengths above: x, y, z. */
const CMF = [0.01431,0.000396,0.06785,0.04351,0.00121,0.2074,0.13438,0.004,0.6456,0.2839,0.0116,1.3856,0.34828,0.023,1.74706,0.3362,0.038,1.77211,0.2908,0.06,1.6692,0.19536,0.09098,1.28764,0.09564,0.13902,0.81295,0.03201,0.20802,0.46518,0.0049,0.323,0.272,0.0093,0.503,0.1582,0.06327,0.71,0.07825,0.1655,0.862,0.04216,0.2904,0.954,0.0203,0.43345,0.99495,0.00875,0.5945,0.995,0.0039,0.7621,0.952,0.0021,0.9163,0.87,0.00165,1.0263,0.757,0.0011,1.0622,0.631,0.0008,1.0026,0.503,0.00034,0.85445,0.381,0.00019,0.6424,0.265,5e-05,0.4479,0.175,2e-05,0.2835,0.107,0,0.1649,0.061,0,0.0874,0.032,0,0.04677,0.017,0,0.0227,0.00821,0,0.0113592,0.004102,0];

const EPI_THICKNESS_CM = 0.006;
const DERMIS_THICKNESS_CM = 0.12;
const DERMIS_SCATTER = 22;
const SCATTER_TILT = 1.4;
const HB_MOL_PER_LITRE = 2.3e-4;
/** A little light never enters the skin at all: Fresnel at normal incidence. */
const SURFACE = 0.045;

function hbAt(w: number): [number, number] {
  let best = 0;
  let bestD = 1e9;
  for (let i = 0; i < HB.length; i += 3) {
    const dd = Math.abs(HB[i] - w);
    if (dd < bestD) { bestD = dd; best = i; }
  }
  return [HB[best + 1], HB[best + 2]];
}

/** Kubelka-Munk diffuse reflectance of a slab. */
function kmReflectance(K: number, S: number, d: number): number {
  const a = 1 + K / S;
  const b2 = a * a - 1;
  const b = b2 > 0 ? Math.sqrt(b2) : 1e-9;
  const x = b * S * d;
  if (x > 40) return 1;
  const sh = Math.sinh(x);
  const ch = Math.cosh(x);
  return sh / (a * sh + b * ch);
}

/** Linear sRGB for a pigment mix. melanin 0..1.2, blood 0..0.5, oxygen 0..1. */
export function pigmentLinearRgb(melanin: number, blood: number, oxygen: number): [number, number, number] {
  let X = 0, Y = 0, Z = 0, norm = 0;
  for (let i = 0; i < LAMBDA.length; i++) {
    const w = LAMBDA[i];
    const S = DERMIS_SCATTER * Math.pow(w / 577, -SCATTER_TILT);
    const muMel = 1.7e12 * Math.pow(w, -3.48) * melanin;
    const tEpi = Math.exp(-muMel * EPI_THICKNESS_CM);
    const [eO2, eHb] = hbAt(w);
    const e = oxygen * eO2 + (1 - oxygen) * eHb;
    const muBlood = Math.LN10 * e * blood * HB_MOL_PER_LITRE;
    const r = tEpi * tEpi * kmReflectance(muBlood, S, DERMIS_THICKNESS_CM) + SURFACE;
    X += r * CMF[i * 3];
    Y += r * CMF[i * 3 + 1];
    Z += r * CMF[i * 3 + 2];
    norm += CMF[i * 3 + 1];
  }
  X /= norm; Y /= norm; Z /= norm;
  return [
    3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    0.0557 * X - 0.2040 * Y + 1.0570 * Z,
  ];
}

/** sRGB hex for a pigment mix, for the interface and for exported files. */
export function pigmentHex(melanin: number, blood: number, oxygen: number): string {
  const [r, g, b] = pigmentLinearRgb(melanin, blood, oxygen);
  const enc = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055);
  const to = (c: number) => Math.round(Math.min(1, Math.max(0, enc(c))) * 255);
  return `#${((1 << 24) | (to(r) << 16) | (to(g) << 8) | to(b)).toString(16).slice(1)}`;
}

/**
 * The pigment LUT: melanin across x, blood across y, oxygen across z.
 *
 * 32 x 32 x 8 entries is 8192 spectra of 31 samples, computed once at start in
 * a few milliseconds, and one texture fetch per pixel after that.
 */
export function pigmentLut(): THREE.Data3DTexture {
  const NX = 32, NY = 32, NZ = 8;
  const data = new Uint8Array(NX * NY * NZ * 4);
  const enc = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055);
  let i = 0;
  for (let z = 0; z < NZ; z++) {
    const oxygen = z / (NZ - 1);
    for (let y = 0; y < NY; y++) {
      const blood = (y / (NY - 1)) * 0.5;
      for (let x = 0; x < NX; x++) {
        const melanin = (x / (NX - 1)) * 1.2;
        const [r, g, b] = pigmentLinearRgb(melanin, blood, oxygen);
        data[i++] = Math.round(Math.min(1, Math.max(0, enc(r))) * 255);
        data[i++] = Math.round(Math.min(1, Math.max(0, enc(g))) * 255);
        data[i++] = Math.round(Math.min(1, Math.max(0, enc(b))) * 255);
        data[i++] = 255;
      }
    }
  }
  const tex = new THREE.Data3DTexture(data, NX, NY, NZ);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface Pigments {
  melanin: number;
  blood: number;
  oxygen: number;
}

/**
 * A skin material whose colour is the pigment model, sampled from the LUT.
 *
 * The detail map stays: it carries the lip and lid tints and the pore grain,
 * and is multiplied over the pigment colour rather than replacing it.
 */
export function pigmentSkinMaterial(
  lut: THREE.Data3DTexture,
  pigments: Pigments,
  detailMap: THREE.Texture | null,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: detailMap,
    roughness: 0.72,
    metalness: 0,
    clearcoat: 0.03,
    clearcoatRoughness: 0.5,
    sheen: 0.12,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color('#ffd9c4'),
    specularIntensity: 0.5,
  });
  const uniforms = {
    pigmentLut: { value: lut },
    pigmentMix: { value: new THREE.Vector3(pigments.melanin, pigments.blood, pigments.oxygen) },
  };
  mat.userData.pigmentUniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.pigmentLut = uniforms.pigmentLut;
    shader.uniforms.pigmentMix = uniforms.pigmentMix;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler3D pigmentLut;\nuniform vec3 pigmentMix;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 pigment = texture(pigmentLut, vec3(pigmentMix.x / 1.2, pigmentMix.y / 0.5, pigmentMix.z)).rgb;
        diffuseColor.rgb *= pigment;`,
      );
  };
  return mat;
}

/** Set the pigment mix on a material built by pigmentSkinMaterial. */
export function setPigments(mat: THREE.Material, pigments: Pigments): void {
  const u = mat.userData.pigmentUniforms as { pigmentMix: { value: THREE.Vector3 } } | undefined;
  if (u) u.pigmentMix.value.set(pigments.melanin, pigments.blood, pigments.oxygen);
}
